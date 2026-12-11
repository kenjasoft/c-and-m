// Virtual time. Blocking calls are generators that yield a Sleep request; the
// scheduler sets `clock.now = until` and resumes.

export interface Sleep {
  readonly until: number;
}

/** A blocking pygame call ported as a generator. */
export type Blocking<T = void> = Generator<Sleep, T, void>;

export class VirtualClock {
  /** Virtual milliseconds since launch (may be fractional). */
  now = 0;
}

/** pygame.time.wait(ms) = SDL_Delay(ms); no event pump. */
export function* wait(vc: VirtualClock, ms: number): Blocking<number> {
  const d = Math.trunc(ms);
  if (d > 0) yield { until: vc.now + d };
  return d;
}

/**
 * pygame.time.Clock. tick(fps) waits one period after the last tick, like
 * pygame, but every tick lands on a fixed grid of virtual time (k × 1000/fps).
 * The browser timeline keeps the display frames a quarter tick away from that
 * grid, so each 60 Hz display frame shows exactly one game tick.
 */
export class Clock {
  private last_tick: number;

  constructor(private readonly vc: VirtualClock) {
    this.last_tick = vc.now;
  }

  *tick(framerate = 0): Blocking<number> {
    const start = this.last_tick;
    if (framerate) {
      const period = 1000 / framerate;
      const due = Math.max(this.last_tick + period, this.vc.now);
      const wake = Math.ceil(due / period - 1e-6) * period;
      if (wake > this.vc.now) yield { until: wake };
    }
    this.last_tick = this.vc.now;
    return this.last_tick - start;
  }
}
