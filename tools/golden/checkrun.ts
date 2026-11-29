// Checks a joined run: level-start iterations vs the plan offsets, and deaths.
// Usage: tools/golden/run.sh tools/golden/checkrun.ts <scenario>
import { loadScenario } from '../../tests/golden/runner.ts';
import { planFile } from './make_scenarios.ts';
import { simulate } from './sim.ts';

const s = loadScenario(process.argv[2]);
const expected: number[] = [0];
for (let l = 1; l <= 17; l++) {
  const p = planFile(l);
  if (!p) break;
  expected.push(expected[expected.length - 1] + p.length);
}
let lvl = -1;
let player: unknown = null;
simulate({
  events: s.events, seed: s.seed, startLevel: s.startLevel, frames: s.frames, maxVtime: (s.events.at(-1)?.t ?? 0) + 60000,
  onTick: (g, i) => {
    if (g.lvl !== lvl) {
      console.log(`lvl ${g.lvl} first iteration ${i} (expected ${expected[g.lvl - 1]})`);
      lvl = g.lvl;
    } else if (g.player !== player) console.log(`  death on lvl ${g.lvl} before iteration ${i}`);
    player = g.player;
  },
});
