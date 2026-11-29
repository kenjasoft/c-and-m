// titlescreen.py
import { KEYDOWN, KEYUP, K_ESCAPE, QUIT } from '../engine/events.ts';
import type { Font } from '../engine/font.ts';
import type { Surface } from '../engine/surface.ts';
import type { Blocking, Clock } from '../engine/time.ts';
import type { Menu as MenuT } from './menu.ts';
import { sys } from './py.ts';
import type { Runtime } from './runtime.ts';

export function titlescreen_module(rt: Runtime) {
  const pygame = rt.pg;
  const { Game, cutscene, load_image } = rt.game;
  const { Menu } = rt.menu;
  const { filepath } = rt.content;

  // titlescreen.py:9
  function* RunGame(screen: Surface): Blocking {
    yield* new Game().__init__(screen);
  }

  // titlescreen.py:12
  function* Help(screen: Surface): Blocking {
    yield* cutscene(screen, ['',
      '',
      '',
      '',
      '',
      '',
      '',
      'help',
      '',
      '',
      '',
      '',
      '                         move: arrow',
      '                                keys',
      '                         jump: z    ',
      '                         pause: enter ',
      '                         quit: esc  '], 'help.png');
  }

  // titlescreen.py:31
  function* Credits(screen: Surface): Blocking {
    yield* cutscene(screen, ['',
      '',
      '',
      '',
      '',
      '',
      '',
      'credits',
      '',
      '',
      '',
      '',
      'for mawia                        ',
      '',
      'by quisseh                       ',
      '',
      '<3                               '], 'credits.png');
  }

  // titlescreen.py:50
  class TitleScreen {
    declare frame: number;
    declare screen: Surface;
    declare menu: MenuT;
    declare bg: Surface;
    declare font: Font;
    declare titleFont: Font;
    declare fontZ1: Surface;
    declare fontZ2: Surface;
    declare fontZ3: Surface;
    declare copyright: Surface;
    declare version: Surface;
    declare heartZ4: Surface;
    declare zcount: number;
    declare sound1: boolean;
    declare sound2: boolean;
    declare sound3: boolean;
    declare sound4: boolean;
    declare keyblock: boolean;
    declare clock: Clock;

    // titlescreen.py:52. `TitleScreen(screen)` is `yield* new TitleScreen().__init__(screen)`.
    *__init__(screen: Surface): Blocking {
      this.frame = 0;
      this.screen = screen;
      this.menu = new Menu(['start', () => RunGame(screen)], ['help', () => Help(screen)], ['credits', () => Credits(screen)], ['quit', sys.exit]);
      this.menu.set_highlight_color([25, 25, 128]);
      this.menu.set_normal_color([128, 128, 128]);
      this.menu.set_font(pygame.font.Font(filepath('font.ttf'), 16));
      this.bg = load_image('title.png');
      this.font = pygame.font.Font(filepath('font.ttf'), 16);
      this.titleFont = pygame.font.Font(filepath('font.ttf'), 32);
      // The next three use antialias 0 in the exe (FINDINGS.md "Exe vs src").
      this.fontZ1 = pygame.font.Font(filepath('font.ttf'), 24).render('quisseh', 0, [25, 25, 128]);
      this.fontZ2 = pygame.font.Font(filepath('font.ttf'), 72).render('&', 0, [25, 25, 128]);
      this.fontZ3 = pygame.font.Font(filepath('font.ttf'), 24).render('mawia', 0, [25, 25, 128]);
      this.copyright = pygame.font.Font(filepath('font.ttf'), 8).render('© 2014 quisseh', 1, [25, 25, 128]);
      this.version = pygame.font.Font(filepath('font.ttf'), 8).render('version 1.3', 1, [25, 25, 128]);
      this.heartZ4 = load_image('heart.png');
      this.zcount = 0;
      this.sound1 = false;
      this.sound2 = false;
      this.sound3 = false;
      this.sound4 = false;

      this.keyblock = false;

      this.clock = pygame.time.Clock();
      const events = pygame.event.get();
      yield* this.menu.update(events);
      this.menu.draw(this.screen);
      yield* this.main_loop();
    }

    // titlescreen.py:82
    *main_loop(): Blocking {
      for (;;) {
        this.frame -= 2;
        yield* this.clock.tick(60);

        const events = pygame.event.get();
        yield* this.menu.update(events); // a whole Game / cutscene may run in here
        for (const e of events) {
          if (e.type === QUIT) {
            pygame.quit();
            return;
          }
          if (e.type === KEYDOWN && e.key === K_ESCAPE) {
            pygame.quit();
            return;
          }
        }

        this.screen.blit(this.bg, [0, 0]);

        this.zcount += 1;
        if (this.zcount >= 60) {
          if (this.sound1 === false) {
            this.menu.selectsound.play();
            this.sound1 = true;
          }
          this.screen.blit(this.fontZ1, [70, 123]);
        }
        if (this.zcount >= 240) {
          if (this.sound4 === false) {
            this.menu.startsound.play();
            this.sound4 = true;
          }
          this.screen.blit(this.heartZ4, [242, 17]);
          this.screen.blit(this.copyright, [20, 460]);
          this.screen.blit(this.version, [533, 460]);
        }
        if (this.zcount >= 120) {
          if (this.sound2 === false) {
            this.menu.selectsound.play();
            this.sound2 = true;
          }
          this.screen.blit(this.fontZ2, [289, 50]);
        }
        if (this.zcount >= 180) {
          if (this.sound3 === false) {
            this.menu.selectsound.play();
            this.sound3 = true;
          }
          this.screen.blit(this.fontZ3, [427, 123]);
        }
        if (this.keyblock === false && this.zcount >= 240) {
          pygame.event.set_allowed([QUIT, KEYDOWN, KEYUP]); // pumps and drains (FINDINGS.md "Input")
          this.keyblock = true;
        }

        if (this.keyblock === true) {
          this.menu.center_at(320, 400);
          this.menu.draw(this.screen);
        }

        pygame.display.flip();
      }
    }
  }

  return { RunGame, Help, Credits, TitleScreen };
}
