# -*- coding: utf-8 -*-
# Dump JSON fixtures for the TS unit tests (PLAN.md Phase 1 step 4).
# Python 2.7.6 + the shipped pygame 1.9.1 under Wine.
#
# Usage: run.sh dump_fixtures.py --out DIR
# Writes DIR/{rect,rng,pymath,blend,images,levels,audio}.json and
# DIR/images.rgba (convert_alpha() RGBA of every PNG, unscaled, concatenated).
import sys, os, json, random, hashlib, glob, time

def winpath(p):
    return 'Z:' + p.replace('/', '\\') if p.startswith('/') else p

args = sys.argv[1:]
OUT = winpath(args[args.index('--out') + 1])
if not os.path.isdir(OUT):
    os.makedirs(OUT)
CONTENT = os.path.normpath(os.path.join(os.environ['QM_GAME_LIB'], '..', 'content'))

import pygame
from pygame.locals import Rect
pygame.mixer.pre_init(44100, -16, 2, 1024)   # main.py:7
pygame.init()
screen = pygame.display.set_mode((640, 480), 1)

def dump(name, obj):
    f = open(os.path.join(OUT, name), 'w')
    json.dump(obj, f, separators=(',', ':'), sort_keys=True)
    f.close()
    print 'wrote', name

def log(*a):
    print ' '.join(str(x) for x in a)

# ---------------------------------------------------------------- Rect ----
R = random.Random(1234)
def rnd_num():
    k = R.randint(0, 5)
    if k == 0: return R.randint(-40, 40)
    if k == 1: return R.uniform(-20, 20)
    if k == 2: return R.choice([0.3, -0.3, 0.6, -0.6, 7.9999, -7.9999, 8.0, -15.0, 0.5, -0.5, 2.5, -2.5])
    if k == 3: return R.randint(-2, 2) + R.random()
    if k == 4: return R.choice([0, 1, -1, 2, -2, 10, -10, 15, -15, 32, 240, 480, 640])
    return R.uniform(-1, 1)
def rnd_rect():
    return [R.randint(-60, 60), R.randint(-60, 60), R.choice([0, 0, 1, 2, 3]) if R.random() < 0.2 else R.randint(0, 50),
            R.choice([0, 1, 2]) if R.random() < 0.2 else R.randint(0, 50)]
def rt(r):
    return [r.x, r.y, r.w, r.h]

SETTERS = ['x', 'y', 'left', 'top', 'right', 'bottom', 'centerx', 'centery']
GETTERS = ['x', 'y', 'w', 'h', 'left', 'top', 'right', 'bottom', 'centerx', 'centery',
           'center', 'topleft', 'topright', 'bottomleft', 'bottomright', 'size']
cases = []
for i in range(6000):
    r0 = rnd_rect()
    r = Rect(*r0)
    op = R.choice(['move_ip', 'set', 'set_center', 'get', 'clamp_ip', 'colliderect', 'get_rect_topleft'])
    c = {'r': r0, 'op': op}
    try:
        if op == 'move_ip':
            a = [rnd_num(), rnd_num()]
            r.move_ip(a[0], a[1]); c['args'] = a; c['out'] = rt(r)
        elif op == 'set':
            name = R.choice(SETTERS); v = rnd_num()
            setattr(r, name, v); c['args'] = [name, v]; c['out'] = rt(r)
        elif op == 'set_center':
            v = [rnd_num(), rnd_num()]
            r.center = v; c['args'] = v; c['out'] = rt(r)
        elif op == 'get':
            name = R.choice(GETTERS); v = getattr(r, name)
            c['args'] = [name]; c['out'] = list(v) if isinstance(v, tuple) else v
        elif op == 'clamp_ip':
            o = [R.randint(-30, 30), R.randint(-30, 30), R.randint(0, 80), R.randint(0, 80)]
            r.clamp_ip(Rect(*o)); c['args'] = o; c['out'] = rt(r)
        elif op == 'colliderect':
            o = rnd_rect()
            if R.random() < 0.5:   # bias toward edge contact
                o[0] = r0[0] + R.choice([-o[2], -o[2] + 1, r0[2], r0[2] - 1, 0])
                o[1] = r0[1] + R.choice([-o[3], -o[3] + 1, r0[3], r0[3] - 1, 0])
            c['args'] = o; c['out'] = bool(r.colliderect(Rect(*o)))
        elif op == 'get_rect_topleft':
            s = pygame.Surface((r0[2], r0[3]))
            p = [R.randint(-100, 3000), R.randint(-100, 3000)]
            c['args'] = p; c['out'] = rt(s.get_rect(topleft=p))
    except Exception as e:
        c['error'] = '%s: %s' % (type(e).__name__, e)
    cases.append(c)
dump('rect.json', {'pygame': pygame.version.ver, 'cases': cases})

# ----------------------------------------------------------------- RNG ----
rng = {'note': 'random.seed(n); randint(0,3) x N; also random() x 64', 'seeds': []}
for seed in [0, 1, 2, 3, 42, 1234, 65535, 2 ** 31 - 1, 2 ** 32, 2 ** 32 + 7, 2 ** 53 + 1, 123456789012345678,
             2 ** 127 + 12345, 2 ** 128 - 1, 0xd3adbeefcafef00d1234567890abcdef]:  # 128-bit: browser seeds
    random.seed(seed)
    ri = [random.randint(0, 3) for _ in range(3000)]
    random.seed(seed)
    rf = [repr(random.random()) for _ in range(64)]
    rng['seeds'].append({'seed': str(seed), 'randint03': ''.join(str(x) for x in ri), 'random': rf})
dump('rng.json', rng)

# -------------------------------------------------------------- pymath ----
pm = []
for a in range(-100, 101):
    for b in [-480, -12, -7, -6, -3, -2, -1, 1, 2, 3, 6, 7, 12, 480]:
        pm.append([a, b, a / b, a % b])
for a in [-1000, -959, -481, -480, -479, -241, -240, 479, 480, 481, 959, 1000, -2880, -1440]:
    for b in [2, 480, 12, 6]:
        pm.append([a, b, a / b, a % b])
dump('pymath.json', {'note': '[a, b, a/b, a%b] with Python 2 ints', 'cases': pm})

# --------------------------------------------------------------- blend ----
# Source: per-pixel-alpha ARGB (convert_alpha), pixel (x,y) = (x, x, 255-x, a).
# Destination: the display surface, pixel (x,y) = (y, y, 255-y).
t0 = time.time()
src_rgb = []
dst_rgb = []
for y in range(256):
    for x in range(256):
        src_rgb.append(chr(x) + chr(x) + chr(255 - x))
        dst_rgb.append(chr(y) + chr(y) + chr(255 - y))
src_rgb = ''.join(src_rgb)
dst_surf = pygame.image.fromstring(''.join(dst_rgb), (256, 256), 'RGB').convert()
CHR = [chr(i) for i in range(256)]

def c_blit(s, d, a):
    # SDL_blit_A.c:1527-1572 BlitRGBtoRGBPixelAlpha (plain C), 32-bit unsigned.
    if a == 0: return d
    if a == 255: return (s & 0xffffff) | (d & 0xff000000)
    s1 = s & 0xff00ff; d1 = d & 0xff00ff
    d1 = (d1 + ((((s1 - d1) & 0xffffffff) * a & 0xffffffff) >> 8)) & 0xff00ff
    sg = s & 0xff00; dg = d & 0xff00
    dg = (dg + ((((sg - dg) & 0xffffffff) * a & 0xffffffff) >> 8)) & 0xff00
    return d1 | dg | (d & 0xff000000)

mmx_bad = 0
c_bad = 0
c_differs_from_mmx = 0
src_masks = None
for a in range(256):
    src = pygame.image.fromstring(''.join(src_rgb[i:i + 3] + CHR[a] for i in range(0, len(src_rgb), 3)),
                                  (256, 256), 'RGBA').convert_alpha()
    src_masks = list(src.get_masks())
    screen.blit(dst_surf, (0, 0))
    screen.blit(src, (0, 0))
    res = pygame.image.tostring(screen.subsurface((0, 0, 256, 256)), 'RGB')
    if a == 0:
        tt = ''.join(CHR[d] for d in range(256) for s in range(256))
    elif a == 255:
        tt = ''.join(CHR[s] for d in range(256) for s in range(256))
    else:
        tt = ''.join(CHR[d + (((s - d) * a) >> 8)] for d in range(256) for s in range(256))
    ok = res[0::3] == tt and res[1::3] == tt and res[2::3] == tt[::-1]
    if not ok:
        mmx_bad += 1
    # Plain C formula on the same pattern (only the diagnostic count).
    if 0 < a < 255:
        for d in range(0, 256):
            dp = (d << 16) | (d << 8) | (255 - d)
            for s in range(0, 256):
                sp = (s << 16) | (s << 8) | (255 - s) | (a << 24)
                cv = c_blit(sp, dp, a)
                m = d + (((s - d) * a) >> 8)
                mb = (255 - d) + ((((255 - s) - (255 - d)) * a) >> 8)
                if cv != ((m << 16) | (m << 8) | mb):
                    c_differs_from_mmx += 1
                    if not ok:
                        idx = (d * 256 + s) * 3
                        if [ord(ch) for ch in res[idx:idx + 3]] != [(cv >> 16) & 255, (cv >> 8) & 255, cv & 255]:
                            c_bad += 1
blend = {'src_masks': src_masks, 'dst_masks': list(screen.get_masks()),
         'alphas_tested': 256, 'pixels_per_alpha': 65536,
         'mmx_formula_mismatching_alphas': mmx_bad,
         'c_formula_cases_differing_from_mmx': c_differs_from_mmx,
         # The packed C blitter is RGB-equivalent to the MMX one (a borrow in the
         # upper field is always cancelled by the carry from the lower field), so
         # the output cannot (and need not) tell which one SDL selected.
         'formula_verified': mmx_bad == 0,
         'c_and_mmx_equivalent_on_pattern': c_differs_from_mmx == 0,
         'seconds': round(time.time() - t0, 1)}
log('blend:', blend)
dump('blend.json', blend)

# ----------------------------------------------------------- alphablit ----
# pygame_AlphaBlit: destination ARGB + SRCALPHA (a convert_alpha() surface, as
# the cutscene images are). Destination pixel (x,y) = (y, y, 255-y, dA).
# Source kinds: per-pixel alpha (x, x, 255-x, sA) for every sA; real Solid and
# Shaded text. Output: sha1 of tostring(dst, 'RGBA') after each blit, chained.
t0 = time.time()
DAS = [0, 1, 77, 128, 254, 255]
FONT = os.path.join(CONTENT, 'font.ttf')
solid = pygame.font.Font(FONT, 20).render('help', 0, (25, 25, 128))
shaded = pygame.font.Font(FONT, 16).render('                   PAUSED                   ', 1, (255, 255, 255), (25, 25, 128))
empty = pygame.font.Font(FONT, 16).render('', 1, (255, 255, 255))
ab = {'note': 'dst (y,y,255-y,dA) convert_alpha 256x256; src blitted at (0,0); chain = sha1 over per-blit sha1 hex',
      'dAs': DAS, 'per_pixel': {}, 'text': {},
      'text_rgba_sha1': {'solid': hashlib.sha1(pygame.image.tostring(solid, 'RGBA')).hexdigest(),
                         'shaded': hashlib.sha1(pygame.image.tostring(shaded, 'RGBA')).hexdigest(),
                         'empty': hashlib.sha1(pygame.image.tostring(empty, 'RGBA')).hexdigest()}}
srcs = []
for sA in range(256):
    srcs.append(pygame.image.fromstring(''.join(src_rgb[i:i + 3] + CHR[sA] for i in range(0, len(src_rgb), 3)),
                                        (256, 256), 'RGBA').convert_alpha())
dst_rgb_str = ''.join(dst_rgb)
for dA in DAS:
    dstr = ''.join(dst_rgb_str[i:i + 3] + CHR[dA] for i in range(0, len(dst_rgb_str), 3))
    chain = hashlib.sha1()
    for sA in range(256):
        d = pygame.image.fromstring(dstr, (256, 256), 'RGBA').convert_alpha()
        d.blit(srcs[sA], (0, 0))
        chain.update(hashlib.sha1(pygame.image.tostring(d, 'RGBA')).hexdigest())
    ab['per_pixel'][str(dA)] = chain.hexdigest()
    for name, s in (('solid', solid), ('shaded', shaded), ('empty', empty)):
        d = pygame.image.fromstring(dstr, (256, 256), 'RGBA').convert_alpha()
        d.blit(s, (3, 5))
        ab['text']['%s_%d' % (name, dA)] = hashlib.sha1(pygame.image.tostring(d, 'RGBA')).hexdigest()
ab['seconds'] = round(time.time() - t0, 1)
log('alphablit:', ab['seconds'], 's')
dump('alphablit.json', ab)

# -------------------------------------------------------------- images ----
blob = open(os.path.join(OUT, 'images.rgba'), 'wb')
off = 0
imgs = []
def h(surf):
    return hashlib.sha1(pygame.image.tostring(surf, 'RGBA')).hexdigest()
for path in sorted(glob.glob(os.path.join(CONTENT, '*.png'))):
    name = os.path.basename(path)
    raw = pygame.image.load(path)
    conv = raw.convert_alpha()
    data = pygame.image.tostring(conv, 'RGBA')
    blob.write(data)
    scaled = pygame.transform.scale(conv, (conv.get_width() * 2, conv.get_height() * 2))  # content.py:16
    alphas = sorted(set(ord(c) for c in data[3::4]))
    imgs.append({'name': name, 'w': conv.get_width(), 'h': conv.get_height(),
                 'loaded': {'bitsize': raw.get_bitsize(), 'flags': raw.get_flags(), 'masks': list(raw.get_masks()),
                            'colorkey': list(raw.get_colorkey()) if raw.get_colorkey() else None},
                 'converted': {'bitsize': conv.get_bitsize(), 'flags': conv.get_flags(), 'masks': list(conv.get_masks())},
                 'alphas': alphas, 'offset': off, 'sha1': h(conv),
                 'sha1_scaled': h(scaled),
                 'sha1_scaled_flip01': h(pygame.transform.flip(scaled, 0, 1)),
                 'sha1_scaled_flip10': h(pygame.transform.flip(scaled, 1, 0)),
                 'sha1_scaled_flip11': h(pygame.transform.flip(scaled, 1, 1)),
                 'scaled_flags': scaled.get_flags(), 'scaled_masks': list(scaled.get_masks())})
    off += len(data)
blob.close()
dump('images.json', {'note': 'RGBA of convert_alpha() (unscaled) in images.rgba at offset; sha1 over tostring RGBA',
                     'images': imgs})

# -------------------------------------------------------------- levels ----
KINDS = [((0, 0, 0), 'grey'), ((0, 200, 0), 'green'), ((255, 200, 0), 'orange'), ((255, 255, 0), 'yellow'),
         ((255, 0, 0), 'air'), ((0, 255, 255), 'clear'), ((0, 255, 0), 'finish'), ((178, 0, 255), 'spring'),
         ((255, 159, 143), 'air+yellow'), ((165, 255, 127), 'air+green'), ((255, 0, 220), 'air+spring')]   # level.py:16-40
levels = []
n = 1
while os.path.exists(os.path.join(CONTENT, 'lvl%d.png' % n)):
    surf = pygame.image.load(os.path.join(CONTENT, 'lvl%d.png' % n)).convert_alpha()   # level.py:8
    tiles = []
    near = 0
    for y in range(surf.get_height()):
        for x in range(surf.get_width()):
            color = surf.get_at((x, y))
            for rgb, kind in KINDS:
                if color == rgb:
                    tiles.append([x, y, kind])
            if tuple(color)[:3] in [k[0] for k in KINDS] and tuple(color)[3] != 255:
                near += 1
    levels.append({'lvl': n, 'w': surf.get_width(), 'h': surf.get_height(), 'tiles': tiles,
                   'rgb_match_with_alpha_not_255': near})
    n += 1
dump('levels.json', {'note': 'tiles from Color == 3-tuple (exact RGBA, A=255), row-major order', 'levels': levels})

# --------------------------------------------------------------- audio ----
snd = []
for path in sorted(glob.glob(os.path.join(CONTENT, '*.wav'))):
    s = pygame.mixer.Sound(path)
    s.set_volume(0.5)
    snd.append({'name': os.path.basename(path), 'length_s': repr(s.get_length()), 'volume_after_0_5': repr(s.get_volume())})
dump('audio.json', {'mixer_init': list(pygame.mixer.get_init() or ()), 'num_channels': pygame.mixer.get_num_channels(),
                    'sounds': snd})
pygame.quit()
