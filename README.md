# Agent faces

<p align="center">
  <img src="docs/img/window.png" width="300" alt="The face window: a large face for the session in use, small faces for the others, and a tile for those asleep">
</p>

Twenty terminals, an agent in each, and from the outside they all look alike. Agent faces
gives every session a face. It smiles when the work goes well and frowns when it does not,
looks aside when it is thinking, glances about while it works, and falls asleep when you
have not spoken to it for hours. Click a face and its terminal comes to the front.

For macOS; see [Where it runs](#where-it-runs).

<p align="center">
  <img src="docs/img/faces.svg" width="820" alt="One face in six moods, from stuck to delighted, and eight sessions with different looks">
</p>

The same face fits in one line of text, for the bottom of a terminal:

| the session is | valence | arousal | face |
|---|---|---|---|
| delighted | +0.95 | 0.95 | `(◉▽◉)` |
| pleased | +0.6 | 0.6 | `(◕‿◕)` |
| thinking (planning mostly internal) | +0.3 | 0.5 | `(◔ᵕ◔)` |
| idling | 0 | 0.1 | `(–‒–)` |
| uneasy | −0.3 | 0.6 | `(◕﹏◕)` |
| stuck | −0.75 | 0.9 | `(◉︵◉)` |

## What it does

Each session of a coding agent (Claude Code, Codex, Antigravity) reports a short reading of its state as it works: valence, arousal, how
its planning divides between thinking and acting, an emoji and a tag. The reading is drawn in
two places:

- **the status line** of each Claude Code session, as a one-line face with the numbers:
  `😊 (◕▽◕)  Pleased & Attentive    V: +0.75 ↗  A: 0.5 →    Plan: in 0.25 / out 0.75`;
- **a floating window** that stays above your other windows, with one large face for the
  session you last spoke to and a small face for every other session. A session at work
  glows and moves its eyes; one that has stopped to wait for you (a permission prompt, a
  question) is circled in a soft red light that rises and falls; one idle for hours sleeps
  and folds away. A click on a face
  brings that session's terminal to the front.

Every session has its own look (hair, glasses, beard, earrings) so that twenty terminals can
be told apart at a glance, and every agent its own color.

The readings are self-reports written by the agent. They show how the agent scores the
interaction, and nothing here measures an inner state.

## What the readings mean

| reading | range | meaning | on the face |
|---|---|---|---|
| **Valence** (V) | −1 to +1 | how the agent scores the interaction against its goals: near +1 the work is going as it should, near −1 it is stuck, corrected or failing | the mouth, and the color of the cheeks |
| **Arousal** (A) | 0 to 1 | how ready the agent is to act, and with what intensity: near 0 passive or contemplative, near 1 urgent and decisive | how wide the eyes open |
| **Planning vector** (in / out) | two shares that sum to 1 | how planning divides between internal work (refining its model, questioning, exploring what it is unsure of) and external work (committing to actions, delivering the answer) | the eyes drift aside as the internal share grows |
| **Tag** and **emoji** | free text | the agent's own words for how the state feels | shown beside the face |
| ↗ ↘ → | | the change of a number since the session's previous reading | |

The reading comes from [Kolmogorov Theory](https://giulioruffini.com/kt) (KT), an account of
cognition and experience built on algorithmic information theory. KT describes an agent as a
system that builds compressed models of its world and uses them to plan and act so as to
maximize an objective function. Such an agent has three parts:

- a **Modeling Engine**, which builds, updates and runs models of the world and of the agent
  itself;
- an **Objective Function**, which evaluates and ranks current or predicted states, and whose
  proposed experiential counterpart is **valence**;
- a **Planning Engine**, which uses modeling and valuation to select actions, and whose
  proposed experiential counterpart is **arousal**, hypothesized to reflect readiness for a
  foreseen action and its anticipated intensity.

A reading samples this triad. Valence reports on the Objective Function and arousal on the
Planning Engine, in the sense of the 2026 preprint below. The planning vector is this tool's
own second reading of the Planning Engine: how its effort divides between refining the models
and committing to action. The Modeling Engine shows in the work itself. KT uses the same triad
to describe people; the 2024 paper below treats depression as a state of persistently low
valence.

The readings were introduced to follow how an agent's reported valence and planning change
over a long collaboration. Whether such reports track anything in the system is an open
question.

- [giulioruffini.com/kt](https://giulioruffini.com/kt): the KT papers, each with a summary.
- G. Ruffini, [An algorithmic information theory of consciousness](https://doi.org/10.1093/nc/nix019), Neuroscience of Consciousness 2017, nix019.
- G. Ruffini, F. Castaldo, E. Lopez-Sola, R. Sanchez-Todo, J. Vohryzek, [The Algorithmic Agent Perspective and Computational Neuropsychiatry: From Etiology to Advanced Therapy in Major Depressive Disorder](https://doi.org/10.3390/e26110953), Entropy 26, 953 (2024).
- G. Ruffini, F. Castaldo, J. Vohryzek, [Structured Dynamics in the Algorithmic Agent](https://doi.org/10.3390/e27010090), Entropy 27, 90 (2025).
- G. Ruffini, [The Algorithmic Regulator](https://doi.org/10.3390/e28030257), Entropy 28, 257 (2026).
- G. Ruffini, [What Must a Brain Simulation Retain to Preserve Experience?](https://doi.org/10.5281/zenodo.24280672), preprint, Zenodo (2026). Its section on agent roles defines valence and arousal as used here.

The window carries the same explanation: the **?** that appears beside the × when the pointer
is over the window, or "About the readings…" in the menu-bar menu.

**Status (December 2026).** An early release: it runs daily on one machine and has not been
installed elsewhere yet. Expect rough edges, and see Limits.

## Where it runs

- **macOS:** everything here. It was written and is used on a Mac with Apple silicon, with
  Ghostty and Terminal as terminals.
- **Linux:** untested. The reporting scripts and the status line are plain Python 3 with no
  dependencies, and the window is an Electron page, so these may work. The `faces` command,
  the start at login, the click that brings a terminal forward and the click on the
  status-line face use macOS services (launchd, AppleScript, `open`) and will not.
- **Windows:** not supported. Sessions are found through `ps`, the launcher is a shell
  script, and the terminal is brought forward by AppleScript; none of the scripts has been
  run there.

A port needs three things: a launcher for the window, a way to find a session's terminal
(`window/focus.js`), and a way to raise it. The drawing code (`window/looks.js`,
`window/designs/`) has no dependency on the system.

## Parts

| file | role |
|---|---|
| `feel.py` | the command an agent runs to report its state; appends one line to its log |
| `log_valence.py` | Stop hook that records the state block of a reply, for agents that write it in the reply |
| `statusline_face.py` | status line for Claude Code and the Antigravity CLI |
| `codex_statusline.py` | status line provider for Codex |
| `codex_waiting.py` | Codex hook that notes a session waiting for your approval |
| `codex_setup.py` | writes and removes the Codex hooks (`faces codex on`, `off`) |
| `window/` | the floating window (Electron); `about.html` is its About page |
| `faces` | turns the window on and off; `faces click` and `faces codex` set up the link and the Codex hooks |
| `faces_common.py` | settings and data paths shared by the Python scripts |
| `docs/agent-instructions.md` | the instruction to give your agent |
| `docs/design/` | the design studies the faces came from |
| `docs/img/` | the pictures in this page; `make_strip.js` redraws the strip of faces |

A reading is one JSON line in `<data>/<agent>/interaction_log.jsonl`: emoji, valence,
arousal, tag, internal, external, time, session id, folder, tty, and the session goal when the
agent states one. The conversation is never recorded, and nothing leaves the machine.

## Install

1. Clone the repository. Python 3.9 or later and Node are needed; the scripts use only the
   standard library. Below, `<repo>` is the full path of your clone.
2. **Instruction.** Add the text of `docs/agent-instructions.md` to your agent's instructions
   (`~/.claude/CLAUDE.md` for Claude Code).
3. **Status line and hook** for Claude Code, in `~/.claude/settings.json`:

   ```json
   {
     "statusLine": { "type": "command", "command": "<repo>/statusline_face.py" },
     "hooks": {
       "Stop": [
         { "hooks": [ { "type": "command", "command": "<repo>/log_valence.py claude", "timeout": 10 } ] }
       ]
     }
   }
   ```

   The hook is the fallback for replies that carry the state as a block of text; an agent
   that runs `feel.py` does not need it. The Antigravity CLI takes the same `statusLine`
   block in `~/.gemini/antigravity-cli/settings.json` (give the agent's name and a color:
   `<repo>/statusline_face.py antigravity green`).
4. **Hooks for Codex.** One command writes them into `~/.codex/hooks.json`:

   ```
   <repo>/faces codex on
   ```

   It adds what is missing of two hooks and leaves every other entry where it is: `Stop`
   runs `log_valence.py` (Codex reports in the reply), and `PermissionRequest` runs
   `codex_waiting.py`, which notes that a session waits for your approval so that the
   window can circle it in red. Codex runs a hook only after you have reviewed it: open
   Codex, type `/hooks` and trust the new entries. `faces codex` shows what is set and
   `faces codex off` removes the entries again; the file as it was is kept as
   `hooks.json.bak-agent-faces`. If you named your Codex agent, set `codexAgent` in the
   settings file first.

5. **Status line for Codex** (optional, experimental in Codex 0.171 and later). Codex takes
   a custom status line from a small server it starts itself, not from a command:

   ```
   codex mcp add agent-faces -- python3 -u <repo>/codex_statusline.py
   ```

   Then, in Codex: switch on **Custom status line** in `/experimental`, restart Codex, open
   `/statusline`, choose **Choose a status line provider** and pick **Agent faces**. That
   entry is absent from `/statusline` until the feature is on. Codex sessions share one
   background server, and Codex asks to restart it when the feature changes, which may
   interrupt sessions that are working: switch it on when they are idle. To try it in one
   session without touching the others, start that session with
   `codex --no-daemon --enable tui_extensions_statusline`.
6. **Window.** `cd window && npm install && npx electron --version` (the last command fetches
   Electron's binary, about 250 MB, which current versions download at first use), then
   `<repo>/faces on`. Link `faces` into a folder
   on your PATH to call it from anywhere. Drag the window where you want it, by its top
   row (a short bar marks it when the pointer is over the window) or by any other part that
   is not a face (a click on a face brings its terminal forward); it remembers
   the place. Drag a small face onto another to give it that place: your arrangement is
   kept, new sessions follow it, and "Arrange faces automatically" in the window's menu
   (the ⋯ button in its top row) returns to the automatic order: those that need you,
   those at work, then the most recently active. When the window grows with the number of
   sessions and would reach below the screen, it moves up, and returns when it is shorter
   again.
7. **Link in the status line** (optional, macOS). `faces click on` makes the face in the
   status line a link that shows or quits the window; see below for how.

If you have given your agents names, say so in the settings file below and use those names in
the hook commands in place of `claude` and `codex` (`faces codex on` reads the name from
the settings file).

## Turning the window on and off

- **Menu.** The ⋯ button in the window's top row (it appears with ? and × when the pointer
  is over the window) opens a menu: Hide faces, Arrange faces automatically, Start at
  login, About the readings, Quit faces. A right-click on a face opens the same menu.
  Hidden, the window reads and draws nothing.
- **Menu bar.** While it runs, the window also has a small face icon in the menu bar with
  that menu, which is how a hidden window is shown again. In a full-screen space the menu
  bar appears when the pointer reaches the top of the screen. On a MacBook with a notch
  and a full menu bar, macOS can place the icon behind the notch, where it cannot be seen
  or moved; use the command, the keyboard shortcut or the status-line link instead.
- **Command.** `faces on`, `faces off`, `faces toggle`, `faces status`; `faces login on` and
  `faces login off` set whether it starts at login (a LaunchAgent, `one.bcom.agent-faces`).
- **Status line.** After `faces click on`, Cmd+click the emoji and face in the Claude Code
  status line: the window appears, or quits if it is there. Claude Code acts on the click
  itself (seen in version 2.1): it shows a file link in the Finder, refuses a link whose
  scheme it does not know, and follows only `http`, `https` and the schemes of some editors
  and applications (`idea`, `jetbrains`, `windsurf`, `zed`, `vscode-insiders`, `figma`,
  `linear`, `notion`, `slack`, `cursor`, `vscode`). The command therefore makes a small
  application, kept beside the settings file, that answers one of those schemes, the first
  that no application on your Mac answers, and the status line links to
  `<scheme>://agent-faces/toggle`. `faces click on zed` picks the scheme yourself; `faces
  click` shows the one in use. If you later install the application the scheme belongs to,
  run `faces click on` again to move the toggle to another scheme. `faces click off`
  removes the application and the link. Your terminal must support links (Ghostty, iTerm2,
  Kitty and WezTerm do; Terminal does not).
- **Keyboard.** Set `"hotkey"` in the settings, for example `"Control+Alt+Command+F"`, and
  those keys hide and show the window from any application while it runs.
- **On the window.** The × shown on hover quits it.

The status-line face is separate: it is there as long as `statusLine` in
`~/.claude/settings.json` names `statusline_face.py`.

## Settings

One optional file, `~/.agent-faces/config.json`:

```json
{
  "data": "~/.agent-faces/data",
  "claudeAgent": "claude",
  "claudeDirs": ["~/.claude"],
  "codexAgent": "codex",
  "antigravityAgent": "antigravity",
  "names": "",
  "agents": {
    "klaus": { "name": "Klaus", "color": "#a48bf5", "base": "boy" },
    "kaiti": { "name": "Kaiti", "color": "#63c2ba", "base": "girl" }
  },
  "design": "soft",
  "animationHz": 5,
  "statusStyle": "line",
  "statusClick": true,
  "hotkey": "",
  "electron": ""
}
```

`claudeAgent`, `codexAgent` and `antigravityAgent` are the names your agents go by, if you
have named them; `agents` gives each a display name, a color and a base look (`boy`, `girl`
or `any`). An agent that is not listed gets a color from its name. `claudeDirs` lists your
Claude Code configuration folders when you use more than one login, and `codexDir` names
Codex's folder if it is not `~/.codex`. `names` is a folder of
`<session id>.json` files with a `"name"`, if you keep one; the names Claude Code and Codex
give their own sessions are used without it, and come first. `animationHz` is how many times a second the working look moves (1 to
20; see Cost). `statusClick: false` leaves the status-line face unlinked. `electron` names an
Electron binary to use instead of `window/node_modules`.

## How the window knows the sessions

- **Claude Code** keeps a record per running session (`~/.claude/sessions/*.json`) with its
  name and whether it is busy, idle or waiting for the user, and for what ("permission
  prompt", "input needed", "dialog open"); the window reads it. A waiting session gets the
  red circle, is listed first, and is counted in red above the small faces ("1 needs you").
- **Other CLIs** have no such record. Their sessions are known from a reading or a prompt in
  the last 24 hours, and "working" is inferred when a prompt is newer than the last reading.
- **Codex and Antigravity** keep no list of open sessions either, but each holds a file
  open for every session that is loaded: Codex the session's log, Antigravity a lock
  (`~/.gemini/antigravity-cli/presence/<id>.lock`). The window reads them with `lsof` every
  20 seconds (`window/open.js`) and lists exactly the open sessions: one that has been idle
  for days keeps its face, asleep, and one you have closed loses it within 20 seconds. The
  helper threads Codex starts (its reviewer, spawned agents) are left out. If it cannot be
  told (no `lsof`, or a version that holds no such file), the 24-hour rule above applies.
- **Codex** writes a log per session (`~/.codex/sessions/…/rollout-*-<id>.jsonl`, read in
  `window/codex.js`), and the window takes "working" from it: a turn runs from a
  `task_started` event to the next `task_complete` or `turn_aborted`, and a session works
  while its turn is open and the log has been written to in the last 10 minutes. A turn
  that Codex continues by itself, hours after your last prompt, is therefore shown as
  working, and a session still in a turn stays listed up to a week after its last reading.
  In one long log (85 turns) all but six of 33 000 silences inside a turn were shorter than
  10 minutes; an open turn that has been silent longer reads "in a turn · last activity …".
- **Codex** keeps no record that a session waits for an approval. With the
  `PermissionRequest` hook (`faces codex on`), Codex runs `codex_waiting.py` when it is
  about to show an approval prompt of any kind, and the script notes the time in
  `<data>/<agent>/waiting/<session>.json`; the session is circled from then until its log
  shows a tool result or the end of the turn. Without the hook the window infers the wait
  from the session log alone: a tool call of the running turn asked to run outside the sandbox
  (`require_escalated`) and has had no result for eight seconds. In one long log, 48 of 74
  such requests had their result within 3 s (approved by a standing rule) and 25 of the
  other 26 waited more than 12 s. Inferred, a request approved by a rule whose command
  then runs longer than eight seconds shows the circle until the call returns (about 30 s
  at most), and prompts of other kinds (a patch outside the workspace) are missed.
  When Codex's automatic reviewer is on (`approvals_reviewer = "auto_review"` in Codex's
  `config.toml`), Codex runs the hook and logs the call before the reviewer has answered,
  and the reviewer approves most requests itself (in 3 to 11 s in the six seen). The window
  then waits 20 seconds, with or without the hook, before it circles the session, so that
  only a request left to you is shown.
  A wait in an Antigravity session is not detected.
- **The session you last spoke to** comes from the prompt histories the CLIs keep.

These files are internals of the CLIs, not documented interfaces, and may change with an
update. `window/index.html` holds every such read in `roster()` and `lastPrompts()`.

A click finds the terminal through the process tree: Ghostty (1.3 or later) by the terminal's
title, which carries the session name; Terminal by its tty. Other terminal programs are not
supported. The name of a Codex session is the last one in Codex's index of sessions
(`session_index.jsonl`), which follows a renaming as the title does; an Antigravity session,
which sets no title, is looked for under its command, `agy`. When no terminal is found, the
line under the large face says so for a few seconds. Every press on a face, the request it
made and its result are also written to `clicks.log` in the window's data folder
(`~/Library/Application Support/Electron/` with the Electron of the install steps), which is
where to look when a click brings no terminal.

## Many sessions

Sessions that are awake are always shown; those idle for more than two hours fold into one
tile ("+13 asleep") that follows the faces that are awake. A click on the tile shows the
sleepers after it, and a second click in the same place ("−13 asleep") folds them away
again; the grid scrolls beyond six rows. Looks are
drawn from the session id and redrawn until they differ in hair style or color from every
listed session; a base has 35 such pairs (70 for `any`), so past that number two sessions may
share hair and differ only in glasses, beard or earrings.

## Cost

The window is always on screen, so it is built to stay cheap. It reads the sessions every two
seconds, parses a file again only when it has changed, and redraws a face or a line of text
only when it differs. The working look (glow, dots, eyes) is stepped by a timer, because a
running CSS animation keeps the compositor awake at the display's frame rate.

Measured on an M-series MacBook with a 120 Hz display and 17 sessions listed, one or two of
them at work (`top`, 12 s average over all of the window's processes, percent of one core):

| state | cost |
|---|---|
| no session at work | 0.7% |
| at work, `animationHz` 2 | 1.5% |
| at work, `animationHz` 5 (default) | 2.7% |
| at work, `animationHz` 10 | 4.8% |
| the same look as a CSS animation | 17% |

## Extending the faces

| part | file | to extend |
|---|---|---|
| catalog | `window/looks.js` | add an option to a slot of a base (repeat a name to make it more frequent), a slot, a hair color, or a base |
| design | `window/designs/soft.js` | add a drawing to the table of that trait (`HAIR`, `FACIAL`, `GLASSES`, `EXTRA`), keyed by the option's name; an option with no drawing is skipped |
| registry | `window/designs/index.js` | add a design as a new file with the same shape (`id`, `name`, `draw(look, expr, catalog, agent)`, `options`), and name it as `"design"` in the settings |

`window/gallery.html` shows every option, twenty sample sessions and the states, drawn by the
window's own code: open it after a change.

## Tests

```
python3 -m unittest discover tests     # hook, command, status line
node window/test.js                    # looks, designs, settings
```

## Limits

- macOS only; see Where it runs.
- Only Claude Code exports a session id to its tools, so only its agent can use `feel.py`
  and move its face inside a turn; the others report at the end of a reply.
- Nothing checks that an agent runs the command; a session that forgets shows its last reading.
- The status line works in Claude Code and the Antigravity CLI. In Codex it is a provider
  for the experimental custom status line (`codex_statusline.py`), written against the
  template that ships with Codex and seen working in Codex 0.175. The feature is
  experimental and may change.
- For Codex, the hook has been seen to fire on a live session with the automatic reviewer
  on (Codex 0.177): its note was written 0.05 s after the request was logged, and the
  reviewer approved the request 3 s later. A request that reached the user has not yet been
  seen with the hook; the inference from the session log has (Codex 0.175), and so has
  "working" read from the log (Codex 0.177). The log's format is not documented and may
  change, and so may the files the CLIs hold open, from which the open sessions are read
  (seen with Codex 0.177 and the Antigravity CLI of December 2026).

## License

PolyForm Noncommercial License 1.0.0 (`LICENSE`): free to use, change and share for
noncommercial purposes. For commercial use, ask BCOM (https://bcom.one). The decision is
recorded in `docs/release-decision.md`.

Required Notice: Copyright (c) 2026 Fundación Barcelona Computational Foundation (BCOM) (https://bcom.one)
