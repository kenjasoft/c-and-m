#!/bin/bash
# Level 18 staged search. The waypoints follow the user's recorded clear
# (reference/Screen Recording 2026-11-29 at 11.50.00.mov, about 1420 iterations):
#   right column (rows 80-67) -> top of the green platform (row 64) -> the three
#   purple spring staircases (rows 61, 56, 51) -> the yellow tips going left
#   (rows 48-42) -> springs at row 41 -> left row-36 yellow -> row-37 yellows ->
#   right row-36 yellow -> right chandelier spring and the red gap (row 30, col 14)
#   -> green/yellow block (row 26) -> orange spring platform (row 21) -> shaft
#   springs -> attic -> quisseh.
# The user kept the player 300-430 px above the bottom of the screen, so each
# stage needs a minimum slack (camera bottom - player top). Pass-through
# checkpoints are "reach y <= Y within x0..x1" (y0 = 0): spring bounces overshoot.
# Usage: tools/golden/lvl18_stages.sh [budget] [seed]
set -euo pipefail
cd "$(dirname "$0")/../.."
B="${1:-6000}"; SEED="${2:-5}"
S=tools/golden/search.ts
prev=""
stage() { # name goal slack
  local name="$1" goal="$2" slack="$3"
  if [ ! -f "tools/golden/plans/$name.txt" ]; then
    local args=(18 "$B" "$SEED" 8 --goal "$goal" --slack "$slack" --out "$name")
    [ -n "$prev" ] && args+=(--prefix "$prev")
    tools/golden/run.sh "$S" "${args[@]}" | grep -v '^  run .*: archive'
  else
    echo "skip $name (plan exists)"
  fi
  prev="$name"
}
#                 x0,y0,x1,y1,tx,ty           slack
stage lvl18-w01  32,1900,380,2020,200,1990    380   # over the green platform, row 64
stage lvl18-w02  270,0,400,1770,320,1700      300   # up to the second spring staircase, row 56
stage lvl18-w03  400,0,560,1610,480,1550      300   # up to the third spring staircase, rows 51-49
stage lvl18-w04  64,0,240,1290,160,1250       300   # up past the springs at row 41, columns 4-5
stage lvl18-w05  200,1090,252,1121,224,1120   250   # on the left row-36 yellow (column 7)
# Skipped: the dip into the row-37 U costs too much slack in the search; from
# w05 the search reaches the red gap directly.
# stage lvl18-w06  310,1140,460,1153,380,1152   230   # row-37 yellows (columns 10-14)
# stage lvl18-w07  530,1100,570,1121,544,1120   230   # right row-36 yellow (column 17)
stage lvl18-w08  420,0,476,900,448,900        210   # up through the red gap, row 30 column 14
stage lvl18-w09  220,0,420,805,320,800        200   # up onto the green/yellow block, row 26
stage lvl18-w10  240,0,380,645,300,620        180   # up to the orange spring platform, row 21
stage lvl18-w11  256,0,384,420,300,400        150   # in the shaft
tools/golden/run.sh "$S" 18 $((B * 4)) "$SEED" 8 --prefix "$prev" --out lvl18 | grep -v '^  run .*: archive'
