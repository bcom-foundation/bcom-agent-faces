#!/bin/bash
# Start the floating face window (one instance; a second start exits at once).
# Stop it with the × that appears on hover, or: pkill -f "agent-faces/window"
# Electron: window/node_modules (npm install), else "electron" in the settings file,
# else the FACE_ELECTRON environment variable.
cd "$(dirname "$0")" || exit 1
CONF="${AGENT_FACES_CONFIG:-$HOME/.agent-faces/config.json}"
ELECTRON="$PWD/node_modules/.bin/electron"
if [ ! -x "$ELECTRON" ]; then
  ELECTRON=$(/usr/bin/python3 -c 'import json,os,sys
try: print(os.path.expanduser(json.load(open(sys.argv[1])).get("electron") or ""))
except Exception: print("")' "$CONF")
fi
[ -x "$ELECTRON" ] || ELECTRON="$FACE_ELECTRON"
if [ ! -x "$ELECTRON" ]; then
  echo "No Electron found: run npm install in $PWD, or set \"electron\" in $CONF" >&2
  exit 1
fi
# The npm launcher is a node script; from a login item or an applet node is not on the
# PATH, so run the binary it would start.
REAL="$(dirname "$ELECTRON")/../electron/dist/Electron.app/Contents/MacOS/Electron"
[ -x "$REAL" ] && ELECTRON="$REAL"
exec "$ELECTRON" "$PWD"
