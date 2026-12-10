#!/usr/bin/env python3
"""The session's face in the footer of the Codex CLI.

Codex (0.171 and later, experimental) can take its status line from a provider: a small
MCP server on stdio that Codex asks about once a second for a tree of text to draw. This
is such a provider. It shows the model, the folder and the thread name as the built-in
line does, then the face of the thread from its last logged reading: emoji, face, tag,
V and A with arrows for their change, and the planning vector.

    codex mcp add agent-faces -- python3 -u <repo>/codex_statusline.py [agent]

then switch on "Custom status line" in /experimental, restart Codex, and pick
"Agent faces" under /statusline > Choose a status line provider. Without an agent name it
uses "codexAgent" from the settings file (faces_common.py).

An error or a slow answer makes Codex stop asking until the provider is picked again,
so nothing here raises: whatever goes wrong, the answer is a line of plain text.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from faces_common import codex_agent, log_path  # noqa: E402
from statusline_face import arrow, eye, mouth, plain, signed  # noqa: E402

URI = "ui://agent-faces/footer"
TOOL = {
    "name": "statusline",
    "title": "Agent faces",
    "description": "Show the session's reported state as a face in the Codex footer.",
    "inputSchema": {"type": "object", "properties": {}},
    "_meta": {"openai/ui": {"entrypoints": [{"type": "statusline", "resourceUri": URI}]}},
}
AGENT = (sys.argv[1] if len(sys.argv) > 1 else codex_agent()).lower()
FACE, TAG, DIM = "#d7d7ff", "#d7afff", "#afafd7"
_cache = {"stamp": None, "by": {}}


def readings(session):
    """This thread's readings, oldest first. Codex asks every second, so the log is read
    again only when it has changed."""
    path = log_path(AGENT)
    try:
        st = os.stat(path)
    except OSError:
        return []
    stamp = (st.st_mtime_ns, st.st_size)
    if _cache["stamp"] != stamp:
        by = {}
        with open(path, "rb") as f:
            f.seek(max(0, st.st_size - 1_000_000))
            for line in f.read().decode("utf-8", "replace").splitlines():
                try:
                    r = json.loads(line)
                except ValueError:
                    continue
                if isinstance(r, dict) and r.get("session") and r.get("valence") is not None:
                    by.setdefault(r["session"], []).append(r)
        _cache.update(stamp=stamp, by=by)
    return _cache["by"].get(session, [])


def text(s, color=None, bold=False):
    props = {}
    if color:
        props["color"] = color
    if bold:
        props["weight"] = "bold"
    return {"type": "text", "props": props, "children": [s]} if props else s


def render(state):
    thread = state.get("thread") or {}
    m = thread.get("model") or {}
    model = " ".join(x for x in (m.get("display_name") or "Codex", m.get("reasoning_level")) if x)
    cwd = (thread.get("workspace") or {}).get("cwd") or ""
    home = os.path.expanduser("~")
    if cwd == home or cwd.startswith(home + "/"):
        cwd = "~" + cwd[len(home):]
    items = [text(model, "status-model")]
    if cwd:
        items.append(text(cwd, "status-path"))
    if thread.get("name"):
        items.append(text(str(thread["name"]), "status-thread"))
    recs = readings(str(thread.get("id") or "")[:36])
    if not recs:
        items.append(text("(· ·)  no reading yet", DIM))
    else:
        r = recs[-1]
        v, a = float(r["valence"]), float(r.get("arousal") or 0.0)
        e, m = eye(a, r.get("internal")), mouth(v)
        items.append(text(((r.get("emoji") or "") + " (" + e + m + e + ")").strip(), FACE, bold=True))
        if r.get("tag"):
            items.append(text(str(r["tag"]), TAG))
        items.append(text("V: " + signed(v) + arrow(recs, "valence") + "  A: " + plain(a) + arrow(recs, "arousal"), DIM))
        if r.get("internal") is not None:
            i = float(r["internal"])
            o = float(r["external"]) if r.get("external") is not None else 1 - i
            items.append(text("Plan: in " + plain(i) + " / out " + plain(o), DIM))
    return {"type": "row", "props": {"gap": 2, "wrap": "wrap"}, "children": items}


def safe_render(state):
    try:
        return render(state if isinstance(state, dict) else {})
    except Exception:
        return "agent faces: no reading"


def respond(method, params):
    if method == "initialize":
        return {"protocolVersion": "2025-06-18", "capabilities": {"tools": {}, "resources": {}},
                "serverInfo": {"name": "agent-faces", "version": "1.0"}}
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": [TOOL]}
    if method == "tools/call":
        if params.get("name") != TOOL["name"]:
            raise ValueError("Unknown tool name")
        return {"content": [{"type": "text", "text": "The statusline resource is %s." % URI}]}
    if method == "resources/list":
        return {"resources": [{"name": "footer", "uri": URI, "mimeType": "application/json"}]}
    if method == "resources/templates/list":
        return {"resourceTemplates": []}
    if method == "resources/read":
        if params.get("uri") != URI:
            raise ValueError("Unknown resource URI")
        state = (params.get("_meta") or {}).get("com.openai/codex-statusline-state") or {}
        return {"contents": [{"uri": URI, "mimeType": "application/json",
                              "text": json.dumps(safe_render(state), ensure_ascii=False)}]}
    raise KeyError(method)


def main():
    for line in sys.stdin.buffer:
        reply = {"jsonrpc": "2.0", "id": None}
        try:
            request = json.loads(line)
            if not isinstance(request, dict) or not isinstance(request.get("method"), str):
                reply["error"] = {"code": -32600, "message": "Invalid request"}
            elif "id" not in request:
                continue
            else:
                reply["id"] = request["id"]
                reply["result"] = respond(request["method"], request.get("params") or {})
        except json.JSONDecodeError:
            reply["error"] = {"code": -32700, "message": "Parse error"}
        except KeyError:
            reply["error"] = {"code": -32601, "message": "Method not found"}
        except (TypeError, ValueError, AttributeError):
            reply["error"] = {"code": -32602, "message": "Invalid parameters"}
        print(json.dumps(reply), flush=True)


if __name__ == "__main__":
    main()
