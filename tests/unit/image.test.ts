import { describe, expect, it } from 'vitest';
import { loadConvertAlpha } from '../../src/engine/image.ts';
import { flip, scale2x, toRGBA } from '../../src/engine/surface.ts';
import { contentBytes, fixture, sha1 } from '../helpers/fixtures.ts';

type Img = { name: string; w: number; h: number; sha1: string; sha1_scaled: string;
  sha1_scaled_flip01: string; sha1_scaled_flip10: string; sha1_scaled_flip11: string };
type Level = { lvl: number; w: number; h: number; tiles: [number, number, string][] };

describe('PNG load + convert_alpha + scale + flip vs SDL_image 1.2.6 / pygame 1.9.1', () => {
  const { images } = fixture<{ images: Img[] }>('images.json');
  for (const im of images) {
    it(im.name, () => {
      const s = loadConvertAlpha(contentBytes(im.name));
      expect([s.w, s.h]).toEqual([im.w, im.h]);
      expect(sha1(toRGBA(s))).toBe(im.sha1);
      const sc = scale2x(s);
      expect(sha1(toRGBA(sc))).toBe(im.sha1_scaled);
      expect(sha1(toRGBA(flip(sc, 0, 1)))).toBe(im.sha1_scaled_flip01);
      expect(sha1(toRGBA(flip(sc, 1, 0)))).toBe(im.sha1_scaled_flip10);
      expect(sha1(toRGBA(flip(sc, 1, 1)))).toBe(im.sha1_scaled_flip11);
    });
  }
});

describe('level tile maps (level.py:11-40 get_at == 3-tuple)', () => {
  const KINDS: [number[], string][] = [[[0, 0, 0], 'grey'], [[0, 200, 0], 'green'], [[255, 200, 0], 'orange'],
    [[255, 255, 0], 'yellow'], [[255, 0, 0], 'air'], [[0, 255, 255], 'clear'], [[0, 255, 0], 'finish'],
    [[178, 0, 255], 'spring'], [[255, 159, 143], 'air+yellow'], [[165, 255, 127], 'air+green'], [[255, 0, 220], 'air+spring']];
  const { levels } = fixture<{ levels: Level[] }>('levels.json');
  for (const lv of levels) {
    it(`lvl${lv.lvl}`, () => {
      const s = loadConvertAlpha(contentBytes(`lvl${lv.lvl}.png`));
      const tiles: [number, number, string][] = [];
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const c = s.get_at(x, y);
        for (const [rgb, kind] of KINDS) {
          if (c[0] === rgb[0] && c[1] === rgb[1] && c[2] === rgb[2] && c[3] === 255) tiles.push([x, y, kind]);
        }
      }
      expect(tiles).toEqual(lv.tiles);
    });
  }
});
