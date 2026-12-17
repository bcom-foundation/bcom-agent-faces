// What a Codex session is doing: in the middle of a turn, or waiting for the user's approval.
//
// Codex keeps no record that says so; its session log does
// (~/.codex/sessions/YYYY/MM/DD/rollout-*-<id>.jsonl). A turn runs from a "task_started"
// event to the next "task_complete" or "turn_aborted". The session is taken to work while
// its turn is open and the log has been written to in the last QUIET_S seconds: in one long
// log (85 turns, 33 000 records inside them) all but six of the silences inside a turn were
// shorter than 10 minutes, and 99.9 % were shorter than 2 minutes.
//
// For the wait for an approval two sources are used:
//
// 1. The hook (codex_waiting.py, installed by "faces codex on"). Codex runs it when it is
//    about to show an approval prompt, and it writes <data>/<agent>/waiting/<session>.json
//    with the time. The session waits from then until its log shows a tool result or the
//    end of the turn. (Seen on a live session, Codex 0.177.)
// 2. The session log alone (~/.codex/sessions/YYYY/MM/DD/rollout-*-<id>.jsonl), for a
//    session without the hook. The log holds every tool call and every result, and a
//    command that asks to run outside the sandbox ("sandbox_permissions":
//    "require_escalated") gets no result while the prompt is open. The session is taken to
//    wait when such a call of the running turn has had no result for WAIT_S seconds.
//    In one long log (74 such requests) 48 had their result within 3 s, approved by a
//    standing rule, and 25 of the other 26 waited longer than 12 s. A request approved by a
//    rule whose command runs for more than WAIT_S before the call returns is read as
//    waiting until it does; calls return within about 30 s.
const fs = require('fs'), path = require('path');

const WAIT_S = 8;
const TAIL_BYTES = 512 * 1024;
const MAX_CALLS = 30;            // how far back in the running turn an unanswered call is looked for
const MARKER_S = 24 * 3600;      // a hook's note older than this is ignored
const NO_LOG_S = 15 * 60;        // and one whose session log cannot be read counts this long
const REVIEW_WAIT_S = 20;        // with Codex's automatic reviewer on, a request counts once it is this old
const QUIET_S = 10 * 60;         // an open turn whose log has been silent this long is not shown as working
const LONG_TAIL_BYTES = 8 * 1024 * 1024;   // read when the usual tail holds no start or end of a turn, or no tool result

// The end of a log: { resolved, request, turn }. "resolved" is the time (s) of the last tool
// result or turn event, 0 if the text holds none; "request" is { since } for the latest
// call of the running turn that asked to leave the sandbox and has no result, or null;
// "turn" is 'open' or 'closed' by the last turn event, '' if the text holds none.
function scan(text) {
  const lines = text.split('\n');
  const answered = new Set();
  let resolved = 0, request = null, open = true, calls = 0, turn = '';
  for (let i = lines.length - 1; i >= 0 && (open || !resolved || !turn); i--) {
    const line = lines[i], head = line.slice(0, 200);     // Codex writes compact JSON: "type":"…" with no spaces
    const event = head.includes('"type":"event_msg"'), item = head.includes('"type":"response_item"');
    if (!event && !item) continue;
    // Results and other events of commands started earlier arrive while a call is pending.
    const mark = event && /"type":"(task_started|task_complete|turn_aborted)"/.exec(head);
    if (event && !mark) continue;
    if (mark && !turn) turn = mark[1] === 'task_started' ? 'open' : 'closed';
    if (!open && resolved) continue;                           // only the turn event is still looked for
    if (item && !/"type":"(custom_tool_call|function_call)(_output)?"/.test(head)) continue;
    let j;
    try { j = JSON.parse(line); } catch (e) { continue; }      // the cut first line of a tail
    const p = j.payload || {}, at = Date.parse(j.timestamp) / 1000 || 0;
    const output = /_output$/.test(p.type || '');
    if ((event || output) && !resolved) resolved = at;
    if (!open) continue;
    if (event) { open = false; continue; }                     // the turn's start or end: nothing older counts
    if (output) { answered.add(p.call_id); continue; }
    if (!answered.has(p.call_id) && at && /sandbox_permissions["']?\s*:\s*\\?["']require_escalated/.test(String(p.input || p.arguments || ''))) {
      request = { since: at }; open = false;
    } else if (++calls >= MAX_CALLS) open = false;
  }
  return { resolved, request, turn };
}
const pendingRequest = text => scan(text).request;

// The log of a session. A session id is a UUID of version 7, whose first 48 bits are its
// start in milliseconds, and the log is filed under the local date of that start.
const pathCache = {}, missed = {};
function rolloutPath(dir, id) {
  if (pathCache[id]) return pathCache[id];
  const ms = parseInt(String(id).replace(/-/g, '').slice(0, 12), 16);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-7/.test(id) || !ms) return null;
  if (Date.now() - missed[dir + id] < 60000) return null;     // a log that is not there is looked for once a minute
  for (const shift of [0, -1, 1]) {
    const d = new Date(ms + shift * 86400e3), two = n => String(n).padStart(2, '0');
    const day = path.join(dir, 'sessions', String(d.getFullYear()), two(d.getMonth() + 1), two(d.getDate()));
    let files = [];
    try { files = fs.readdirSync(day); } catch (e) { continue; }
    const f = files.find(x => x.endsWith('-' + id + '.jsonl'));
    if (f) return (pathCache[id] = path.join(day, f));
  }
  missed[dir + id] = Date.now();
  return null;
}

// The hook's note for a session: { ts, transcript }, or null.
function note(file) {
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    return m && +m.ts > 0 ? { ts: +m.ts, transcript: typeof m.transcript === 'string' ? m.transcript : '' } : null;
  } catch (e) { return null; }
}

// Whether Codex's automatic reviewer answers approval requests before the user is asked
// (approvals_reviewer = "auto_review" in Codex's config.toml). Codex runs the hook, and
// logs the call, before the reviewer has answered; its answers took 3 to 11 s in the six
// requests seen, so the session is taken to wait for the user only after REVIEW_WAIT_S.
const reviewCache = {};
function autoReview(dir) {
  const file = path.join(dir, 'config.toml');
  let st;
  try { st = fs.statSync(file); } catch (e) { return false; }
  const c = reviewCache[file];
  if (c && c.mtime === st.mtimeMs) return c.on;
  let on = false;
  try { on = /^\s*approvals_reviewer\s*=\s*["']auto_review["']/m.test(fs.readFileSync(file, 'utf8')); } catch (e) {}
  reviewCache[file] = { mtime: st.mtimeMs, on };
  return on;
}

// Whether a session is one the user opened: Codex also keeps logs for the helper threads
// it starts (its reviewer, spawned agents), and their first record names the parent.
const userCache = {};
function userThread(dir, id) {
  if (id in userCache) return userCache[id];
  const file = rolloutPath(dir, id);
  if (!file) return false;
  let head = '';
  try { const fd = fs.openSync(file, 'r'), buf = Buffer.alloc(4096); head = buf.toString('utf8', 0, fs.readSync(fd, buf, 0, 4096, 0)); fs.closeSync(fd); } catch (e) { return false; }
  return (userCache[id] = !/"parent_thread_id"|"subagent"/.test(head));
}

function readTail(file, size, bytes) {
  const n = Math.min(bytes, size), fd = fs.openSync(file, 'r'), buf = Buffer.alloc(n);
  try { fs.readSync(fd, buf, 0, n, size - n); } finally { fs.closeSync(fd); }
  return buf.toString('utf8');
}

// The state of a session: { known, ask, working, at }. "known" says whether its log was
// found; "ask" is what it waits for ('approval request') or ''; "working" whether it is in
// the middle of a turn; "at" the time (s) of its last activity, 0 if unknown. noteFile is
// where the hook writes for this session. The log's tail is read again only when the file
// has changed; ages are taken against the clock.
const cache = {};
function look(dir, id, now, noteFile) {
  let m = noteFile ? note(noteFile) : null;
  if (m && now - m.ts > MARKER_S) m = null;
  let file = rolloutPath(dir, id), st = null;
  if (file) try { st = fs.statSync(file); } catch (e) { delete pathCache[id]; }
  if (!st && m && m.transcript) try { st = fs.statSync(file = m.transcript); } catch (e) {}
  if (!st) return { known: false, ask: m && now - m.ts < NO_LOG_S && now - m.ts >= (autoReview(dir) ? REVIEW_WAIT_S : 0) ? 'approval request' : '', working: false, at: 0 };
  let c = cache[id];
  if (!c || c.file !== file || c.mtime !== st.mtimeMs || c.size !== st.size) {
    let end = { resolved: 0, request: null, turn: '' };
    try {
      // One record can be longer than the tail (a tool result that carries a picture runs to
      // a megabyte), and a tail cut inside it holds no result at all: a longer one is read
      // until a result or a turn event is in it.
      let bytes = TAIL_BYTES;
      for (;;) {
        end = scan(readTail(file, st.size, bytes));
        if (end.resolved || bytes >= st.size || bytes >= LONG_TAIL_BYTES) break;
        bytes *= 4;
      }
      end.blind = !end.resolved && bytes < st.size;      // nothing found, and not for want of anything to find
      // A long turn's start lies before the tail. What was read last time still holds if the
      // tail covers everything written since; otherwise a longer tail is read, and a log
      // with that much after its last turn event is inside a turn.
      if (!end.turn && st.size > TAIL_BYTES) {
        const grown = c && c.file === file ? st.size - c.size : -1;
        end.turn = grown >= 0 && grown < TAIL_BYTES / 2 && c.end.turn ? c.end.turn
          : scan(readTail(file, st.size, LONG_TAIL_BYTES)).turn || 'open';
      }
    } catch (e) {}
    c = cache[id] = { file, mtime: st.mtimeMs, size: st.size, end };
  }
  const end = c.end, written = st.mtimeMs / 1000, running = end.turn === 'open';
  const review = autoReview(dir), noteWait = review ? REVIEW_WAIT_S : 0, logWait = review ? REVIEW_WAIT_S : WAIT_S;
  // The hook's note stands until the log shows a result or a turn event after it. A log
  // whose end could not be read ("blind") says nothing either way, and then the note does not count.
  const ask = (m && !end.blind && end.resolved < m.ts && now - m.ts >= noteWait) || (end.request && now - end.request.since >= logWait) ? 'approval request' : '';
  // After a turn Codex still writes settings events to the log, so the time of an idle
  // session is that of its last turn event, not of the file.
  return { known: true, ask, working: running && !ask && now - written < QUIET_S, running, at: running ? written : end.resolved };
}
const asking = (dir, id, now, noteFile) => look(dir, id, now, noteFile).ask;

// The name a session has now: Codex appends { id, thread_name } to <dir>/session_index.jsonl
// at every renaming, by the user or by the agent, and puts that name in the terminal's title.
// The last entry of a session is its name; '' when it has none. Read again when the file changes.
const index = {};
function threadName(dir, id) {
  const file = path.join(dir, 'session_index.jsonl');
  let st;
  try { st = fs.statSync(file); } catch (e) { return ''; }
  let c = index[file];
  if (!c || c.mtime !== st.mtimeMs || c.size !== st.size) {
    c = index[file] = { mtime: st.mtimeMs, size: st.size, names: new Map() };
    let text = '';
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) {}
    for (const line of text.split('\n')) {
      if (!line) continue;
      try { const j = JSON.parse(line); if (j.id && typeof j.thread_name === 'string') c.names.set(j.id, j.thread_name.trim()); } catch (e) {}
    }
  }
  return c.names.get(id) || '';
}

module.exports = { scan, pendingRequest, rolloutPath, userThread, threadName, look, asking, WAIT_S, REVIEW_WAIT_S, QUIET_S };
