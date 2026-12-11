#!/usr/bin/env bash
# macOS / Linux launcher
cd "$(dirname "$0")"
command -v python3 >/dev/null || { echo "Python 3.9+ is required"; exit 1; }
( sleep 1.5; (command -v xdg-open >/dev/null && xdg-open http://127.0.0.1:8765) || (command -v open >/dev/null && open http://127.0.0.1:8765) ) >/dev/null 2>&1 &
exec python3 -m daybook
