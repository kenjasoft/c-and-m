import { describe, expect, it } from 'vitest';
import { pyDiv, pyMod, pyInt } from '../../src/engine/pymath.ts';
import { fixture } from '../helpers/fixtures.ts';

describe('pymath vs Python 2.7.6', () => {
  const { cases } = fixture<{ cases: [number, number, number, number][] }>('pymath.json');
  it(`matches ${cases.length} int / and % cases`, () => {
    for (const [a, b, q, r] of cases) {
      expect([a, b, pyDiv(a, b), pyMod(a, b)]).toEqual([a, b, q, r]);
    }
  });
  it('pyInt truncates toward zero without -0', () => {
    expect(Object.is(pyInt(-0.3), 0)).toBe(true);
    expect(pyInt(-7.9999)).toBe(-7);
    expect(pyInt(7.9999)).toBe(7);
  });
});
