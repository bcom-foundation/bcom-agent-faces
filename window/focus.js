// Bring the terminal that runs a session to the front. Plain Node, no Electron, so it
// can be tested from a shell:
//   node -e "require('./focus').focusTerminal({name:'my-session', pid:1234}).then(console.log)"
//
// The session's tty comes from its process id (Claude Code records it) or from the tty
// its hook wrote in the log. The program that owns that tty is found by walking up the
// process tree, so no terminal program is ever launched by a click.
//   Ghostty (1.3+)  no tty in its scripting interface: the terminal is found by title,
//                   in which Claude Code and Codex put the session name.
//   Terminal        the tab is found by its tty.
const { execFile } = require('child_process');

const run = (cmd, args) => new Promise(resolve =>
  execFile(cmd, args, { timeout: 8000 }, (err, out) => resolve(err ? null : String(out))));
const osa = script => run('/usr/bin/osascript', ['-e', script]);

// A script's own "activate" does not always bring the program forward when another
// one is in front (measured with Terminal on macOS 26); opening the program does.
const bringForward = app => run('/usr/bin/open', ['-a', app]);

async function ttyOf(pid) {
  const t = ((await run('/bin/ps', ['-o', 'tty=', '-p', String(pid)])) || '').trim();
  return t && t !== '??' ? t : '';
}

// Which terminal program owns this process: walk up the parents until a known one.
async function hostOf(pid) {
  for (let i = 0, p = String(pid); i < 12 && p && p !== '0' && p !== '1'; i++) {
    const line = ((await run('/bin/ps', ['-o', 'ppid=,comm=', '-p', p])) || '').trim();
    if (!line) return '';
    const comm = line.replace(/^\d+\s+/, '');
    if (/ghostty/i.test(comm)) return 'ghostty';
    if (/Terminal\.app\//.test(comm)) return 'terminal';
    p = line.split(/\s+/)[0];
  }
  return '';
}
async function anyPidOn(tty) {
  const out = (await run('/bin/ps', ['-t', tty, '-o', 'pid='])) || '';
  return out.trim().split(/\s+/)[0] || '';
}

// The ids and the titles of all terminals, each asked for in one request (asking terminal
// by terminal took 0.8 s for 35 of them, this takes 0.2 s). Printed as the ids, a line
// "--", and the titles, one per line.
const GHOSTTY_LIST = `tell application "Ghostty"
set a to id of terminals
set b to name of terminals
end tell
set AppleScript's text item delimiters to linefeed
return (a as text) & linefeed & "--" & linefeed & (b as text)`;
// That answer as "id<tab>title" lines.
function listing(out) {
  const lines = out.replace(/\n$/, '').split('\n'), cut = lines.indexOf('--');
  if (cut < 0) return '';
  const ids = lines.slice(0, cut), names = lines.slice(cut + 1);
  return ids.length === names.length ? ids.map((id, i) => id + '\t' + names[i]).join('\n') : '';
}
// What is in front after a click, for the record of clicks (main.js).
const inFront = async () => ((await osa(`tell application "Ghostty" to return (name of front window) & " | Ghostty in front: " & frontmost`)) || 'Ghostty did not answer').trim();
const titleName = t => t.replace(/^[^A-Za-z0-9~\/]+/, '').split(' | ')[0].trim();
const lastFocused = {};

// The terminals of a listing ("id<tab>title" lines) whose title carries one of the names:
// those of the first name that has any, as { name, ids }.
function titled(listing, names) {
  const rows = listing.split('\n').map(l => l.split('\t')).filter(p => p.length >= 2 && /^[0-9A-F-]{36}$/i.test(p[0]));
  for (const name of names) {
    const ids = rows.filter(p => titleName(p.slice(1).join('\t')) === name).map(p => p[0]);
    if (name && ids.length) return { name, ids };
  }
  return { name: names[0] || '', ids: [] };
}

async function focusGhostty(names) {
  const out = await osa(GHOSTTY_LIST);
  if (out === null) return { ok: false, why: 'Ghostty did not answer' };
  const { name, ids } = titled(listing(out), names);
  if (!ids.length) return { ok: false, why: 'no Ghostty terminal titled ' + name };
  // Two terminals with the same name are visited in turn on repeated clicks.
  const id = ids[(ids.indexOf(lastFocused[name]) + 1) % ids.length];
  lastFocused[name] = id;
  const done = await osa(`tell application "Ghostty"\nfocus (first terminal whose id is "${id}")\nactivate\nend tell`);
  if (done === null) return { ok: false, why: 'Ghostty refused the focus command' };
  await bringForward('Ghostty');
  return { ok: true, app: 'Ghostty', matches: ids.length };
}

async function focusTerminalApp(tty) {
  if (!/^ttys?\d+$/.test(tty)) return { ok: false, why: 'no tty known for this session' };
  const out = await osa(`tell application "Terminal"
repeat with w in windows
repeat with t in tabs of w
if tty of t is "/dev/${tty}" then
set selected of t to true
set frontmost of w to true
activate
return "found"
end if
end repeat
end repeat
return "none"
end tell`);
  if (out === null) return { ok: false, why: 'Terminal did not answer' };
  if (out.trim() !== 'found') return { ok: false, why: 'no Terminal tab on ' + tty };
  await bringForward('Terminal');
  return { ok: true, app: 'Terminal' };
}

// session: { name, also?, pid?, tty? }. "also" holds other names the session goes by.
async function focusTerminal(session) {
  const names = [session.name].concat(session.also || []).map(n => String(n || '')).filter(Boolean);
  let tty = session.pid ? await ttyOf(session.pid) : '';
  if (!tty) tty = String(session.tty || '').replace(/^\/dev\//, '');
  const pid = session.pid || (tty ? await anyPidOn(tty) : '');
  const host = pid ? await hostOf(pid) : '';
  if (host === 'terminal') return focusTerminalApp(tty);
  if (host === 'ghostty') return focusGhostty(names);
  // Host unknown (a session whose process and tty are not on record): Ghostty can
  // still be searched by title when it is running.
  if (/\/ghostty$/im.test((await run('/bin/ps', ['-axo', 'comm='])) || '')) return focusGhostty(names);
  return { ok: false, why: 'terminal program not recognized' };
}

module.exports = { focusTerminal, hostOf, ttyOf, titled, titleName, listing, inFront };
