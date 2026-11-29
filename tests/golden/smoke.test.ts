// Early golden checks (Phase 3): the port against the Phase 1 oracle runs.
//   title400: no input, 400 flips (tools/oracle/run.sh harness.py --frames 400)
//   smoke:    tools/oracle/replays/smoke.json, 900 flips (menu, help, credits,
//             start, 8 intro cutscenes, play, pause, jump)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ReplayEvent } from '../../src/engine/events.ts';
import { ROOT } from '../helpers/fixtures.ts';
import { runHeadless } from './runner.ts';

const lines = (p: string): string[] => readFileSync(join(ROOT, p), 'utf8').split(/\r?\n/).filter(Boolean);

describe('golden: oracle smoke runs', () => {
  it('title, 400 flips, no input', () => {
    const r = runHeadless({ frames: 400 });
    expect(r.end).toBe('stop:frames');
    expect(r.frames).toEqual(lines('tests/fixtures/oracle/title400-frames.txt'));
    expect(r.sounds).toEqual(lines('tests/fixtures/oracle/title400-sounds.txt'));
  });

  it('smoke replay, 900 flips', () => {
    const replay = JSON.parse(readFileSync(join(ROOT, 'tools/oracle/replays/smoke.json'), 'utf8')) as ReplayEvent[];
    const r = runHeadless({ frames: 900, replay });
    expect(r.end).toBe('stop:frames');
    expect(r.vtime).toBe(13006); // oracle meta.json vtime_end
    expect(r.frames).toEqual(lines('tests/fixtures/oracle/smoke-frames.txt'));
    expect(r.sounds).toEqual(lines('tests/fixtures/oracle/smoke-sounds.txt'));
  });
});
