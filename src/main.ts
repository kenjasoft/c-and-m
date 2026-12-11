// Browser entry point: preload, audio gate, rAF loop on the virtual clock,
// keyboard input, focus pause, quit and relaunch. Game pixels reach the canvas
// only through Presenter.put (putImageData of the flipped framebuffer).
import { NullMixer, type MixerBackend } from './engine/mixer.ts';
import type { Scheduler } from './engine/scheduler.ts';
import { Runtime } from './game/runtime.ts';
import { BrowserAssets, WAV_FILES } from './web/assets.ts';
import { WebAudioMixer } from './web/audio.ts';
import { blocksDefault, isLaunchKey, KeyMapper } from './web/input.ts';
import { fitScreen, watchLayout } from './web/layout.ts';
import { Presenter } from './web/presenter.ts';
import { Timeline } from './web/timeline.ts';

type Phase = 'loading' | 'idle' | 'starting' | 'running';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const presenter = new Presenter(canvas);
const hint = document.getElementById('hint') as HTMLElement;
const timeline = new Timeline();
const keys = new KeyMapper();

let phase: Phase = 'loading';
let assets: BrowserAssets | null = null;
let audioCtx: AudioContext | null = null;
let mixer: MixerBackend | null = null;
let rt: Runtime | null = null;
let sched: Scheduler | null = null;
let shownFlips = 0;

function randomSeed(): bigint {
  const w = crypto.getRandomValues(new Uint32Array(4));
  return w.reduce((acc, v) => (acc << 32n) | BigInt(v), 0n);
}

function hasFocus(): boolean {
  return document.hasFocus() && !document.hidden;
}

/** Resume the audio after a user gesture (the browser may also suspend it, e.g. after sleep). */
function resumeAudio(): void {
  if (audioCtx && audioCtx.state !== 'running') void audioCtx.resume().catch(() => {});
}

function showIdle(): void {
  presenter.put(null);
  hint.hidden = false;
  phase = 'idle';
}

/** The program ended (quit, sys.exit, or an uncaught exception): silence, black canvas, hint. */
function quit(): void {
  mixer?.stopAll();
  rt = null;
  sched = null;
  keys.clear();
  showIdle();
}

async function createMixer(ctx: AudioContext): Promise<MixerBackend> {
  try {
    const wavs = new Map(WAV_FILES.map((n) => [n, assets!.file(n)] as const));
    return await WebAudioMixer.create(ctx, wavs);
  } catch (e) {
    console.error('audio unavailable', e);
    return new NullMixer();
  }
}

/** Gate click or key: start a fresh launch (a new Runtime is a full reset). */
async function launch(): Promise<void> {
  if (phase !== 'idle' || !assets) return;
  phase = 'starting';
  hint.hidden = true;
  if (!audioCtx) {
    audioCtx = new AudioContext(); // created inside the user gesture, so it may start
    mixer = await createMixer(audioCtx);
  }
  resumeAudio();
  keys.clear();
  rt = new Runtime(assets, mixer!, { seed: randomSeed() });
  rt.hasFocus = hasFocus();
  sched = rt.start();
  shownFlips = 0;
  timeline.reset(performance.now());
  phase = 'running';
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  if (phase !== 'running' || !rt || !sched) return;
  const target = timeline.advance(now);
  let state;
  try {
    state = sched.runUntil(target);
  } catch (e) {
    console.error(e);
    quit();
    return;
  }
  const flips = rt.pg.disp.flips;
  if (flips !== shownFlips) presenter.put(rt.pg.disp.presented);
  shownFlips = flips;
  if (state !== 'running') quit();
}

function release(keysUp: number[]): void {
  for (const k of keysUp) rt?.pg.ev.postRaw({ type: 'up', key: k });
}

function focusChanged(): void {
  if (rt) rt.hasFocus = hasFocus();
  if (!hasFocus()) release(keys.releaseAll());
}

window.addEventListener('keydown', (e) => {
  if (phase === 'running' && blocksDefault(e)) e.preventDefault();
  resumeAudio();
  if (e.repeat) return; // no key repeat in the game
  if (phase === 'idle') {
    if (isLaunchKey(e)) {
      e.preventDefault();
      void launch();
    }
    return;
  }
  if (phase !== 'running') return;
  const k = keys.down(e);
  if (k !== null) rt!.pg.ev.postRaw({ type: 'down', key: k });
});

window.addEventListener('keyup', (e) => {
  if (phase === 'running' && blocksDefault(e)) e.preventDefault();
  if (phase !== 'running') return;
  release(keys.up(e));
});

window.addEventListener('mousedown', (e) => {
  resumeAudio();
  if (phase === 'idle' && e.button === 0) void launch();
});

window.addEventListener('blur', focusChanged);
window.addEventListener('focus', focusChanged);
document.addEventListener('visibilitychange', () => {
  focusChanged();
  // Virtual time stands still while the tab is hidden (rAF does not run then).
  if (!document.hidden) timeline.resync(performance.now());
});

watchLayout(() => fitScreen(canvas, hint));

presenter.put(null);
requestAnimationFrame(frame);
BrowserAssets.load().then((a) => {
  assets = a;
  showIdle();
}, (e) => {
  console.error(e);
  hint.textContent = 'failed to load';
  hint.hidden = false;
});
