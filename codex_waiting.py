#!/usr/bin/env python3
"""PermissionRequest hook for Codex: note that a session waits for the user's approval.

    codex_waiting.py [agent]      in ~/.codex/hooks.json → PermissionRequest
                                  ("faces codex on" writes the entry)

Codex runs this hook when it is about to show an approval prompt (a command outside the
sandbox, a patch outside the workspace, a network request, a tool of a connected server).
The hook writes <data>/<agent>/waiting/<session id>.json with the time, the tool's name
and the path of the session log. The face window circles the session in red from that
time until the session log shows a tool result or the end of the turn.

It records nothing of the request itself, decides nothing (it prints nothing, so Codex
shows its prompt as usual), never blocks the session and always exits 0. Without an agent
name it uses "codexAgent" from the settings file (faces_common.py).
"""
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from faces_common import codex_agent, data_dir  # noqa: E402

KEEP_S = 2 * 86400      # notes older than this are removed


def main():
    agent = (sys.argv[1] if len(sys.argv) > 1 else codex_agent()).lower()
    j = json.load(sys.stdin)
    session = str(j.get("session_id") or "")
    if not re.fullmatch(r"[0-9A-Za-z_-]{1,80}", session) or not re.fullmatch(r"[0-9a-z_-]{1,40}", agent):
        return
    folder = os.path.join(data_dir(), agent, "waiting")
    os.makedirs(folder, exist_ok=True)
    now = time.time()
    note = {"ts": now, "session": session, "tool": str(j.get("tool_name") or "")[:80],
            "transcript": str(j.get("transcript_path") or "")}
    path = os.path.join(folder, session + ".json")
    with open(path + ".tmp", "w") as f:
        json.dump(note, f)
    os.replace(path + ".tmp", path)
    for name in os.listdir(folder):
        old = os.path.join(folder, name)
        try:
            if now - os.path.getmtime(old) > KEEP_S:
                os.remove(old)
        except OSError:
            pass


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
