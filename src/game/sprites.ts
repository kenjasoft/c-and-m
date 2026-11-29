// sprites.py
import { K_LEFT, K_RIGHT, K_SPACE, K_UP, K_x, K_z } from '../engine/events.ts';
import type { Sound } from '../engine/mixer.ts';
import { pyDiv, pyMod } from '../engine/pymath.ts';
import { Sprite, type GroupArg, type OrderedUpdates } from '../engine/sprite.ts';
import type { Surface } from '../engine/surface.ts';
import type { Runtime } from './runtime.ts';

export type Pos = readonly [number, number];
/** speed_to_side() returns an int, or the tuple (0, 0) when dx == dy == 0. */
export type Side = number | readonly [number, number];

/** `self.groups` before the instance exists: the class attribute of the constructed class. */
const groupsOf = (cls: object): readonly OrderedUpdates[] => (cls as { groups: readonly OrderedUpdates[] }).groups;

export function sprites_module(rt: Runtime) {
  const pygame = rt.pg;
  const random = rt.random;
  const { load_sound } = rt.content;

  const TOP_SIDE = 0; // sprites.py:6
  const BOTTOM_SIDE = 2;
  const LEFT_SIDE = 3;
  const RIGHT_SIDE = 1;
  // sprites.py:10. Module global: only Player.update changes it. It survives deaths,
  // levels and new games, and resets only on relaunch (a new Runtime).
  let frame = 0;

  // sprites.py:12
  function speed_to_side(dx: number, dy: number): Side {
    if (Math.abs(dx) > Math.abs(dy)) {
      dy = 0;
    } else {
      dx = 0;
    }
    if (dy < 0) {
      return 0;
    } else if (dx > 0) {
      return 1;
    } else if (dy > 0) {
      return 2;
    } else if (dx < 0) {
      return 3;
    } else {
      return [0, 0];
    }
  }

  // sprites.py:28
  class Collidable extends Sprite {
    /** Class attribute `X.groups`, assigned by Game.__init__ (game.py:84-88). */
    declare static groups: readonly OrderedUpdates[];
    declare collision_groups: OrderedUpdates[];
    declare xoffset: number;
    declare yoffset: number;

    /** `self.groups` reads the class attribute (it shadows Sprite.groups()). */
    get groups(): readonly OrderedUpdates[] {
      return (this.constructor as typeof Collidable).groups;
    }

    // sprites.py:30
    constructor(...groups: GroupArg[]) {
      super(groups); // pygame.sprite.Sprite.__init__(self, groups)
      this.collision_groups = [];
      this.xoffset = 0;
      this.yoffset = 0;
    }

    // sprites.py:36
    collide(group: OrderedUpdates): void {
      if (!this.collision_groups.includes(group)) {
        this.collision_groups.push(group);
      }
    }

    // sprites.py:40
    move(dx: number, dy: number, collide = true): [number, number] {
      if (collide) {
        if (dx !== 0) {
          [dx] = this.__move(dx, 0); // dx, dummy = self.__move(dx,0)
        }
        if (dy !== 0) {
          [, dy] = this.__move(0, dy); // dummy, dy = self.__move(0,dy)
        }
      } else {
        this.rect.move_ip(dx, dy);
      }
      return [dx, dy];
    }

    // sprites.py:50
    clamp_off(sprite: Collidable, side: Side): void {
      if (side === TOP_SIDE) {
        this.rect.top = sprite.rect.bottom;
      }
      if (side === RIGHT_SIDE) {
        this.rect.right = sprite.rect.left;
      }
      if (side === BOTTOM_SIDE) {
        this.rect.bottom = sprite.rect.top;
      }
      if (side === LEFT_SIDE) {
        this.rect.left = sprite.rect.right;
      }
    }

    // sprites.py:60. `oldr` aliases self.rect, so the result is always (0, 0).
    private __move(dx: number, dy: number): [number, number] {
      const oldr = this.rect;
      this.rect.move_ip(dx, dy);
      const side = speed_to_side(dx, dy);

      for (const group of this.collision_groups) {
        for (const spr of group as Iterable<Collidable>) {
          if (spr.rect.colliderect(this.rect)) {
            this.on_collision(side, spr, group);
          }
        }
      }

      return [this.rect.left - oldr.left, this.rect.top - oldr.top];
    }

    // sprites.py:72
    on_collision(side: Side, sprite: Collidable, _group: OrderedUpdates): void {
      this.clamp_off(sprite, side);
    }

    // sprites.py:75 (never called by the game)
    draw(surf: Surface): void {
      surf.blit(this.image, [this.rect.at(0) + this.xoffset, this.rect.at(1) + this.yoffset]);
    }
  }

  // sprites.py:78
  class Player extends Collidable {
    // Class attributes assigned by Game.__init__ (game.py:65-67).
    declare static right_images: Surface[];
    declare static right_jump: Surface;
    declare static walk_right_images: Surface[];
    /** Never assigned in the original: reaching it raises (AttributeError there, TypeError here). */
    declare static hurt_images: Surface[];

    declare springsound: Sound;
    declare jumpsound: Sound;
    declare left_jump: Surface;
    declare left_images: Surface[];
    declare walk_left_images: Surface[];
    declare jump_speed: number;
    declare jump_accel: number;
    declare speed: number;
    declare jumping: boolean;
    declare facing: number;
    declare still_timer: number;
    declare hp: number;
    declare hit_timer: number;
    declare dx: number;
    declare floating: boolean;
    declare springing: boolean;
    declare ongrass: boolean;

    // sprites.py:80
    constructor(pos: Pos) {
      super(groupsOf(new.target)); // Collidable.__init__(self, self.groups)
      this.springsound = load_sound('spring.wav');
      this.jumpsound = load_sound('jump.wav');
      this.left_jump = pygame.transform.flip(Player.right_jump, 1, 0);
      this.left_images = [];
      for (const i of Player.right_images) {
        this.left_images.push(pygame.transform.flip(i, 1, 0));
      }
      this.walk_left_images = [];
      for (const i of Player.walk_right_images) {
        this.walk_left_images.push(pygame.transform.flip(i, 1, 0));
      }
      this.image = Player.right_images[0];
      this.rect = this.image.get_rect({ topleft: pos });
      this.jump_speed = 0;
      this.jump_accel = 0.3;
      this.speed = 3;
      this.jumping = false;
      this.facing = 1;
      this.still_timer = 0;
      this.hp = 3;
      this.hit_timer = 0;
      this.dx = 0;
      this.floating = false;
      this.springing = false;
      this.ongrass = false;
    }

    // sprites.py:106
    override on_collision(side: Side, sprite: Collidable, _group: OrderedUpdates): void {
      this.clamp_off(sprite, side);
      if (side === TOP_SIDE) {
        this.jump_speed = 0;
      }
      if (side === BOTTOM_SIDE) {
        this.jump_speed = 0;
        this.jumping = false;
        this.floating = false;
        this.springing = false;
        if (sprite instanceof Spring) {
          this.springsound.play();
          this.jump_speed = -15;
          sprite.spring_time = 10;
          this.jumping = true;
          this.springing = true;
        }
        if (sprite instanceof Platform) {
          if (sprite.type !== 'yellow') {
            sprite.colliding = true;
          }
          if (sprite.type === 'green') {
            this.ongrass = true;
          } else this.ongrass = false;
        }
      }
      if (side === RIGHT_SIDE || side === LEFT_SIDE) {
        if (!this.jumping) {
          if (sprite instanceof Platform) {
            if (sprite.type === 'green') {
              if (this.ongrass === true) {
                if (this.rect.bottom - sprite.rect.top === 10) {
                  this.rect.bottom -= 10;
                  if (side === RIGHT_SIDE) {
                    this.rect.x += 15;
                  } else this.rect.x -= 15;
                }
              }
            }
          }
        }
      }
    }

    // sprites.py:138
    jump(): void {
      if (this.hit_timer <= 0) {
        if (!this.jumping && this.still_timer <= 0 && !this.floating) {
          this.jumpsound.play();
          this.jump_speed = -9;
          this.jumping = true;
          this.floating = false;
          this.move(0, -2);
        }
      }
    }

    // sprites.py:147
    disableMove(): void {
      this.speed = 0;
    }

    // sprites.py:150
    enableMove(): void {
      this.speed = 3;
    }

    // sprites.py:153
    override update(): void {
      frame += 1;
      this.still_timer -= 1;
      this.hit_timer -= 1;
      this.dx = 0;

      const key = pygame.key.get_pressed();
      if ((key[K_z] || key[K_x] || key[K_SPACE] || key[K_UP]) && !this.springing) {
        this.jump_accel = 0.3;
      } else {
        this.jump_accel = 0.6;
      }

      if (this.jump_speed < 8) {
        this.jump_speed += this.jump_accel;
      }
      if (this.jump_speed > 3) {
        this.jumping = true;
      }

      if (this.still_timer <= 0) {
        if (key[K_LEFT] && this.rect.left >= 2 && this.hit_timer <= 0) {
          this.dx = -1;
          this.facing = this.dx;
        }
        if (key[K_RIGHT] && this.hit_timer <= 0) {
          this.dx = 1;
          this.facing = this.dx;
        }
      }

      if (this.facing > 0 && this.dx === 0) {
        this.image = this.left_images[pyMod(pyDiv(frame, 12), 2)];
      }
      if (this.facing < 0 && this.dx === 0) {
        this.image = Player.right_images[pyMod(pyDiv(frame, 12), 2)];
      }
      if (this.dx > 0) {
        this.image = this.walk_left_images[pyMod(pyDiv(frame, 6), 2)];
      }
      if (this.dx < 0) {
        this.image = Player.walk_right_images[pyMod(pyDiv(frame, 6), 2)];
      }
      if (this.facing > 0 && this.jumping) {
        this.image = this.left_jump;
      }
      if (this.facing < 0 && this.jumping) {
        this.image = Player.right_jump;
      }
      if (this.hit_timer > 0) {
        this.image = Player.hurt_images[pyMod(pyDiv(frame, 2), 2)];
      }

      if (this.hit_timer <= 0) this.move(this.speed * this.dx, this.jump_speed);
      else this.move(this.dx, this.jump_speed);
    }
  }

  // sprites.py:197 (+2 in the exe line table)
  class Platform extends Collidable {
    // Class attributes assigned by Game.__init__ (game.py:68-72).
    declare static greyimages: Surface[];
    declare static orangeimages: Surface[];
    declare static greenimages: Surface[];
    declare static yellowimages: Surface[];
    declare static clearimage: Surface;

    declare squishsound: Sound;
    declare type: string;
    declare pos: Pos;
    declare colliding: boolean;
    declare drop: boolean;
    declare speed: number;
    declare factor: number;
    declare greenonce: boolean;

    // sprites.py:199
    constructor(pos: Pos, type: string) {
      super(groupsOf(new.target)); // Collidable.__init__(self, self.groups)
      this.squishsound = load_sound('squish.wav');
      this.type = type;
      this.pos = pos;
      this.colliding = false;
      this.drop = false;
      this.speed = 0;
      this.factor = 1;
      this.greenonce = false;
      if (this.type === 'grey') {
        this.image = Platform.greyimages[random.randint(0, 3)];
        this.rect = this.image.get_rect({ topleft: this.pos });
      }
      if (this.type === 'yellow') {
        this.image = Platform.yellowimages[random.randint(0, 3)];
        this.rect = this.image.get_rect({ topleft: this.pos });
      }
      if (this.type === 'orange') {
        this.image = Platform.orangeimages[random.randint(0, 3)];
        this.rect = this.image.get_rect({ topleft: this.pos });
      }
      if (this.type === 'green') {
        this.image = Platform.greenimages[random.randint(0, 3)];
        this.rect = this.image.get_rect({ topleft: this.pos });
      }
      if (this.type === 'clear') {
        this.image = Platform.clearimage;
        this.rect = this.image.get_rect({ topleft: this.pos });
      }
    }

    // sprites.py:225
    override update(): void {
      this.rect = this.image.get_rect({ topleft: this.pos });
      if (this.colliding === true) {
        if (this.type === 'yellow') {
          this.drop = true;
        }
        if (this.type === 'green') {
          if (this.greenonce === false) {
            this.squishsound.play();
            this.greenonce = true;
          }
          this.move(0, 10);
        }
        this.factor = 2;
      } else this.factor = 3;
      if (this.drop === true) {
        this.speed += this.factor;
        this.move(0, this.speed);
      }
    }
  }

  // sprites.py:241
  class AirPlatform extends Collidable {
    /** Class attribute assigned by Game.__init__ (game.py:76). */
    declare static images: Surface[];
    declare is_inside: boolean;

    // sprites.py:243
    constructor(pos: Pos) {
      super(groupsOf(new.target)); // Collidable.__init__(self, self.groups)
      this.image = AirPlatform.images[random.randint(0, 3)];
      this.rect = this.image.get_rect({ topleft: pos });
      this.is_inside = false;
    }

    // sprites.py:249
    override update(): void {
      if (this.is_inside === true) {
        this.image = AirPlatform.images[random.randint(0, 3)];
      }
    }
  }

  // sprites.py:253
  class Spring extends Collidable {
    /** Class attribute assigned by Game.__init__ (game.py:75). */
    declare static images1: Surface[];
    declare pos: Pos;
    declare spring_time: number;

    // sprites.py:255
    constructor(pos: Pos) {
      super(groupsOf(new.target)); // Collidable.__init__(self, self.groups)
      this.pos = pos;
      this.spring_time = 0;
      this.image = Spring.images1[random.randint(0, 3)];
      this.rect = this.image.get_rect({ topleft: this.pos });
    }

    // sprites.py:262
    override update(): void {
      this.rect = this.image.get_rect({ topleft: this.pos });
      if (this.spring_time > 0) {
        this.image = Spring.images1[random.randint(0, 3)];
        if (pyMod(this.spring_time, 2) === 0) {
          this.move(10, 0);
        } else {
          this.move(-10, 0);
        }
      }
      this.spring_time -= 1;
    }
  }

  // sprites.py:272
  class Finish extends Collidable {
    /** Class attribute assigned by Game.__init__ (game.py:74). */
    declare static images: Surface[];

    // sprites.py:274
    constructor(pos: Pos) {
      super(groupsOf(new.target)); // Collidable.__init__(self, self.groups)
      this.image = Finish.images[0];
      this.rect = this.image.get_rect({ topleft: pos });
    }

    // sprites.py:279
    override update(): void {
      this.image = Finish.images[pyMod(pyDiv(frame, 12), 2)];
    }
  }

  return {
    TOP_SIDE,
    BOTTOM_SIDE,
    LEFT_SIDE,
    RIGHT_SIDE,
    /** The module global `sprites.frame`. */
    get frame(): number {
      return frame;
    },
    speed_to_side,
    Collidable,
    Player,
    Platform,
    AirPlatform,
    Spring,
    Finish,
  };
}

export type SpritesModule = ReturnType<typeof sprites_module>;
export type Collidable = InstanceType<SpritesModule['Collidable']>;
export type Player = InstanceType<SpritesModule['Player']>;
export type Platform = InstanceType<SpritesModule['Platform']>;
export type AirPlatform = InstanceType<SpritesModule['AirPlatform']>;
export type Spring = InstanceType<SpritesModule['Spring']>;
export type Finish = InstanceType<SpritesModule['Finish']>;
