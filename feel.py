#!/usr/bin/env python3
"""Report the agent's state from inside a session, in place of the reply's closing block.

    feel.py <valence> <arousal> <internal> <emoji> <tag...> [--goal "..."] [--agent NAME]
    feel.py +0.7 0.55 0.3 🧐 "Curious & Engaged"

valence in [-1, 1], arousal in [0, 1], internal in [0, 1] (the internal share of the
planning vector; external is 1 - internal). The reading is appended to
<data>/<agent>/interaction_log.jsonl in the format log_valence.py writes, under the
session id Claude Code exports (CLAUDE_CODE_SESSION_ID), and statusline_face.py draws it
in the status line at its next refresh. Without --agent the name is "claudeAgent" from
the settings file (faces_common.py), else "claude". The command prints the local time, which serves as
the reply's timestamp line. Run it as the last tool call of a reply, and again during
a long turn when the state shifts.
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from faces_common import claude_agent, log_path, session_tty  # noqa: E402


def number(lo, hi):
    def parse(s):
        x = float(s.replace("−", "-"))
        if not lo <= x <= hi:
            raise argparse.ArgumentTypeError("%s is outside [%g, %g]" % (s, lo, hi))
        return x
    return parse


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("valence", type=number(-1, 1))
    ap.add_argument("arousal", type=number(0, 1))
    ap.add_argument("internal", type=number(0, 1))
    ap.add_argument("emoji")
    ap.add_argument("tag", nargs="+")
    ap.add_argument("--goal")
    ap.add_argument("--agent", default=claude_agent())
    a = ap.parse_args()

    print(time.strftime("%Y-%m-%d %H:%M:%S %Z"))
    session = (os.environ.get("CLAUDE_CODE_SESSION_ID") or "")[:36]
    if not session:
        sys.exit("feel.py: no CLAUDE_CODE_SESSION_ID in the environment; nothing logged")
    rec = {
        "emoji": a.emoji,
        "valence": a.valence,
        "arousal": a.arousal,
        "tag": " ".join(a.tag).strip(),
        "internal": a.internal,
        "external": round(1 - a.internal, 3),
    }
    if a.goal:
        rec["goal"] = a.goal.strip()[:300]
    rec.update(ts=round(time.time(), 1), session=session, cwd=os.getcwd(), via="feel")
    tty = session_tty()
    if tty:
        rec["tty"] = tty
    log = log_path(a.agent)
    os.makedirs(os.path.dirname(log), exist_ok=True)
    with open(log, "a") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
