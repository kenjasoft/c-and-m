# quisseh&mawia — browser version

This project is a browser version of **quisseh&mawia** (2014-10-07, by quisseh).
The original is a pygame game for Windows: "a pure platform game about love, new beginnings, and gastrointestinal discomfort."

The game runs in the browser with Vite, TypeScript, and an HTML5 canvas.
It started as an exact port of the original Windows exe. It now has small fixes and improvements (see below).

## Play

1. Run `npm install`, then `npm run dev`.
2. Open the URL that Vite shows.
3. Click the page or press a key to start. The browser needs this click or key before it can play sound.

Press Esc on the title screen to quit. The screen then goes black. Click or press a key to start again.

## Controls

| Action | Keys |
|---|---|
| Move | arrow keys |
| Jump | z, x, space, up arrow key |
| Pause | enter (also numpad enter), p |
| Leave the level | esc (also in the pause screen) |

Letter keys follow the keyboard layout: "z" is the key labelled Z.
A held key does not repeat.
The game pauses when the window loses focus. Press enter or p to continue.

## Changes from the original

- The menu no longer crashes when Down and Return arrive at the same moment.
- Levels 16 and 18 give the full start freeze after each respawn.
- The game runs at 60 ticks per second (the original ran at 62.5), so each display frame shows one game step. The game is about 4 % slower.
- The canvas fills the window with whole-number pixel scaling.
- The game pauses on focus loss, and Esc works in the pause screen.
- Sounds start without extra delay.

## Build

- `npm run build` — type-check and build a static site into `dist/`.
- `npm run preview` — serve `dist/` on a local server.
- `npm run typecheck` — run `tsc` with no output.

The build uses relative paths. You can copy `dist/` to any static host, in any folder.

## Layout

- `src/engine/` — a small pygame and SDL 1.2 model (surfaces, sprites, events, clock, sound). It has no DOM code.
- `src/game/` — the game code, one file per original Python module.
- `src/web/` — the browser runtime: frame timing, input, audio, layout, and canvas output.
- `public/content/` — the original images and sounds, and the pre-rendered text atlas.

## Credits

The game, its art, and its sounds are by quisseh (copyright 2014, all rights reserved).
The original is freeware.
