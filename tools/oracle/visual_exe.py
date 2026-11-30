# -*- coding: utf-8 -*-
# Phase 6 visual check, step 1: drive the real shipped exe under Wine.
#
# Usage: tools/oracle/visual_exe.sh OUT_DIR  (it runs this file through run.sh)
#
# Starts dist/quisseh&mawia.exe (untouched), finds its window, and posts key
# messages to that window only (wingdi.post_key; no host keyboard input). At
# each "snap" step it prints "SNAP <name>" and waits for OUT_DIR/<name>.ack. The
# host script then captures that one window. Times are real milliseconds after
# the window appears, so the exe frames do not line up exactly with a replay.
import os, subprocess, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wingdi

TITLE = u'quisseh&mawia'

STEPS = [
    ('wait', 6500), ('snap', 'title'),
    ('tap', 'down'), ('wait', 500), ('snap', 'menu-help'),
    ('tap', 'return'), ('wait', 800), ('snap', 'help'),
    ('tap', 'return'), ('wait', 500), ('tap', 'down'), ('wait', 400),
    ('tap', 'return'), ('wait', 800), ('snap', 'credits'),
    ('tap', 'return'), ('wait', 500), ('tap', 'up'), ('wait', 200), ('tap', 'up'), ('wait', 500),
    ('snap', 'menu-start'),
    ('tap', 'return'), ('wait', 800), ('snap', 'cutscene1'),
    ('tap', 'return'), ('wait', 400), ('tap', 'return'), ('wait', 400),
    ('tap', 'return'), ('wait', 400), ('tap', 'return'), ('wait', 600), ('snap', 'cutscene5'),
    ('tap', 'return'), ('wait', 400), ('tap', 'return'), ('wait', 400),
    ('tap', 'return'), ('wait', 400), ('tap', 'return'),
    ('wait', 1500), ('snap', 'level1'),
    ('tap', 'p'), ('wait', 600), ('snap', 'level1-pause'),
    ('tap', 'p'), ('wait', 300), ('down', 'right'), ('wait', 900), ('up', 'right'), ('wait', 600),
    ('snap', 'level1-moved'),
    ('tap', 'escape'), ('wait', 800), ('snap', 'title-again'),
    ('tap', 'escape'),
]


def main():
    out = sys.argv[sys.argv.index('--out') + 1]
    exe = sys.argv[sys.argv.index('--exe') + 1]
    if not os.path.isdir(out):
        os.makedirs(out)
    if wingdi.find_window(TITLE):
        raise SystemExit('another "%s" window is open; close it first' % TITLE)
    proc = subprocess.Popen([exe], cwd=os.path.dirname(exe))
    hwnd = None
    for _ in range(300):
        hwnd = wingdi.find_window(TITLE)
        if hwnd:
            break
        time.sleep(0.05)
    if not hwnd:
        proc.kill()
        raise SystemExit('no game window after 15 s')
    print 'WINDOW'
    sys.stdout.flush()
    log = open(os.path.join(out, 'steps.txt'), 'w')
    t0 = time.time()
    try:
        for kind, arg in STEPS:
            log.write('%d %s %s\n' % (int((time.time() - t0) * 1000), kind, arg))
            if kind == 'wait':
                time.sleep(arg / 1000.0)
            elif kind == 'tap':
                wingdi.post_key(hwnd, arg, True)
                time.sleep(0.05)
                wingdi.post_key(hwnd, arg, False)
                time.sleep(0.05)
            elif kind in ('down', 'up'):
                wingdi.post_key(hwnd, arg, kind == 'down')
            elif kind == 'snap':
                ack = os.path.join(out, arg + '.ack')
                print 'SNAP ' + arg
                sys.stdout.flush()
                for _ in range(600):
                    if os.path.exists(ack):
                        break
                    time.sleep(0.05)
                else:
                    raise SystemExit('no ack for ' + arg)
        for _ in range(100):
            if proc.poll() is not None:
                break
            time.sleep(0.05)
    finally:
        log.close()
        if proc.poll() is None:
            proc.kill()
            print 'KILLED'
    print 'EXIT %r' % (proc.returncode,)

main()
