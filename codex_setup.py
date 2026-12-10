#!/usr/bin/env python3
"""Connect Codex to the faces: write, or remove, the two hooks in Codex's hooks.json.

    codex_setup.py on | off | status        ("faces codex on" and so on call this)

"on" adds what is missing of
    Stop               → log_valence.py <agent>     the reading at the end of each reply
    PermissionRequest  → codex_waiting.py <agent>   the note that the session waits for you
to <Codex folder>/hooks.json, where <agent> is "codexAgent" and the folder is "codexDir" in
the settings file (faces_common.py), by default "codex" and ~/.codex. An entry is added at
the end of its event's list, and a hook that already runs the same script, from any folder,
is left alone: Codex keys its trust of each hook by position, so entries that are there
keep theirs. The file as it was is kept beside it as hooks.json.bak-agent-faces.

Codex runs a hook only after you have reviewed it: open Codex, type /hooks and trust the
new entries. "off" removes the entries that run the scripts of this folder.
"""
import json
import os
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from faces_common import codex_agent, config  # noqa: E402

HERE = os.path.dirname(os.path.realpath(__file__))
WANTED = (("Stop", "log_valence.py"), ("PermissionRequest", "codex_waiting.py"))


def hooks_file():
    return os.path.join(os.path.expanduser(config().get("codexDir") or "~/.codex"), "hooks.json")


def load(path):
    try:
        with open(path) as f:
            doc = json.load(f)
    except FileNotFoundError:
        return {}
    if not isinstance(doc, dict) or not isinstance(doc.get("hooks", {}), dict):
        raise ValueError(path + " is not a hooks file")
    return doc


def commands(doc, event):
    """The commands of an event's handlers, as (group, handler) pairs with the command."""
    for group in doc.get("hooks", {}).get(event) or []:
        for handler in (group.get("hooks") or []) if isinstance(group, dict) else []:
            if isinstance(handler, dict) and isinstance(handler.get("command"), str):
                yield group, handler


def runs(command, script):
    """Whether a hook command runs the script: its file name is in the command, whatever the folder."""
    return script in command


def save(path, doc):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if os.path.exists(path) and not os.path.exists(path + ".bak-agent-faces"):
        shutil.copy2(path, path + ".bak-agent-faces")
    mode = os.stat(path).st_mode & 0o777 if os.path.exists(path) else 0o600      # the file keeps its permissions
    with open(os.open(path + ".tmp", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, mode), "w") as f:
        json.dump(doc, f, indent=2)
        f.write("\n")
    os.chmod(path + ".tmp", mode)
    os.replace(path + ".tmp", path)


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "status"
    path, agent = hooks_file(), codex_agent()
    try:
        doc = load(path)
    except ValueError as e:
        print(e, file=sys.stderr)
        return 1
    present = {event: [h["command"] for _, h in commands(doc, event) if runs(h["command"], script)]
               for event, script in WANTED}
    if what == "status":
        for event, script in WANTED:
            print("%-18s %s" % (event, present[event][0] if present[event] else "not set"))
        return 0
    if what == "on":
        added = []
        for event, script in WANTED:
            if present[event]:
                continue
            command = "'%s' %s" % (os.path.join(HERE, script), agent) if " " in HERE else "%s %s" % (os.path.join(HERE, script), agent)
            doc.setdefault("hooks", {}).setdefault(event, []).append(
                {"hooks": [{"type": "command", "command": command, "timeout": 10}]})
            added.append(event)
        if added:
            save(path, doc)
            print("Added to %s: %s." % (path, ", ".join(added)))
            print("Codex runs a hook only after you have reviewed it: open Codex, type /hooks and trust")
            print("the new entries. A session that is already running may need a restart to see them.")
        else:
            print("Both hooks are already in %s." % path)
        return 0
    if what == "off":
        removed = []
        for event, script in WANTED:
            groups = doc.get("hooks", {}).get(event) or []
            for group in groups:
                if isinstance(group, dict) and isinstance(group.get("hooks"), list):
                    keep = [h for h in group["hooks"] if not (isinstance(h, dict) and os.path.join(HERE, script) in str(h.get("command")))]
                    if len(keep) != len(group["hooks"]):
                        group["hooks"] = keep
                        removed.append(event)
            kept = [g for g in groups if not (isinstance(g, dict) and g.get("hooks") == [])]
            if event in doc.get("hooks", {}):
                if kept:
                    doc["hooks"][event] = kept
                else:
                    del doc["hooks"][event]
        if removed:
            save(path, doc)
            print("Removed from %s: %s." % (path, ", ".join(removed)))
        else:
            print("No hook of this folder is in %s." % path)
        return 0
    print(__doc__.split("\n\n")[1], file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
