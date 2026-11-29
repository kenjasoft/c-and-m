// Mechanics coverage of scenarios in the port (PLAN.md Phase 4 step 2 checklist).
// Usage: tools/golden/run.sh tools/golden/coverage.ts [name ...]
// Counts per scenario: deaths below the camera / above it, spring launches,
// spring shake frames, green step-ups, squishes, yellow drops, red rerolls,
// level changes, pauses, wins.
import { loadScenario, scenarioNames } from '../../tests/golden/runner.ts';
import { simulate } from './sim.ts';

const names = process.argv.length > 2 ? process.argv.slice(2) : scenarioNames();
const total: Record<string, number> = {};
for (const name of names) {
  const s = loadScenario(name);
  const c: Record<string, number> = {};
  const inc = (k: string, n = 1): void => {
    c[k] = (c[k] ?? 0) + n;
  };
  const levels = new Set<number>();
  simulate({
    events: s.events, seed: s.seed, startLevel: s.startLevel, frames: s.frames, maxVtime: (s.events.at(-1)?.t ?? 0) + 60000,
    onTick: (g) => {
      levels.add(g.lvl);
      for (const p of g.platforms) if ((p as any).type === 'yellow' && (p as any).drop) inc('yellowDropFrames');
      for (const a of g.airplatforms) if ((a as any).is_inside) inc('redReroll');
      for (const sp of g.springs) if ((sp as any).spring_time > 0) inc('springShake');
    },
    hook: (rt) => {
      const P = rt.sprites.Player.prototype as any;
      const oc = P.on_collision;
      P.on_collision = function (this: any, side: number, sprite: any, group: any) {
        const y = this.rect.y;
        oc.call(this, side, sprite, group);
        if ((side === 1 || side === 3) && this.rect.y === y - 10) inc('greenStepUp');
      };
      const G = rt.game.Game.prototype as any;
      const redo = G.redo_level;
      G.redo_level = function (this: any) {
        if (this.player && this.camera) {
          if (this.player.rect.top >= this.camera.rect.bottom) inc('dieBelow');
          else if (this.player.rect.top <= this.camera.rect.top - 240) inc('dieAbove');
        }
        return redo.call(this);
      };
    },
  }).sounds.forEach((l) => {
    const n = l.split(' ')[1];
    if (n === 'spring.wav') inc('springLaunch');
    if (n === 'squish.wav') inc('squish');
    if (n === 'next.wav') inc('next');
  });
  c.levels = levels.size;
  for (const [k, v] of Object.entries(c)) total[k] = (total[k] ?? 0) + (v > 0 ? 1 : 0);
  console.log(name.padEnd(26), Object.entries(c).map(([k, v]) => `${k}:${v}`).join(' '));
}
console.log('scenarios covering each item:', Object.entries(total).map(([k, v]) => `${k}:${v}`).join(' '));
