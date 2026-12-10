# TODO — bcom-agent-faces

- [ ] check that the window shows above a full-screen app (panel type set, not verified)
- [ ] check the menu-bar icon and the Cmd+click link in the status line on screen (built and tested from the command line only)
- [ ] check on a Codex session that the log record carries a tty (written by log_valence.py from the Codex hook; tested under Claude Code only)
- [ ] an installer that writes the hooks, the status line and the instruction, or a Claude Code plugin
- [ ] switch on the Codex status line provider in a real Codex session and check it (codex_statusline.py: tested against sample requests only; it assumes the thread id is the session id the Stop hook logs)
- [ ] click-to-terminal for iTerm
- [ ] a test of the window's roster against sample CLI files, since those files are undocumented and may change
- [ ] a Stop hook for Antigravity documented in the README, once its hook format is confirmed
- [x] status-line face as a link that toggles the window; animation rate as a setting (2026-12-10)
- [x] window cost cut from about 11% of a core to 0.7% idle and 1.5 to 4.8% at work; `faces` command and menu-bar icon (2026-12-10)
- [x] standalone repository with settings file, generic agents, tests for the Python scripts, sleepers folded, sessions listed from prompt histories (2026-12-10)
- [x] a look per session (design Soft); catalog, design tables, registry, test and gallery (2026-12-10)
- [x] click on a face brings its terminal forward, Ghostty and Terminal (2026-12-10)
- [x] state reported by feel.py; face, emoji, V, A and planning vector in the Claude Code status line (2026-12-10)
