# c&m

<p>
  <img src="readme-assets/c-and-m-title.png" alt="c&m title screen" width="360">&nbsp;&nbsp;&nbsp;&nbsp;
  <img src="readme-assets/c-and-m-level.png" alt="m jumps between floating yellow blocks in level 9" width="360">
</p>

A pure platform game about love, new beginnings, and gastrointestinal discomfort.
It runs in the browser, written in TypeScript with [Vite](https://vite.dev/) and an
HTML5 canvas.

c&m is the first game I ever made. I made it as a gift for my then girlfriend, now
wife.

I released c&m (under the pseudonym "quisseh") in 2014 as a freeware Windows game,
written in Python 2.7 with the pygame library. This project is a rewrite of that game
for the browser. The game code keeps the shape of the Python modules, and runs on a
small TypeScript model of the pygame API (`src/engine/`). This version also has some
bug fixes and quality-of-life changes.

---

## Controls

| Key | Title screen | In a level |
|-----|--------------|------------|
| **Arrow keys** | Up/Down: select an entry | Left/Right: move; Up: jump |
| **z**, **x**, **Space** | - | Jump |
| **Enter** | Confirm | Pause / continue |
| **p** | - | Pause / continue |
| **Esc** | Quit the game | Back to the title screen (also from the pause screen) |

In a scene with text, **Enter**, **Space**, or **Esc** goes to the next scene.

Letter keys follow the keyboard layout: **z** is the key labelled Z. Other keys use
their position. Numpad **Enter** works as **Enter**. A held key does not repeat.

When the page loses focus or the tab is hidden, a running level pauses. Press
**Enter** or **p** to continue.

---

## Building and Running

### Requirements

- [Node.js](https://nodejs.org/) 22 (tested with 22.9) and npm.
- A current desktop browser with Web Audio (Chrome, Firefox, Safari, or Edge).

### Install

```bash
npm install
```

This installs Vite 6.4, TypeScript 5.9, and `fast-png` (the PNG decoder for the images,
the level maps, and the text atlas).

### Run

```bash
npm run dev         # starts the Vite dev server
```

Open the URL that Vite shows, then click the page or press a key to start. The
browser needs this first click or key before it can play sound.

### Build

```bash
npm run build       # type check, then a static build into dist/
npm run preview     # serves dist/ on a local server
npm run typecheck   # type check only (tsc --noEmit)
```

The build uses relative paths. You can copy `dist/` to any static host, in any folder.

---

## Project Structure

```
c-and-m/
├── index.html            The page: the canvas and the "click to play" hint
├── src/
│   ├── main.ts           Asset preload, click gate, animation loop, keyboard, auto-pause, quit
│   ├── engine/           A model of the pygame API (no DOM access)
│   │   ├── surface.ts       Software surfaces: blit, fill, color keys, alpha, flip, scale
│   │   ├── display.ts       The 640x480 screen and flip()
│   │   ├── image.ts         PNG load and convert_alpha()
│   │   ├── font.ts          Text from the baked text atlas
│   │   ├── events.ts        Key events and the event queue
│   │   ├── mixer.ts         Sounds and the mixer backend interface
│   │   ├── time.ts          Virtual clock, wait(), and Clock.tick()
│   │   ├── scheduler.ts     Runs the game generator against virtual time
│   │   ├── rect.ts          Rect (integer rectangle math)
│   │   ├── sprite.ts        Sprite and OrderedUpdates
│   │   ├── random.ts        Mersenne Twister random numbers
│   │   ├── pymath.ts        Integer division and modulo helpers
│   │   └── pg.ts            The "pygame" object the game uses
│   ├── game/             The game
│   │   ├── runtime.ts       One launch of the game: builds every module
│   │   ├── main.ts          Opens the screen, starts the title screen
│   │   ├── titlescreen.ts   Title screen, menu actions, help, credits
│   │   ├── menu.ts          The text menu
│   │   ├── game.ts          Game loop, camera, level flow, pause, scenes, ending
│   │   ├── sprites.ts       Player, blocks, springs, and c
│   │   ├── level.ts         Builds a level from its lvl-N.png map
│   │   ├── cutscene.ts      Text and picture scenes
│   │   ├── content.ts       Image and sound loading
│   │   └── py.ts            Python built-ins the game uses
│   └── web/              The browser runtime
│       ├── assets.ts        Preloads every file before the gate opens (and lists them)
│       ├── audio.ts         Web Audio backend for the mixer
│       ├── input.ts         Browser keys to SDL key numbers
│       ├── timeline.ts      Real time to virtual time
│       ├── presenter.ts     Puts each frame on the canvas
│       └── layout.ts        Scales the canvas to fit the window
├── public/content/       Images, sounds, level maps, and text/ (the baked text atlas)
├── readme-assets/        Screenshots for this README
├── LICENSE               The MIT license (code only; see License below)
├── vite.config.ts
└── tsconfig.json
```

---

## Editing Levels

Each level is a small PNG in `public/content/`, `lvl-1.png` to `lvl-18.png`. One pixel
is one 32x32 tile in the game. Each map is 20 pixels wide (one screen); the height sets
the length of the level. The color of a pixel selects the object:

| RGB | Object |
|-----|--------|
| `0, 0, 0` | Grey stone |
| `255, 200, 0` | Orange dirt |
| `0, 200, 0` | Green grass |
| `255, 255, 0` | Yellow falling block |
| `178, 0, 255` | Spring |
| `255, 0, 0` | Red leaves |
| `0, 255, 255` | Invisible wall |
| `255, 159, 143` | Red leaves and a yellow falling block |
| `165, 255, 127` | Red leaves and green grass |
| `255, 0, 220` | Red leaves and a spring |
| `0, 255, 0` | c (the goal; reach it to finish the game) |

A fully transparent pixel, or any other color, is empty space. Some level rules are in
the code, not in the map:

- The start position of m for each level is in `Game.redo_level` in `src/game/game.ts`
  (level 1 also in `Game.__init__`).
- The scrolling levels are fixed in `Camera.update` in `src/game/game.ts`.
- The sky changes to `sky-2.png` at level 7 and to `sky-3.png` at level 13, in
  `Game.redo_level`.
- The game shows the ending when the next level map does not exist. A new level after
  18 needs a start position in `Game.redo_level`.

A new file in `public/content/` must also go into `PNG_FILES` or `WAV_FILES` in
`src/web/assets.ts`, because the game preloads only the files in those lists.

---

## Technical Notes

These may be useful if you use this project as a reference for your own browser game.

### Video

- All drawing goes into a software framebuffer: a 640x480 `Uint32Array` of XRGB
  pixels (`src/engine/surface.ts`). The engine does blits, fills, color keys, alpha,
  flips, and scaling in software.
- `display.flip()` copies the framebuffer. The browser puts the last flipped frame on
  the canvas with one `putImageData` call per animation frame. No game content is
  drawn with the Canvas 2D API.
- The canvas is 640x480. A CSS transform centers it and scales it to fill the
  window, with `image-rendering: pixelated` (`src/web/layout.ts`). Each game pixel
  becomes a whole number of device pixels, so all pixels have the same size at any
  display scaling (100%, 125%, 150%, Retina). A window smaller than 640x480 device
  pixels gets a smaller, non-integer scale. The page updates the scale when the
  window size or the display scaling changes.
- The art files are at half size. `content.load_image` scales each image by 2, once
  per launch, and keeps the result in a cache. Every PNG is decoded at page load,
  before the "click to play" gate.

### Text

- The game ships no font file. Each string the game draws is baked into
  `public/content/text/atlas.png`, with its position in `text/atlas.json`.
  `fillText` is never used for game text.
- Only the strings in the atlas exist. The tool that baked the atlas is not in this
  repo, so a new or changed string needs that tool first.

### Timing

- Code that waits (a level, a pause, a scene, a menu) is a generator. A wait
  `yield`s a sleep request with a virtual time.
- `Scheduler.runUntil(target)` runs the game until its next sleep is after the target
  time. `src/web/timeline.ts` maps real time to virtual time on each animation frame.
- The game loop runs at 60 ticks per second (`clock.tick(60)`). On a 60 Hz display,
  each frame shows exactly one tick; on a 120 Hz display, every second frame does.
  At most 4 ticks run per animation frame, so a stall never causes a catch-up spiral.
  While the tab is hidden, virtual time stops.

### Math

- The game code uses Python 2 integer math: floor division and modulo through
  `pyDiv` / `pyMod` (`src/engine/pymath.ts`). `Rect` stores whole numbers only.
- Random numbers come from a Python-style Mersenne Twister (`src/engine/random.ts`),
  with a new random seed at each launch. The game uses them to pick block images.

### Audio

- `src/web/audio.ts` is a Web Audio backend for the engine mixer, with 8 sound
  channels. A sound that starts when all channels are busy is dropped. The game has
  no music.
- The `AudioContext` starts inside the first click or key press, because browsers
  block sound before a user gesture. If the audio fails to load, the game runs
  without sound.

### Input

- Letter keys come from `KeyboardEvent.key`, so they follow the keyboard layout. Other
  keys come from `KeyboardEvent.code`.
- Key repeat is off. When the page loses focus, the game receives a key-up for each
  held key, so no key stays down. On macOS, a key-up of **Cmd** also releases the
  other held keys, because the browser sends no key-up for them while **Cmd** is down.
- Browser shortcuts (with **Ctrl**, **Cmd**, or **Alt**) and the function keys keep
  working while the game runs.

### Program Flow

- Each module in `src/game/` is a factory function. A `Runtime` builds all of them for
  one launch. A quit and restart builds a new `Runtime`, so all game state resets.
- An uncaught error ends the launch like a quit (black screen), and goes to the
  browser console.

---

## Credits

The game, its art, and its sounds are by kenjasoft. The graphics were drawn in
Paint.NET. The sounds were made in Bfxr and Audacity.

The game text uses the font "Press Start K" by codeman38
([zone38.net](http://www.zone38.net/font/)). The text is baked into images; the font
file is not shipped.

---

## License

The code is under the MIT license. This covers `src/`, `index.html`, the config
files, and this README. See [LICENSE](LICENSE).

The art, sounds, and level maps in `public/content/` and the screenshots in
`readme-assets/` are © 2014 kenjasoft, all rights reserved.

The baked text images in `public/content/text/` are rendered with the "Press Start K"
font. That font has its own license from codeman38
([license.txt](http://www.zone38.net/font/license.txt)), which allows its use in free
and commercial projects.
