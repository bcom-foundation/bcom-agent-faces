#!/usr/bin/env python3
"""Status line for a Claude Code session: a colored bar, then the session's face.

    statusline_face.py [agent] [scheme]     as "statusLine" in ~/.claude/settings.json
                                            or in ~/.gemini/antigravity-cli/settings.json

Claude Code and the Antigravity CLI pass the session as JSON on stdin (session_id,
workspace, model). The
face is drawn from the last reading logged for that session in
<data>/<agent>/interaction_log.jsonl (by feel.py from inside a turn, or by
log_valence.py from a reply's closing block): the mouth follows valence, the eyes follow
arousal, and a mostly internal planning vector turns the eyes aside. Around the face
come the agent's emoji, the tag, "V:" valence and "A:" arousal, each with an arrow for
its change since the previous reading, and the planning vector.

Without an agent name it uses "claudeAgent" from the settings file (faces_common.py).
After "faces click on" the emoji and face are a link that shows or quits the face window
(Cmd+click in a terminal that supports links). Scheme is the color of the bar: "purple"
(default), "bcom", "teal" or "green". Style: "line" (default)
or "rows" (three rows), set as "statusStyle" in the settings file or by the FACE_STYLE
environment variable. The script prints nothing and exits 0 on any failure.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from faces_common import CONFIG_PATH, claude_agent, config, log_path  # noqa: E402

TAIL_BYTES = 1_000_000
TREND = 8
BARS = "▁▂▃▄▅▆▇█"

RESET = "\x1b[0m"
BOLD = "\x1b[1m"


def fg(n):
    return "\x1b[38;5;%dm" % n


# bar, folder, model: color schemes, to tell agents and logins apart.
SCHEMES = {"purple": (135, 141, 99), "bcom": (209, 153, 110), "teal": (37, 80, 73), "green": (71, 114, 108)}
FACE, TAG, NUM, SPARK = fg(189), fg(183), fg(146), fg(141)


LINKS = True      # set false in main() for a CLI whose status line is not known to keep links


def link(text):
    """The face as a link (OSC 8) that toggles the face window, when "faces click on"
    has made the toggle application and written its address in toggle.link;
    Cmd+click follows it. Plain text otherwise."""
    if not LINKS or config().get("statusClick") is False:
        return text
    try:
        with open(os.path.join(os.path.dirname(CONFIG_PATH), "toggle.link")) as f:
            url = f.read().strip()
    except OSError:
        return text
    if not url or any(c in url for c in "\x1b\a \n"):
        return text
    return "\x1b]8;;" + url + "\a" + text + "\x1b]8;;\a"


def mouth(v):
    if v >= 0.75:
        return "▽"
    if v >= 0.35:
        return "‿"
    if v >= 0.15:
        return "ᵕ"
    if v > -0.1:
        return "‒"
    if v > -0.45:
        return "﹏"
    return "︵"


def eye(a, internal):
    if internal is not None and internal >= 0.65:
        return "◔"
    if a < 0.25:
        return "–"
    if a < 0.5:
        return "•"
    if a < 0.75:
        return "◕"
    return "◉"


def plain(x):
    return ("%.2f" % abs(x)).rstrip("0").rstrip(".")


def signed(v):
    return ("+" if v > 0 else "−" if v < 0 else "") + plain(v)


def arrow(recs, key):
    """Change of a reading (valence, arousal) since the session's previous one."""
    if len(recs) < 2 or recs[-1].get(key) is None or recs[-2].get(key) is None:
        return ""
    d = float(recs[-1][key]) - float(recs[-2][key])
    return " ↗" if d >= 0.05 else " ↘" if d <= -0.05 else " →"


def spark(values):
    return "".join(BARS[min(7, max(0, int((v + 1) / 2 * 8)))] for v in values)


def readings(agent, session):
    """This session's records, oldest first, from the tail of the agent's log."""
    try:
        with open(log_path(agent), "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - TAIL_BYTES))
            lines = f.read().decode("utf-8", "replace").splitlines()
    except OSError:          # no log yet: the bar is still drawn, with "no reading yet"
        return []
    out = []
    for line in lines:
        if session not in line:
            continue
        try:
            r = json.loads(line)
        except ValueError:
            continue
        if r.get("session") == session and r.get("valence") is not None:
            out.append(r)
    return out


def style():
    s = os.environ.get("FACE_STYLE") or config().get("statusStyle")
    return s if s in ("line", "rows") else "line"


def main():
    agent = (sys.argv[1] if len(sys.argv) > 1 else claude_agent()).lower()
    j = json.load(sys.stdin)
    # Antigravity sends the same fields as Claude Code plus its own (conversation_id);
    # its documentation promises colors and several rows, but says nothing of links.
    global LINKS
    LINKS = "conversation_id" not in j
    cwd = (j.get("workspace") or {}).get("current_dir") or j.get("cwd") or ""
    folder = os.path.basename(cwd.rstrip("/"))
    model = (j.get("model") or {}).get("display_name") or ""
    c_bar, c_dir, c_model = SCHEMES.get(sys.argv[2] if len(sys.argv) > 2 else "", SCHEMES["purple"])
    bar = BOLD + fg(c_bar) + "▌ " + fg(c_dir) + folder + RESET + fg(c_model) + "  ·  " + model + RESET

    session = str(j.get("session_id") or "")[:36]
    recs = readings(agent, session) if session else []
    if not recs:
        sys.stdout.write(bar + "    " + link(NUM + "(· ·)" + RESET) + NUM + "  no reading yet" + RESET)
        return
    r = recs[-1]
    v = float(r["valence"])
    a = float(r.get("arousal") or 0.0)
    tag = r.get("tag") or ""
    emoji = r.get("emoji") or ""
    e, m = eye(a, r.get("internal")), mouth(v)

    def field(label, value):
        return NUM + label + " " + RESET + FACE + value + RESET

    va = field("V:", signed(v) + arrow(recs, "valence")) + "  " + field("A:", plain(a) + arrow(recs, "arousal"))
    plan = ""
    if r.get("internal") is not None:
        i = float(r["internal"])
        o = float(r["external"]) if r.get("external") is not None else 1 - i
        plan = field("Plan:", "in " + plain(i) + " / out " + plain(o))

    if style() == "rows":
        low = "╰───╯" if v >= 0.15 else "╭───╮" if v <= -0.1 else "─────"
        trend = spark([float(x["valence"]) for x in recs[-TREND:]])
        rows = [
            bar,
            "   " + BOLD + FACE + e + "   " + e + RESET + "     " + emoji + " " + TAG + agent.capitalize() + " · " + tag + RESET,
            "     " + BOLD + FACE + m + RESET + "       " + va + "    " + plan,
            "   " + BOLD + FACE + low + RESET + "     " + NUM + "valence, last replies " + SPARK + trend + RESET,
        ]
        sys.stdout.write("\n".join(rows))
        return
    face = BOLD + FACE + "(" + e + m + e + ")" + RESET
    sys.stdout.write(bar + "    " + link((emoji + " " if emoji else "") + face) + "  " + TAG + tag + RESET
                     + "    " + va + ("    " + plan if plan else ""))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
