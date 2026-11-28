# -*- coding: utf-8 -*-
# Bake every game text render with the real pygame 1.9.1 + SDL_ttf 2.0.9
# (PLAN.md Phase 1 step 4, Appendix B). Python 2.7.6 under Wine.
#
# Usage: run.sh bake_text.py --out DIR [--manifest FILE]
# Outputs:
#   DIR/text.json  per entry: manifest fields + w, h, bitsize, flags, masks,
#                  colorkey, offset (into text.rgba), blit_check;
#                  plus Font.get_height() per size.
#   DIR/text.rgba  concatenated tostring(surf, 'RGBA') of every entry.
#                  tostring maps a colorkey to alpha 0 (image.c:345,472), so
#                  this is the ARGB-equivalent of Blended, Shaded and Solid.
# Self-check: each surface is blitted onto a patterned display-format
# surface; the result must equal d + ((s-d)*a >> 8) (a=0 skip, a=255 copy)
# using the RGBA dump. Exit code 1 on any mismatch.
import sys, os, json

def winpath(p):
    return 'Z:' + p.replace('/', '\\') if p.startswith('/') else p

HERE = os.path.dirname(os.path.abspath(__file__))
args = sys.argv[1:]
opts = {'--out': None, '--manifest': os.path.join(HERE, 'text_manifest.json')}
for i in range(0, len(args), 2):
    opts[args[i]] = winpath(args[i + 1])
OUT = opts['--out']
if not OUT:
    raise SystemExit('--out is required')
if not os.path.isdir(OUT):
    os.makedirs(OUT)

import pygame
pygame.init()
screen = pygame.display.set_mode((640, 480), 1)   # main.py:12 flags (BLEND_RGB_ADD == 1)
GAME_LIB = os.environ['QM_GAME_LIB']
FONT = os.path.normpath(os.path.join(GAME_LIB, '..', 'content', 'font.ttf'))

manifest = json.load(open(opts['--manifest']))
fonts = {}
def font(size):
    if size not in fonts:
        fonts[size] = pygame.font.Font(FONT, size)
    return fonts[size]

def pattern(w, h):
    s = pygame.Surface((w, h))          # display format, no alpha (like cutscene.py:12)
    rows = []
    for y in range(h):
        for x in range(w):
            rows.append(chr((x * 7 + y * 3) & 255) + chr((x * 5 + y * 11) & 255) + chr((x * 13 + y) & 255))
    s.blit(pygame.image.fromstring(''.join(rows), (w, h), 'RGB'), (0, 0))
    return s

def expect(bg, rgba):
    out = []
    for i in range(len(rgba) // 4):
        a = ord(rgba[i * 4 + 3])
        for c in range(3):
            d = ord(bg[i * 3 + c]); s = ord(rgba[i * 4 + c])
            if a == 0: v = d
            elif a == 255: v = s
            else: v = d + (((s - d) * a) >> 8)
            out.append(chr(v))
    return ''.join(out)

blob = open(os.path.join(OUT, 'text.rgba'), 'wb')
offset = 0
result = {'font': 'font.ttf', 'heights': {}, 'display': {
    'bitsize': screen.get_bitsize(), 'masks': list(screen.get_masks())}, 'entries': []}
for size in manifest['heights']:
    result['heights'][str(size)] = font(size).get_height()

bad = 0
for e in manifest['entries']:
    text = e['text'] if e['unicode'] else e['text'].encode('ascii')
    fg = tuple(e['fg'])
    if e['bg'] is None:
        surf = font(e['size']).render(text, e['aa'], fg)
    else:
        surf = font(e['size']).render(text, e['aa'], fg, tuple(e['bg']))
    w, h = surf.get_size()
    rgba = pygame.image.tostring(surf, 'RGBA')
    blob.write(rgba)
    bg = pattern(w, h)
    before = pygame.image.tostring(bg, 'RGB')
    bg.blit(surf, (0, 0))
    after = pygame.image.tostring(bg, 'RGB')
    ok = after == expect(before, rgba)
    if not ok:
        bad += 1
    r = dict(e)
    r.update({'w': w, 'h': h, 'bitsize': surf.get_bitsize(), 'flags': surf.get_flags(),
              'masks': list(surf.get_masks()), 'colorkey': list(surf.get_colorkey()) if surf.get_colorkey() else None,
              'offset': offset, 'blit_check': ok})
    if surf.get_bitsize() == 8:
        r['palette_len'] = len(surf.get_palette())
    offset += len(rgba)
    result['entries'].append(r)
    print '%2d %-5s %3dx%-3d %2dbit size%-2d %r' % (e['id'], 'ok' if ok else 'FAIL', w, h, surf.get_bitsize(), e['size'], text)
blob.close()
result['bytes'] = offset
json.dump(result, open(os.path.join(OUT, 'text.json'), 'w'), indent=1, sort_keys=True)
print 'heights', result['heights']
print 'entries=%d bytes=%d blit_check_failures=%d' % (len(result['entries']), offset, bad)
pygame.quit()
sys.exit(1 if bad else 0)
