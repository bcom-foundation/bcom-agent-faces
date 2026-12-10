#!/usr/bin/env python3
"""Stop hook: append the agent's self-written state to its interaction log.

    log_valence.py <agent>     e.g. "claude" for Claude Code (~/.claude/settings.json → Stop),
                               "codex" for Codex (~/.codex/hooks.json → Stop),
                               or the name you gave the agent

When a reply ends with the "How AI feel" block (valence, arousal, tag, planning
vector), this hook copies the block, and the session goal line ("Goal as I understand
it: …") when the reply states one, as one JSON line in
<data>/<agent>/interaction_log.jsonl (faces_common.py says where <data> is). It records
the numbers and the goal, never the conversation. It reads the reply from the hook input
when the CLI passes it, else from the end of the transcript, and stops at the prompt
that opened the turn, so that a reply without the block logs nothing. Agents that report
through feel.py instead need this hook only as a fallback. It never blocks the session
and always exits 0.
"""
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from faces_common import claude_agent, log_path, session_tty  # noqa: E402,F401

NUM = r"([+\-−]?\d+(?:\.\d+)?)"


def parse(text):
    if "How AI feel" not in text:
        return None
    block = text[text.rindex("How AI feel"):]
    g = lambda pat: (re.search(pat, block) or [None, None])[1]
    rec = {
        "emoji": g(r"How AI feel:\**\s*(\S+)"),
        "valence": g(r"Valence:\**\s*" + NUM),
        "arousal": g(r"Arousal:\**\s*" + NUM),
        "tag": g(r"Tag:\**\s*([^\n|]+?)\s*(?:\n|$)"),
        "internal": g(r"Internal\s*" + NUM),
        "external": g(r"External\s*" + NUM),
    }
    for k in ("valence", "arousal", "internal", "external"):
        try:
            rec[k] = float(rec[k].replace("−", "-")) if rec[k] else None
        except ValueError:
            rec[k] = None
    goal = re.search(r"Goal as I understand it:\s*(.+)", text)
    if goal:
        rec["goal"] = goal.group(1).strip()[:300]
    return rec if rec["valence"] is not None else None


def reply_texts(d):
    """The text an agent showed in a reply: Claude's text blocks, Codex's
    output_text or agent_message, or Antigravity's PLANNER_RESPONSE content.
    Never tool inputs, instructions or the user's message, which can also
    contain the block's words."""
    if d.get("type") == "assistant":
        for c in (d.get("message") or {}).get("content") or []:
            if isinstance(c, dict) and c.get("type") == "text":
                yield c.get("text") or ""
    p = d.get("payload") or {}
    if p.get("type") == "message" and p.get("role") == "assistant":
        for c in p.get("content") or []:
            if isinstance(c, dict) and c.get("type") in ("output_text", "text"):
                yield c.get("text") or ""
    if p.get("type") == "agent_message":
        yield p.get("message") or ""
    if p.get("type") == "task_complete":
        yield p.get("last_agent_message") or ""
    if d.get("source") == "MODEL" and d.get("type") == "PLANNER_RESPONSE":
        content = d.get("content")
        if isinstance(content, str) and content:
            yield content


def _opens_turn(d):
    """A prompt typed by the user: Antigravity's USER_INPUT, or a Claude Code user
    line that is neither a tool result nor a harness note."""
    if d.get("type") == "USER_INPUT":
        return True
    if d.get("type") != "user" or d.get("isMeta") or d.get("isSidechain"):
        return False
    if (d.get("origin") or {}).get("kind") == "human":
        return True
    c = (d.get("message") or {}).get("content")
    return isinstance(c, str) or any(isinstance(x, dict) and x.get("type") == "text" for x in c or [])


def _scan_reply(path, tail_bytes):
    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - tail_bytes))
            lines = f.read().decode("utf-8", "replace").splitlines()
    except OSError:
        return ""
    for line in reversed(lines):
        # Stop at the prompt that opened the current turn: a reply without the block
        # (the agent reports through feel.py) must not pick up an earlier reply's block.
        if '"USER_INPUT"' in line or '"type":"user"' in line or '"type": "user"' in line:
            try:
                if _opens_turn(json.loads(line)):
                    return ""
            except ValueError:
                pass
        if "How AI feel" not in line:
            continue
        try:
            d = json.loads(line)
        except ValueError:
            continue
        for t in reply_texts(d):
            if parse(t):
                return t
    return ""


def last_reply(path):
    t = _scan_reply(path, 400_000)
    if t:
        return t
    if os.path.basename(path) == "transcript.jsonl":
        full = os.path.join(os.path.dirname(path), "transcript_full.jsonl")
        if os.path.exists(full):
            return _scan_reply(full, 2_000_000)
    return ""


def main():
    agent = (sys.argv[1] if len(sys.argv) > 1 else claude_agent()).lower()
    try:
        inp = json.load(sys.stdin)
    except Exception:
        inp = {}
    is_agy = any(k in inp for k in ("transcriptPath", "conversationId", "hookEventName"))
    text = inp.get("last_assistant_message") or ""
    transcript = inp.get("transcript_path") or inp.get("transcriptPath") or ""
    if "How AI feel" not in text and transcript:
        text = last_reply(transcript)
    rec = parse(text or "")
    if rec:
        cwd = inp.get("cwd") or (inp.get("workspacePaths") or [""])[0] or os.getcwd()
        session = str(inp.get("session_id") or inp.get("conversationId") or "")[:36]
        rec.update(ts=round(time.time(), 1), session=session, cwd=cwd)
        tty = session_tty()
        if tty:
            rec["tty"] = tty
        log = log_path(agent)
        # The same reply can trigger Stop twice; keep one line per reply.
        key = json.dumps([rec["session"], rec.get("valence"), rec.get("tag"), rec.get("goal")])
        stamp = os.path.join(os.path.dirname(log), ".last_logged")
        try:
            should_write = open(stamp).read() != key
        except OSError:
            should_write = True
        if should_write:
            os.makedirs(os.path.dirname(log), exist_ok=True)
            with open(log, "a") as f:
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            with open(stamp, "w") as f:
                f.write(key)
    if is_agy:
        sys.stdout.write('{"decision":"allow"}\n')


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
