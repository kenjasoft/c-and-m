// Software surfaces with SDL 1.2.13 / pygame 1.9.1 blit semantics.
// Pixels are Uint32 0xAARRGGBB (SDL ARGB8888 / XRGB8888 layout).
//
// Kinds (see FINDINGS.md "Blitting", "Images", "Correction: blits onto cutscene images"):
//   alpha  ARGB8888 + SRCALPHA (convert_alpha images, Blended text)
//   key    colorkey surface; the key pixels are those whose alpha byte is 0
//          (Solid text, the "" text). Other pixels have alpha byte 255.
//   opaque XRGB8888 / 8-bit without key (display, pygame.Surface((w,h)), Shaded text)
import { Rect } from './rect.ts';

export type SurfaceKind = 'alpha' | 'key' | 'opaque';

export class Surface {
  readonly w: number;
  readonly h: number;
  readonly px: Uint32Array;
  readonly kind: SurfaceKind;
  /**
   * Performance cache (PLAN.md rule 9: same output). `ver` counts mutations made
   * through blit() and fill(); px must not be written any other way after the
   * surface is first used as a blit source.
   */
  private ver = 0;
  private opaqueVer = -1;
  private opaqueRows: Uint32Array | null = null;

  constructor(w: number, h: number, kind: SurfaceKind = 'opaque', px?: Uint32Array) {
    this.w = w;
    this.h = h;
    this.kind = kind;
    this.px = px ?? new Uint32Array(w * h);
    if (this.px.length !== w * h) throw new Error('Surface: pixel buffer size mismatch');
  }

  get_width(): number { return this.w; }
  get_height(): number { return this.h; }
  get_size(): [number, number] { return [this.w, this.h]; }

  get_rect(opts?: { topleft?: readonly [number, number] }): Rect {
    const r = new Rect(0, 0, this.w, this.h);
    if (opts?.topleft) r.topleft = opts.topleft;
    return r;
  }

  /**
   * set_alpha(value, flags): surface alpha only affects blits FROM this surface.
   * The game calls it on the screen, which is never a blit source (FINDINGS.md "Blitting").
   */
  set_alpha(_value: number, _flags = 0): void {}

  /** fill((r,g,b)) on the whole surface. */
  fill(rgb: readonly [number, number, number]): void {
    const a = this.kind === 'alpha' ? 0xff000000 : 0;
    this.ver++;
    this.px.fill((a | (rgb[0] << 16) | (rgb[1] << 8) | rgb[2]) >>> 0);
  }

  /** get_at((x, y)) → [r, g, b, a]. Surfaces without an alpha mask report a = 255. */
  get_at(x: number, y: number): [number, number, number, number] {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) throw new Error('IndexError: pixel index out of range');
    const p = this.px[y * this.w + x];
    const a = this.kind === 'alpha' ? p >>> 24 : 255;
    return [(p >>> 16) & 255, (p >>> 8) & 255, p & 255, a];
  }

  /**
   * surface.blit(src, (x, y)) — surface.c surf_blit with SDL clipping.
   * Position values are truncated to ints (TwoIntsFromObj).
   */
  blit(src: Surface, pos: readonly [number, number] | Rect): void {
    let dx: number;
    let dy: number;
    if (pos instanceof Rect) {
      dx = pos.x;
      dy = pos.y;
    } else {
      dx = Math.trunc(pos[0]) + 0;
      dy = Math.trunc(pos[1]) + 0;
    }
    if (dx < -32768 || dx > 32767 || dy < -32768 || dy > 32767) {
      throw new Error('blit: position outside Sint16 range (not modelled)');
    }
    // Clip against the destination (SDL_LowerBlit / SDL_BlitSurface clipping).
    let sx = 0;
    let sy = 0;
    let w = src.w;
    let h = src.h;
    if (dx < 0) { sx = -dx; w += dx; dx = 0; }
    if (dy < 0) { sy = -dy; h += dy; dy = 0; }
    if (dx + w > this.w) w = this.w - dx;
    if (dy + h > this.h) h = this.h - dy;
    if (w <= 0 || h <= 0) return;

    this.ver++;
    if (this.kind === 'alpha') blitPygameAlpha(src, this, sx, sy, dx, dy, w, h);
    else blitSdl(src, this, sx, sy, dx, dy, w, h);
  }

  /**
   * For an 'alpha' surface whose every pixel has alpha 255: px & 0x00ffffff
   * (what blitSdl writes for each pixel). Otherwise null. Cached per version.
   */
  opaqueMasked(): Uint32Array | null {
    if (this.opaqueVer !== this.ver) {
      this.opaqueVer = this.ver;
      this.opaqueRows = null;
      const p = this.px;
      let all = this.kind === 'alpha';
      for (let i = 0; all && i < p.length; i++) if (p[i] >>> 24 !== 255) all = false;
      if (all) {
        const m = new Uint32Array(p.length);
        for (let i = 0; i < p.length; i++) m[i] = p[i] & 0x00ffffff;
        this.opaqueRows = m;
      }
    }
    return this.opaqueRows;
  }
}

/** SDL_BlitSurface onto a destination without an alpha mask (XRGB). */
function blitSdl(src: Surface, dst: Surface, sx: number, sy: number, dx: number, dy: number, w: number, h: number): void {
  const s = src.px;
  const d = dst.px;
  const sw = src.w;
  const dw = dst.w;
  // The kind is checked once per blit, not per pixel (Phase 5 performance; same output).
  const rows = src.kind === 'opaque' ? s : src.opaqueMasked();
  if (rows) {
    // An opaque source, or an alpha source with alpha 255 everywhere: row copies.
    for (let row = 0; row < h; row++) {
      const si = (sy + row) * sw + sx;
      d.set(rows.subarray(si, si + w), (dy + row) * dw + dx);
    }
    return;
  }
  if (src.kind === 'key') {
    for (let row = 0; row < h; row++) {
      let si = (sy + row) * sw + sx;
      let di = (dy + row) * dw + dx;
      for (const end = si + w; si < end; si++, di++) {
        const sp = s[si];
        if (sp >>> 24 !== 0) d[di] = sp & 0x00ffffff; // colorkey skip
      }
    }
    return;
  }
  for (let row = 0; row < h; row++) {
    let si = (sy + row) * sw + sx;
    let di = (dy + row) * dw + dx;
    for (const end = si + w; si < end; si++, di++) {
      const sp = s[si];
      const a = sp >>> 24;
      if (a === 255) {
        d[di] = sp & 0x00ffffff;
      } else if (a !== 0) { // alpha 0: skip
        // BlitRGBtoRGBPixelAlphaMMX (SDL_blit_A.c:364-436): d + ((s-d)*a >> 8).
        const dp = d[di];
        const dr = (dp >>> 16) & 255;
        const dg = (dp >>> 8) & 255;
        const db = dp & 255;
        const r = dr + (((((sp >>> 16) & 255) - dr) * a) >> 8);
        const g = dg + (((((sp >>> 8) & 255) - dg) * a) >> 8);
        const b = db + ((((sp & 255) - db) * a) >> 8);
        d[di] = ((dp & 0xff000000) | (r << 16) | (g << 8) | b) >>> 0;
      }
    }
  }
}

/**
 * pygame_AlphaBlit onto an ARGB + SRCALPHA destination (alphablit.c:149-156,
 * surface.h:276,290-306). Source alpha: per-pixel for 'alpha', key → 0 else
 * surface alpha 255 for 'key', 255 for 'opaque'.
 */
function blitPygameAlpha(src: Surface, dst: Surface, sx: number, sy: number, dx: number, dy: number, w: number, h: number): void {
  const s = src.px;
  const d = dst.px;
  for (let row = 0; row < h; row++) {
    let si = (sy + row) * src.w + sx;
    let di = (dy + row) * dst.w + dx;
    for (let i = 0; i < w; i++, si++, di++) {
      const sp = s[si];
      const sR = (sp >>> 16) & 255;
      const sG = (sp >>> 8) & 255;
      const sB = sp & 255;
      let sA: number;
      if (src.kind === 'alpha') sA = sp >>> 24;
      else if (src.kind === 'key') sA = (sp >>> 24) === 0 ? 0 : 255;
      else sA = 255;
      const dp = d[di];
      let dR = (dp >>> 16) & 255;
      let dG = (dp >>> 8) & 255;
      let dB = dp & 255;
      let dA = dp >>> 24;
      if (dA) {
        dR = (((sR - dR) * sA + sR) >> 8) + dR;
        dG = (((sG - dG) * sA + sG) >> 8) + dG;
        dB = (((sB - dB) * sA + sB) >> 8) + dB;
        dA = sA + dA - Math.trunc((sA * dA) / 255);
      } else {
        dR = sR;
        dG = sG;
        dB = sB;
        dA = sA;
      }
      d[di] = ((dA << 24) | (dR << 16) | (dG << 8) | dB) >>> 0;
    }
  }
}

/** transform.scale(img, (2w, 2h)): exact 2×2 pixel duplication (transform.c:351-420). */
export function scale2x(src: Surface): Surface {
  const w = src.w * 2;
  const h = src.h * 2;
  const out = new Uint32Array(w * h);
  for (let y = 0; y < src.h; y++) {
    const row = y * 2 * w;
    for (let x = 0; x < src.w; x++) {
      const p = src.px[y * src.w + x];
      const o = row + x * 2;
      out[o] = p;
      out[o + 1] = p;
      out[o + w] = p;
      out[o + w + 1] = p;
    }
  }
  return new Surface(w, h, src.kind, out);
}

/** transform.flip(img, xbool, ybool). */
export function flip(src: Surface, xflip: boolean | number, yflip: boolean | number): Surface {
  const { w, h } = src;
  const out = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = yflip ? h - 1 - y : y;
    for (let x = 0; x < w; x++) {
      const sx = xflip ? w - 1 - x : x;
      out[y * w + x] = src.px[sy * w + sx];
    }
  }
  return new Surface(w, h, src.kind, out);
}

/** pygame.image.tostring(surf, 'RGB'). */
export function toRGB(s: Surface): Uint8Array {
  const out = new Uint8Array(s.w * s.h * 3);
  for (let i = 0, o = 0; i < s.px.length; i++, o += 3) {
    const p = s.px[i];
    out[o] = (p >>> 16) & 255;
    out[o + 1] = (p >>> 8) & 255;
    out[o + 2] = p & 255;
  }
  return out;
}

/** pygame.image.tostring(surf, 'RGBA') for 'alpha' surfaces (image.c). */
export function toRGBA(s: Surface): Uint8Array {
  const out = new Uint8Array(s.w * s.h * 4);
  for (let i = 0, o = 0; i < s.px.length; i++, o += 4) {
    const p = s.px[i];
    out[o] = (p >>> 16) & 255;
    out[o + 1] = (p >>> 8) & 255;
    out[o + 2] = p & 255;
    out[o + 3] = s.kind === 'opaque' ? 255 : p >>> 24;
  }
  return out;
}

/** Build a surface from RGBA bytes (as stored in the text atlas / fixtures). */
export function fromRGBA(w: number, h: number, rgba: Uint8Array, kind: SurfaceKind): Surface {
  const px = new Uint32Array(w * h);
  for (let i = 0, o = 0; i < px.length; i++, o += 4) {
    px[i] = ((rgba[o + 3] << 24) | (rgba[o] << 16) | (rgba[o + 1] << 8) | rgba[o + 2]) >>> 0;
  }
  return new Surface(w, h, kind, px);
}

/**
 * `surface.get_at(pos) == (r, g, b)`: pygame 1.9.1 Color compares all 4 bytes and a
 * 3-tuple gets alpha 255 (color.c:1740-1766, base.c:386).
 */
export function colorEq(c: readonly number[], rgb: readonly [number, number, number]): boolean {
  return c[0] === rgb[0] && c[1] === rgb[1] && c[2] === rgb[2] && c[3] === 255;
}
