#!/bin/bash
# Run a tools/oracle script under the Wine Python 2.7.6 oracle.
# Usage: tools/oracle/run.sh <script.py> [args...]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ORACLE_HOME="${ORACLE_HOME:-$HOME/.quisseh-oracle}"
export WINEPREFIX="$ORACLE_HOME/prefix"
export WINEDEBUG=-all
export MVK_CONFIG_LOG_LEVEL=0
export QM_GAME_LIB="$(winepath -w "$ORACLE_HOME/game/lib" 2>/dev/null)"
script="$1"; shift
case "$script" in /*) ;; *) script="$HERE/$script" ;; esac
exec wine 'C:\Python27\python.exe' -u "$(winepath -w "$script" 2>/dev/null)" "$@"
