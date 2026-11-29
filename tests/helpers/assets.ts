import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decode } from 'fast-png';
import { TextAtlas, type AtlasJson } from '../../src/engine/font.ts';
import { loadConvertAlpha } from '../../src/engine/image.ts';
import type { AssetSource } from '../../src/engine/pg.ts';
import type { Surface } from '../../src/engine/surface.ts';
import { CONTENT } from './fixtures.ts';

let atlas: TextAtlas | null = null;

export function loadAtlas(): TextAtlas {
  if (!atlas) {
    const json = JSON.parse(readFileSync(join(CONTENT, 'text', 'atlas.json'), 'utf8')) as AtlasJson;
    const png = decode(readFileSync(join(CONTENT, 'text', 'atlas.png')));
    if (png.channels !== 4 || png.depth !== 8) throw new Error('atlas.png must be 8-bit RGBA');
    atlas = new TextAtlas(json, png.data as Uint8Array);
  }
  return atlas;
}

export class NodeAssets implements AssetSource {
  private readonly cache = new Map<string, Uint8Array>();
  private readonly surfaces = new Map<string, Surface>();
  get atlas(): TextAtlas { return loadAtlas(); }
  file(name: string): Uint8Array {
    let b = this.cache.get(name);
    if (!b) { b = new Uint8Array(readFileSync(join(CONTENT, name))); this.cache.set(name, b); }
    return b;
  }
  decoded(name: string): Surface {
    let s = this.surfaces.get(name);
    if (!s) { s = loadConvertAlpha(this.file(name)); this.surfaces.set(name, s); }
    return s;
  }
}
