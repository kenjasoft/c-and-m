import { describe, expect, it } from 'vitest';
import { PyRandom } from '../../src/engine/random.ts';
import { fixture } from '../helpers/fixtures.ts';

type Seed = { seed: string; randint03: string; random: string[] };
describe('PyRandom vs Python 2.7.6 random', () => {
  const { seeds } = fixture<{ seeds: Seed[] }>('rng.json');
  for (const s of seeds) {
    it(`seed ${s.seed}`, () => {
      const r = new PyRandom(BigInt(s.seed));
      let ri = '';
      for (let i = 0; i < s.randint03.length; i++) ri += r.randint(0, 3);
      expect(ri).toBe(s.randint03);
      r.seed(BigInt(s.seed));
      expect(Array.from({ length: s.random.length }, () => r.random())).toEqual(s.random.map(Number));
    });
  }
});
