// Headless runner (PLAN.md Phase 4 step 1).
// Same outputs as tools/oracle/harness.py: one "flipIndex vtime sha1(RGB)[:16]"
// line per flip, one "vtime name" line per Sound.play(), and the end state in
// the harness format ("stop:frames", "returned", "sys.exit:None",
// "exception:<Python type>").
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PygameError } from '../../src/engine/pg.ts';
import { NullMixer } from '../../src/engine/mixer.ts';
import { PyIndexError } from '../../src/engine/pymath.ts';
import type { ReplayEvent } from '../../src/engine/events.ts';
import { StopRun, type RunState } from '../../src/engine/scheduler.ts';
import { toRGB } from '../../src/engine/surface.ts';
import { Runtime } from '../../src/game/runtime.ts';
import { NodeAssets } from '../helpers/assets.ts';
import { ROOT } from '../helpers/fixtures.ts';

export interface RunOptions {
  replay?: readonly ReplayEvent[];
  frames?: number | null;
  seed?: number | bigint;
  startLevel?: number | null;
  /** Called with the raw RGB of each flip (for dumps on mismatch). */
  onFrame?: (index: number, rgb: Uint8Array) => void;
  /** Called once with the new Runtime, before the game starts (search tools). */
  onRuntime?: (rt: Runtime) => void;
  /** Skip the per-flip SHA-1 (search tools). `frames` then holds "i vtime -". */
  noHash?: boolean;
  /** Called at every flip, before the frame limit check. It may throw StopRun (search tools). */
  onFlip?: (index: number, vtime: number) => void;
  /** Stop when the game sleeps past this virtual time (search tools). The end is then "timeout". */
  maxVtime?: number;
}

export interface RunResult {
  frames: string[];
  sounds: string[];
  state: RunState | 'exception';
  /** End state in the harness.py format. */
  end: string;
  vtime: number;
}

/** A Phase 4 scenario file (tests/fixtures/replays/<name>.json). */
export interface Scenario {
  description?: string;
  /** A JSON number, or a decimal string for seeds past 2^53 (browser recordings). */
  seed: number | bigint;
  startLevel: number | null;
  frames: number | null;
  events: ReplayEvent[];
}

export const REPLAYS_DIR = join(ROOT, 'tests', 'fixtures', 'replays');
export const GOLDEN_DIR = join(ROOT, 'tests', 'fixtures', 'golden');

export function scenarioNames(): string[] {
  return readdirSync(REPLAYS_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
}

export function loadScenario(name: string): Scenario {
  return parseScenario(readFileSync(join(REPLAYS_DIR, `${name}.json`), 'utf8'));
}

/** Parse a scenario file's text (also browser `?record=1` downloads). */
export function parseScenario(text: string): Scenario {
  const s = JSON.parse(text) as Omit<Partial<Scenario>, 'seed'> & { seed?: number | string };
  const seed = typeof s.seed === 'string' ? BigInt(s.seed) : s.seed ?? 0;
  return { description: s.description, seed, startLevel: s.startLevel ?? null, frames: s.frames ?? null, events: s.events ?? [] };
}

export function runScenario(s: Scenario, extra: Omit<RunOptions, 'replay' | 'frames' | 'seed' | 'startLevel'> = {}): RunResult {
  return runHeadless({ ...extra, replay: s.events, frames: s.frames, seed: s.seed, startLevel: s.startLevel });
}

/** Python exception type names for errors the port can raise. */
function pyTypeName(e: unknown): string {
  if (e instanceof PyIndexError) return 'IndexError';
  if (e instanceof PygameError) return 'error';
  return `JS:${e instanceof Error ? e.name : typeof e}`;
}

let assets: NodeAssets | null = null;

export function runHeadless(opts: RunOptions = {}): RunResult {
  assets ??= new NodeAssets();
  const rt = new Runtime(assets, new NullMixer(), { seed: opts.seed ?? 0, startLevel: opts.startLevel ?? null });
  rt.pg.ev.loadReplay(opts.replay ?? []);
  opts.onRuntime?.(rt);
  const frames: string[] = [];
  const limit = opts.frames ?? undefined;
  rt.pg.disp.onFlip = (screen, i, vtime) => {
    if (opts.noHash && !opts.onFrame) {
      frames.push(`${i} ${vtime} -`);
    } else {
      const rgb = toRGB(screen);
      frames.push(`${i} ${vtime} ${opts.noHash ? '-' : createHash('sha1').update(rgb).digest('hex').slice(0, 16)}`);
      opts.onFrame?.(i, rgb);
    }
    opts.onFlip?.(i, vtime);
    if (limit !== undefined && i + 1 >= limit) throw new StopRun('frames');
  };
  let state: RunState | 'exception';
  let end: string;
  try {
    state = rt.start().runUntil(opts.maxVtime ?? Infinity);
    // Every sys.exit() in the game passes no code, so the harness logs None.
    end = state === 'stopped' ? 'stop:frames' : state === 'returned' ? 'returned' : state === 'exit' ? 'sys.exit:None' : 'timeout';
  } catch (e) {
    state = 'exception';
    end = `exception:${pyTypeName(e)}`;
  }
  return {
    frames,
    sounds: rt.pg.mix.log.map((s) => `${s.vtime} ${s.name}`),
    state,
    end,
    vtime: rt.pg.vc.now,
  };
}
