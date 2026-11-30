# -*- coding: utf-8 -*-
# Reference oracle harness (PLAN.md Phase 1, step 4). Python 2.7.6 under Wine.
#
# Runs the shipped game's own bytecode (game/lib/*.pyc, extracted from the exe
# by setup_oracle.sh) with the real pygame 1.9.1 / SDL 1.2.13 binaries. Time and
# input are virtual and scripted; every display.flip() is hashed.
#
# Usage (via run.sh):
#   run.sh harness.py --out DIR [--replay FILE] [--frames N] [--seed N]
#                     [--start-level N] [--dump all|I,J,K] [--audio]
#                     [--grab every:N,I,J,K]
#   run.sh harness.py --out DIR --scenario FILE [--dump ...] [--grab ...]
#
# Scenario file (tests/fixtures/replays/*.json, PLAN.md Phase 4):
#   {"seed": N, "startLevel": N|null, "frames": N|null, "events": [replay events]}
# It sets --seed, --start-level, --frames and the replay. Explicit options that
# come after --scenario override it.
#
# Outputs in DIR:
#   frames.txt  "flipIndex vtime sha1(RGB)[:16]" per flip (flipIndex from 0)
#   sounds.txt  "vtime name" per Sound.play() call
#   events.txt  "vtime kind detail" for quit/exit/end markers
#   renders.json every distinct Font.render() call (for manifest coverage)
#   meta.json   seed, display format, versions
#   rgb/NNNNNN.rgb raw 640x480 RGB of dumped flips
#   grabs.txt   with --grab (Phase 6 visual check): after the real flip, read
#               the game window back through GDI (wingdi.py) and compare it
#               with the display surface: "flipIndex vtime same|DIFF:n"
#   grab/NNNNNN.rgb the window pixels of the listed flips I,J,K and of every DIFF
#
# Replay file: JSON list of {"t": ms, "type": "down"|"up"|"quit", "key": name}
# where name is a pygame K_ suffix ("z", "return", "up", "escape", ...) or an
# SDLKey number. A scenario "seed" may be a decimal string (128-bit browser seeds).
#
# Event model (FINDINGS.md "Input"; must match src/engine in the TS port):
#   - Scripted OS events with t <= vtime are processed only at a pump.
#   - At a pump each key event updates the key state; it is dropped if it does
#     not change the state; it is queued only if its type is allowed and the
#     queue holds fewer than 127 events.
#   - event.get() = pump + take all; event.pump() = pump;
#     event.wait() = loop { pump; take one; else vtime += 10 }.
#   - set_allowed(None): ignore all types, then pump + empty the queue.
#     set_allowed([a, b, ...]): per type in order: enable, pump, empty queue.
#   - time.wait(ms): vtime += ms, no pump.
#   - Clock.tick(fps): endtime = int(1000/fps) (16 for 60);
#     delay = max(0, endtime - (vtime - last_tick)); vtime += delay;
#     last_tick = vtime.
import sys, os, json, hashlib

def winpath(p):
    # Wine maps the Unix root to Z:.
    if p.startswith('/'):
        return 'Z:' + p.replace('/', '\\')
    return p

def parse_args(argv):
    a = {'out': None, 'replay': None, 'frames': None, 'seed': 0,
         'start_level': None, 'dump': None, 'audio': False,
         'scenario': None, 'events': None, 'grab': None}
    i = 0
    while i < len(argv):
        k = argv[i]
        if k == '--audio':
            a['audio'] = True; i += 1; continue
        if i + 1 >= len(argv):
            raise SystemExit('missing value for ' + k)
        v = argv[i + 1]
        if k == '--out': a['out'] = winpath(v)
        elif k == '--replay': a['replay'] = winpath(v)
        elif k == '--frames': a['frames'] = int(v)
        elif k == '--seed': a['seed'] = int(v)
        elif k == '--start-level': a['start_level'] = int(v)
        elif k == '--dump': a['dump'] = v
        elif k == '--grab': a['grab'] = v
        elif k == '--scenario':
            a['scenario'] = winpath(v)
            sc = json.load(open(a['scenario']))
            a['seed'] = int(sc.get('seed', 0))
            a['start_level'] = sc.get('startLevel')
            a['frames'] = sc.get('frames')
            a['events'] = sc['events']
        else: raise SystemExit('unknown option ' + k)
        i += 2
    if not a['out']:
        raise SystemExit('--out is required')
    return a

ARGS = parse_args(sys.argv[1:])
GAME_LIB = os.environ.get('QM_GAME_LIB')
if not GAME_LIB:
    raise SystemExit('QM_GAME_LIB is not set (use run.sh)')
OUT = ARGS['out']
if not os.path.isdir(OUT):
    os.makedirs(OUT)
if ARGS['dump'] and not os.path.isdir(os.path.join(OUT, 'rgb')):
    os.makedirs(os.path.join(OUT, 'rgb'))

# --- RNG: seed before any game module is imported -------------------------
import random
random.seed(ARGS['seed'])

import pygame
import pygame.locals as PL

class StopRun(Exception):
    pass

class VState(object):
    vtime = 0
    flips = 0
    queue = []          # SDL event queue (allowed events only)
    allowed = set(range(0, 32))
    keystate = [0] * 323   # SDLK_LAST
    script = []         # pending scripted OS events, sorted by t
    script_pos = 0
S = VState()
S.allowed.discard(PL.SYSWMEVENT)   # SDL_events.c:240

frames_f = open(os.path.join(OUT, 'frames.txt'), 'w')
sounds_f = open(os.path.join(OUT, 'sounds.txt'), 'w')
events_f = open(os.path.join(OUT, 'events.txt'), 'w')

def mark(kind, detail=''):
    events_f.write('%d %s %s\n' % (S.vtime, kind, detail))
    events_f.flush()

# --- Replay ---------------------------------------------------------------
RAW_REPLAY = None
if ARGS['replay']:
    RAW_REPLAY = json.load(open(ARGS['replay']))
elif ARGS['events'] is not None:
    RAW_REPLAY = ARGS['events']
if RAW_REPLAY is not None:
    for i, ev in enumerate(RAW_REPLAY):
        t = int(ev['t']); typ = ev['type']
        if typ in ('down', 'up'):
            k = ev['key']
            if isinstance(k, (int, long)):
                key = k  # an SDLKey number (browser recordings of keys the game never names)
            else:
                key = getattr(PL, 'K_' + k.upper() if len(k) > 1 else 'K_' + k)
            S.script.append((t, i, typ, key))
        elif typ == 'quit':
            S.script.append((t, i, typ, None))
        else:
            raise SystemExit('bad replay event %r' % (ev,))
    S.script.sort()

# --- Event model ----------------------------------------------------------
_real_event_get = pygame.event.get
_Event = pygame.event.Event

def _enqueue(ev):
    if ev.type in S.allowed and len(S.queue) < 127:
        S.queue.append(ev)

def pump():
    # Keep the real Wine window serviced; real SDL events are discarded.
    try:
        _real_event_get()
    except pygame.error:
        pass
    while S.script_pos < len(S.script) and S.script[S.script_pos][0] <= S.vtime:
        t, _, typ, key = S.script[S.script_pos]
        S.script_pos += 1
        if typ == 'quit':
            _enqueue(_Event(PL.QUIT, {}))
            continue
        down = 1 if typ == 'down' else 0
        if key != 0:                      # SDLK_UNKNOWN has no state (SDL_keyboard.c:499)
            if S.keystate[key] == down:
                continue                  # SDL_keyboard.c:500
            S.keystate[key] = down
        etype = PL.KEYDOWN if down else PL.KEYUP
        _enqueue(_Event(etype, {'key': key, 'mod': 0, 'scancode': 0,
                                'unicode': u''}))

def ev_get(*args):
    if args:
        raise NotImplementedError('event.get(types) is not used by the game')
    pump()
    out = S.queue
    S.queue = []
    return out

def ev_pump():
    pump()

def ev_wait():
    while True:
        pump()
        if S.queue:
            return S.queue.pop(0)
        S.vtime += 10                     # SDL_events.c:402-410

def _drain():
    pump()
    S.queue = []

def ev_set_allowed(types):
    if types is None:
        S.allowed = set()
        _drain()
    elif isinstance(types, (list, tuple)):
        for t in types:
            S.allowed.add(t)
            _drain()
    else:
        S.allowed.add(types)
        _drain()

def ev_set_blocked(types):
    raise NotImplementedError('event.set_blocked is not used by the game')

pygame.event.get = ev_get
pygame.event.pump = ev_pump
pygame.event.wait = ev_wait
pygame.event.set_allowed = ev_set_allowed
pygame.event.set_blocked = ev_set_blocked

def key_get_pressed():
    return tuple(S.keystate)
pygame.key.get_pressed = key_get_pressed

# --- Time model -----------------------------------------------------------
def t_get_ticks():
    return S.vtime

def t_wait(ms):
    S.vtime += int(ms)
    return int(ms)

class Clock(object):
    def __init__(self):
        self.last_tick = S.vtime          # time.c:387
        self.timepassed = 0
    def tick(self, framerate=0):
        if framerate:
            endtime = int((1.0 / framerate) * 1000.0)   # 16 for 60
            rawpassed = S.vtime - self.last_tick
            delay = endtime - rawpassed
            if delay < 0:
                delay = 0
            S.vtime += delay
        self.timepassed = S.vtime - self.last_tick
        self.last_tick = S.vtime
        return self.timepassed

pygame.time.get_ticks = t_get_ticks
pygame.time.wait = t_wait
pygame.time.delay = t_wait
pygame.time.Clock = Clock

# --- Display --------------------------------------------------------------
META = {'seed': ARGS['seed'], 'pygame': pygame.version.ver, 'scenario': ARGS['scenario'],
        'python': sys.version, 'start_level': ARGS['start_level']}
_real_set_mode = pygame.display.set_mode

def set_mode(size, flags=0, depth=0):
    surf = _real_set_mode(size, flags, depth)
    META['display'] = {'size': list(surf.get_size()), 'flags': surf.get_flags(),
                       'bitsize': surf.get_bitsize(),
                       'masks': list(surf.get_masks()),
                       'requested_flags': flags, 'driver': pygame.display.get_driver()}
    if surf.get_bitsize() != 32 or surf.get_masks()[:3] != (0xff0000, 0xff00, 0xff):
        surf = _real_set_mode(size, flags, 32)
        META['display']['forced32'] = {'bitsize': surf.get_bitsize(),
                                       'masks': list(surf.get_masks())}
    return surf
pygame.display.set_mode = set_mode

_real_flip = pygame.display.flip
if ARGS['dump'] and ARGS['dump'] != 'all':
    DUMP = set(int(x) for x in ARGS['dump'].split(','))
else:
    DUMP = None

GRAB_EVERY = GRAB_SET = None
if ARGS['grab']:
    GRAB_SET = set()
    for tok in ARGS['grab'].split(','):
        if tok.startswith('every:'):
            GRAB_EVERY = int(tok[6:])
        else:
            GRAB_SET.add(int(tok))
    if not os.path.isdir(os.path.join(OUT, 'grab')):
        os.makedirs(os.path.join(OUT, 'grab'))
    grabs_f = open(os.path.join(OUT, 'grabs.txt'), 'w')
    META['grabs'] = {'n': 0, 'diff': 0}

def grab_window(rgb):
    import wingdi
    hwnd = pygame.display.get_wm_info()['window']
    win = wingdi.grab(hwnd, 640, 480)
    n = 0
    if win != rgb:
        n = sum(1 for p in xrange(0, len(rgb), 3) if win[p:p + 3] != rgb[p:p + 3])
    grabs_f.write('%d %d %s\n' % (S.flips, S.vtime, 'same' if n == 0 else 'DIFF:%d' % n))
    if n or S.flips in GRAB_SET:
        f = open(os.path.join(OUT, 'grab', '%06d.rgb' % S.flips), 'wb')
        f.write(win)
        f.close()
    META['grabs']['n'] += 1
    if n:
        META['grabs']['diff'] += 1

def flip():
    screen = pygame.display.get_surface()
    rgb = pygame.image.tostring(screen, 'RGB')
    h = hashlib.sha1(rgb).hexdigest()[:16]
    frames_f.write('%d %d %s\n' % (S.flips, S.vtime, h))
    if ARGS['dump'] == 'all' or (DUMP is not None and S.flips in DUMP):
        f = open(os.path.join(OUT, 'rgb', '%06d.rgb' % S.flips), 'wb')
        f.write(rgb)
        f.close()
    _real_flip()
    if (GRAB_EVERY and S.flips % GRAB_EVERY == 0) or (GRAB_SET and S.flips in GRAB_SET):
        grab_window(rgb)
    S.flips += 1
    if ARGS['frames'] is not None and S.flips >= ARGS['frames']:
        raise StopRun('frames')
pygame.display.flip = flip

# --- Audio ----------------------------------------------------------------
_RealSound = pygame.mixer.Sound

class LoggedSound(object):
    def __init__(self, filename):
        self._s = _RealSound(filename)
        self._name = os.path.basename(filename)
    def set_volume(self, v):
        return self._s.set_volume(v)
    def get_length(self):
        return self._s.get_length()
    def play(self, *a):
        sounds_f.write('%d %s\n' % (S.vtime, self._name))
        if ARGS['audio']:
            return self._s.play(*a)
        return None
pygame.mixer.Sound = LoggedSound

# --- Text: log every distinct render() for manifest coverage -------------
_RealFont = pygame.font.Font
RENDERS = set()

class LoggedFont(object):
    def __init__(self, path, size):
        self._f = _RealFont(path, size)
        self._size = size
    def get_height(self):
        return self._f.get_height()
    def render(self, text, aa, fg, bg=None):
        RENDERS.add((self._size, text, int(bool(aa)), tuple(fg)[:3],
                     tuple(bg)[:3] if bg is not None else None))
        if bg is None:
            return self._f.render(text, aa, fg)
        return self._f.render(text, aa, fg, bg)
pygame.font.Font = LoggedFont

# --- Quit / exit ----------------------------------------------------------
_real_quit = pygame.quit
def pg_quit():
    mark('pygame.quit')
pygame.quit = pg_quit

# --- Run the shipped game -------------------------------------------------
sys.path.insert(0, GAME_LIB)
import content
META['content_dir'] = content.data_dir
import game

if ARGS['start_level'] is not None:
    _real_main_loop = game.Game.main_loop
    _hooked = [False]
    def main_loop(self):
        if not _hooked[0]:
            _hooked[0] = True
            self.lvl = ARGS['start_level']
            self.redo_level()
        return _real_main_loop(self)
    game.Game.main_loop = main_loop

import main

end = 'returned'
try:
    main.main()
except StopRun as e:
    end = 'stop:' + str(e)
except SystemExit as e:
    end = 'sys.exit:%r' % (e.code,)
except Exception as e:
    # An uncaught game exception (e.g. the menu IndexError quirk) ends the
    # process in the original. Record its type; the TS runner maps its own.
    end = 'exception:' + type(e).__name__
mark('end', end)

META['flips'] = S.flips
META['vtime_end'] = S.vtime
META['end'] = end
for f in (frames_f, sounds_f, events_f):
    f.close()
if ARGS['grab']:
    grabs_f.close()
rf = open(os.path.join(OUT, 'renders.json'), 'w')
json.dump([{'size': s, 'text': t if isinstance(t, unicode) else t.decode('latin-1'),
            'aa': a, 'fg': list(fg), 'bg': list(bg) if bg else None}
           for (s, t, a, fg, bg) in sorted(RENDERS)], rf, indent=0)
rf.close()
json.dump(META, open(os.path.join(OUT, 'meta.json'), 'w'), indent=1, sort_keys=True)
_real_quit()
print 'flips=%d vtime=%d end=%s' % (S.flips, S.vtime, end)
