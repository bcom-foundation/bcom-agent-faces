# TODO — bcom-agent-faces

- [ ] check that the window shows above a full-screen app (panel type set, not verified)
- [ ] check on a Codex session that the log record carries a tty (written by log_valence.py from the Codex hook; tested under Claude Code only)
- [ ] look at the Codex status line on a session that has replied, once the feature is on for the shared server (seen in an isolated new session only, which shows "no reading yet")
- [ ] Codex PermissionRequest hook (codex_waiting.py, written into K's hooks.json by "faces codex on" on 2026-12-10): after K trusts it in /hooks, check that a note appears in <data>/kaiti/waiting/ at Kaiti's next approval prompt, then drop the "not yet seen" line from the README's Limits
- [ ] "faces claude on": the same one-command setup for Claude Code (status line, Stop hook, instruction text)
- [ ] click-to-terminal for iTerm
- [ ] a test of the window's roster against sample CLI files, since those files are undocumented and may change
- [ ] a Stop hook for Antigravity documented in the README, once its hook format is confirmed
- [x] a Codex session in a turn it continued by itself (no new prompt) is shown as working: turn state read from the session log (2026-12-11)
- [x] soft red pulsing circle on a session that waits for the user: Claude Code from the session record's "waiting" status, Codex inferred from the session log (window/codex.js); listed first and counted in red (2026-12-10)
- [x] README pictures and "Where it runs"; About page in the window and readings section in the README, with the KT sources (2026-12-10)
- [x] Cmd+click on the status-line face toggles the window, through a link scheme Claude Code follows; confirmed on screen (2026-12-10)
- [x] status-line face as a link that toggles the window; animation rate as a setting (2026-12-10)
- [x] window cost cut from about 11% of a core to 0.7% idle and 1.5 to 4.8% at work; `faces` command and menu-bar icon (2026-12-10)
- [x] standalone repository with settings file, generic agents, tests for the Python scripts, sleepers folded, sessions listed from prompt histories (2026-12-10)
- [x] a look per session (design Soft); catalog, design tables, registry, test and gallery (2026-12-10)
- [x] click on a face brings its terminal forward, Ghostty and Terminal (2026-12-10)
- [x] state reported by feel.py; face, emoji, V, A and planning vector in the Claude Code status line (2026-12-10)
