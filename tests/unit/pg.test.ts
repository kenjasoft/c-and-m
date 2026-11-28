import { describe, expect, it } from 'vitest';
import { PG } from '../../src/engine/pg.ts';
import { NullMixer } from '../../src/engine/mixer.ts';
import { NodeAssets } from '../helpers/assets.ts';

describe('PG facade', () => {
  it('image.load().convert_alpha() returns independent copies of the cached decode', () => {
    const pg = new PG(new NodeAssets(), new NullMixer());
    const a = pg.image.load('content/cutscene.png').convert_alpha();
    const b = pg.image.load('content/cutscene.png').convert_alpha();
    a.px[0] = 0x12345678;
    expect(b.px[0]).not.toBe(0x12345678);
  });
  it('fonts report the oracle heights and throw on unknown text', () => {
    const pg = new PG(new NodeAssets(), new NullMixer());
    const f = pg.font.Font('content/font.ttf', 16);
    expect(f.get_height()).toBe(17);
    expect(f.render('start', 1, [0, 0, 0]).get_size()).toEqual([80, 17]);
    expect(() => f.render('nope', 1, [0, 0, 0])).toThrow();
  });
  it('Sound volume 0.5 → 64/128 and every play is logged', () => {
    const pg = new PG(new NodeAssets(), new NullMixer());
    const s = pg.mixer.Sound('C:\\x\\content\\select.wav');
    s.set_volume(0.5);
    expect(s.get_volume()).toBe(0.5);
    pg.vc.now = 960;
    s.play();
    expect(pg.mix.log).toEqual([{ vtime: 960, name: 'select.wav' }]);
  });
});
