// Helpers to write Phase 4 replay scenarios (tests/fixtures/replays/*.json).
// Times are virtual ms. A key event with time t is seen at the first pump with
// vtime >= t (FINDINGS.md "Input").
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReplayEvent } from '../../src/engine/events.ts';
import { REPLAYS_DIR, type Scenario } from '../../tests/golden/runner.ts';

export type Key = 'return' | 'escape' | 'space' | 'p' | 'x' | 'z' | 'up' | 'down' | 'left' | 'right' | 'kp_enter' | number; // number: an SDLKey

export class Events {
  readonly list: ReplayEvent[] = [];
  down(t: number, key: Key): this {
    this.list.push({ t, type: 'down', key });
    return this;
  }
  up(t: number, key: Key): this {
    this.list.push({ t, type: 'up', key });
    return this;
  }
  /** down at t, up at t + hold. */
  tap(t: number, key: Key, hold = 50): this {
    return this.down(t, key).up(t + hold, key);
  }
  quit(t: number): this {
    this.list.push({ t, type: 'quit' });
    return this;
  }
  add(evs: readonly ReplayEvent[]): this {
    this.list.push(...evs);
    return this;
  }
  /** Events sorted by time; equal times keep insertion order (the harness sorts by (t, index)). */
  sorted(): ReplayEvent[] {
    return this.list.map((e, i) => [e, i] as const).sort((a, b) => a[0].t - b[0].t || a[1] - b[1]).map(([e]) => e);
  }
}

/** Title flip i (0-based) happens at vtime 16*(i+1). Keys are seen from title frame 240 on (vtime 3856). */
export const TITLE_READY = 4000;

/**
 * Title "start" + 8 intro cutscenes skipped with `keys` (default Return).
 * Return on the title at 4000; each cutscene polls every 10 ms, so a key at a
 * multiple of 10 ms is seen at that exact time. The last skip is at 6400, and
 * Game.main_loop iteration k then runs at T_GAME + 16k.
 */
export const T_GAME = 6400;
export function enterGame(ev: Events, keys: readonly Key[] = Array(8).fill('return')): Events {
  ev.tap(TITLE_READY, 'return');
  for (let i = 0; i < 8; i++) ev.tap(4300 + 300 * i, keys[i]);
  return ev;
}

/** Bits of a per-iteration key plan. */
export const LEFT = 1;
export const RIGHT = 2;
export const JUMP = 4; // the z key

const PLAN_KEYS: readonly [number, Key][] = [[LEFT, 'left'], [RIGHT, 'right'], [JUMP, 'z']];

/**
 * Turn a per-iteration key plan into events. plan[k] is the key state wanted at
 * the pump of main_loop iteration k (time t0 + 16k). Player.update reads that
 * state in iteration k+1; a JUMP 0→1 edge is a KEYDOWN seen in iteration k.
 * At the end every held key is released.
 */
export function planEvents(plan: ArrayLike<number>, t0: number, prev = 0): ReplayEvent[] {
  const out: ReplayEvent[] = [];
  const n = plan.length;
  for (let k = 0; k <= n; k++) {
    const cur = k < n ? plan[k] : 0;
    for (const [bit, key] of PLAN_KEYS) {
      if ((cur & bit) !== (prev & bit)) out.push({ t: t0 + 16 * k, type: cur & bit ? 'down' : 'up', key });
    }
    prev = cur;
  }
  return out;
}

/** Plan as a compact string: one char per iteration ('.'=none, l, r, j, L=left+jump, R=right+jump). */
export function parsePlan(s: string): Uint8Array {
  const m: Record<string, number> = { '.': 0, l: LEFT, r: RIGHT, j: JUMP, L: LEFT | JUMP, R: RIGHT | JUMP };
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const v = m[s[i]];
    if (v === undefined) throw new Error(`bad plan char ${s[i]}`);
    out[i] = v;
  }
  return out;
}

export function planString(plan: ArrayLike<number>): string {
  const c = ['.', 'l', 'r', '?', 'j', 'L', 'R', '?'];
  let s = '';
  for (let i = 0; i < plan.length; i++) s += c[plan[i]];
  return s;
}

/** Run-length form for storage: "r30.5R12" style tokens joined by spaces. */
export function planRLE(plan: ArrayLike<number>): string {
  const s = planString(plan);
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j < s.length && s[j] === s[i]) j++;
    out.push(`${s[i]}${j - i}`);
    i = j;
  }
  return out.join(' ');
}

export function parseRLE(rle: string): Uint8Array {
  return parsePlan(
    rle
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((tok) => tok[0].repeat(Number(tok.slice(1))))
      .join(''),
  );
}

export function writeScenario(name: string, s: Scenario): void {
  writeFileSync(join(REPLAYS_DIR, `${name}.json`), JSON.stringify(s, null, 0).replace(/},{/g, '},\n{') + '\n');
}

/** Deterministic PRNG for fuzz scenarios (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
