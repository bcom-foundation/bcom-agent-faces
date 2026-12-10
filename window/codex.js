// Whether a Codex session waits for the user's approval.
//
// Codex keeps no record that says so. Two sources are used:
//
// 1. The hook (codex_waiting.py, installed by "faces codex on"). Codex runs it when it is
//    about to show an approval prompt, and it writes <data>/<agent>/waiting/<session>.json
//    with the time. The session waits from then until its log shows a tool result or the
//    end of the turn.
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

// The end of a log: { resolved, request }. "resolved" is the time (s) of the last tool
// result or turn event, 0 if the text holds none; "request" is { since } for the latest
// call of the running turn that asked to leave the sandbox and has no result, or null.
function scan(text) {
  const lines = text.split('\n');
  const answered = new Set();
  let resolved = 0, request = null, open = true, calls = 0;
  for (let i = lines.length - 1; i >= 0 && (open || !resolved); i--) {
    const line = lines[i], head = line.slice(0, 200);     // Codex writes compact JSON: "type":"…" with no spaces
    const event = head.includes('"type":"event_msg"'), item = head.includes('"type":"response_item"');
    if (!event && !item) continue;
    // Results and other events of commands started earlier arrive while a call is pending.
    if (event && !/"type":"(task_started|task_complete|turn_aborted)"/.test(head)) continue;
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
  return { resolved, request };
}
const pendingRequest = text => scan(text).request;

// The log of a session. A session id is a UUID of version 7, whose first 48 bits are its
// start in milliseconds, and the log is filed under the local date of that start.
const pathCache = {};
function rolloutPath(dir, id) {
  if (pathCache[id]) return pathCache[id];
  const ms = parseInt(String(id).replace(/-/g, '').slice(0, 12), 16);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-7/.test(id) || !ms) return null;
  for (const shift of [0, -1, 1]) {
    const d = new Date(ms + shift * 86400e3), two = n => String(n).padStart(2, '0');
    const day = path.join(dir, 'sessions', String(d.getFullYear()), two(d.getMonth() + 1), two(d.getDate()));
    let files = [];
    try { files = fs.readdirSync(day); } catch (e) { continue; }
    const f = files.find(x => x.endsWith('-' + id + '.jsonl'));
    if (f) return (pathCache[id] = path.join(day, f));
  }
  return null;
}

// The hook's note for a session: { ts, transcript }, or null.
function note(file) {
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    return m && +m.ts > 0 ? { ts: +m.ts, transcript: typeof m.transcript === 'string' ? m.transcript : '' } : null;
  } catch (e) { return null; }
}

// What the session waits for ('approval request'), or ''. noteFile is where the hook writes
// for this session. The log's tail is read again only when the file has changed; ages are
// taken against the clock.
const cache = {};
function asking(dir, id, now, noteFile) {
  let m = noteFile ? note(noteFile) : null;
  if (m && now - m.ts > MARKER_S) m = null;
  let file = rolloutPath(dir, id), st = null;
  if (file) try { st = fs.statSync(file); } catch (e) { delete pathCache[id]; }
  if (!st && m && m.transcript) try { st = fs.statSync(file = m.transcript); } catch (e) {}
  if (!st) return m && now - m.ts < NO_LOG_S ? 'approval request' : '';
  let c = cache[id];
  if (!c || c.file !== file || c.mtime !== st.mtimeMs || c.size !== st.size) {
    let end = { resolved: 0, request: null };
    try {
      const n = Math.min(TAIL_BYTES, st.size), fd = fs.openSync(file, 'r'), buf = Buffer.alloc(n);
      fs.readSync(fd, buf, 0, n, st.size - n); fs.closeSync(fd);
      end = scan(buf.toString('utf8'));
    } catch (e) {}
    c = cache[id] = { file, mtime: st.mtimeMs, size: st.size, end };
  }
  if (m && c.end.resolved < m.ts) return 'approval request';
  return c.end.request && now - c.end.request.since >= WAIT_S ? 'approval request' : '';
}

module.exports = { scan, pendingRequest, rolloutPath, asking, WAIT_S };
