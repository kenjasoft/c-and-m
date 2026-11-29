// Python builtins the game uses that are not pygame.
import { SystemExit } from '../engine/scheduler.ts';

/** The `sys` module: sys.exit() raises SystemExit. */
export const sys = {
  exit(code: unknown = null): never {
    throw new SystemExit(code);
  },
};
