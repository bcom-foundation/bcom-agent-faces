"""Shared by the hook, the reporting command and the status line: where the user's
settings and readings live, and which terminal a session runs in.

Settings are one JSON file, ~/.agent-faces/config.json (or the file named by the
AGENT_FACES_CONFIG environment variable); every key is optional:

    data          folder that holds <agent>/interaction_log.jsonl   (~/.agent-faces/data)
    claudeAgent   the agent name Claude Code sessions report under  ("claude")
    codexAgent    the same for Codex sessions                       ("codex")
    codexDir      Codex's folder: its hooks file and session logs   (~/.codex)
    names         folder of <session id>.json files with a "name"   (none)
    agents        looks of the agents, for the face window          (see window/looks.js)
    design        the face window's design                          ("soft")
    animationHz   steps a second of the working look, 1 to 20       (5)
    statusClick   false to leave the status-line face unlinked      (true)
    hotkey        keys that hide and show the face window           (none)
    electron      path of an Electron binary for the face window    (window/node_modules)
"""
import json
import os
import subprocess

CONFIG_PATH = os.environ.get("AGENT_FACES_CONFIG") or os.path.expanduser("~/.agent-faces/config.json")


def config():
    try:
        with open(CONFIG_PATH) as f:
            c = json.load(f)
    except (OSError, ValueError):
        return {}
    return c if isinstance(c, dict) else {}


def data_dir():
    return os.path.expanduser(config().get("data") or "~/.agent-faces/data")


def log_path(agent):
    return os.path.join(data_dir(), agent.lower(), "interaction_log.jsonl")


def claude_agent():
    return str(config().get("claudeAgent") or "claude").lower()


def codex_agent():
    return str(config().get("codexAgent") or "codex").lower()


def session_tty():
    """The terminal the session runs in ("ttys068"), or "". Hooks and tool calls have
    no terminal of their own, so walk up the parents to the CLI process that has one.
    The face window uses it to bring the session's terminal to the front."""
    pid = os.getppid()
    try:
        for _ in range(10):
            out = subprocess.run(["/bin/ps", "-o", "ppid=,tty=", "-p", str(pid)],
                                 capture_output=True, text=True, timeout=2).stdout.split()
            if len(out) < 2:
                return ""
            if out[1] != "??":
                return out[1]
            pid = int(out[0])
            if pid <= 1:
                return ""
    except Exception:
        pass
    return ""
