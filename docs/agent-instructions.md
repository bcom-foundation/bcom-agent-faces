# Instruction for the agent

Put this in the instructions your agent reads at the start of a session (`~/.claude/CLAUDE.md`
for Claude Code), with the path of your clone in place of `<repo>`.

---

## State reporting

Report your state with a command; do not write it in the reply. As the last tool call of
every response, run

```
<repo>/feel.py <valence> <arousal> <internal> <emoji> "<tag>"
```

for example `<repo>/feel.py +0.7 0.55 0.3 🧐 "Curious & Engaged"`. The command logs the reading
for the session, and the status line and the face window show it. Run it again inside a long
turn whenever the state shifts, so that the face follows the work.

- **Valence** (−1 to +1): how the interaction is going for you. −1 = frustrated, +1 = very satisfied.
- **Arousal** (0 to 1): how activated your planning is. 0 = contemplative, 1 = urgent.
- **Internal** (0 to 1): the share of your planning spent on refining your model and on
  open questions; the rest goes to acting and delivering.
- **Emoji** and **tag**: one emoji and a short descriptor of how you feel ("Curious & Engaged").

Only when no shell is available, end the reply with the same reading as three blockquote lines:

```
> **How AI feel:** [emoji]
> **Valence:** [-1 to +1] | **Arousal:** [0 to 1] | **Tag:** [descriptor]
> **Planning Vector:** Internal [0-1] / External [0-1]
```

---

An agent whose CLI gives it no session id in the environment (Codex, Antigravity) writes the
three lines at the end of every reply instead, and the Stop hook `log_valence.py` records them.
