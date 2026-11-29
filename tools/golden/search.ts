// Input search for level clears (PLAN.md Phase 4 step 4), Go-Explore style.
// Usage: tools/golden/run.sh tools/golden/search.ts <lvl> [budget_runs] [rng_seed] [workers]
//          [--goal x0,y0,x1,y1,tx,ty [--slack N]] [--prefix NAME] [--out NAME]
//   --goal   stage goal instead of a clear: the player's rect.topleft enters the
//            box (x0..x1, y0..y1). Cells nearer the point (tx, ty) are explored more.
//   --slack  the goal counts only if camera bottom - player top >= N.
//   --prefix start from the end of tools/golden/plans/NAME.txt (an earlier stage).
//   --out    plan name (default lvlNN). Waypoints for a stage come from the user's
//            route hints (e.g. level 18: go right of the "chandelier" at rows 31-34
//            and up through the red gap in row 30, column 14).
// Writes tools/golden/plans/lvlNN.txt (run-length key plan from iteration 0 of a
// --start-level run) when it finds a clear:
//   levels 1-17: Game.lvl changes (the player left the right edge);
//   level 18:    the player touches the Finish (win banner, then the ending blocks).
// Plans never include a death.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { ROOT } from '../../tests/helpers/fixtures.ts';
import { enterGame, Events, JUMP, LEFT, parseRLE, planEvents, planRLE, RIGHT, rng, T_GAME } from './lib.ts';
import { simulate, StopRun } from './sim.ts';

export interface Outcome {
  cleared: boolean;
  /** Iteration count of the plan that matters (the clear happens in iteration `clearIter`). */
  clearIter: number;
  died: boolean;
  /** Iteration at whose start the player was first inside the goal box (-1: never). */
  goalIter: number;
  /** cells[k] = cell key at the start of iteration k (before its tick), for k < observed. */
  cells: string[];
  ys: number[];
  xs: number[];
}

const CELL = 16;
// Down-scrolling levels only: on up-scrolling ones the earliest arrival at a cell always has the most slack.
const SCROLL = new Set([9, 12, 16]);

/** x0, y0, x1, y1, tx, ty, and the minimum slack: camera bottom - player top (forced-scroll levels). */
export type Goal = [number, number, number, number, number, number, number];

export function runPlan(lvl: number, plan: Uint8Array, stopOnDeath = true, goal: Goal | null = null): Outcome {
  const ev = enterGame(new Events()).add(planEvents(plan, T_GAME));
  const cells: string[] = [];
  const ys: number[] = [];
  const xs: number[] = [];
  let firstPlayer: unknown = null;
  let died = false;
  let cleared = false;
  let clearIter = -1;
  let goalIter = -1;
  const r = simulate({
    events: ev.sorted(),
    startLevel: lvl,
    maxVtime: T_GAME + 16 * (plan.length + 2),
    onTick: (g, it) => {
      if (it === 0) firstPlayer = g.player;
      if (g.lvl !== lvl) {
        cleared = true;
        clearIter = it - 1; // next_level ran in the previous iteration
        throw new StopRun('clear');
      }
      if (g.player !== firstPlayer) {
        died = true;
        if (stopOnDeath) throw new StopRun('death');
      }
      const rr = g.player.rect;
      // On forced-scroll levels the camera position matters too: keep early and late arrivals apart.
      const cam = SCROLL.has(lvl) ? `,${Math.floor((rr.y - g.camera.rect.y) / 48)}` : '';
      cells.push(`${Math.floor(rr.x / CELL)},${Math.floor(rr.y / CELL)},${g.player.jumping ? 1 : 0}${cam}`);
      ys.push(rr.y);
      xs.push(rr.x);
      const slack = g.camera.rect.y + 480 - rr.y;
      if (goal && rr.x >= goal[0] && rr.x <= goal[2] && rr.y >= goal[1] && rr.y <= goal[3] && slack >= goal[6]) {
        goalIter = it;
        throw new StopRun('goal');
      }
      if (it >= plan.length) throw new StopRun('end');
    },
  });
  if (!cleared && r.end === 'timeout' && r.game) {
    // Level 18: the win blocks inside the iteration that touched the Finish.
    const g = r.game;
    for (const f of g.finish) {
      if (g.player.rect.colliderect(f.rect)) {
        cleared = true;
        clearIter = cells.length - 1;
      }
    }
  }
  return { cleared, clearIter, goalIter, died, cells, ys, xs };
}

interface Cell {
  plan: Uint8Array; // prefix that reaches the cell (length = iteration index)
  chosen: number;
  y: number;
  x: number;
}

/** Direction bias for cell choice: forced-scroll levels must move with the camera. */
const BIAS: Record<number, 'up' | 'down' | 'none'> = { 6: 'up', 13: 'up', 14: 'up', 15: 'up', 18: 'up', 9: 'down', 12: 'down', 16: 'down' };

function continuation(R: () => number, prefix: Uint8Array): Uint8Array {
  const extra = 30 + Math.floor(R() * 90);
  const plan = new Uint8Array(prefix.length + extra);
  plan.set(prefix);
  let k = prefix.length;
  let prevJump = prefix.length ? prefix[prefix.length - 1] & JUMP : 0;
  while (k < plan.length) {
    const d = R();
    const dir = d < 0.45 ? RIGHT : d < 0.8 ? LEFT : 0;
    const len = 1 + Math.floor(R() * 20);
    let j = 0;
    const jr = R();
    if (jr < 0.45) j = prevJump ? 0 : JUMP; // toggle: a press or a release
    else if (jr < 0.75) j = prevJump;
    for (let i = 0; i < len && k < plan.length; i++, k++) plan[k] = dir | j;
    prevJump = j;
  }
  return plan;
}

interface StageOpts {
  goal: Goal | null;
  prefix: Uint8Array | null;
  tag: string;
}

async function explore(lvl: number, budget: number, seed: number, nworkers: number, st: StageOpts): Promise<Uint8Array | null> {
  const R = rng(seed);
  const bias = BIAS[lvl] ?? 'none';
  const archive = new Map<string, Cell>();
  // The archive persists in the scratch folder so a long search can resume.
  const archPath = join(process.env.TMPDIR ?? '/tmp', 'qm-golden-tools', `archive-${st.tag}.json`);
  if (existsSync(archPath)) {
    const saved = JSON.parse(readFileSync(archPath, 'utf8')) as [string, string, number, number, number][];
    for (const [k, rle, chosen, y, x] of saved) archive.set(k, { plan: parseRLE(rle), chosen, y, x });
    console.log(`  resumed ${archive.size} cells from ${archPath}`);
  } else if (st.prefix) {
    const n = st.prefix.length;
    const start = runPlan(lvl, st.prefix);
    if (start.died || start.cells.length <= n) throw new Error('prefix plan dies or ends early');
    archive.set(start.cells[n], { plan: st.prefix.slice(), chosen: 0, y: start.ys[n], x: start.xs[n] });
  } else {
    const start = runPlan(lvl, new Uint8Array(1));
    archive.set(start.cells[0], { plan: new Uint8Array(0), chosen: 0, y: start.ys[0], x: start.xs[0] });
  }
  const save = (): void => {
    writeFileSync(archPath, JSON.stringify([...archive].map(([k, c]) => [k, planRLE(c.plan), c.chosen, c.y, c.x])));
  };
  const t0 = performance.now();
  const workers = Array.from({ length: nworkers }, () => new Worker(fileURLToPath(import.meta.url)));
  let runs = 0;
  let found: Uint8Array | null = null;

  const pickCell = (): Cell => {
    const cells = [...archive.values()];
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of cells) {
      minY = Math.min(minY, c.y);
      maxY = Math.max(maxY, c.y);
    }
    const span = Math.max(1, maxY - minY);
    const ws = cells.map((c) => {
      const up = (maxY - c.y) / span;
      const prog = st.goal
        ? Math.exp(-Math.hypot(c.x - st.goal[4], c.y - st.goal[5]) / 48)
        : bias === 'up' ? Math.exp(6 * up) : bias === 'down' ? Math.exp(6 * (1 - up)) : 1 + c.x / 640;
      return prog / Math.sqrt(c.chosen + 1);
    });
    let pick = R() * ws.reduce((a, b) => a + b, 0);
    let ci = 0;
    while (pick > ws[ci] && ci < ws.length - 1) pick -= ws[ci++];
    cells[ci].chosen++;
    return cells[ci];
  };

  const absorb = (plan: Uint8Array, from: number, o: Outcome): void => {
    for (let it = from; it < o.cells.length; it++) {
      const key = o.cells[it];
      const ex = archive.get(key);
      if (!ex || ex.plan.length > it) {
        archive.set(key, { plan: plan.slice(0, it), chosen: ex ? ex.chosen : 0, y: o.ys[it], x: o.xs[it] });
      }
    }
  };

  await new Promise<void>((resolve) => {
    let inFlight = 0;
    const dispatch = (w: Worker): void => {
      if (found || runs >= budget) {
        if (inFlight === 0) resolve();
        return;
      }
      const cell = pickCell();
      const plan = continuation(R, cell.plan);
      runs++;
      inFlight++;
      w.once('message', (o: Outcome) => {
        inFlight--;
        if (st.goal && o.goalIter >= 0 && !found) {
          found = plan.slice(0, o.goalIter);
          console.log(`  run ${runs}: GOAL at iteration ${o.goalIter} (archive ${archive.size}, ${((performance.now() - t0) / 1000).toFixed(1)} s)`);
        } else if (!st.goal && o.cleared && !found) {
          found = plan.slice(0, o.clearIter + 1);
          console.log(`  run ${runs}: CLEAR at iteration ${o.clearIter} (archive ${archive.size}, ${((performance.now() - t0) / 1000).toFixed(1)} s)`);
        }
        absorb(plan, cell.plan.length, o);
        if (runs % 500 === 0) {
          let minY = Infinity;
          let maxY = -Infinity;
          for (const c of archive.values()) {
            minY = Math.min(minY, c.y);
            maxY = Math.max(maxY, c.y);
          }
          console.log(`  run ${runs}: archive ${archive.size}, y ${minY}..${maxY}, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
          save();
        }
        dispatch(w);
      });
      w.postMessage({ lvl, plan, goal: st.goal });
    };
    for (const w of workers) dispatch(w);
  });
  await Promise.all(workers.map((w) => w.terminate()));
  save();
  return found;
}

if (!isMainThread) {
  parentPort!.on('message', (m: { lvl: number; plan: Uint8Array; goal: Goal | null }) => {
    parentPort!.postMessage(runPlan(m.lvl, m.plan, true, m.goal));
  });
} else if (process.argv[1]?.endsWith('search.mjs')) {
  const pos: string[] = [];
  const flags: Record<string, string> = {};
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) flags[argv[i].slice(2)] = argv[++i];
    else pos.push(argv[i]);
  }
  const lvl = Number(pos[0]);
  const budget = Number(pos[1] ?? 3000);
  const seed = Number(pos[2] ?? 1);
  const nworkers = Number(pos[3] ?? 7);
  const plansDir = join(ROOT, 'tools', 'golden', 'plans');
  const goal = flags.goal ? ([...flags.goal.split(',').map(Number), Number(flags.slack ?? 0)] as Goal) : null;
  if (goal && goal.length !== 7) throw new Error('--goal needs x0,y0,x1,y1,tx,ty');
  const prefix = flags.prefix ? parseRLE(readFileSync(join(plansDir, `${flags.prefix}.txt`), 'utf8')) : null;
  const out = flags.out ?? `lvl${String(lvl).padStart(2, '0')}`;
  console.log(`search lvl ${lvl}, budget ${budget}, seed ${seed}, workers ${nworkers}, goal ${goal ?? 'clear'}, prefix ${flags.prefix ?? '-'}, out ${out}`);
  const sol = await explore(lvl, budget, seed, nworkers, { goal, prefix, tag: goal || prefix ? out : `lvl${lvl}` });
  if (!sol) {
    console.log(goal ? 'goal not reached' : 'no clear found');
    process.exit(1);
  }
  const check = runPlan(lvl, sol, true, goal);
  if (goal) {
    const g2 = runPlan(lvl, sol.length ? sol : new Uint8Array(1), true, goal);
    console.log(`verify: goal at ${g2.goalIter} (plan ${sol.length}) died=${g2.died}`);
    if (g2.goalIter !== sol.length || g2.died) process.exit(1);
  } else {
    console.log(`verify: cleared=${check.cleared} iter=${check.clearIter} died=${check.died}`);
    if (!check.cleared || check.died) process.exit(1);
  }
  if (!existsSync(plansDir)) mkdirSync(plansDir, { recursive: true });
  writeFileSync(join(plansDir, `${out}.txt`), `${planRLE(sol)}\n`);
  console.log(`wrote tools/golden/plans/${out}.txt (${sol.length} iterations)`);
}
