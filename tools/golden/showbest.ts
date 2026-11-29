// Renders the frame where the highest archived cell of a level search ends.
// Usage: tools/golden/run.sh tools/golden/showbest.ts <lvl> <out.png> [archive tag] [tx,ty]
// Without a target point it shows the highest cell; with one, the cell nearest to it.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { encode } from 'fast-png';
import { toRGB } from '../../src/engine/surface.ts';
import { enterGame, Events, parseRLE, planEvents, planString, T_GAME } from './lib.ts';
import { simulate, StopRun } from './sim.ts';

const lvl = Number(process.argv[2]);
const tag = process.argv[4] ?? `lvl${lvl}`;
const arch = JSON.parse(readFileSync(join(process.env.TMPDIR ?? '/tmp', 'qm-golden-tools', `archive-${tag}.json`), 'utf8')) as [string, string, number, number, number][];
if (process.argv[5]) {
  const [tx, ty] = process.argv[5].split(',').map(Number);
  arch.sort((a, b) => Math.hypot(a[4] - tx, a[3] - ty) - Math.hypot(b[4] - tx, b[3] - ty));
} else arch.sort((a, b) => a[3] - b[3]);
const [key, rle, , y, x] = arch[0];
const plan = parseRLE(rle);
console.log(`best cell ${key}: x=${x} y=${y} after ${plan.length} iterations`);
let rgb: Uint8Array | null = null;
let info = '';
simulate({
  events: enterGame(new Events()).add(planEvents(plan, T_GAME)).sorted(), startLevel: lvl, draw: true,
  maxVtime: T_GAME + 16 * (plan.length + 2),
  onTick: (g, i, rt) => {
    if (i === plan.length) {
      rgb = toRGB(rt.pg.disp.get_surface());
      info = `player ${g.player.rect.x},${g.player.rect.y} ${g.player.rect.w}x${g.player.rect.h} camera top ${g.camera.rect.y}`;
      throw new StopRun('x');
    }
  },
});
console.log(info);
console.log('last 120 iterations of keys:', planString(plan.slice(-120)));
writeFileSync(process.argv[3], encode({ width: 640, height: 480, data: rgb!, channels: 3, depth: 8 }));
