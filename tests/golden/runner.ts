// Headless runner (PLAN.md Phase 4 step 1; first version made in Phase 3).
// Same outputs as tools/oracle/harness.py: one "flipIndex vtime sha1(RGB)[:16]"
// line per flip and one "vtime name" line per Sound.play().
import { createHash } from 'node:crypto';
import { NullMixer } from '../../src/engine/mixer.ts';
import type { ReplayEvent } from '../../src/engine/events.ts';
import { StopRun, type RunState } from '../../src/engine/scheduler.ts';
import { toRGB } from '../../src/engine/surface.ts';
import { Runtime } from '../../src/game/runtime.ts';
import { NodeAssets } from '../helpers/assets.ts';

export interface RunOptions {
  replay?: readonly ReplayEvent[];
  frames?: number;
  seed?: number;
  startLevel?: number | null;
  /** Called with the raw RGB of each flip (for dumps on mismatch). */
  onFrame?: (index: number, rgb: Uint8Array) => void;
}

export interface RunResult {
  frames: string[];
  sounds: string[];
  end: RunState;
  vtime: number;
}

const assets = new NodeAssets();

export function runHeadless(opts: RunOptions = {}): RunResult {
  const rt = new Runtime(assets, new NullMixer(), { seed: opts.seed ?? 0, startLevel: opts.startLevel ?? null });
  rt.pg.ev.loadReplay(opts.replay ?? []);
  const frames: string[] = [];
  rt.pg.disp.onFlip = (screen, i, vtime) => {
    const rgb = toRGB(screen);
    frames.push(`${i} ${vtime} ${createHash('sha1').update(rgb).digest('hex').slice(0, 16)}`);
    opts.onFrame?.(i, rgb);
    if (opts.frames !== undefined && i + 1 >= opts.frames) throw new StopRun('frames');
  };
  const end = rt.start().runUntil(Infinity);
  return {
    frames,
    sounds: rt.pg.mix.log.map((s) => `${s.vtime} ${s.name}`),
    end,
    vtime: rt.pg.vc.now,
  };
}
