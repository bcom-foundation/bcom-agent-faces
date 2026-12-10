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

// Settings: defaults with no file, and ~ expanded.
process.env.AGENT_FACES_CONFIG = '/nonexistent/config.json';
const cfg = require('./config').load();
assert.ok(cfg.data.endsWith('/.agent-faces/data') && !cfg.data.includes('~') && cfg.claudeAgent === 'claude' && cfg.claudeDirs.length === 1 && cfg.animationHz === 5 && cfg.hotkey === '');

console.log('ok:', drawn, 'faces drawn,', Object.keys(designs).length, 'design(s)');
