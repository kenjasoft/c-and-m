// The DOM-free parts of the browser runtime (PLAN.md Phase 5).
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { keyFromName } from '../../src/engine/events.ts';
import { sdlKey } from '../../src/web/input.ts';
import { Recorder } from '../../src/web/recorder.ts';
import { sha1Hex } from '../../src/web/sha1.ts';
import { MAX_STEP_MS, Timeline } from '../../src/web/timeline.ts';
import { parseScenario, runHeadless } from '../golden/runner.ts';

describe('Timeline', () => {
  it('advances by real time and caps a frame at 4 ticks', () => {
    const t = new Timeline();
    t.reset(1000);
    expect(t.advance(1016.7)).toBe(16);
    expect(t.advance(1033.4)).toBe(33);
    expect(t.advance(1033.4 + 500)).toBe(33 + MAX_STEP_MS); // a stall: the rest is dropped
    expect(t.dropped).toBeCloseTo(500 - MAX_STEP_MS, 6);
    expect(t.advance(1000)).toBe(33 + MAX_STEP_MS); // time never runs backwards
  });

  it('stamps input at the virtual time it happened, never past the next frame', () => {
    const t = new Timeline();
    t.reset(0);
    t.advance(16);
    expect(t.stamp(26)).toBe(26); // 10 ms after the last frame
    expect(t.stamp(20)).toBe(26); // stamps never go backwards
    expect(t.stamp(5000)).toBe(16 + MAX_STEP_MS); // capped like advance()
    expect(t.advance(5000)).toBe(16 + MAX_STEP_MS); // so the next frame reaches it
    expect(t.stamp(4000)).toBe(16 + MAX_STEP_MS); // an event older than the frame
    expect(t.stamp(Number.NaN)).toBe(16 + MAX_STEP_MS);
  });

  it('does not run while hidden (resync keeps virtual time)', () => {
    const t = new Timeline();
    t.reset(0);
    t.advance(32);
    t.resync(60_000);
    expect(t.advance(60_016)).toBe(48);
    expect(t.dropped).toBe(0);
  });
});

describe('input map', () => {
  it('uses physical keys (KeyboardEvent.code) and SDL 1.2 key numbers', () => {
    expect(sdlKey('KeyZ')).toBe(keyFromName('z'));
    expect(sdlKey('KeyX')).toBe(keyFromName('x'));
    expect(sdlKey('KeyP')).toBe(keyFromName('p'));
    expect(sdlKey('Enter')).toBe(keyFromName('return'));
    expect(sdlKey('NumpadEnter')).toBe(keyFromName('kp_enter'));
    expect(sdlKey('Escape')).toBe(keyFromName('escape'));
    expect(sdlKey('Space')).toBe(keyFromName('space'));
    expect(['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].map(sdlKey)).toEqual(['up', 'down', 'right', 'left'].map(keyFromName));
    expect(sdlKey('KeyA')).toBe(97);
    expect(sdlKey('F1')).toBe(282);
    expect(sdlKey('MetaLeft')).toBe(311); // VK_LWIN → SDLK_LSUPER
    expect(sdlKey('MetaRight')).toBe(312);
    expect(sdlKey('IntlBackslash')).toBe(60); // VK_OEM_102 → SDLK_LESS
    expect(sdlKey('Unidentified')).toBe(0); // SDLK_UNKNOWN: still a key event
    expect(sdlKey('Lang1')).toBe(0);
  });
});

describe('Recorder', () => {
  it('writes a scenario that the headless runner and harness read back', () => {
    const seed = (1n << 127n) + 12345n;
    const r = new Recorder(seed, 3, new Date(2026, 10, 29, 9, 5, 7));
    r.add({ t: 100, type: 'down', key: keyFromName('return') });
    r.add({ t: 150, type: 'up', key: keyFromName('return') });
    r.add({ t: 200, type: 'down', key: 97 });
    r.add({ t: 300, type: 'quit', key: 0 });
    expect(r.fileName()).toBe('qm-replay-20261129-090507.json');
    const text = r.toJSON();
    const raw = JSON.parse(text) as { seed: unknown; events: unknown[] };
    expect(raw.seed).toBe(seed.toString());
    expect(raw.events).toEqual([
      { t: 100, type: 'down', key: 'return' },
      { t: 150, type: 'up', key: 'return' },
      { t: 200, type: 'down', key: 97 },
      { t: 300, type: 'quit' },
    ]);
    const s = parseScenario(text);
    expect(s.seed).toBe(seed);
    expect(s.startLevel).toBe(3);
    expect(s.frames).toBeNull();
    const run = runHeadless({ replay: s.events, seed: s.seed, frames: 30 });
    expect(run.end).toBe('stop:frames');
  });

  it('keeps small seeds as JSON numbers', () => {
    expect(new Recorder(42n, null, new Date()).toScenario().seed).toBe(42);
  });
});

describe('sha1Hex', () => {
  it('matches node:crypto', () => {
    const lens = [0, 1, 55, 56, 63, 64, 65, 1000, 640 * 480 * 3];
    for (const n of lens) {
      const b = new Uint8Array(n);
      for (let i = 0; i < n; i++) b[i] = (i * 131 + (i >> 7)) & 255;
      expect(sha1Hex(b)).toBe(createHash('sha1').update(b).digest('hex'));
    }
  });
});
