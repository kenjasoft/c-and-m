// Phase 6 visual check: side-by-side PNGs of the original and the port.
// Usage: tools/golden/run.sh tools/golden/visual.ts grab <scenario> <grab dir> <out dir>
//          For each <grab dir>/NNNNNN.rgb (harness.py --grab: the oracle's real
//          game window), compare with the port's flip NNNNNN of the scenario.
//        tools/golden/run.sh tools/golden/visual.ts exe <capture dir> <out dir>
//          For each window capture of the real exe (tools/oracle/visual_exe.sh),
//          find the closest port frame in a replay of the same key steps
//          (<capture dir>/steps.txt). The exe runs on real time, so only static
//          screens can match exactly; random tile variants differ in levels.
//          macOS stores a window capture in the display profile (Display P3),
//          so each capture is first converted back to sRGB with `sips`; that
//          round trip can move a channel by a few steps.
// Each output PNG is [original | port | difference]; differing pixels are red
// (exe mode: pixels off by more than the colour round-trip tolerance).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { decode, encode } from 'fast-png';
import { keyFromName, type ReplayEvent } from '../../src/engine/events.ts';
import { loadScenario, runHeadless, runScenario } from '../../tests/golden/runner.ts';

const W = 640;
const H = 480;

function sideBySide(a: Uint8Array, b: Uint8Array, tol = 0): { png: Uint8Array; diff: number } {
  const out = new Uint8Array(W * 3 * H * 3);
  let diff = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 3;
      const row = y * W * 3 * 3;
      if (a[p] !== b[p] || a[p + 1] !== b[p + 1] || a[p + 2] !== b[p + 2]) diff++;
      const same = Math.abs(a[p] - b[p]) <= tol && Math.abs(a[p + 1] - b[p + 1]) <= tol && Math.abs(a[p + 2] - b[p + 2]) <= tol;
      for (let c = 0; c < 3; c++) {
        out[row + x * 3 + c] = a[p + c];
        out[row + (W + x) * 3 + c] = b[p + c];
        out[row + (2 * W + x) * 3 + c] = same ? a[p + c] >> 2 : c === 0 ? 255 : 0;
      }
    }
  }
  return { png: encode({ width: W * 3, height: H, data: out, channels: 3, depth: 8 }), diff };
}

/** Pixels where some channel differs by more than `tol`. */
function countDiff(a: Uint8Array, b: Uint8Array, limit: number, tol = 0): number {
  let n = 0;
  for (let p = 0; p < W * H * 3; p += 3) {
    if (Math.abs(a[p] - b[p]) > tol || Math.abs(a[p + 1] - b[p + 1]) > tol || Math.abs(a[p + 2] - b[p + 2]) > tol) {
      if (++n >= limit) return n;
    }
  }
  return n;
}

const TOL = 4;

/** Where the pixels off by more than TOL are: "in the window's rounded corners" or a bounding box. */
function offPlaces(a: Uint8Array, b: Uint8Array): string {
  let corner = 0;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 3;
      if (Math.abs(a[p] - b[p]) <= TOL && Math.abs(a[p + 1] - b[p + 1]) <= TOL && Math.abs(a[p + 2] - b[p + 2]) <= TOL) continue;
      if (y >= H - 16 && (x < 16 || x >= W - 16)) { corner++; continue; }
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return `${corner} in the bottom corners` + (x1 < 0 ? ', none elsewhere' : `, others in x ${x0}-${x1}, y ${y0}-${y1}`);
}

/** A window capture: crop the title bar and scale a 2x (Retina) capture down by sampling. */
function captureRGB(path: string): { rgb: Uint8Array; scale: number; uniform: number } {
  const img = decode(readFileSync(path));
  const ch = img.channels ?? 4;
  const scale = img.width / W;
  if (scale !== Math.round(scale)) throw new Error(`${path}: width ${img.width}`);
  const top = img.height - H * scale; // the title bar sits above the content
  const d = img.data as Uint8Array;
  const rgb = new Uint8Array(W * H * 3);
  let uniform = 0; // 2x2 blocks whose pixels are all equal (nearest-neighbour scaling)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const s = ((top + y * scale) * img.width + x * scale) * ch;
      const o = (y * W + x) * 3;
      rgb[o] = d[s]; rgb[o + 1] = d[s + 1]; rgb[o + 2] = d[s + 2];
      let u = true;
      for (let dy = 0; dy < scale && u; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const q = ((top + y * scale + dy) * img.width + x * scale + dx) * ch;
          if (d[q] !== d[s] || d[q + 1] !== d[s + 1] || d[q + 2] !== d[s + 2]) { u = false; break; }
        }
      }
      if (u) uniform++;
    }
  }
  return { rgb, scale, uniform: uniform / (W * H) };
}

const [mode, ...args] = process.argv.slice(2);
if (mode === 'grab') {
  const [name, dir, out] = args;
  mkdirSync(out, { recursive: true });
  const want = new Map(readdirSync(dir).filter((f) => f.endsWith('.rgb')).map((f) => [Number(basename(f, '.rgb')), f]));
  runScenario(loadScenario(name), {
    onFrame: (i, rgb) => {
      const f = want.get(i);
      if (!f) return;
      const { png, diff } = sideBySide(new Uint8Array(readFileSync(join(dir, f))), rgb);
      writeFileSync(join(out, `${name}-${basename(f, '.rgb')}.png`), png);
      console.log(`${name} flip ${i}: ${diff} pixels differ`);
    },
  });
} else if (mode === 'exe') {
  const [dir, out] = args;
  mkdirSync(out, { recursive: true });
  // steps.txt: "<ms since the window appeared> <kind> <arg>"
  const steps = readFileSync(join(dir, 'steps.txt'), 'utf8').trim().split(/\r?\n/).map((l) => l.split(' '));
  const events: ReplayEvent[] = [];
  const snaps: { name: string; t: number }[] = [];
  for (const [ts, kind, arg] of steps) {
    const t = Number(ts);
    if (kind === 'tap') events.push({ t, type: 'down', key: arg }, { t: t + 50, type: 'up', key: arg });
    else if (kind === 'down' || kind === 'up') events.push({ t, type: kind, key: arg });
    else if (kind === 'snap') snaps.push({ name: arg, t });
  }
  for (const e of events) keyFromName(e.key as string); // validate names
  const srgb = (name: string): string => {
    const dst = join(out, `srgb-${name}.png`);
    const r = spawnSync('sips', ['-m', '/System/Library/ColorSync/Profiles/sRGB Profile.icc', join(dir, `${name}.png`), '--out', dst]);
    if (r.status !== 0) throw new Error(`sips failed for ${name}`);
    return dst;
  };
  const caps = snaps.map((s) => ({ ...s, ...captureRGB(srgb(s.name)), best: Infinity, flip: -1, frame: null as Uint8Array | null }));
  // Compare every port flip with every capture and keep the closest one.
  runHeadless({
    replay: events,
    maxVtime: snaps[snaps.length - 1].t + 2500,
    onFrame: (i, rgb) => {
      for (const c of caps) {
        const n = countDiff(c.rgb, rgb, c.best, TOL);
        if (n < c.best) { c.best = n; c.flip = i; c.frame = rgb.slice(); }
      }
    },
  });
  for (const c of caps) {
    const { png, diff } = sideBySide(c.rgb, c.frame!, TOL);
    writeFileSync(join(out, `exe-${c.name}.png`), png);
    console.log(`${c.name}: scale ${c.scale}, ${(c.uniform * 100).toFixed(1)}% uniform 2x2 blocks; closest port flip ${c.flip}: ` +
      `${c.best} pixels off by more than ${TOL} (${offPlaces(c.rgb, c.frame!)}), ${diff} not bit-exact`);
  }
} else {
  throw new Error('usage: visual.ts grab <scenario> <grab dir> <out dir> | exe <capture dir> <out dir>');
}
