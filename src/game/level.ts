// level.py
import { colorEq, type Surface } from '../engine/surface.ts';
import type { Runtime } from './runtime.ts';

export function level_module(rt: Runtime) {
  const pygame = rt.pg;
  const { filepath } = rt.content;
  const { Platform, AirPlatform, Finish, Spring } = rt.sprites;

  // level.py:5
  class Level {
    level: Surface;
    x: number;
    y: number;

    // level.py:7. A missing lvlN.png raises pygame.error (caught by next_level's bare except).
    constructor(lvl = 1) {
      this.level = pygame.image.load(filepath(`lvl${lvl}.png`)).convert_alpha();
      this.x = 0;
      this.y = 0;
      const height = this.level.get_height();
      for (let y = 0; y < height; y++) {
        this.y = y;
        const width = this.level.get_width();
        for (let x = 0; x < width; x++) {
          this.x = x;
          const color = this.level.get_at(this.x, this.y);
          if (colorEq(color, [0, 0, 0])) {
            new Platform([this.x * 32, this.y * 32], 'grey');
          }
          if (colorEq(color, [0, 200, 0])) {
            new Platform([this.x * 32, this.y * 32], 'green');
          }
          if (colorEq(color, [255, 200, 0])) {
            new Platform([this.x * 32, this.y * 32], 'orange');
          }
          if (colorEq(color, [255, 255, 0])) {
            new Platform([this.x * 32, this.y * 32], 'yellow');
          }
          if (colorEq(color, [255, 0, 0])) {
            new AirPlatform([this.x * 32, this.y * 32]);
          }
          if (colorEq(color, [0, 255, 255])) {
            new Platform([this.x * 32, this.y * 32], 'clear');
          }
          if (colorEq(color, [0, 255, 0])) {
            new Finish([this.x * 32, this.y * 32]);
          }
          if (colorEq(color, [178, 0, 255])) {
            new Spring([this.x * 32, this.y * 32]);
          }
          if (colorEq(color, [255, 159, 143])) {
            new AirPlatform([this.x * 32, this.y * 32]);
            new Platform([this.x * 32, this.y * 32], 'yellow');
          }
          if (colorEq(color, [165, 255, 127])) {
            new AirPlatform([this.x * 32, this.y * 32]);
            new Platform([this.x * 32, this.y * 32], 'green');
          }
          if (colorEq(color, [255, 0, 220])) {
            new AirPlatform([this.x * 32, this.y * 32]);
            new Spring([this.x * 32, this.y * 32]);
          }
        }
      }
    }

    // level.py:42 (never called by the game)
    get_at(dx: number, dy: number): [number, number, number, number] | undefined {
      try {
        return this.level.get_at(this.x + dx, this.y + dy);
      } catch {
        return undefined;
      }
    }

    // level.py:48
    get_size(): [number, number] {
      return [this.level.get_size()[0] * 32, this.level.get_size()[1] * 32];
    }
  }

  return { Level };
}

export type Level = InstanceType<ReturnType<typeof level_module>['Level']>;
