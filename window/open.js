// Which sessions of Codex and Antigravity are open.
//
// Neither CLI keeps a list of its running sessions, but each holds a file open for every
// session that is loaded, for as long as it is: Codex the session's log
// (rollout-…-<id>.jsonl; its background server holds one per session open in a terminal,
// an idle one too, and one per helper thread it starts), Antigravity a lock
// (presence/<id>.lock). "lsof" lists the files a process holds, so the open sessions are
// read from it every WATCH_MS while the window is shown.
const { execFile } = require('child_process');

const WATCH_MS = 20000;
const ID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const KINDS = {
  codex: { command: /^codex/, file: new RegExp('/rollout-[^/]*-(' + ID + ')\\.jsonl$') },
  antigravity: { command: /^agy/, file: new RegExp('/presence/(' + ID + ')\\.lock$') },
};
const COMMANDS = ['codex', 'agy'];

// From the output of "lsof -Fcn": for each CLI, how many of its processes run and the ids
// of the sessions whose file one of them holds.
function parse(text) {
  const out = {};
  for (const k of Object.keys(KINDS)) out[k] = { processes: 0, ids: new Set() };
  let kind = '';
  for (const line of String(text).split('\n')) {
    if (line[0] === 'p') kind = '';
    else if (line[0] === 'c') { kind = Object.keys(KINDS).find(k => KINDS[k].command.test(line.slice(1))) || ''; if (kind) out[kind].processes++; }
    else if (line[0] === 'n' && kind) { const m = KINDS[kind].file.exec(line); if (m) out[kind].ids.add(m[1]); }
  }
  return out;
}

// What is known now: per CLI the set of open session ids, or null when it cannot be told.
// A CLI that runs but holds no such file tells nothing (another version, perhaps) until
// it has been seen to hold one; a CLI with no process has no open session.
const known = { codex: null, antigravity: null }, held = {};
function take(text) {
  const p = parse(text);
  for (const k of Object.keys(p)) {
    if (p[k].ids.size) held[k] = true;
    known[k] = p[k].ids.size || held[k] || !p[k].processes ? p[k].ids : null;
  }
  return known;
}
const sessions = () => known;

// Read the open sessions now and call done(); lsof ends with 1 when one of the CLIs is not running.
function read(done) {
  execFile('/usr/sbin/lsof', ['-Fcn', ...COMMANDS.flatMap(c => ['-c', c])], { maxBuffer: 32 * 1024 * 1024, timeout: 8000 }, (err, stdout) => {
    if (err && err.code !== 1) for (const k of Object.keys(known)) known[k] = null;
    else take(stdout || '');
    if (done) done();
  });
}

module.exports = { parse, take, sessions, read, WATCH_MS };
