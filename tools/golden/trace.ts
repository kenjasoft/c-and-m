// Debug trace: game state at the start of each main_loop iteration.
// Usage: tools/golden/run.sh tools/golden/trace.ts <scenario> <fromIter> <toIter>
import { loadScenario } from '../../tests/golden/runner.ts';
import { simulate } from './sim.ts';

const [name, a, b] = process.argv.slice(2);
const s = loadScenario(name);
const r = simulate({
  events: s.events, seed: s.seed, startLevel: s.startLevel, frames: s.frames, maxVtime: (s.events.at(-1)?.t ?? 0) + 60000,
  onTick: (g, i, rt) => {
    if (i >= Number(a) && i <= Number(b)) {
      const p = g.player;
      console.log(`it ${i} t=${rt.pg.vc.now} frame=${g.frame} lvl=${g.lvl} rect=${p.rect.x},${p.rect.y} js=${p.jump_speed} jumping=${p.jumping} cam=${g.camera.rect.y}`);
    }
  },
});
console.log(r.end, r.vtime, r.sounds.slice(-12).join(' | '));
