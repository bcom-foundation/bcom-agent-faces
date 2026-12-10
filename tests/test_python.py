"""python3 -m unittest discover tests — the hook, the reporting command and the status
line, run against a temporary settings file and data folder."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLOCK = ("Done.\n\n> **How AI feel:** 🧐  \n> **Valence:** +0.7 | **Arousal:** 0.55 | **Tag:** Curious & Engaged  \n"
         "> **Planning Vector:** Internal 0.3 / External 0.7\n")


def line(obj):
    return json.dumps(obj) + "\n"


class Case(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.data = os.path.join(self.tmp.name, "data")
        self.conf = os.path.join(self.tmp.name, "config.json")
        with open(self.conf, "w") as f:
            json.dump({"data": self.data, "claudeAgent": "tester"}, f)
        self.env = dict(os.environ, AGENT_FACES_CONFIG=self.conf, CLAUDE_CODE_SESSION_ID="s-1")
        self.env.pop("FACE_STYLE", None)

    def tearDown(self):
        self.tmp.cleanup()

    def run_script(self, name, *args, stdin="", env=None):
        return subprocess.run([sys.executable, os.path.join(ROOT, name), *args], input=stdin,
                              capture_output=True, text=True, env=env or self.env)

    def records(self, agent="tester"):
        path = os.path.join(self.data, agent, "interaction_log.jsonl")
        if not os.path.exists(path):
            return []
        with open(path) as f:
            return [json.loads(x) for x in f if x.strip()]

    def transcript(self, *rows):
        path = os.path.join(self.tmp.name, "t.jsonl")
        with open(path, "w") as f:
            f.writelines(line(r) for r in rows)
        return path

    @staticmethod
    def user(text):
        return {"type": "user", "origin": {"kind": "human"}, "message": {"role": "user", "content": text}}

    @staticmethod
    def assistant(text):
        return {"type": "assistant", "message": {"content": [{"type": "text", "text": text}]}}

    # --- feel.py
    def test_feel_logs_under_the_configured_agent(self):
        r = self.run_script("feel.py", "+0.7", "0.55", "0.3", "🧐", "Curious", "&", "Engaged", "--goal", "ship it")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertRegex(r.stdout.strip(), r"^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \S+$")
        (rec,) = self.records()
        self.assertEqual((rec["valence"], rec["arousal"], rec["internal"], rec["external"]), (0.7, 0.55, 0.3, 0.7))
        self.assertEqual((rec["tag"], rec["emoji"], rec["session"], rec["goal"], rec["via"]), ("Curious & Engaged", "🧐", "s-1", "ship it", "feel"))

    def test_feel_accepts_a_typographic_minus_and_rejects_values_out_of_range(self):
        self.assertEqual(self.run_script("feel.py", "−0.4", "0.8", "0.5", "😤", "Stuck").returncode, 0)
        self.assertEqual(self.records()[0]["valence"], -0.4)
        self.assertNotEqual(self.run_script("feel.py", "1.4", "0.5", "0.3", "x", "y").returncode, 0)
        self.assertEqual(len(self.records()), 1)

    def test_feel_without_a_session_logs_nothing(self):
        env = dict(self.env); env.pop("CLAUDE_CODE_SESSION_ID")
        self.assertNotEqual(self.run_script("feel.py", "0.5", "0.5", "0.3", "x", "y", env=env).returncode, 0)
        self.assertEqual(self.records(), [])

    # --- log_valence.py
    def hook(self, payload, agent="tester"):
        r = self.run_script("log_valence.py", agent, stdin=json.dumps(payload))
        self.assertEqual(r.returncode, 0)
        return r

    def test_hook_logs_the_block_of_the_reply_it_is_given(self):
        self.hook({"session_id": "s-2", "cwd": "/w", "last_assistant_message": "Goal as I understand it: test it.\n" + BLOCK})
        (rec,) = self.records()
        self.assertEqual((rec["valence"], rec["arousal"], rec["tag"], rec["internal"], rec["session"], rec["goal"]),
                         (0.7, 0.55, "Curious & Engaged", 0.3, "s-2", "test it."))

    def test_hook_reads_the_block_from_the_transcript(self):
        t = self.transcript(self.user("hello"), self.assistant(BLOCK))
        self.hook({"session_id": "s-3", "transcript_path": t})
        self.assertEqual(len(self.records()), 1)

    def test_hook_does_not_reach_back_into_an_earlier_turn(self):
        t = self.transcript(self.user("first"), self.assistant(BLOCK), self.user("second"), self.assistant("No block here."))
        self.hook({"session_id": "s-4", "transcript_path": t, "last_assistant_message": "No block here."})
        self.assertEqual(self.records(), [])

    def test_hook_ignores_the_block_inside_a_tool_result_or_a_user_message(self):
        tool = {"type": "user", "message": {"content": [{"type": "tool_result", "content": BLOCK}]}}
        t = self.transcript(self.user("please write " + BLOCK), tool, self.assistant("Done, no block."))
        self.hook({"session_id": "s-5", "transcript_path": t})
        self.assertEqual(self.records(), [])

    def test_hook_keeps_one_line_when_stop_fires_twice(self):
        payload = {"session_id": "s-6", "last_assistant_message": BLOCK}
        self.hook(payload); self.hook(payload)
        self.assertEqual(len(self.records()), 1)

    def test_hook_survives_bad_input(self):
        r = self.run_script("log_valence.py", "tester", stdin="not json")
        self.assertEqual((r.returncode, self.records()), (0, []))

    # --- statusline_face.py
    def status(self, session="s-1", *args):
        payload = {"session_id": session, "workspace": {"current_dir": "/x/project"}, "model": {"display_name": "Model"}}
        out = self.run_script("statusline_face.py", *args, stdin=json.dumps(payload)).stdout
        return __import__("re").sub(r"\x1b\[[0-9;]*m", "", out)

    def test_status_line_before_any_reading(self):
        self.assertEqual(self.status(), "▌ project  ·  Model    (· ·)  no reading yet")

    def test_status_line_shows_face_values_and_arrows(self):
        self.run_script("feel.py", "0.3", "0.6", "0.3", "🙂", "Fine")
        self.run_script("feel.py", "0.8", "0.6", "0.2", "😄", "Glad")
        self.assertEqual(self.status(), "▌ project  ·  Model    😄 (◕▽◕)  Glad    V: +0.8 ↗  A: 0.6 →    Plan: in 0.2 / out 0.8")
        self.run_script("feel.py", "-0.5", "0.2", "0.8", "😞", "Low")
        self.assertEqual(self.status(), "▌ project  ·  Model    😞 (◔︵◔)  Low    V: −0.5 ↘  A: 0.2 ↘    Plan: in 0.8 / out 0.2")
        self.assertIn("no reading yet", self.status("another-session"))

    def test_status_line_links_the_face_when_the_toggle_link_exists(self):
        self.run_script("feel.py", "0.8", "0.6", "0.2", "😄", "Glad")
        self.assertNotIn("\x1b]8;;", self.run_script("statusline_face.py", stdin=json.dumps({"session_id": "s-1"})).stdout)
        with open(os.path.join(self.tmp.name, "toggle.link"), "w") as f:
            f.write("idea://agent-faces/toggle\n")
        out = self.run_script("statusline_face.py", stdin=json.dumps({"session_id": "s-1"})).stdout
        self.assertIn("\x1b]8;;idea://agent-faces/toggle\a", out)
        self.assertEqual(out.count("\x1b]8;;"), 2)                       # opened and closed
        self.assertIn("(◕▽◕)", out.split("\x1b]8;;")[1])                  # the face is the linked text
        agy = json.dumps({"session_id": "s-1", "conversation_id": "s-1"})     # Antigravity: no link
        self.assertNotIn("\x1b]8;;", self.run_script("statusline_face.py", stdin=agy).stdout)
        with open(self.conf, "w") as f:
            json.dump({"data": self.data, "claudeAgent": "tester", "statusClick": False}, f)
        self.assertNotIn("\x1b]8;;", self.run_script("statusline_face.py", stdin=json.dumps({"session_id": "s-1"})).stdout)

    # --- codex_statusline.py
    def codex(self, *requests, agent="tester"):
        r = self.run_script("codex_statusline.py", agent, stdin="".join(line(q) if isinstance(q, dict) else q + "\n" for q in requests))
        self.assertEqual(r.returncode, 0, r.stderr)
        return [json.loads(x) for x in r.stdout.splitlines()]

    def read(self, thread, n=1):
        meta = {"com.openai/codex-statusline-state": {"thread": thread}}
        return {"jsonrpc": "2.0", "id": n, "method": "resources/read", "params": {"uri": "ui://agent-faces/footer", "_meta": meta}}

    @staticmethod
    def leaves(node):
        if isinstance(node, str):
            return [node]
        return [s for c in (node or {}).get("children", []) for s in Case.leaves(c)]

    def test_codex_provider_advertises_one_statusline(self):
        init, tools = self.codex({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}},
                                 {"jsonrpc": "2.0", "method": "notifications/initialized"},
                                 {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
        self.assertEqual(init["result"]["serverInfo"]["name"], "agent-faces")
        (tool,) = tools["result"]["tools"]
        self.assertEqual(tool["_meta"]["openai/ui"]["entrypoints"], [{"type": "statusline", "resourceUri": "ui://agent-faces/footer"}])

    def test_codex_provider_draws_the_thread_s_face(self):
        self.run_script("feel.py", "0.3", "0.6", "0.3", "🙂", "Fine")
        self.run_script("feel.py", "0.8", "0.6", "0.2", "😄", "Glad")
        thread = {"id": "s-1", "name": "kaiti-486", "model": {"display_name": "GPT", "reasoning_level": "max"}, "workspace": {"cwd": "/w"}, "agent": {"state": "working"}}
        (reply,) = self.codex(self.read(thread))
        (content,) = reply["result"]["contents"]
        self.assertEqual((content["uri"], content["mimeType"]), ("ui://agent-faces/footer", "application/json"))
        tree = json.loads(content["text"])
        self.assertEqual(tree["type"], "row")
        self.assertEqual(self.leaves(tree), ["GPT max", "/w", "kaiti-486", "😄 (◕▽◕)", "Glad", "V: +0.8 ↗  A: 0.6 →", "Plan: in 0.2 / out 0.8"])

    def test_codex_provider_never_fails_a_read(self):
        no_reading, empty, bad_uri, garbage, unknown = self.codex(
            self.read({"id": "nobody", "model": {"display_name": "GPT"}}), self.read({}, 2),
            {"jsonrpc": "2.0", "id": 3, "method": "resources/read", "params": {"uri": "ui://other"}},
            "not json", {"jsonrpc": "2.0", "id": 5, "method": "no/such"})
        self.assertIn("(· ·)  no reading yet", self.leaves(json.loads(no_reading["result"]["contents"][0]["text"])))
        self.assertIn("result", empty)
        self.assertEqual((bad_uri["error"]["code"], garbage["error"]["code"], unknown["error"]["code"]), (-32602, -32700, -32601))

    def test_status_line_prints_nothing_on_bad_input(self):
        r = self.run_script("statusline_face.py", stdin="garbage")
        self.assertEqual((r.returncode, r.stdout), (0, ""))

    # --- Codex: the waiting hook and the command that installs the hooks
    def codex_conf(self, **more):
        home = os.path.join(self.tmp.name, "codex home")
        with open(self.conf, "w") as f:
            json.dump(dict({"data": self.data, "codexAgent": "kaiti", "codexDir": home}, **more), f)
        return os.path.join(home, "hooks.json")

    def test_waiting_hook_notes_the_session_and_prints_nothing(self):
        self.codex_conf()
        r = self.run_script("codex_waiting.py", stdin=json.dumps({
            "session_id": "01a23709-ea74-7751-9581-00fbe62a29b9", "hook_event_name": "PermissionRequest", "tool_name": "Bash",
            "transcript_path": "/tmp/rollout.jsonl", "tool_input": {"command": "secret command", "description": "May I?"}}))
        self.assertEqual((r.returncode, r.stdout, r.stderr), (0, "", ""))
        with open(os.path.join(self.data, "kaiti", "waiting", "01a23709-ea74-7751-9581-00fbe62a29b9.json")) as f:
            text = f.read()
        note = json.loads(text)
        self.assertEqual((note["tool"], note["transcript"]), ("Bash", "/tmp/rollout.jsonl"))
        self.assertAlmostEqual(note["ts"], __import__("time").time(), delta=30)
        self.assertNotIn("secret", text)
        self.assertNotIn("May I", text)

    def test_waiting_hook_survives_bad_input(self):
        self.codex_conf()
        for bad in ("", "not json", json.dumps({"session_id": "../../etc/x"}), json.dumps([1])):
            r = self.run_script("codex_waiting.py", stdin=bad)
            self.assertEqual((r.returncode, r.stdout), (0, ""))
        self.assertFalse(os.path.exists(os.path.join(self.data, "kaiti", "waiting")) and os.listdir(os.path.join(self.data, "kaiti", "waiting")))

    def test_codex_setup_adds_what_is_missing_and_keeps_the_rest_in_place(self):
        hooks = self.codex_conf()
        os.makedirs(os.path.dirname(hooks))
        before = {"hooks": {"Stop": [{"hooks": [{"type": "command", "command": "/elsewhere/log_valence.py kaiti", "timeout": 10}]},
                                     {"hooks": [{"type": "command", "command": "/x/namer.py hook"}]}],
                            "PostToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "/x/other.py"}]}]}}
        with open(hooks, "w") as f:
            json.dump(before, f)
        r = self.run_script("codex_setup.py", "on")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("/hooks", r.stdout)
        with open(hooks) as f:
            after = json.load(f)
        self.assertEqual(after["hooks"]["Stop"], before["hooks"]["Stop"])              # a reading hook was there: untouched
        self.assertEqual(after["hooks"]["PostToolUse"], before["hooks"]["PostToolUse"])
        (group,) = after["hooks"]["PermissionRequest"]
        self.assertEqual(group["hooks"][0]["command"], os.path.join(ROOT, "codex_waiting.py") + " kaiti")
        with open(hooks + ".bak-agent-faces") as f:
            self.assertEqual(json.load(f), before)
        self.assertIn("already", self.run_script("codex_setup.py", "on").stdout)           # a second run changes nothing
        with open(hooks) as f:
            self.assertEqual(json.load(f), after)
        self.assertIn("codex_waiting.py kaiti", self.run_script("codex_setup.py", "status").stdout)
        self.assertEqual(self.run_script("codex_setup.py", "off").returncode, 0)
        with open(hooks) as f:
            self.assertEqual(json.load(f), before)                                      # only this folder's entry is removed

    def test_codex_setup_starts_a_hooks_file_and_refuses_a_broken_one(self):
        hooks = self.codex_conf()
        self.assertIn("not set", self.run_script("codex_setup.py", "status").stdout)
        self.assertEqual(self.run_script("codex_setup.py", "on").returncode, 0)
        with open(hooks) as f:
            doc = json.load(f)
        self.assertEqual(sorted(doc["hooks"]), ["PermissionRequest", "Stop"])
        self.assertEqual(os.stat(hooks).st_mode & 0o777, 0o600)
        os.chmod(hooks, 0o640)
        self.run_script("codex_setup.py", "off")
        self.run_script("codex_setup.py", "on")
        self.assertEqual(os.stat(hooks).st_mode & 0o777, 0o640)
        self.assertTrue(doc["hooks"]["Stop"][0]["hooks"][0]["command"].endswith("log_valence.py kaiti"))
        with open(hooks, "w") as f:
            f.write("[1, 2")
        r = self.run_script("codex_setup.py", "on")
        self.assertNotEqual(r.returncode, 0)
        with open(hooks) as f:
            self.assertEqual(f.read(), "[1, 2")


if __name__ == "__main__":
    unittest.main()
