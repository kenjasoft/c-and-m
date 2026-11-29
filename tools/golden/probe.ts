// Probe: real slack (camera bottom - player top) of archived cells inside a box.
// Usage: tools/golden/run.sh tools/golden/probe.ts <archive tag> x0,y0,x1,y1
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { enterGame, Events, parseRLE, planEvents, T_GAME } from './lib.ts';
import { simulate, StopRun } from './sim.ts';
const [tag, boxS] = process.argv.slice(2);
const [x0, y0, x1, y1] = boxS.split(',').map(Number);
const arch = JSON.parse(readFileSync(join(process.env.TMPDIR ?? '/tmp', 'qm-golden-tools', `archive-${tag}.json`), 'utf8')) as [string, string, number, number, number][];
const inBox = arch.filter(([, , , y, x]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
console.log(`${arch.length} cells, ${inBox.length} in the box`);
const res: [number, number, number, number][] = [];
for (const [, rle, , y, x] of inBox) {
  const plan = parseRLE(rle);
  let slack = NaN;
  simulate({
    events: enterGame(new Events()).add(planEvents(plan, T_GAME)).sorted(), startLevel: 18, maxVtime: T_GAME + 16 * (plan.length + 2),
    onTick: (g, i) => { if (i === plan.length) { slack = g.camera.rect.y + 480 - g.player.rect.y; throw new StopRun('x'); } },
  });
  res.push([slack, plan.length, x, y]);
}
res.sort((a, b) => b[0] - a[0]);
for (const r of res.slice(0, 8)) console.log(`slack ${r[0]} at iteration ${r[1]} (x=${r[2]}, y=${r[3]})`);
// The highest cells overall, for the climb rate.
const top = [...arch].sort((a, b) => a[3] - b[3]).slice(0, 3).map(([, rle, , y, x]) => `(${x},${y}) @${parseRLE(rle).length}`);
console.log('highest:', top.join(' '));
