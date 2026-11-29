// Browser entry point. Phase 3 runner: preload, audio gate, rAF loop on a virtual
// clock, keyboard input, quit/relaunch. Phase 5 hardens it (event timestamps,
// performance budget, dev recording). Game content reaches the canvas only
// through putImageData of the presented framebuffer.
import type { Scheduler } from './engine/scheduler.ts';
import { Runtime } from './game/runtime.ts';
import { BrowserAssets, WAV_FILES } from './web/assets.ts';
import { WebAudioMixer } from './web/audio.ts';
import { GAME_CODES, sdlKey } from './web/input.ts';

/** At most 4 ticks (16 ms each) per animation frame; extra time is dropped. */
const MAX_STEP_MS = 64;

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const hint = document.getElementById('hint') as HTMLElement;
const ctx2d = canvas.getContext('2d', { alpha: false })!;
const frameImage = ctx2d.createImageData(640, 480);
const frame32 = new Uint32Array(frameImage.data.buffer);

type Phase = 'loading' | 'idle' | 'starting' | 'running';
let phase: Phase = 'loading';
let assets: BrowserAssets | null = null;
let audioCtx: AudioContext | null = null;
let mixer: WebAudioMixer | null = null;
let rt: Runtime | null = null;
let sched: Scheduler | null = null;
let vt = 0;
let lastReal = 0;
let shownFlips = -1;
/** SDL keys the browser reports as down (for focus-loss KEYUPs, SDL_ResetKeyboard). */
const held = new Set<number>();

const params = new URLSearchParams(location.search);
const devStartLevel = import.meta.env.DEV && params.has('lvl') ? Number(params.get('lvl')) : null;
const devSeed = import.meta.env.DEV && params.has('seed') ? BigInt(params.get('seed')!) : null;

function randomSeed(): bigint {
  // Python 2.7 seeds from 16 bytes of os.urandom.
  const w = crypto.getRandomValues(new Uint32Array(4));
  return w.reduce((acc, v) => (acc << 32n) | BigInt(v), 0n);
}

function putFrame(src: Uint32Array | null): void {
  if (src) {
    for (let i = 0; i < src.length; i++) {
      const p = src[i]; // 0x00RRGGBB → RGBA bytes (little-endian ABGR word)
      frame32[i] = (0xff000000 | ((p & 0xff) << 16) | (p & 0xff00) | ((p >>> 16) & 0xff)) >>> 0;
    }
  } else {
    frame32.fill(0xff000000);
  }
  ctx2d.putImageData(frameImage, 0, 0);
}

function showIdle(): void {
  putFrame(null);
  hint.hidden = false;
  phase = 'idle';
}

function stopGame(): void {
  mixer?.stopAll();
  rt = null;
  sched = null;
  showIdle();
}

async function launch(): Promise<void> {
  if (phase !== 'idle' || !assets) return;
  phase = 'starting';
  hint.hidden = true;
  if (!audioCtx) {
    audioCtx = new AudioContext(); // created inside the user gesture
    const wavs = new Map(WAV_FILES.map((n) => [n, assets!.file(n)] as const));
    mixer = await WebAudioMixer.create(audioCtx, wavs);
  }
  await audioCtx.resume();
  held.clear();
  rt = new Runtime(assets, mixer!, { seed: devSeed ?? randomSeed(), startLevel: devStartLevel });
  sched = rt.start();
  vt = 0;
  shownFlips = -1;
  lastReal = performance.now();
  phase = 'running';
}

function tick(now: number): void {
  requestAnimationFrame(tick);
  if (phase !== 'running' || !rt || !sched || !mixer) return;
  let dt = now - lastReal;
  lastReal = now;
  if (dt > MAX_STEP_MS) dt = MAX_STEP_MS;
  if (dt < 0) dt = 0;
  vt += dt;
  const target = Math.floor(vt);
  mixer.beginBatch(target);
  let state;
  try {
    state = sched.runUntil(target);
  } catch (e) {
    // An uncaught Python exception ends the original program too.
    console.error(e);
    stopGame();
    return;
  }
  if (rt.pg.disp.flips !== shownFlips) {
    shownFlips = rt.pg.disp.flips;
    putFrame(rt.pg.disp.presented);
  }
  if (state !== 'running') stopGame();
}

function post(type: 'down' | 'up', code: string): void {
  const k = sdlKey(code);
  if (k === null) return;
  if (type === 'down') held.add(k);
  else held.delete(k);
  rt?.pg.ev.postRaw({ t: Math.floor(vt), type, key: k });
}

window.addEventListener('keydown', (e) => {
  if (GAME_CODES.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (phase === 'idle') {
    void launch();
    return;
  }
  if (phase === 'running') post('down', e.code);
});
window.addEventListener('keyup', (e) => {
  if (GAME_CODES.has(e.code)) e.preventDefault();
  if (phase === 'running') post('up', e.code);
});
window.addEventListener('mousedown', () => {
  if (phase === 'idle') void launch();
});
window.addEventListener('blur', () => {
  if (phase !== 'running' || !rt) return;
  for (const k of held) rt.pg.ev.postRaw({ t: Math.floor(vt), type: 'up', key: k });
  held.clear();
});
document.addEventListener('visibilitychange', () => {
  lastReal = performance.now(); // virtual time does not run while the tab is hidden
});

putFrame(null);
requestAnimationFrame(tick);
BrowserAssets.load().then((a) => {
  assets = a;
  showIdle();
}, (e) => {
  console.error(e);
  hint.textContent = 'failed to load';
  hint.hidden = false;
});
