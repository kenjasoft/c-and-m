// First divergence of a level between a --start-level run and a joined run.
// Usage: tools/golden/run.sh tools/golden/divergence.ts <joined scenario> <lvl> <offset>
import { loadScenario } from '../../tests/golden/runner.ts';
import { planFile } from './make_scenarios.ts';
import { enterGame, Events, planEvents, T_GAME } from './lib.ts';
import { simulate, StopRun } from './sim.ts';

const [name, lvlS, offS] = process.argv.slice(2);
const lvl = Number(lvlS);
const off = Number(offS);
const plan = planFile(lvl)!;
const snap = (g: any): string => {
  const p = g.player;
  const plats = [...g.platforms].filter((x: any) => x.type === 'yellow' || x.type === 'green').map((x: any) => `${x.rect.y}${x.colliding ? 'c' : ''}${x.drop ? 'd' : ''}`).join(',');
  const springs = [...g.springs].map((x: any) => `${x.rect.x}:${x.spring_time}`).join(',');
  return `p=${p.rect.x},${p.rect.y} js=${p.jump_speed} j=${p.jumping} f=${p.floating} s=${p.springing} g=${p.ongrass} st=${p.still_timer} spd=${p.speed} cam=${g.camera.rect.y} gf=${g.frame} mt=${g.moveTimer} | ${plats} | ${springs}`;
};
const a: string[] = [];
simulate({
  events: enterGame(new Events()).add(planEvents(plan, T_GAME)).sorted(), startLevel: lvl, maxVtime: T_GAME + 16 * (plan.length + 5),
  onTick: (g, i) => { a.push(snap(g)); if (i >= plan.length) throw new StopRun('x'); },
});
const b: string[] = [];
const s = loadScenario(name);
simulate({
  events: s.events, seed: s.seed, startLevel: s.startLevel, maxVtime: T_GAME + 16 * (off + plan.length + 5),
  onTick: (g, i) => { if (i >= off) b.push(snap(g)); if (i >= off + plan.length) throw new StopRun('x'); },
});
for (let i = 0; i < Math.min(a.length, b.length); i++) {
  if (a[i] !== b[i]) {
    console.log(`first difference at level iteration ${i}`);
    for (let k = Math.max(0, i - 2); k <= i + 1; k++) console.log(`  start-level ${k}: ${a[k].slice(0, 300)}\n  joined      ${k}: ${b[k].slice(0, 300)}`);
    process.exit(0);
  }
}
console.log('no difference');
