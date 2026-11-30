# quisseh&mawia — browser port

This project is a browser port of **quisseh&mawia** (2014-10-07, by quisseh).
The original is a pygame game for Windows: "a pure platform game about love, new beginnings, and gastrointestinal discomfort."

The port uses Vite, TypeScript, and an HTML5 canvas.
It shows the same pixels, plays the same sounds, and uses the same timing and input as the original Windows exe.
Golden tests check every frame and every sound against the original game, which runs under Wine.

## Play

1. Run `npm install`, then `npm run dev`.
2. Open the URL that Vite shows.
3. Click the page or press a key to start. The browser needs this click before it can play sound.

Press Esc on the title screen to quit. The canvas then goes black. Click or press a key to start again.

## Controls

These are the controls from the original `README.txt`:

| Action | Keys |
|---|---|
| Move | arrow keys |
| Jump | z, x, space, up arrow key |
| Pause | enter, p |
| Quit | esc |

The game reads physical key positions, as the original does. On a non-US keyboard, use the keys at the US positions of z, x, and p.
A held key does not repeat.

## Build

- `npm run build` — type-check and build a static site into `dist/`.
- `npm run preview` — serve `dist/` on a local server.

The build uses relative paths. You can copy `dist/` to any static host, in any folder.
The build has no dev options and no test hooks.

## Dev options

These URL options work only with `npm run dev`:

| Option | Effect |
|---|---|
| `?lvl=N` | Start the game at level N. |
| `?seed=N` | Use a fixed random seed. |
| `?record=1` | On quit, download the session as a replay file (`qm-replay-*.json`). |
| `?perf=1` | Show the frame time in a small overlay. |

## Tests

- `npm test` (`npx vitest run`) — unit tests, then a headless replay of every scenario in `tests/fixtures/replays/` against the oracle goldens in `tests/fixtures/golden/`.
- `npm run e2e` (`npx playwright test`) — browser tests in the installed Chrome. They check every frame of every scenario on the canvas, the page, start and quit, the frame rate, the record and replay round trip, and the frame-time budget.
- `npx playwright test --project live --no-deps` — run only the live browser tests.
- `npm run typecheck` — run `tsc` with no output.

## Oracle tools

The oracle runs the original game code under Wine with Python 2.7 and pygame 1.9.1.
It records the reference frames and sounds.
It needs the original game in `reference/quissehandmawia/` and a Wine prefix in `~/.quisseh-oracle/`.

- `tools/oracle/setup_oracle.sh` — set up the Wine oracle.
- `tools/oracle/golden.sh [-j N] [name ...]` — record goldens for scenarios in `tests/fixtures/replays/`.
- `tools/oracle/run.sh harness.py --out DIR [--scenario FILE]` — run the original game with a replay file and record each frame hash.
- `tools/golden/run.sh tools/golden/make_scenarios.ts` — write the generated test scenarios.

To check a recorded session, copy the `qm-replay-*.json` file to `tests/fixtures/replays/`, then run `tools/oracle/golden.sh <name>` and `npm test`.

## Layout

- `src/engine/` — a pygame 1.9.1 and SDL 1.2 model with no DOM. It runs in Node and in the browser.
- `src/game/` — the game code, ported line by line from the original Python modules.
- `src/web/` — the browser runtime: frame loop, input, audio, recorder, and canvas output.
- `public/content/` — the original images and sounds, and the text atlas from the oracle.
- `tests/` — unit tests, golden replays, and Playwright tests.
- `tools/` — the oracle harness and the scenario tools.

## Credits

The game, its art, and its sounds are by quisseh (copyright 2014, all rights reserved).
The original is freeware.
