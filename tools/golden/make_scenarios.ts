// Writes the Phase 4 replay scenarios to tests/fixtures/replays/ (PLAN.md Phase 4 step 2).
// Usage: tools/golden/run.sh tools/golden/make_scenarios.ts
// Level-clear plans come from tools/golden/plans/lvlNN.txt (tools/golden/search.ts).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../../tests/helpers/fixtures.ts';
import type { Scenario } from '../../tests/golden/runner.ts';
import { enterGame, Events, JUMP, LEFT, parseRLE, planEvents, RIGHT, rng, T_GAME, TITLE_READY, writeScenario } from './lib.ts';

const it = (k: number): number => T_GAME + 16 * k; // time of main_loop iteration k

function sc(description: string, ev: Events, o: Partial<Scenario> = {}): Scenario {
  return { description, seed: o.seed ?? 0, startLevel: o.startLevel ?? null, frames: o.frames ?? null, events: ev.sorted() };
}

export function planFile(lvl: number): Uint8Array | null {
  const p = join(ROOT, 'tools', 'golden', 'plans', `lvl${String(lvl).padStart(2, '0')}.txt`);
  return existsSync(p) ? parseRLE(readFileSync(p, 'utf8')) : null;
}

const out: Record<string, Scenario> = {};

// --- Title and menu --------------------------------------------------------
{
  // Keys before title frame 240 (vtime 3840) are discarded, QUIT too; a key
  // held across 3840 updates the state only, and its later KEYUP is delivered.
  const ev = new Events()
    .tap(500, 'return').tap(1000, 'escape').quit(1500).tap(2000, 'down').tap(2500, 'up')
    .down(3700, 'down').up(4200, 'down')
    .tap(3840, 'return') // drained by set_allowed at frame 240
    .tap(4400, 'up') // start -> wraps to quit
    .tap(4600, 'down') // quit -> wraps to start
    .tap(4800, 'down').tap(5000, 'down').tap(5200, 'up');
  out['title-intro-keys'] = sc('title reveal; keys and QUIT before frame 240 are discarded; menu moves after', ev, { frames: 420 });
}
{
  // Wrap both ways, several moves in one pump, then Esc on the title (pygame.quit, main returns).
  const ev = new Events();
  let t = TITLE_READY;
  for (const k of ['up', 'up', 'up', 'up', 'up', 'down', 'down', 'down', 'down', 'down', 'down'] as const) {
    ev.tap(t, k, 30);
    t += 100;
  }
  ev.tap(t, 'down', 5).tap(t + 1, 'down', 6).tap(t + 2, 'up', 6); // same pump
  ev.tap(t + 300, 'escape');
  out['menu-wrap-escape'] = sc('menu wrap-around up and down, three moves in one pump, Esc quits from the title', ev);
}
{
  // Help (skipped with Space after non-skip keys), credits (skipped with Esc), then the quit item.
  const ev = new Events()
    .tap(TITLE_READY, 'down').tap(4100, 'return') // help
    .tap(4400, 'z').tap(4500, 'p').tap(4600, 'up').tap(4700, 'kp_enter').tap(4800, 'x').tap(4900, 'left')
    .tap(5000, 'space') // skip help
    .tap(5300, 'down').tap(5400, 'return') // credits
    .tap(5900, 'escape') // skip credits
    .tap(6200, 'up').tap(6300, 'up') // help, start
    .tap(6500, 'down').tap(6600, 'down').tap(6700, 'down') // quit
    .tap(6900, 'return'); // sys.exit
  out['menu-help-credits-quit'] = sc('help and credits screens, non-skip keys, Space/Esc skips, menu quit (sys.exit)', ev);
}
{
  const ev = new Events().tap(TITLE_READY, 'up', 10).tap(TITLE_READY, 'return', 10);
  out['menu-up-return-one-pump'] = sc('UP and RETURN in one pump on "start": options[-1] runs quit (sys.exit)', ev);
}
{
  const ev = new Events().tap(TITLE_READY, 'down').tap(4100, 'down').tap(4200, 'down').tap(4400, 'down', 10).tap(4400, 'return', 10);
  out['menu-indexerror'] = sc('DOWN and RETURN in one pump on "quit": options[4] raises IndexError', ev);
}
{
  const ev = new Events().quit(4500);
  out['quit-title'] = sc('window close (QUIT) on the title after frame 240: pygame.quit, main returns', ev);
}
{
  const ev = new Events().tap(TITLE_READY, 'return').tap(4300, 'return').tap(4600, 'space').quit(4900);
  out['quit-cutscene'] = sc('QUIT during the third intro cutscene: sys.exit', ev);
}

// --- Intro cutscenes, a game, Esc back to the title, a second game ---------
{
  const ev = new Events();
  // Return + Down in one title pump: the game runs inside Menu.update; Down is handled after it returns.
  ev.tap(TITLE_READY, 'return', 20).tap(TITLE_READY, 'down', 20);
  const skips = ['return', 'space', 'escape', 'return', 'space', 'escape', 'space', 'return'] as const;
  let t = 4300;
  for (let i = 0; i < 8; i++) {
    if (i === 1) ev.tap(t - 150, 'z').tap(t - 100, 'kp_enter').tap(t - 60, 'p'); // no skip
    ev.down(t, skips[i]).up(t + 120, skips[i]); // KEYUP does not skip the next one
    t += 300;
  }
  // T_GAME is 6400 with these skip times. Play a bit: walk right, jump with x and up, then Esc.
  ev.add(planEvents(new Uint8Array(60).fill(RIGHT), it(20)));
  ev.tap(it(40), 'x', 200).tap(it(70), 'up', 100).tap(it(90), 'space', 16);
  const tEsc = it(120);
  ev.tap(tEsc, 'escape');
  // Back on the title (option "help" after the deferred Down). Up to "start", second game.
  const t2 = tEsc + 500;
  ev.tap(t2, 'up').tap(t2 + 100, 'return');
  let t3 = t2 + 400;
  for (let i = 0; i < 8; i++) {
    ev.tap(t3, 'return');
    t3 += 300;
  }
  const t4 = t3 - 300; // main_loop of game 2 starts at the last skip
  const plan2 = new Uint8Array(50).fill(RIGHT);
  plan2.fill(RIGHT | JUMP, 25);
  ev.add(planEvents(plan2, t4 + 16 * 20));
  ev.tap(t4 + 16 * 100, 'escape').tap(t4 + 16 * 100 + 600, 'escape');
  out['games-twice'] = sc('8 intro skips with mixed keys, play, Esc to the title, deferred Down, second game, Esc, Esc', ev);
}

// --- Pause -----------------------------------------------------------------
{
  const ev = enterGame(new Events());
  ev.tap(it(2), 'p', 8); // frame -6: no pause (needs frame < -10)
  ev.tap(it(4), 'return', 8); // frame -10: still no pause
  ev.tap(it(5), 'p', 8); // frame -12: pause
  ev.tap(it(5) + 40, 'z').quit(it(5) + 80).tap(it(5) + 120, 'escape'); // ignored inside pause
  ev.down(it(5) + 200, 'right'); // held during the pause: the state updates
  ev.tap(it(5) + 400, 'return'); // unpause
  ev.up(it(30), 'right');
  ev.tap(it(40), 'return', 8).tap(it(40) + 333, 'p', 8); // pause / unpause with Return / P
  ev.tap(it(60), 'p', 8).tap(it(60), 'z', 8); // P then Z in one pump: the Z KEYDOWN is handled after the pause ends
  ev.tap(it(60) + 500, 'p', 8);
  ev.tap(it(80), 'z', 10); // jump, then pause in the air
  ev.tap(it(84), 'return', 8).tap(it(84) + 250, 'return', 8);
  ev.tap(it(120), 'escape', 8).tap(it(120) + 500, 'escape', 8); // to the title, then quit
  out['pause'] = sc('pause guard (frame < -10), pause with Return/P, keys and QUIT inside pause, held key through pause', ev);
}

// --- Keys the game never names (PLAN.md Phase 5 input) -----------------------
{
  // SDLK_UNKNOWN (0) has no key state, so SDL never drops it (SDL_keyboard.c:499):
  // two DOWNs and two UPs are four events. Inside pause every event wakes
  // event.wait() and re-flips the banner. 97 = K_a, 311 = K_LSUPER (Windows key).
  const ev = enterGame(new Events());
  ev.tap(it(20), 'p', 8); // pause
  ev.down(it(20) + 100, 0).down(it(20) + 140, 0).up(it(20) + 180, 0).up(it(20) + 220, 0);
  ev.tap(it(20) + 300, 97).tap(it(20) + 400, 311);
  ev.tap(it(20) + 600, 'p', 8); // unpause
  ev.tap(it(60), 0).tap(it(62), 97); // during play: no effect
  ev.tap(it(80), 'escape', 8).tap(it(80) + 500, 'escape', 8); // to the title, then quit
  out['pause-other-keys'] = sc('keys the game never names: SDLK_UNKNOWN (stateless, never dropped), a, LSUPER; each wakes the pause', ev);
}

// --- Levels: basic moves on every level via --start-level --------------------
for (let lvl = 1; lvl <= 18; lvl++) {
  const ev = enterGame(new Events());
  const R = rng(1000 + lvl);
  const plan = new Uint8Array(700);
  let k = 0;
  const put = (n: number, v: number): void => {
    for (let i = 0; i < n && k < plan.length; i++) plan[k++] = v;
  };
  put(50, 0); // idle (frame < -30 from iteration 15)
  put(30, RIGHT);
  put(1, RIGHT | JUMP); // short hop: tap
  put(30, RIGHT);
  put(30, RIGHT | JUMP); // held jump
  put(20, 0);
  put(30, LEFT);
  put(1, LEFT | JUMP);
  put(25, LEFT);
  while (k < plan.length) {
    const d = R();
    const v = (d < 0.5 ? RIGHT : d < 0.8 ? LEFT : 0) | (R() < 0.4 ? JUMP : 0);
    put(1 + Math.floor(R() * 25), v);
  }
  ev.add(planEvents(plan, T_GAME));
  ev.tap(it(plan.length + 2), 'escape').tap(it(plan.length + 2) + 500, 'escape'); // to the title, then quit
  out[`lvl${String(lvl).padStart(2, '0')}-moves`] = sc(`level ${lvl} via --start-level: idle, walk, short hop, held jump, seeded random moves, Esc, Esc`, ev, {
    startLevel: lvl,
    seed: lvl,
  });
}

// --- Death above the camera (top <= camera.top - 240) -------------------------
{
  const ev = enterGame(new Events());
  ev.tap(it(900), 'escape', 8).tap(it(900) + 500, 'escape');
  out['lvl09-idle-die-above'] = sc('level 9 via --start-level, no input: the camera scrolls down past the player (death above), twice', ev, {
    startLevel: 9,
    seed: 99,
  });
}

// --- Level clears via --start-level (plans from tools/golden/search.ts) -------
for (let lvl = 1; lvl <= 17; lvl++) {
  const p = planFile(lvl);
  if (!p) continue;
  const ev = enterGame(new Events());
  ev.add(planEvents(p, T_GAME)); // keys released at it(n): the first iteration of the next level
  const tEnd = it(p.length + 60); // idle on the next level, then Esc, Esc
  ev.tap(tEnd, 'escape', 8).tap(tEnd + 500, 'escape');
  out[`lvl${String(lvl).padStart(2, '0')}-clear`] = sc(`level ${lvl} via --start-level: a searched clear, the next level for 60 iterations, Esc, Esc`, ev, {
    startLevel: lvl,
    seed: 100 + lvl,
  });
}

// --- Win, 3 s freeze, ending, back to the title ------------------------------
/**
 * Keys after the win at time tw (the iteration that touched the Finish): the
 * banner flips at tw, nothing pumps until tw+3000, and set_allowed drains then.
 * Keys pressed in the freeze are discarded; a key held through it stays down.
 * Then the 5 ending cutscenes are skipped and Esc quits from the title.
 */
function afterWin(ev: Events, tw: number): void {
  ev.tap(tw + 500, 'z').tap(tw + 1000, 'return').tap(tw + 1500, 'escape').tap(tw + 1800, 'space');
  ev.down(tw + 2000, 'right');
  ev.down(tw + 3000, 'return').up(tw + 3005, 'return'); // drained at tw+3000; the KEYUP is delivered
  ev.up(tw + 3500, 'right'); // delivered to the first ending cutscene (ignored)
  const skips = ['return', 'space', 'escape', 'return', 'space'] as const;
  for (let i = 0; i < 5; i++) ev.tap(tw + 3300 + 300 * i, skips[i]);
  ev.tap(tw + 3300 + 1500 + 600, 'escape'); // title: pygame.quit
}

const p18 = planFile(18);
if (p18) {
  const ev = enterGame(new Events());
  ev.add(planEvents(p18, T_GAME)); // held keys are released at it(n): inside the freeze
  afterWin(ev, it(p18.length - 1));
  out['lvl18-finish'] = sc('level 18 clear via --start-level, keys during the 3 s freeze, ending cutscenes, title, Esc', ev, { startLevel: 18, seed: 18 });
}

// --- Full run: title -> levels 1..18 -> ending -> title ------------------------
{
  // Plans start at a --start-level run's iteration 0. There, plan[0] (time
  // T_GAME) is pumped by the last cutscene poll, so the player updates of
  // iterations 0 and 1 both see plan[0]. In a real run, level L+1 starts the
  // iteration after next_level() ran; the pump of the clearing iteration comes
  // after next_level(), so it must already carry plan_{L+1}[0].
  const plans: Uint8Array[] = [];
  for (let l = 1; l <= 18; l++) {
    const p = planFile(l);
    if (!p) break;
    plans.push(p);
  }
  if (plans.length >= 2) {
    const ev = enterGame(new Events());
    const full: number[] = [];
    for (let i = 0; i < plans.length; i++) {
      const p = Array.from(plans[i]);
      p[p.length - 1] = i + 1 < plans.length ? plans[i + 1][0] : 0;
      full.push(...p);
    }
    ev.add(planEvents(Uint8Array.from(full), T_GAME));
    const name = plans.length === 18 ? 'full-run' : `run-lvl01-${String(plans.length).padStart(2, '0')}`;
    if (plans.length === 18) afterWin(ev, it(full.length - 1));
    else ev.tap(it(full.length + 30), 'escape').tap(it(full.length + 30) + 500, 'escape');
    out[name] = sc(`title, start, intro, levels 1-${plans.length} cleared in one game${plans.length === 18 ? ', win, ending, title, Esc' : ', Esc, Esc'}`, ev, { seed: 7 });
  }
}

if (process.argv[1]?.endsWith('make_scenarios.mjs')) {
  for (const [name, s] of Object.entries(out)) writeScenario(name, s);
  console.log(`wrote ${Object.keys(out).length} scenarios`);
}
