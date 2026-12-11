// pygame.font.Font backed by a pre-rendered text atlas (public/content/text/),
// baked from the original game's own font renderer. No glyph rendering happens
// at runtime, so only the strings in the atlas exist.
import { fromRGBA, Surface, type SurfaceKind } from './surface.ts';

export interface AtlasEntry {
  size: number;
  text: string;
  aa: number;
  fg: number[];
  bg: number[] | null;
  x: number;
  y: number;
  w: number;
  h: number;
  mode: SurfaceKind;
  sha1: string;
}

export interface AtlasJson {
  width: number;
  height: number;
  heights: Record<string, number>;
  entries: AtlasEntry[];
}

type Color = readonly number[];

export function textKey(size: number, text: string, aa: number, fg: Color, bg: Color | null): string {
  const c = (v: Color | null) => (v ? `${v[0]},${v[1]},${v[2]}` : '-');
  return `${size}|${aa ? 1 : 0}|${c(fg)}|${c(bg)}|${text}`;
}

export class TextAtlas {
  private readonly surfaces = new Map<string, Surface>();
  readonly heights: Record<string, number>;

  constructor(json: AtlasJson, rgba: Uint8Array) {
    if (rgba.length !== json.width * json.height * 4) throw new Error('TextAtlas: RGBA size mismatch');
    this.heights = json.heights;
    for (const e of json.entries) {
      const px = new Uint8Array(e.w * e.h * 4);
      for (let row = 0; row < e.h; row++) {
        const o = ((e.y + row) * json.width + e.x) * 4;
        px.set(rgba.subarray(o, o + e.w * 4), row * e.w * 4);
      }
      this.surfaces.set(textKey(e.size, e.text, e.aa, e.fg, e.bg), fromRGBA(e.w, e.h, px, e.mode));
    }
  }

  get(size: number, text: string, aa: number, fg: Color, bg: Color | null): Surface {
    const s = this.surfaces.get(textKey(size, text, aa, fg, bg));
    if (!s) throw new Error(`TextAtlas: no baked text for ${JSON.stringify({ size, text, aa, fg, bg })}`);
    return s;
  }
}

export class Font {
  constructor(private readonly atlas: TextAtlas, readonly size: number) {}

  /** font.render(text, antialias, color[, background]). The returned surface is shared; never draw onto it. */
  render(text: string, antialias: number | boolean, color: Color, background?: Color): Surface {
    return this.atlas.get(this.size, text, antialias ? 1 : 0, color, background ?? null);
  }

  get_height(): number {
    const h = this.atlas.heights[String(this.size)];
    if (h === undefined) throw new Error(`Font: no height for size ${this.size}`);
    return h;
  }
}
