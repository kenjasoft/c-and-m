#!/usr/bin/env python3
# Pack the oracle text bake (bake_text.py output) into the runtime atlas.
# Usage: python3 -I tools/oracle/pack_atlas.py oracle-out/text public/content/text
# Writes atlas.png (RGBA, one entry per row at x=0) and atlas.json.
# Each entry keeps the exact tostring(surf,'RGBA') bytes; "mode" tells the
# engine how SDL/pygame blits it:
#   "alpha"  per-pixel alpha (Blended; SRCALPHA flag 0x10000)
#   "key"    colorkey; key pixels are the ones with alpha 0 (Solid, and "")
#   "opaque" no alpha, no key (Shaded)
import hashlib, json, os, struct, sys, zlib

src, dst = sys.argv[1], sys.argv[2]
meta = json.load(open(os.path.join(src, 'text.json')))
blob = open(os.path.join(src, 'text.rgba'), 'rb').read()
SRCCOLORKEY, SRCALPHA = 0x1000, 0x10000

W = max(e['w'] for e in meta['entries'])
H = sum(e['h'] for e in meta['entries'])
canvas = bytearray(W * H * 4)
out = []
y = 0
for e in meta['entries']:
    if not e['blit_check']:
        sys.exit('entry %d failed the oracle blit check' % e['id'])
    w, h = e['w'], e['h']
    px = blob[e['offset']:e['offset'] + w * h * 4]
    flags = e['flags']
    if flags & SRCALPHA:
        mode = 'alpha'
    elif flags & SRCCOLORKEY:
        mode = 'key'
    else:
        mode = 'opaque'
    if mode == 'key':
        assert set(px[3::4]) <= {0, 255}
    elif mode == 'opaque':
        assert set(px[3::4]) == {255}
    for row in range(h):
        o = ((y + row) * W) * 4
        canvas[o:o + w * 4] = px[row * w * 4:(row + 1) * w * 4]
    out.append({'size': e['size'], 'text': e['text'], 'aa': e['aa'], 'fg': e['fg'], 'bg': e['bg'],
                'x': 0, 'y': y, 'w': w, 'h': h, 'mode': mode,
                'sha1': hashlib.sha1(px).hexdigest()})
    y += h

def png(w, h, rgba):
    raw = b''.join(b'\x00' + bytes(rgba[r * w * 4:(r + 1) * w * 4]) for r in range(h))
    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))

os.makedirs(dst, exist_ok=True)
open(os.path.join(dst, 'atlas.png'), 'wb').write(png(W, H, canvas))
json.dump({'source': 'tools/oracle/bake_text.py (pygame 1.9.1 + SDL_ttf 2.0.9 under Wine)',
           'width': W, 'height': H,
           'heights': {k: v for k, v in sorted(meta['heights'].items(), key=lambda kv: int(kv[0]))},
           'entries': out},
          open(os.path.join(dst, 'atlas.json'), 'w'), indent=1, ensure_ascii=True)
print('atlas %dx%d, %d entries' % (W, H, len(out)))
