// Whether a Codex session waits for the user's approval, inferred from its session log.
//
// Codex keeps no record that says so. Its log (~/.codex/sessions/YYYY/MM/DD/rollout-*-<id>.jsonl)
// does hold every tool call and every result, and a command that asks to run outside the
// sandbox ("sandbox_permissions": "require_escalated") gets no result while Codex shows
// its approval prompt. A session is therefore taken to wait when the last tool call of
// its running turn made that request and has had no result for WAIT_S seconds.
//
// In one long session log (74 such requests) 48 had their result within 3 s, having been
// approved by a standing rule, and 25 of the other 26 waited longer than 12 s for the user.
// A request approved by a rule whose command then runs for more than WAIT_S before the call
// returns is read as waiting until it does; calls return within about 30 s.
const fs = require('fs'), path = require('path');

const WAIT_S = 8;
const TAIL_BYTES = 512 * 1024;

// The pending approval request at the end of a log: { since } in seconds, or null.
function pendingRequest(text) {
  const lines = text.split('\n');
  const answered = new Set();
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i], head = line.slice(0, 200);     // Codex writes compact JSON: "type":"…" with no spaces
    const event = head.includes('"type":"event_msg"'), item = head.includes('"type":"response_item"');
    if (!event && !item) continue;
    // Results and other events of commands started earlier arrive while a call is pending.
    if (event && !/"type":"(task_started|task_complete|turn_aborted)"/.test(head)) continue;
    if (item && !/"type":"(custom_tool_call|function_call)(_output)?"/.test(head)) continue;
    let j;
    try { j = JSON.parse(line); } catch (e) { continue; }      // the cut first line of a tail
    const p = j.payload || {};
    if (j.type === 'event_msg') return null;                   // the turn ended, or a newer one began with no call yet
    if (/_output$/.test(p.type)) { answered.add(p.call_id); continue; }
    if (answered.has(p.call_id)) return null;
    const asked = String(p.input || p.arguments || '');
    if (!/sandbox_permissions["']?\s*:\s*\\?["']require_escalated/.test(asked)) return null;
    const since = Date.parse(j.timestamp) / 1000;
    return since ? { since } : null;
  }
  return null;
}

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

// What the session waits for ('approval request'), or ''. The log's tail is read again
// only when the file has changed; the age of the request is taken against the clock.
const cache = {};
function asking(dir, id, now) {
  const file = rolloutPath(dir, id);
  if (!file) return '';
  let st;
  try { st = fs.statSync(file); } catch (e) { delete pathCache[id]; return ''; }
  let c = cache[id];
  if (!c || c.mtime !== st.mtimeMs || c.size !== st.size) {
    let pending = null;
    try {
      const n = Math.min(TAIL_BYTES, st.size), fd = fs.openSync(file, 'r'), buf = Buffer.alloc(n);
      fs.readSync(fd, buf, 0, n, st.size - n); fs.closeSync(fd);
      pending = pendingRequest(buf.toString('utf8'));
    } catch (e) {}
    c = cache[id] = { mtime: st.mtimeMs, size: st.size, pending };
  }
  return c.pending && now - c.pending.since >= WAIT_S ? 'approval request' : '';
}

module.exports = { pendingRequest, rolloutPath, asking, WAIT_S };
