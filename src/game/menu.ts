// menu.py
import { KEYDOWN, K_DOWN, K_RETURN, K_UP, type PgEvent } from '../engine/events.ts';
import type { Font } from '../engine/font.ts';
import type { Sound } from '../engine/mixer.ts';
import { pyDiv } from '../engine/pymath.ts';
import type { Surface } from '../engine/surface.ts';
import type { Blocking } from '../engine/time.ts';
import type { Runtime } from './runtime.ts';

type Color = readonly number[];
/** A menu entry `[text, callable]`. A callable that blocks returns a generator; sys.exit throws. */
export type MenuOption = readonly [string, () => Blocking<unknown> | void];

export function menu_module(rt: Runtime) {
  const pygame = rt.pg;
  const { filepath, load_sound } = rt.content;

  // menu.py:4
  class Menu {
    options: readonly MenuOption[];
    x: number;
    y: number;
    selectsound: Sound;
    startsound: Sound;
    font: Font;
    option: number;
    width: number;
    color: Color;
    hcolor: Color;
    height: number;

    // menu.py:6
    constructor(...options: MenuOption[]) {
      this.options = options;
      this.x = 0;
      this.y = 0;
      this.selectsound = load_sound('select.wav');
      this.startsound = load_sound('start.wav');
      this.font = pygame.font.Font(filepath('font.ttf'), 16);
      this.option = 0;
      this.width = 1;
      this.color = [0, 0, 0];
      this.hcolor = [255, 0, 0];
      this.height = this.options.length * this.font.get_height();
      for (const o of this.options) {
        const text = o[0];
        const ren = this.font.render(text, 1, [0, 0, 0]);
        if (ren.get_width() > this.width) {
          this.width = ren.get_width();
        }
      }
    }

    // menu.py:24
    draw(surface: Surface): void {
      let i = 0;
      for (const o of this.options) {
        let clr: Color;
        if (i === this.option) {
          clr = this.hcolor;
        } else {
          clr = this.color;
        }
        const text = o[0];
        const ren = this.font.render(text, 1, clr);
        if (ren.get_width() > this.width) {
          this.width = ren.get_width();
        }
        surface.blit(ren, [(this.x + pyDiv(this.width, 2)) - pyDiv(ren.get_width(), 2), this.y + i * (this.font.get_height() + 4)]);
        i += 1;
      }
    }

    // menu.py:38. A callback runs inside this loop (the whole Game runs here);
    // the remaining events of the list are processed after it returns.
    *update(events: readonly PgEvent[]): Blocking {
      for (const e of events) {
        if (e.type === KEYDOWN) {
          // The selection wraps at once, so a RETURN in the same event batch
          // always gets a valid option (the original wrapped after the loop).
          if (e.key === K_DOWN) {
            this.selectsound.play();
            this.option += 1;
            if (this.option > this.options.length - 1) {
              this.option = 0;
            }
          }
          if (e.key === K_UP) {
            this.selectsound.play();
            this.option -= 1;
            if (this.option < 0) {
              this.option = this.options.length - 1;
            }
          }
          if (e.key === K_RETURN) {
            this.startsound.play();
            const r = this.options[this.option][1]();
            if (r) yield* r;
          }
        }
      }
    }

    // menu.py:55
    set_pos(x: number, y: number): void {
      this.x = x;
      this.y = y;
    }

    // menu.py:59
    set_font(font: Font): void {
      this.font = font;
    }

    // menu.py:62
    set_highlight_color(color: Color): void {
      this.hcolor = color;
    }

    // menu.py:65
    set_normal_color(color: Color): void {
      this.color = color;
    }

    // menu.py:68
    center_at(x: number, y: number): void {
      this.x = x - pyDiv(this.width, 2);
      this.y = y - pyDiv(this.height, 2);
    }
  }

  return { Menu };
}

export type Menu = InstanceType<ReturnType<typeof menu_module>['Menu']>;
