// Runs scenarios in the port (no hashing) and prints the end state and sound counts.
// Usage: tools/golden/run.sh tools/golden/summary.ts [name ...]
import { loadScenario, runHeadless, scenarioNames } from '../../tests/golden/runner.ts';

const names = process.argv.length > 2 ? process.argv.slice(2) : scenarioNames();
for (const name of names) {
  const s = loadScenario(name);
  const t = performance.now();
  const r = runHeadless({ replay: s.events, frames: s.frames, seed: s.seed, startLevel: s.startLevel, noHash: true });
  const counts: Record<string, number> = {};
  for (const line of r.sounds) {
    const n = line.split(' ')[1].replace('.wav', '');
    counts[n] = (counts[n] ?? 0) + 1;
  }
  const c = Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' ');
  console.log(`${name.padEnd(26)} ${r.end.padEnd(18)} flips=${String(r.frames.length).padStart(5)} vtime=${String(r.vtime).padStart(6)}  ${c}  (${(performance.now() - t).toFixed(0)} ms)`);
}
