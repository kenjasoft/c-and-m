// game.py
import {
  KEYDOWN, KEYUP, K_ESCAPE, K_RETURN, K_SPACE, K_UP, K_p, K_x, K_z, QUIT,
} from '../engine/events.ts';
import type { Sound } from '../engine/mixer.ts';
import { inRange, pyDiv, pyMod } from '../engine/pymath.ts';
import { Rect } from '../engine/rect.ts';
import { OrderedUpdates } from '../engine/sprite.ts';
import type { Font } from '../engine/font.ts';
import type { Surface } from '../engine/surface.ts';
import type { Blocking, Clock } from '../engine/time.ts';
import type { Level } from './level.ts';
import { sys } from './py.ts';
import type { Runtime } from './runtime.ts';
import type { AirPlatform as AirPlatformT, Collidable, Finish as FinishT, Platform as PlatformT, Player as PlayerT } from './sprites.ts';

export function game_module(rt: Runtime) {
  const pygame = rt.pg;
  const { filepath, cutscene } = rt.cutscene;
  const { load_image, load_sound } = rt.content;
  const { Player, Platform, Finish, Spring, AirPlatform } = rt.sprites;
  const { Level } = rt.level;

  // game.py:10
  function RelRect(actor: Collidable, camera: Camera): Rect {
    return new Rect(actor.rect.x, actor.rect.y - camera.rect.y, actor.rect.w, actor.rect.h);
  }

  // game.py:13
  class Camera {
    player: PlayerT;
    rect: Rect;
    world: Rect;
    pause: boolean;
    level: number;
    frame: number;

    // game.py:14
    constructor(player: PlayerT, height: number, lvl: number) {
      this.player = player;
      this.rect = pygame.display.get_surface().get_rect();
      this.world = new Rect(0, 0, 640, height);
      this.rect.center = this.player.rect.center;
      this.pause = false;
      this.level = lvl;
      this.frame = 0;
    }

    // game.py:22
    update(): void {
      if (this.pause === false) {
        if ([6, 14].includes(this.level)) {
          this.rect.centery -= 1;
        } else if ([9, 12].includes(this.level)) {
          this.rect.centery += 1;
        } else if ([16].includes(this.level)) {
          this.rect.centery += 6;
        } else if ([18].includes(this.level)) {
          this.rect.centery -= 2;
        } else if ([13].includes(this.level)) {
          if (pyMod(this.frame, 2) === 0) {
            this.rect.centery -= 1;
          }
        } else {
          if (this.player.rect.centery > this.rect.centery + 32) {
            this.rect.centery = this.player.rect.centery - 32;
          }

          if (this.player.rect.centery < this.rect.centery - 32) {
            this.rect.centery = this.player.rect.centery + 32;
          }
        }
        this.rect.clamp_ip(this.world);
        this.frame += 1;
      }
    }

    // game.py:43. Players draw first; every other sprite draws over them.
    draw_sprites(surf: Surface, players: OrderedUpdates, sprites: OrderedUpdates): void {
      for (const s of players as Iterable<Collidable>) {
        if (s.rect.colliderect(this.rect)) {
          surf.blit(s.image, RelRect(s, this));
        }
      }
      for (const s of sprites as Iterable<Collidable>) {
        if (s.groups.includes(players)) { // `players in s.groups` (the class attribute tuple)
          continue;
        } else if (s.rect.colliderect(this.rect)) {
          surf.blit(s.image, RelRect(s, this));
        }
      }
    }
  }

  // game.py:53
  class Game {
    declare screen: Surface;
    declare pause: boolean;
    declare sprites: OrderedUpdates;
    declare players: OrderedUpdates;
    declare platforms: OrderedUpdates;
    declare nomoveplatforms: OrderedUpdates;
    declare finish: OrderedUpdates;
    declare airplatforms: OrderedUpdates;
    declare springs: OrderedUpdates;
    declare sky1: Surface;
    declare sky2: Surface;
    declare sky3: Surface;
    declare nextlevelsound: Sound;
    declare diesound: Sound;
    declare pausesound: Sound;
    declare frame: number;
    declare lvl: number;
    declare player: PlayerT;
    declare clock: Clock;
    declare bg: Surface;
    declare level: Level;
    declare camera: Camera;
    declare frameone: boolean;
    declare fontXS: Font;
    declare fontS: Font;
    declare font: Font;
    declare fontL: Font;
    declare fontXL: Font;
    declare fontXXL: Font;
    declare pauseren: Surface;
    declare winren: Surface;
    declare running: number;
    declare moveTimer: number;

    // game.py:54. `Game(screen)` is `yield* new Game().__init__(screen)`.
    *__init__(screen: Surface): Blocking {
      this.screen = screen;
      this.pause = false;
      this.sprites = new OrderedUpdates();
      this.players = new OrderedUpdates();
      this.platforms = new OrderedUpdates();
      this.nomoveplatforms = new OrderedUpdates();
      this.finish = new OrderedUpdates();
      this.airplatforms = new OrderedUpdates();
      this.springs = new OrderedUpdates();

      Player.right_images = [load_image('mawia-run1.png'), load_image('mawia-stand.png')];
      Player.right_jump = load_image('mawia-jump.png');
      Player.walk_right_images = [load_image('mawia-run1.png'), load_image('mawia-run2.png')];
      Platform.greyimages = [load_image('grey.png'), pygame.transform.flip(load_image('grey.png'), 0, 1), pygame.transform.flip(load_image('grey.png'), 1, 0), pygame.transform.flip(load_image('grey.png'), 1, 1)];
      Platform.orangeimages = [load_image('orange.png'), pygame.transform.flip(load_image('orange.png'), 0, 1), pygame.transform.flip(load_image('orange.png'), 1, 0), pygame.transform.flip(load_image('orange.png'), 1, 1)];
      Platform.greenimages = [load_image('green.png'), pygame.transform.flip(load_image('green.png'), 0, 1), pygame.transform.flip(load_image('green.png'), 1, 0), pygame.transform.flip(load_image('green.png'), 1, 1)];
      Platform.yellowimages = [load_image('yellow.png'), pygame.transform.flip(load_image('yellow.png'), 0, 1), pygame.transform.flip(load_image('yellow.png'), 1, 0), pygame.transform.flip(load_image('yellow.png'), 1, 1)];
      Platform.clearimage = load_image('clear.png');
      const airPlatformImages = [load_image('red.png'), pygame.transform.flip(load_image('red.png'), 0, 1), pygame.transform.flip(load_image('red.png'), 1, 0), pygame.transform.flip(load_image('red.png'), 1, 1)];
      Finish.images = [load_image('quisseh1.png'), load_image('quisseh2.png')];
      Spring.images1 = [load_image('purple.png'), pygame.transform.flip(load_image('purple.png'), 0, 1), pygame.transform.flip(load_image('purple.png'), 1, 0), pygame.transform.flip(load_image('purple.png'), 1, 1)];
      AirPlatform.images = airPlatformImages;
      this.sky1 = load_image('sky1.png');
      this.sky2 = load_image('sky2.png');
      this.sky3 = load_image('sky3.png');
      this.nextlevelsound = load_sound('next.wav');
      this.diesound = load_sound('die.wav');
      this.pausesound = load_sound('pause.wav');

      Platform.groups = [this.sprites, this.platforms, this.nomoveplatforms];
      Finish.groups = [this.sprites, this.finish];
      Spring.groups = [this.sprites, this.springs];
      AirPlatform.groups = [this.sprites, this.airplatforms];
      Player.groups = [this.sprites, this.players];

      this.frame = 0;
      this.lvl = 1;
      this.player = new Player([0, 416]); // before the Level: the player is first in `sprites`
      this.clock = pygame.time.Clock();
      this.bg = this.sky1;
      try {
        this.level = new Level(this.lvl);
      } catch {
        yield* this.ending();
        return;
      }
      this.camera = new Camera(this.player, this.level.get_size()[1], this.lvl);
      this.frameone = true;

      this.fontXS = pygame.font.Font(filepath('font.ttf'), 10);
      this.fontS = pygame.font.Font(filepath('font.ttf'), 12);
      this.font = pygame.font.Font(filepath('font.ttf'), 16);
      this.fontL = pygame.font.Font(filepath('font.ttf'), 24);
      this.fontXL = pygame.font.Font(filepath('font.ttf'), 32);
      this.fontXXL = pygame.font.Font(filepath('font.ttf'), 78);
      this.pauseren = this.font.render('                   PAUSED                   ', 1, [255, 255, 255], [25, 25, 128]);
      this.winren = this.font.render('     quisseh is very happy to see mawia     ', 1, [255, 255, 255], [25, 25, 128]);
      this.running = 1;
      this.moveTimer = 15;
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'quisseh built mawia a house'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'because he loves her'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'he also wrote her a card'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'because he loves her'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'quisseh suffers from', 'gastrointestinal issues'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'his tummy hurts too much', 'to bring mawia her card'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'he is currently in the attic', 'of the house'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'mawia must climb to the attic', 'to receive her card'], 'cutscene.png');
      yield* this.main_loop();
    }

    // game.py:131. Throws (pygame.error) when lvlN.png does not exist, after the sprites are cleared.
    redo_level(): void {
      this.frame = 0;
      this.frameone = true;
      this.clear_sprites();
      if (this.lvl === 1) {
        this.player = new Player([0, 416]);
      }
      if (this.lvl === 2) {
        this.player = new Player([0, 288]);
      }
      if (this.lvl === 3) {
        this.player = new Player([0, 384]);
      }
      if (this.lvl === 4) {
        this.player = new Player([0, 768]);
      }
      if (this.lvl === 5) {
        this.player = new Player([0, 384]);
      }
      if (this.lvl === 6) {
        this.player = new Player([32, 1440]);
      }
      if (this.lvl === 7) {
        this.bg = this.sky2;
        this.player = new Player([0, 320]);
      }
      if (this.lvl === 8) {
        this.player = new Player([0, 352]);
      }
      if (this.lvl === 9) {
        this.player = new Player([0, 64]);
      }
      if (this.lvl === 10) {
        this.player = new Player([0, 768]);
      }
      if (this.lvl === 11) {
        this.player = new Player([0, 1472]);
      }
      if (this.lvl === 12) {
        this.player = new Player([0, 192]);
      }
      if (this.lvl === 13) {
        this.bg = this.sky3;
        this.player = new Player([0, 608]);
      }
      if (this.lvl === 14) {
        this.player = new Player([0, 1472]);
      }
      if (this.lvl === 15) {
        this.player = new Player([32, 2144]);
      }
      if (this.lvl === 16) {
        this.player = new Player([256, 0]);
      }
      if (this.lvl === 17) {
        this.player = new Player([0, 320]);
      }
      if (this.lvl === 18) {
        this.player = new Player([0, 2880]);
      }
      this.level = new Level(this.lvl);
      this.camera = new Camera(this.player, this.level.get_size()[1], this.lvl);
      if ([16, 18].includes(this.lvl)) this.player.disableMove();
    }

    // game.py:177. The bare except turns any failure into ending() and skips next.wav.
    *next_level(): Blocking {
      try {
        this.lvl += 1;
        this.redo_level();
        this.nextlevelsound.play();
      } catch {
        yield* this.ending();
      }
    }

    // game.py:185. Sets running = 0; the caller's loop iteration still runs to the end.
    *ending(): Blocking {
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'the sight of mawia and her', 'beautiful face alleviated', 'his gastrointestinal discomfort'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'quisseh finds the strength', 'to hand mawia her card'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', 'it reads..'], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', 'Thank you, Mawia!          ', '',
        'But your card is in another',
        'house!                     '], 'cutscene.png');
      yield* cutscene(this.screen, [
        '', '', '', '', '', '', ';)'], 'cutscene.png');
      this.running = 0;
    }

    // game.py:200. The banner goes over the previous frame's buffer.
    *paused(): Blocking {
      if (this.frame < -10) {
        this.pausesound.play();
        for (;;) {
          this.screen.blit(this.pauseren, [320 - pyDiv(this.pauseren.get_width(), 2), 240]);
          pygame.display.flip();
          const e = yield* pygame.event.wait();
          if (e.type === KEYDOWN && [K_RETURN, K_p].includes(e.key)) {
            this.pausesound.play();
            return;
          }
        }
      }
    }

    // game.py:211
    clear_sprites(): void {
      for (const s of this.sprites) {
        s.kill(); // pygame.sprite.Sprite.kill(s)
      }
    }

    // game.py:215
    *main_loop(): Blocking {
      // Debug hook mirroring tools/oracle/harness.py --start-level (not in the original).
      if (rt.startLevel !== null && !rt.startLevelHooked) {
        rt.startLevelHooked = true;
        this.lvl = rt.startLevel;
        this.redo_level();
      }
      while (this.running) {
        if (!this.running) {
          return;
        }

        yield* this.clock.tick(60);

        this.frame -= 2;

        this.camera.update();
        for (const s of this.sprites) {
          s.update();
        }

        // Registered after the first update: a new Player has no collision groups during it.
        this.player.collide(this.platforms);
        this.player.collide(this.springs);

        if (this.player.speed === 0) {
          this.moveTimer -= 1;
          if (this.moveTimer <= 0) {
            this.player.enableMove();
            this.moveTimer = 15;
          }
        }

        if (this.player.rect.top >= this.camera.rect.bottom || this.player.rect.top <= this.camera.rect.top - 240) {
          this.diesound.play();
          this.redo_level();
        }

        for (const l of this.airplatforms as Iterable<AirPlatformT>) {
          if (l.rect.colliderect(this.player.rect)) {
            l.is_inside = true;
          } else l.is_inside = false;
        }

        let nodrop = false;
        for (const p of this.platforms as Iterable<PlatformT>) {
          if (p.type !== 'yellow') {
            if (inRange(p.rect.top - this.player.rect.bottom, 0, 5) && (inRange(this.player.rect.bottomright[0] - 1, p.rect.topleft[0], p.rect.topright[0]) || inRange(this.player.rect.bottomleft[0] + 1, p.rect.topleft[0], p.rect.topright[0]))) {
              nodrop = true;
              break;
            }
          }
        }

        if (nodrop === false) {
          let diff = 5;
          for (const p of this.platforms as Iterable<PlatformT>) {
            if (p.type === 'yellow') {
              if (inRange(p.rect.top - this.player.rect.bottom, 0, 5) && (inRange(this.player.rect.bottomright[0] - 1, p.rect.topleft[0], p.rect.topright[0]) || inRange(this.player.rect.bottomleft[0] + 1, p.rect.topleft[0], p.rect.topright[0]))) {
                const tmpdiff = p.rect.top - this.player.rect.bottom;
                if (diff > tmpdiff) diff = tmpdiff;
                p.colliding = true;
              } else {
                p.colliding = false;
              }
            }
          }
          if (diff < 5) this.player.rect.bottom += diff;
        }

        for (const f of this.finish as Iterable<FinishT>) {
          if (this.player.rect.colliderect(f.rect)) {
            this.screen.blit(this.winren, [320 - pyDiv(this.winren.get_width(), 2), 240]);
            pygame.display.flip();
            pygame.event.set_allowed(null);
            yield* pygame.time.wait(3000);
            pygame.event.set_allowed([QUIT, KEYDOWN, KEYUP]);
            yield* this.ending();
          }
        }

        if (this.player.rect.right > this.camera.world.w) {
          if (!this.finish.nonzero()) {
            yield* this.next_level();
          } else {
            this.player.rect.right = this.camera.world.w;
          }
        }

        for (const e of pygame.event.get()) {
          if (e.type === QUIT) {
            sys.exit();
          }
          if (e.type === KEYDOWN) {
            if (e.key === K_ESCAPE) {
              this.running = 0;
            }
            if ([K_z, K_x, K_SPACE, K_UP].includes(e.key) && this.frame < -30) {
              this.player.jump();
            }
            if ([K_RETURN, K_p].includes(e.key)) {
              yield* this.paused();
            }
          }
        }
        pygame.event.pump();

        if (!this.running) {
          return;
        }

        // (-y/2)/2 % 480 with Python 2 floor division and modulo.
        this.screen.blit(this.bg, [0, pyMod(pyDiv(pyDiv(-this.camera.rect.y, 2), 2), 480)]);
        this.screen.blit(this.bg, [0, pyMod(pyDiv(pyDiv(-this.camera.rect.y, 2), 2), 480) + 480]);
        this.screen.blit(this.bg, [0, pyMod(pyDiv(pyDiv(-this.camera.rect.y, 2), 2), 480) - 480]);

        this.camera.draw_sprites(this.screen, this.players, this.sprites);

        if (!this.frameone) {
          pygame.display.flip();
        } else this.frameone = false;

        if (!this.running) {
          return;
        }
      }
    }
  }

  return { RelRect, Camera, Game, cutscene, filepath, load_image };
}

export type Game = InstanceType<ReturnType<typeof game_module>['Game']>;
