import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { describe, expect, it } from 'vitest';
import { fromRGBA, Surface, toRGB, toRGBA } from '../../src/engine/surface.ts';
import { fixture, sha1 } from '../helpers/fixtures.ts';
import { createHash } from 'node:crypto';
import { loadAtlas } from '../helpers/assets.ts';

// Oracle battery pattern (tools/oracle/dump_fixtures.py): src (x,x,255-x,a), dst (y,y,255-y).
function src(a: number): Surface {
  const px = new Uint32Array(65536);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) px[y * 256 + x] = ((a << 24) | (x << 16) | (x << 8) | (255 - x)) >>> 0;
  return new Surface(256, 256, 'alpha', px);
}
function dst(kind: 'opaque' | 'alpha', dA = 0): Surface {
  const px = new Uint32Array(65536);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) px[y * 256 + x] = (((kind === 'alpha' ? dA : 0) << 24) | (y << 16) | (y << 8) | (255 - y)) >>> 0;
  return new Surface(256, 256, kind, px);
}

describe('SDL per-pixel alpha blit onto XRGB (oracle: blend.json)', () => {
  it('oracle verified the formula for all alphas', () => {
    const b = fixture('blend.json');
    expect(b.formula_verified).toBe(true);
    expect(b.alphas_tested).toBe(256);
  });
  it('our blit equals d + ((s-d)*a >> 8), copy at 255, skip at 0, for all 256 alphas', () => {
    for (let a = 0; a < 256; a++) {
      const d = dst('opaque');
      d.blit(src(a), [0, 0]);
      const rgb = toRGB(d);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
        const f = (s: number, dd: number) => (a === 0 ? dd : a === 255 ? s : dd + (((s - dd) * a) >> 8));
        const o = (y * 256 + x) * 3;
        if (rgb[o] !== f(x, y) || rgb[o + 1] !== f(x, y) || rgb[o + 2] !== f(255 - x, 255 - y)) {
          throw new Error(`mismatch a=${a} x=${x} y=${y}`);
        }
      }
    }
  });
});

describe('pygame_AlphaBlit onto ARGB+SRCALPHA (oracle: alphablit.json)', () => {
  const ab = fixture('alphablit.json');
  const atlas = loadAtlas();
  const text = {
    solid: atlas.get(20, 'help', 0, [25, 25, 128], null),
    shaded: atlas.get(16, '                   PAUSED                   ', 1, [255, 255, 255], [25, 25, 128]),
    empty: atlas.get(16, '', 1, [255, 255, 255], null),
  };
  it('atlas text equals the battery text', () => {
    for (const [k, s] of Object.entries(text)) expect(sha1(toRGBA(s))).toBe(ab.text_rgba_sha1[k]);
  });
  for (const dA of ab.dAs as number[]) {
    it(`per-pixel source, all 256 sA, dA=${dA}`, () => {
      const chain = createHash('sha1');
      for (let sA = 0; sA < 256; sA++) {
        const d = dst('alpha', dA);
        d.blit(src(sA), [0, 0]);
        chain.update(sha1(toRGBA(d)));
      }
      expect(chain.digest('hex')).toBe(ab.per_pixel[String(dA)]);
    });
    it(`solid / shaded / empty text, dA=${dA}`, () => {
      for (const [k, s] of Object.entries(text)) {
        const d = dst('alpha', dA);
        d.blit(s, [3, 5]);
        expect(`${k}_${dA}:${sha1(toRGBA(d))}`).toBe(`${k}_${dA}:${ab.text[`${k}_${dA}`]}`);
      }
    });
  }
});

describe('text atlas', () => {
  it('every entry matches its oracle bake hash', () => {
    const json = JSON.parse(require('node:fs').readFileSync('public/content/text/atlas.json', 'utf8'));
    const atlas = loadAtlas();
    for (const e of json.entries) expect(sha1(toRGBA(atlas.get(e.size, e.text, e.aa, e.fg, e.bg)))).toBe(e.sha1);
    expect(json.entries.length).toBe(51);
  });
  it('fromRGBA/toRGBA round-trip', () => {
    const b = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 255]);
    expect([...toRGBA(fromRGBA(2, 1, b, 'alpha'))]).toEqual([...b]);
  });
});
