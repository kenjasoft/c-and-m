// Preloads every asset before the gate opens (PLAN.md Phase 5: no load hitches).
import { decode } from 'fast-png';
import { TextAtlas, type AtlasJson } from '../engine/font.ts';
import { loadConvertAlpha } from '../engine/image.ts';
import type { AssetSource } from '../engine/pg.ts';
import type { Surface } from '../engine/surface.ts';

export const PNG_FILES = [
  'clear.png', 'credits.png', 'cutscene.png', 'green.png', 'grey.png', 'heart.png', 'help.png',
  'lvl1.png', 'lvl2.png', 'lvl3.png', 'lvl4.png', 'lvl5.png', 'lvl6.png', 'lvl7.png', 'lvl8.png', 'lvl9.png',
  'lvl10.png', 'lvl11.png', 'lvl12.png', 'lvl13.png', 'lvl14.png', 'lvl15.png', 'lvl16.png', 'lvl17.png', 'lvl18.png',
  'mawia-jump.png', 'mawia-run1.png', 'mawia-run2.png', 'mawia-stand.png', 'orange.png', 'purple.png',
  'quisseh1.png', 'quisseh2.png', 'quissehmawia.png', 'red.png', 'sky1.png', 'sky2.png', 'sky3.png',
  'title.png', 'yellow.png',
];
export const WAV_FILES = ['die.wav', 'jump.wav', 'next.wav', 'pause.wav', 'select.wav', 'spring.wav', 'squish.wav', 'start.wav'];

async function fetchBytes(base: string, name: string): Promise<Uint8Array> {
  const r = await fetch(base + name);
  if (!r.ok) throw new Error(`fetch ${name}: HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

export class BrowserAssets implements AssetSource {
  private constructor(
    private readonly files: Map<string, Uint8Array>,
    readonly atlas: TextAtlas,
    private readonly surfaces: Map<string, Surface>,
  ) {}

  static async load(base = './content/'): Promise<BrowserAssets> {
    const names = [...PNG_FILES, ...WAV_FILES];
    const [bytes, json, atlasPng] = await Promise.all([
      Promise.all(names.map((n) => fetchBytes(base, n))),
      fetch(base + 'text/atlas.json').then((r) => r.json() as Promise<AtlasJson>),
      fetchBytes(base, 'text/atlas.png'),
    ]);
    const png = decode(atlasPng);
    if (png.channels !== 4 || png.depth !== 8) throw new Error('atlas.png must be 8-bit RGBA');
    const files = new Map<string, Uint8Array>();
    names.forEach((n, i) => files.set(n, bytes[i]));
    // Decode every PNG now, before the gate opens, so no launch decodes in a frame.
    const surfaces = new Map<string, Surface>();
    for (const n of PNG_FILES) surfaces.set(n, loadConvertAlpha(files.get(n)!));
    return new BrowserAssets(files, new TextAtlas(json, png.data as Uint8Array), surfaces);
  }

  /** The shared decoded image (never modified; image.load hands out copies). A missing file throws. */
  decoded(name: string): Surface {
    const s = this.surfaces.get(name);
    if (!s) throw new Error(`No such file: ${name}`);
    return s;
  }

  /** A missing file throws, like a failed open (lvl19.png → ending()). */
  file(name: string): Uint8Array {
    const b = this.files.get(name);
    if (!b) throw new Error(`No such file: ${name}`);
    return b;
  }
}
