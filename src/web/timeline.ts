// Maps real time (performance.now, ms) to the game's virtual clock.
//   - The game ticks at 60 Hz, on a fixed grid of virtual time (k × TICK_MS).
//   - Each animation frame advances virtual time by the real time elapsed.
//     When that time is close to a whole number of half ticks (a 60 Hz or
//     120 Hz display), the step snaps to it, and virtual time stays a quarter
//     tick away from the tick grid. Then small timing noise in the browser can
//     never move a tick into the wrong frame: a 60 Hz display shows exactly one
//     tick per frame, a 120 Hz display one tick every second frame.
//   - At most 4 ticks run per animation frame; the rest of a long gap is
//     dropped, so a stall never causes a catch-up spiral.
//   - While the tab is hidden, virtual time does not run (resync()).
// No DOM access, so it can run in Node.

/** The game tick period (Clock.tick(60)). */
export const TICK_MS = 1000 / 60;
export const MAX_STEP_MS = TICK_MS * 4;
const HALF = TICK_MS / 2;
/** A frame time within this distance of a whole number of half ticks snaps to it. */
const SNAP_MS = 1;

export class Timeline {
  /** Virtual time (ms) reached by the last advance(). */
  vt = 0;
  /** The real time that corresponds to `vt`. */
  private lastReal = 0;

  /** Start at virtual time 0 at real time `now`. */
  reset(now: number): void {
    this.vt = 0;
    this.lastReal = now;
  }

  /** Re-anchor the real clock without moving virtual time (tab shown again). */
  resync(now: number): void {
    this.lastReal = now;
  }

  /** An animation frame at real time `now`: returns the virtual time to run to. */
  advance(now: number): number {
    let dt = now - this.lastReal;
    this.lastReal = now;
    if (dt < 0) dt = 0;
    if (dt > MAX_STEP_MS) dt = MAX_STEP_MS;
    const n = Math.round(dt / HALF);
    if (n >= 1 && Math.abs(dt - n * HALF) <= SNAP_MS) {
      const v = this.vt + n * HALF;
      const phase = v - Math.floor(v / HALF) * HALF; // in [0, HALF)
      this.vt = v + HALF / 2 - phase;
    } else {
      this.vt += dt;
    }
    return this.vt;
  }
}
