// SDL 1.2 + pygame 1.9.1 event model.
//   - Browser key events wait in a raw list until a pump.
//   - At a pump, a key event updates the key state; it is dropped if it does not
//     change the state, except SDLK_UNKNOWN (0), which has no state and is never
//     dropped. It is queued only if its type is allowed and the queue holds
//     fewer than 127 events.
//   - get() = pump + take all; pump(); wait() = loop { pump; take one; else sleep 10 }.
//   - set_allowed(null): ignore all types, then pump + empty the queue.
//     set_allowed([a, b]): per type in order: enable, pump, empty.
import type { Blocking, VirtualClock } from './time.ts';

export const KEYDOWN = 2;
export const KEYUP = 3;
export const QUIT = 12;
const SYSWMEVENT = 13;
const NUMEVENTS = 32;
const SDLK_LAST = 323;
const MAXEVENTS = 128; // ring buffer; holds MAXEVENTS-1

// pygame.locals key constants (SDL 1.2 SDLKey values).
export const K_RETURN = 13;
export const K_ESCAPE = 27;
export const K_SPACE = 32;
export const K_p = 112;
export const K_x = 120;
export const K_z = 122;
export const K_UP = 273;
export const K_DOWN = 274;
export const K_RIGHT = 275;
export const K_LEFT = 276;

export interface PgEvent {
  readonly type: number;
  readonly key: number;
}

export interface RawEvent {
  readonly type: 'down' | 'up';
  readonly key: number;
}

export class EventSystem {
  private raw: RawEvent[] = [];
  private queue: PgEvent[] = [];
  private readonly allowed = new Uint8Array(NUMEVENTS).fill(1);
  readonly keystate = new Uint8Array(SDLK_LAST);

  constructor(private readonly vc: VirtualClock) {
    this.allowed[SYSWMEVENT] = 0;
  }

  /** Add browser input. The game sees it at its next pump. */
  postRaw(e: RawEvent): void {
    this.raw.push(e);
  }

  private enqueue(ev: PgEvent): void {
    if (this.allowed[ev.type] && this.queue.length < MAXEVENTS - 1) this.queue.push(ev);
  }

  /** SDL_PumpEvents. */
  pump(): void {
    const raw = this.raw;
    this.raw = [];
    for (const r of raw) {
      const down = r.type === 'down' ? 1 : 0;
      if (r.key !== 0) {
        if (this.keystate[r.key] === down) continue;
        this.keystate[r.key] = down;
      }
      this.enqueue({ type: down ? KEYDOWN : KEYUP, key: r.key });
    }
  }

  /** pygame.event.get(). */
  get(): PgEvent[] {
    this.pump();
    const out = this.queue;
    this.queue = [];
    return out;
  }

  /** pygame.event.wait() = SDL_WaitEvent. */
  *wait(): Blocking<PgEvent> {
    for (;;) {
      this.pump();
      const e = this.queue.shift();
      if (e) return e;
      yield { until: this.vc.now + 10 };
    }
  }

  private drain(): void {
    this.pump();
    this.queue = [];
  }

  /** pygame.event.set_allowed(None | type | [types]). */
  set_allowed(types: null | number | readonly number[]): void {
    if (types === null) {
      this.allowed.fill(0);
      this.drain();
    } else if (typeof types === 'number') {
      this.allowed[types] = 1;
      this.drain();
    } else {
      for (const t of types) {
        this.allowed[t] = 1;
        this.drain();
      }
    }
  }

  /** pygame.key.get_pressed(): a snapshot of the state as of the last pump. */
  get_pressed(): Uint8Array {
    return this.keystate.slice();
  }
}
