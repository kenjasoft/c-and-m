// Fast deterministic simulation for input search (PLAN.md Phase 4 step 4).
// Search only: it changes nothing in src/. It runs the real port through
// tests/golden/runner.ts with three speed-ups that cannot change game logic:
//   - blit/fill onto the 640x480 display surface are skipped (nothing reads the
//     screen back; level maps and images never touch it);
//   - no frame hashing;
//   - decoded images are shared across runs (the cache hands out copies).
// Found inputs are always re-checked in a normal run and then in the oracle.
import type { ReplayEvent } from '../../src/engine/events.ts';
import { StopRun } from '../../src/engine/scheduler.ts';
import { Surface } from '../../src/engine/surface.ts';
import type { Game } from '../../src/game/game.ts';
import type { Runtime } from '../../src/game/runtime.ts';
import { runHeadless, type RunResult } from '../../tests/golden/runner.ts';

let skipScreen = false;
const isScreen = (s: Surface): boolean => s.w === 640 && s.h === 480 && s.kind === 'opaque';
const realBlit = Surface.prototype.blit;
const realFill = Surface.prototype.fill;
Surface.prototype.blit = function (this: Surface, src, pos) {
  if (skipScreen && isScreen(this)) return;
  realBlit.call(this, src, pos);
};
Surface.prototype.fill = function (this: Surface, rgb) {
  if (skipScreen && isScreen(this)) return;
  realFill.call(this, rgb);
};

const sharedImages = new Map<string, Surface>();

/** Observer called at the start of every Game.main_loop iteration (before clock.tick). */
export type TickObserver = (g: Game, iter: number, rt: Runtime) => void;

export interface SimOptions {
  events: readonly ReplayEvent[];
  seed?: number | bigint;
  startLevel?: number | null;
  maxVtime: number;
  /** Flip limit, like a scenario's `frames`. */
  frames?: number | null;
  onTick?: TickObserver;
  /** Draw normally (default false: screen drawing is skipped). */
  draw?: boolean;
  /** Called with the new Runtime before the game starts (instrumentation). */
  hook?: (rt: Runtime) => void;
}

export interface SimResult extends RunResult {
  game: Game | null;
  rt: Runtime;
}

export function simulate(o: SimOptions): SimResult {
  let game: Game | null = null;
  let rtRef: Runtime | null = null;
  skipScreen = !o.draw;
  try {
    const r = runHeadless({
      replay: o.events,
      seed: o.seed ?? 0,
      startLevel: o.startLevel ?? null,
      noHash: true,
      maxVtime: o.maxVtime,
      frames: o.frames ?? null,
      onRuntime: (rt) => {
        rtRef = rt;
        for (const [k, v] of sharedImages) rt.imageCache.set(k, v);
        o.hook?.(rt);
        const proto = rt.game.Game.prototype;
        const realMainLoop = proto.main_loop;
        proto.main_loop = function* (this: Game) {
          game = this;
          const g = this;
          const realTick = g.clock.tick.bind(g.clock);
          let iter = 0;
          g.clock.tick = function* (fps: number) {
            o.onTick?.(g, iter++, rt);
            return yield* realTick(fps);
          } as typeof g.clock.tick;
          return yield* realMainLoop.call(this);
        };
      },
    });
    const rt = rtRef as unknown as Runtime;
    for (const [k, v] of rt.imageCache) if (!sharedImages.has(k)) sharedImages.set(k, v);
    return { ...r, game, rt };
  } finally {
    skipScreen = false;
  }
}

export { StopRun };
