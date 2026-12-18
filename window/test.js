// node test.js — checks of the looks and of every design, without a window.
const assert = require('assert');
const looks = require('./looks');
const designs = require('./designs');
const { CATALOG, agentDef } = looks;

// Agents as a settings file would list them, beside the built-in ones.
looks.configure({ Klaus: { name: 'Klaus', color: '#a48bf5', dark: '#2f2363', base: 'boy' }, kaiti: { color: '#63c2ba', base: 'girl' }, odd: { color: 'not-a-color', base: 'no-such-base' } });
assert.strictEqual(agentDef('klaus').slots, CATALOG.bases.boy.slots);
assert.strictEqual(agentDef('kaiti').name, 'Kaiti');
assert.strictEqual(agentDef('kaiti').lashes, true);
assert.ok(/^#[0-9a-f]{6}$/.test(agentDef('kaiti').dark));
assert.ok(/^#[0-9a-f]{6}$/.test(agentDef('odd').color) && agentDef('odd').slots === CATALOG.bases.any.slots);
// An agent nobody listed still gets a definition, the same one every time.
const stranger = agentDef('hermes');
assert.ok(/^#[0-9a-f]{6}$/.test(stranger.color) && stranger.name === 'Hermes' && agentDef('hermes') === stranger);

// A session's look is the same on every draw.
assert.deepStrictEqual(looks.assign('klaus', 'abc', []), looks.assign('klaus', 'abc', []));

const agents = ['claude', 'codex', 'klaus', 'kaiti', 'hermes'];
for (const agent of agents) {
  const slots = agentDef(agent).slots, pairsPossible = new Set(slots.hairStyle).size * new Set(slots.hairColor).size;
  // Twenty live sessions of one agent: no two share hair style and hair color.
  const given = [];
  for (let i = 0; i < 20; i++) given.push(looks.assign(agent, 'session-' + i, given));
  assert.strictEqual(new Set(given.map(l => l.hairStyle + '/' + l.hairColor)).size, 20, agent + ': hair pairs repeat among 20 sessions');
  for (const l of given) for (const slot of Object.keys(slots)) assert.ok(slots[slot].includes(l[slot]));
  // Far more sessions than hair pairs: every one still gets a valid look.
  const many = [];
  for (let i = 0; i < 300; i++) many.push(looks.assign(agent, 'many-' + i, many.slice(-60)));
  assert.ok(many.every(l => l && l.agent === agent && slots.hairStyle.includes(l.hairStyle)));
  assert.ok(new Set(many.map(l => JSON.stringify(l))).size > Math.min(60, pairsPossible), agent + ': too few distinct looks among 300');
}

// Every design draws every option of every base, in every state, into clean SVG, and
// knows a drawing for each option the catalog offers.
const states = [[0.9, 0.8, 0.2], [0.1, 0.5, 0.85], [-0.7, 0.85, 0.4], [-1, 0, 1], [1, 1, 0]];
let drawn = 0;
for (const design of Object.values(designs)) {
  for (const agent of agents) {
    const def = agentDef(agent), base = looks.draw(agent, 'base');
    for (const [slot, options] of Object.entries(def.slots)) for (const option of new Set(options)) {
      if (slot !== 'hairColor' && option !== 'none')
        assert.ok((design.options[slot] || []).includes(option), `${design.id} has no drawing for ${slot} "${option}"`);
      if (slot === 'hairColor') assert.ok(CATALOG.hairColors[option], 'no color for hair "' + option + '"');
      for (const [v, a, p] of states) for (const blink of [false, true]) for (const gaze of [0, 0.7]) {
        const svg = design.draw({ ...base, [slot]: option }, { v, a, p, blink, gaze }, CATALOG, def);
        assert.ok(svg.startsWith('<svg') && svg.trim().endsWith('</svg>'));
        assert.ok(!/NaN|undefined|null/.test(svg), `${design.id} ${agent} ${slot}=${option}: bad value in SVG`);
        drawn++;
      }
    }
  }
  // An option the design does not know is skipped, and a missing agent definition is survived.
  assert.ok(design.draw({ agent: 'klaus', hairStyle: 'mohawk', hairColor: 'green', glasses: 'monocle', facial: 'x', extra: 'y' }, { v: 0, a: 0.5, p: 0.3 }, CATALOG, agentDef('klaus')).includes('<svg'));
  assert.ok(design.draw({ agent: 'someone' }, { v: 0, a: 0.5, p: 0.3 }, CATALOG).includes('<svg'));
}

// The About page: every link leaves by https (the window opens nothing else), and the files it loads exist.
{
  const fs = require('fs'), path = require('path');
  const about = fs.readFileSync(path.join(__dirname, 'about.html'), 'utf8');
  const hrefs = [...about.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  assert.ok(hrefs.length >= 5 && hrefs.every(h => h.startsWith('https://')), 'about.html: a link that is not https');
  assert.ok(hrefs.includes('https://giulioruffini.com/kt'));
  for (const m of about.matchAll(/<script src="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, m[1])), 'about.html loads a missing file: ' + m[1]);
  assert.ok(!/<script(?![^>]*src=)/.test(about), 'about.html: inline script, which its content policy forbids');
}

// Codex, from its session log (codex.js): an approval request is pending when the last tool
// call of the running turn asked to leave the sandbox and has had no result; the session
// works while its turn is open and the log is being written to.
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const codex = require('./codex');
  const row = (s, type, payload) => JSON.stringify({ timestamp: new Date(1796927192000 + s * 1000).toISOString(), ordinal: s, type, payload });
  const call = (s, id, escalated) => row(s, 'response_item', { type: 'custom_tool_call', call_id: id, name: 'exec',
    input: 'text(await tools.exec_command({cmd:"x"' + (escalated ? ',sandbox_permissions:"require_escalated",justification:"May I?"' : '') + '}))' });
  const result = (s, id) => row(s, 'response_item', { type: 'custom_tool_call_output', call_id: id, output: 'ok' });
  const noise = s => [row(s, 'event_msg', { type: 'item_completed', item: { type: 'CommandExecution' } }), row(s, 'token_usage_record', {}), row(s, 'event_msg', { type: 'token_count' })];
  const log = (...rows) => rows.flat().join('\n') + '\n';
  const start = row(0, 'event_msg', { type: 'task_started' });
  assert.deepStrictEqual(codex.pendingRequest(log(start, call(1, 'a', true), noise(200))), { since: 1796927193 });
  assert.strictEqual(codex.pendingRequest(log(start, call(1, 'a', true), noise(5), result(9, 'a'))), null, 'answered');
  assert.strictEqual(codex.pendingRequest(log(start, call(1, 'a', false), noise(5))), null, 'a call inside the sandbox');
  assert.strictEqual(codex.pendingRequest(log(start, call(1, 'a', true), row(4, 'event_msg', { type: 'turn_aborted' }))), null, 'turn ended');
  assert.strictEqual(codex.pendingRequest(log(start, call(1, 'a', true), result(2, 'a'), call(3, 'b', false))), null, 'a later call');
  assert.deepStrictEqual(codex.pendingRequest(log(start, call(1, 'a', true), result(2, 'a'), row(3, 'response_item', { type: 'function_call', call_id: 'b', name: 'exec_command', arguments: JSON.stringify({ cmd: 'x', sandbox_permissions: 'require_escalated' }) }))), { since: 1796927195 });
  assert.deepStrictEqual(codex.pendingRequest('cut line"}\n' + log(call(1, 'a', true))), { since: 1796927193 }, 'a tail that starts inside a line');
  assert.strictEqual(codex.pendingRequest(''), null);
  // The log is found from the session id, and the request counts once it is WAIT_S old.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'faces-codex-')), id = '01a23709-ea74-7751-9581-00fbe62a29b9';
  const d = new Date(parseInt('01a23709ea74', 16)), two = n => String(n).padStart(2, '0');
  const day = path.join(dir, 'sessions', String(d.getFullYear()), two(d.getMonth() + 1), two(d.getDate()));
  fs.mkdirSync(day, { recursive: true });
  fs.writeFileSync(path.join(day, 'rollout-x-' + id + '.jsonl'), log(start, call(1, 'a', true), noise(3)));
  assert.strictEqual(codex.rolloutPath(dir, id), path.join(day, 'rollout-x-' + id + '.jsonl'));
  assert.strictEqual(codex.rolloutPath(dir, 'not-an-id'), null);
  assert.strictEqual(codex.asking(dir, id, 1796927193 + codex.WAIT_S - 1), '');
  assert.strictEqual(codex.asking(dir, id, 1796927193 + codex.WAIT_S), 'approval request');
  fs.appendFileSync(path.join(day, 'rollout-x-' + id + '.jsonl'), result(400, 'a') + '\n');
  assert.strictEqual(codex.asking(dir, id, 1796927193 + 500), '');
  // With the hook's note (codex_waiting.py): the session waits at once, for any kind of
  // prompt, until the log shows a result or the end of the turn after the note's time.
  const noteFile = path.join(dir, 'note.json'), file = path.join(day, 'rollout-x-' + id + '.jsonl'), t0 = 1796927192;
  fs.writeFileSync(noteFile, JSON.stringify({ ts: t0 + 500, session: id, tool: 'apply_patch', transcript: file }));
  fs.appendFileSync(file, call(499, 'b', false) + '\n');
  assert.strictEqual(codex.asking(dir, id, t0 + 501, noteFile), 'approval request');
  assert.strictEqual(codex.asking(dir, id, t0 + 501), '', 'without the note a call inside the sandbox is not read as waiting');
  fs.appendFileSync(file, noise(520).join('\n') + '\n');
  assert.strictEqual(codex.asking(dir, id, t0 + 521, noteFile), 'approval request', 'events of other commands do not end the wait');
  fs.appendFileSync(file, result(530, 'b') + '\n');
  assert.strictEqual(codex.asking(dir, id, t0 + 531, noteFile), '');
  fs.writeFileSync(noteFile, JSON.stringify({ ts: t0 + 600 }));
  fs.appendFileSync(file, row(640, 'event_msg', { type: 'turn_aborted' }) + '\n');
  assert.strictEqual(codex.asking(dir, id, t0 + 641, noteFile), '', 'the turn was interrupted');
  // A note whose log cannot be found counts for a quarter of an hour; an old one not at all.
  fs.writeFileSync(noteFile, JSON.stringify({ ts: t0, transcript: '/nonexistent' }));
  assert.strictEqual(codex.asking(dir, '01a23709-ea74-7751-9581-000000000000', t0 + 60, noteFile), 'approval request');
  assert.strictEqual(codex.asking(dir, '01a23709-ea74-7751-9581-000000000000', t0 + 3600, noteFile), '');
  fs.writeFileSync(noteFile, 'not json');
  assert.strictEqual(codex.asking(dir, id, t0 + 700, noteFile), '');
  // The turn: a session works while its turn is open and its log is being written to.
  const done = s => row(s, 'event_msg', { type: 'task_complete' }), settings = s => row(s, 'event_msg', { type: 'thread_settings_applied' });
  assert.strictEqual(codex.scan(log(start, call(1, 'a', false), noise(2))).turn, 'open');
  assert.strictEqual(codex.scan(log(start, call(1, 'a', true), noise(2))).turn, 'open', 'with a pending request');
  assert.strictEqual(codex.scan(log(start, done(5), settings(9))).turn, 'closed');
  assert.strictEqual(codex.scan(log(done(5), start, noise(7))).turn, 'open');
  assert.strictEqual(codex.scan(log(noise(2))).turn, '');
  const id2 = '01a23709-ea74-7751-9581-00fbe62a29ba', file2 = path.join(day, 'rollout-y-' + id2 + '.jsonl');
  const written = s => fs.utimesSync(file2, t0 + s, t0 + s);
  fs.writeFileSync(file2, log(start, call(1, 'a', false), result(2, 'a'), noise(3))); written(3);
  assert.deepStrictEqual(codex.look(dir, id2, t0 + 10), { known: true, ask: '', working: true, running: true, at: t0 + 3 });
  const silent = codex.look(dir, id2, t0 + 3 + codex.QUIET_S);
  assert.ok(silent.running && !silent.working, 'an open turn with a silent log is not shown as working');
  fs.appendFileSync(file2, log(done(700), settings(5000))); written(5000);
  assert.deepStrictEqual(codex.look(dir, id2, t0 + 5001), { known: true, ask: '', working: false, running: false, at: t0 + 700 }, 'settings events after a turn are not activity');
  // A long turn: its start lies before the tail that is read.
  fs.appendFileSync(file2, log(row(6000, 'event_msg', { type: 'task_started' }), Array.from({ length: 2500 }, () => noise(6001)))); written(6001);
  assert.ok(fs.statSync(file2).size > 600000 && codex.look(dir, id2, t0 + 6002).working);
  fs.appendFileSync(file2, log(noise(6050))); written(6050);
  assert.ok(codex.look(dir, id2, t0 + 6051).working, 'and stays known as the log grows');
  fs.appendFileSync(file2, log(call(6060, 'c', true))); written(6060);
  assert.deepStrictEqual(codex.look(dir, id2, t0 + 6060 + codex.WAIT_S), { known: true, ask: 'approval request', working: false, running: true, at: t0 + 6060 });
  assert.deepStrictEqual(codex.look(dir, '01a23709-ea74-7751-9581-000000000001', t0), { known: false, ask: '', working: false, at: 0 });
  // Helper threads (the reviewer, spawned agents) are told from the user's sessions by their first record.
  const id3 = '01a23709-ea74-7751-9581-00fbe62a29bb';
  fs.writeFileSync(path.join(day, 'rollout-z-' + id3 + '.jsonl'), JSON.stringify({ type: 'session_meta', payload: { id: id3, parent_thread_id: id2, source: { subagent: { other: 'guardian' } } } }) + '\n');
  assert.strictEqual(codex.userThread(dir, id3), false);
  assert.strictEqual(codex.userThread(dir, id2), true);
  assert.strictEqual(codex.userThread(dir, '01a23709-ea74-7751-9581-000000000002'), false, 'no log');
  // A session's name is the last one Codex wrote for it in its index of sessions.
  assert.strictEqual(codex.threadName(dir, id2), '', 'no index');
  fs.writeFileSync(path.join(dir, 'session_index.jsonl'), [{ id: id2, thread_name: 'first-name' }, { id: id3, thread_name: 'Guardian review' }, { id: id2, thread_name: 'renamed ' }]
    .map(j => JSON.stringify(j)).join('\n') + '\nnot json\n');
  assert.deepStrictEqual([codex.threadName(dir, id2), codex.threadName(dir, id3), codex.threadName(dir, 'none')], ['renamed', 'Guardian review', '']);
  // With Codex's automatic reviewer on, a request counts only once the reviewer has had its time.
  fs.writeFileSync(path.join(dir, 'config.toml'), 'model = "x"\napprovals_reviewer = "auto_review"\n');
  fs.writeFileSync(noteFile, JSON.stringify({ ts: t0 + 6099, transcript: file2 }));
  fs.appendFileSync(file2, log(result(6090, 'c'), call(6099, 'd', true))); written(6099);
  assert.strictEqual(codex.asking(dir, id2, t0 + 6099 + codex.REVIEW_WAIT_S - 1, noteFile), '', 'the reviewer may still answer');
  assert.ok(codex.look(dir, id2, t0 + 6105, noteFile).working, 'and the session works meanwhile');
  assert.strictEqual(codex.asking(dir, id2, t0 + 6099 + codex.REVIEW_WAIT_S, noteFile), 'approval request');
  assert.strictEqual(codex.asking(dir, id2, t0 + 6099 + codex.REVIEW_WAIT_S, undefined), 'approval request', 'the same from the log alone');
  assert.strictEqual(codex.asking(dir, id2, t0 + 6099 + codex.WAIT_S, undefined), '');
  fs.rmSync(path.join(dir, 'config.toml'));
  assert.strictEqual(codex.asking(dir, id2, t0 + 6101, noteFile), 'approval request', 'without the reviewer the note counts at once');
  // A result that carries a picture is longer than the tail that is read first: the note is
  // still seen to be answered. (Read as unanswered, it circled a working session in red.)
  const big = (s, n) => row(s, 'response_item', { type: 'custom_tool_call_output', call_id: 'd', output: 'x'.repeat(n) });
  fs.appendFileSync(file2, log(big(6110, 700000), noise(6111))); written(6111);
  assert.deepStrictEqual([codex.asking(dir, id2, t0 + 6200, noteFile), codex.look(dir, id2, t0 + 6112, noteFile).working], ['', true]);
  // And a log whose end cannot be read that far back says nothing: the note does not count.
  fs.writeFileSync(noteFile, JSON.stringify({ ts: t0 + 6300, transcript: file2 }));
  fs.appendFileSync(file2, log(big(6310, 9000000), noise(6311))); written(6311);
  assert.strictEqual(codex.asking(dir, id2, t0 + 6400, noteFile), '');
  fs.rmSync(dir, { recursive: true });
}

// Open sessions of Codex and Antigravity, from the files their processes hold (open.js).
{
  const open = require('./open');
  const a = '01a23709-ea74-7751-9581-00fbe62a29b9', b = '01a26789-5ce4-7fe3-8a52-7284ac21a88b', g = '4978fd7a-a75e-4af7-95de-ab5c5fe7626e';
  const lsof = ['p100', 'ccodex', 'n/Users/x/.codex/sessions/2026/12/02/rollout-2026-12-02T14-55-26-' + a + '.jsonl', 'n/dev/null',
    'n/Users/x/.codex/sessions/2026/12/12/rollout-2026-12-12T00-56-25-' + b + '.jsonl',
    'p101', 'ccodex', 'n/dev/ttys001', 'p200', 'cagy', 'n/Users/x/.gemini/antigravity-cli/presence', 'n/Users/x/.gemini/antigravity-cli/presence/' + g + '.lock',
    'p300', 'cvim', 'n/tmp/rollout-x-' + a + '.jsonl'].join('\n');
  const p = open.parse(lsof);
  assert.deepStrictEqual([p.codex.processes, [...p.codex.ids], p.antigravity.processes, [...p.antigravity.ids]], [2, [a, b], 1, [g]]);
  // A CLI that runs but holds no session file tells nothing until it has been seen to hold one.
  assert.strictEqual(open.take('p1\nccodex\nn/dev/null').codex, null);
  assert.deepStrictEqual([...open.take('p1\nccodex\nn/dev/null').antigravity], [], 'no process: no open session');
  assert.deepStrictEqual([...open.take(lsof).codex], [a, b]);
  assert.deepStrictEqual([...open.take('p1\nccodex\nn/dev/null').codex], [], 'seen before: now none is open');
  assert.deepStrictEqual([...open.take('').codex], []);
}

// The terminal of a session is found by its title (focus.js): the session's name, after any
// mark the CLI puts before it and before " | folder"; a session's other names are tried next.
{
  const { titled, titleName, listing: asLines } = require('./focus');
  const A = 'BEA1487E-E178-40E5-91D6-4EDAC8E19912', B = '84319CA4-1701-4E51-B945-2420FF8572FE', C = '160A066E-D808-48D4-B16C-4A08BDADEEAB';
  const listing = [A + '\t✳ klaus-one', B + '\tkaiti-two | Claude', C + '\t⠼ kaiti-two | Claude', 'not-an-id\tklaus-one', ''].join('\n');
  assert.deepStrictEqual([titleName('✳ klaus-one'), titleName('⠼ kaiti-two | Claude')], ['klaus-one', 'kaiti-two']);
  assert.deepStrictEqual(titled(listing, ['klaus-one']), { name: 'klaus-one', ids: [A] });
  assert.deepStrictEqual(titled(listing, ['kaiti-two']), { name: 'kaiti-two', ids: [B, C] }, 'two terminals of one name');
  assert.deepStrictEqual(titled(listing, ['kaiti-new', 'kaiti-two']), { name: 'kaiti-two', ids: [B, C] }, 'the other name of the session');
  assert.deepStrictEqual(titled(listing, ['kaiti-new', 'kaiti-old']), { name: 'kaiti-new', ids: [] });
  assert.deepStrictEqual(titled(listing, []), { name: '', ids: [] });
  // Ghostty's answer (the ids, "--", the titles) as "id<tab>title" lines; a title may hold a comma.
  assert.strictEqual(asLines([A, B, '--', '✳ klaus-one', 'a, b | Claude', ''].join('\n')), A + '\t✳ klaus-one\n' + B + '\ta, b | Claude');
  assert.strictEqual(asLines(A + '\n--\n\n'), A + '\t', 'one terminal with an empty title (osascript ends its answer with a line feed)');
  assert.strictEqual(asLines([A, B, '--', 'only one'].join('\n')), '', 'counts differ: no listing');
  assert.strictEqual(asLines('no separator'), '');
}

// The user's own arrangement of the small faces (order.js).
{
  const order = require('./order');
  assert.deepStrictEqual(order.arrange(['a', 'b', 'c', 'd'], []), ['a', 'b', 'c', 'd']);
  assert.deepStrictEqual(order.arrange(['a', 'b', 'c', 'd'], ['c', 'gone', 'a']), ['c', 'a', 'b', 'd'], 'arranged first, new ones after');
  assert.deepStrictEqual(order.move(['a', 'b', 'c', 'd'], 'a', 'c'), ['b', 'c', 'a', 'd'], 'forward: lands after the target');
  assert.deepStrictEqual(order.move(['a', 'b', 'c', 'd'], 'd', 'b'), ['a', 'd', 'b', 'c'], 'back: lands before the target');
  assert.deepStrictEqual(order.move(['a', 'b'], 'a', 'a'), ['a', 'b']);
  assert.deepStrictEqual(order.move(['a', 'b'], 'x', 'a'), ['a', 'b']);
}

// Settings: defaults with no file, and ~ expanded.
process.env.AGENT_FACES_CONFIG = '/nonexistent/config.json';
const cfg = require('./config').load();
assert.ok(cfg.data.endsWith('/.agent-faces/data') && !cfg.data.includes('~') && cfg.claudeAgent === 'claude' && cfg.claudeDirs.length === 1 && cfg.animationHz === 5 && cfg.hotkey === '');
assert.ok(cfg.codexAgent === 'codex' && cfg.antigravityAgent === 'antigravity' && cfg.codexDir.endsWith('/.codex') && cfg.histories.some(h => h.file === cfg.codexDir + '/history.jsonl'));

console.log('ok:', drawn, 'faces drawn,', Object.keys(designs).length, 'design(s)');
