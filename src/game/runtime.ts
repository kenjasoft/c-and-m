// One launch of the game. Every Python module is a factory that runs once per
// Runtime, so module globals (sprites.frame) and class attributes
// (Player.groups, Platform.greyimages, ...) reset on relaunch (PLAN.md Phase 3).
// No DOM access here.
import type { MixerBackend } from '../engine/mixer.ts';
import { PG, type AssetSource } from '../engine/pg.ts';
import { PyRandom } from '../engine/random.ts';
import { Scheduler } from '../engine/scheduler.ts';
import type { Surface } from '../engine/surface.ts';
import { content_module } from './content.ts';
import { cutscene_module } from './cutscene.ts';
import { game_module } from './game.ts';
import { level_module } from './level.ts';
import { main_module } from './main.ts';
import { menu_module } from './menu.ts';
import { sprites_module } from './sprites.ts';
import { titlescreen_module } from './titlescreen.ts';

export interface RuntimeOptions {
  /** random.seed(seed). Production uses 128 random bits, like Python's urandom seeding. */
  seed: number | bigint;
  /**
   * Debug hook, same as tools/oracle/harness.py --start-level: before the first
   * Game.main_loop iteration, set `lvl = N` and call redo_level(). Not in the original game.
   */
  startLevel?: number | null;
}

export class Runtime {
  readonly pg: PG;
  /** The process-wide Python `random` module state. */
  readonly random: PyRandom;
  readonly startLevel: number | null;
  /** harness.py `_hooked`: the start-level hook fires for the first Game only. */
  startLevelHooked = false;
  /** Performance cache for content.load_image (scaled results; callers get copies). */
  readonly imageCache = new Map<string, Surface>();

  // Modules, built in Python import order (main → titlescreen → game → cutscene,
  // content, sprites, level; menu).
  readonly content: ReturnType<typeof content_module>;
  readonly sprites: ReturnType<typeof sprites_module>;
  readonly level: ReturnType<typeof level_module>;
  readonly cutscene: ReturnType<typeof cutscene_module>;
  readonly game: ReturnType<typeof game_module>;
  readonly menu: ReturnType<typeof menu_module>;
  readonly titlescreen: ReturnType<typeof titlescreen_module>;
  readonly main: ReturnType<typeof main_module>;

  constructor(assets: AssetSource, backend: MixerBackend, opts: RuntimeOptions) {
    this.pg = new PG(assets, backend);
    this.random = new PyRandom(opts.seed);
    this.startLevel = opts.startLevel ?? null;
    this.content = content_module(this);
    this.sprites = sprites_module(this);
    this.level = level_module(this);
    this.cutscene = cutscene_module(this);
    this.game = game_module(this);
    this.menu = menu_module(this);
    this.titlescreen = titlescreen_module(this);
    this.main = main_module(this);
  }

  /** A scheduler that runs `main.main()` (the cx_Freeze `__main__`: `import main; main.main()`). */
  start(): Scheduler {
    return new Scheduler(this.pg.vc, this.main.main());
  }
}
