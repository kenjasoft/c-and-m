// Performance budget (PLAN.md Phase 5): game work per tick on level 18, in the
// built game in a real browser. Each scenario runs twice; the first run warms
// the JIT, the second is measured.
//   - A normal tick (no level build) must take under 2 ms.
//   - A tick that builds a level (game start, death, next level) must still fit
//     in one 16 ms tick, so it never delays a frame.
import { expect, test } from '@playwright/test';
import { loadScenario, openIdle, runInPage } from './helpers.ts';

type Tick = [number, number, number];

function report(label: string, ticks: Tick[]): { normal: number; build: number } {
  const ms = ticks.map((t) => t[1]).sort((a, b) => a - b);
  const top = [...ticks].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([v, d, b]) => `${d.toFixed(1)}@${v}${b ? '(build)' : ''}`);
  const normal = Math.max(0, ...ticks.filter((t) => !t[2]).map((t) => t[1]));
  const build = Math.max(0, ...ticks.filter((t) => t[2]).map((t) => t[1]));
  console.log(`${label}: ticks ${ms.length} p50 ${ms[ms.length >> 1].toFixed(2)} p99 ${ms[Math.floor(ms.length * 0.99)].toFixed(2)} ` +
    `worst normal ${normal.toFixed(2)} worst build ${build.toFixed(2)} | top ${top.join(' ')}`);
  return { normal, build };
}

for (const name of ['lvl18-moves', 'lvl18-finish']) {
  test(`tick time ${name}`, async ({ page }) => {
    await openIdle(page);
    const s = loadScenario(name);
    const cold = await runInPage(page, s, { capture: [], timing: true });
    const warm = await runInPage(page, s, { capture: [], timing: true });
    const c = report(`${name} cold`, cold.ticks);
    const w = report(`${name} warm`, warm.ticks);
    expect(w.normal).toBeLessThan(2);
    expect(w.build).toBeLessThan(16);
    expect(Math.max(c.normal, c.build)).toBeLessThan(16); // even the first run never misses a frame
  });
}
