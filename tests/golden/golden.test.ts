// Golden parity (PLAN.md Phase 4 step 3): every scenario in
// tests/fixtures/replays/ runs headless and must match the oracle recording in
// tests/fixtures/golden/<name>/ — every flip hash, every Sound.play(), the end
// state and the final virtual time. Record goldens with tools/oracle/golden.sh.
//
// On a mismatch the test writes PNGs to test-results/golden/<name>/:
//   ts-NNNNNN.png      the port's frame at the first differing flip
//   oracle-NNNNNN.png  the oracle frame, if oracle-out/golden/<name>/rgb/NNNNNN.rgb exists
//   diff-NNNNNN.png    differing pixels in red over a dimmed oracle frame
// To get the oracle frame: tools/oracle/run.sh harness.py --out oracle-out/golden/<name>
//   --scenario tests/fixtures/replays/<name>.json --dump NNN
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encode } from 'fast-png';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../helpers/fixtures.ts';
import { GOLDEN_DIR, loadScenario, runScenario, scenarioNames, type RunResult } from './runner.ts';

const W = 640;
const H = 480;

const lines = (p: string): string[] => readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean);

function png(path: string, rgb: Uint8Array): void {
  writeFileSync(path, encode({ width: W, height: H, data: rgb, channels: 3, depth: 8 }));
}

function dumpMismatch(name: string, flip: number): string {
  const dir = join(ROOT, 'test-results', 'golden', name);
  mkdirSync(dir, { recursive: true });
  const tag = String(flip).padStart(6, '0');
  let ts: Uint8Array | null = null;
  runScenario(loadScenario(name), {
    onFrame: (i, rgb) => {
      if (i === flip) ts = rgb.slice();
    },
  });
  const notes: string[] = [];
  if (ts) {
    png(join(dir, `ts-${tag}.png`), ts);
    notes.push(`wrote ${join(dir, `ts-${tag}.png`)}`);
  }
  const oraclePath = join(ROOT, 'oracle-out', 'golden', name, 'rgb', `${tag}.rgb`);
  if (existsSync(oraclePath)) {
    const or = new Uint8Array(readFileSync(oraclePath));
    png(join(dir, `oracle-${tag}.png`), or);
    if (ts) {
      const t: Uint8Array = ts;
      const diff = new Uint8Array(W * H * 3);
      let n = 0;
      for (let p = 0; p < W * H * 3; p += 3) {
        if (t[p] !== or[p] || t[p + 1] !== or[p + 1] || t[p + 2] !== or[p + 2]) {
          diff[p] = 255;
          n++;
        } else {
          diff[p] = or[p] >> 2;
          diff[p + 1] = or[p + 1] >> 2;
          diff[p + 2] = or[p + 2] >> 2;
        }
      }
      png(join(dir, `diff-${tag}.png`), diff);
      notes.push(`${n} pixels differ; wrote oracle and diff PNGs`);
    }
  } else {
    notes.push(
      `no oracle frame; run: tools/oracle/run.sh harness.py --out oracle-out/golden/${name} ` +
        `--scenario tests/fixtures/replays/${name}.json --dump ${flip}`,
    );
  }
  return notes.join('\n');
}

function firstDiff(a: readonly string[], b: readonly string[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return i;
  return a.length === b.length ? -1 : n;
}

function check(name: string, r: RunResult): void {
  const dir = join(GOLDEN_DIR, name);
  const goldFrames = lines(join(dir, 'frames.txt'));
  const goldSounds = lines(join(dir, 'sounds.txt'));
  const goldEnd = JSON.parse(readFileSync(join(dir, 'end.json'), 'utf8')) as { end: string; flips: number; vtime_end: number };

  const fd = firstDiff(r.frames, goldFrames);
  if (fd >= 0) {
    const flip = fd < r.frames.length ? Number(r.frames[fd].split(' ')[0]) : fd;
    const note = fd < r.frames.length && fd < goldFrames.length ? dumpMismatch(name, flip) : 'frame count differs';
    expect.fail(
      `${name}: first frame mismatch at line ${fd}\n  port:   ${r.frames[fd] ?? '(none)'}\n  oracle: ${goldFrames[fd] ?? '(none)'}\n` +
        `  (port ${r.frames.length} flips, oracle ${goldFrames.length})\n${note}`,
    );
  }
  const sd = firstDiff(r.sounds, goldSounds);
  if (sd >= 0) {
    expect.fail(`${name}: first sound mismatch at entry ${sd}\n  port:   ${r.sounds[sd] ?? '(none)'}\n  oracle: ${goldSounds[sd] ?? '(none)'}`);
  }
  expect({ end: r.end, flips: r.frames.length, vtime_end: r.vtime }).toEqual(goldEnd);
}

const names = scenarioNames();

describe('golden parity: port vs oracle', () => {
  for (const name of names) {
    const has = existsSync(join(GOLDEN_DIR, name, 'end.json'));
    it.skipIf(!has)(name, () => {
      check(name, runScenario(loadScenario(name)));
    });
  }
  it('every scenario has a golden recording', () => {
    const missing = names.filter((n) => !existsSync(join(GOLDEN_DIR, n, 'end.json')));
    expect(missing).toEqual([]);
  });
});
