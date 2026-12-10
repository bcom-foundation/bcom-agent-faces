// The look of a session: which agent it belongs to and which variant of that agent's
// base look it wears. Everything here is data plus a deterministic draw, shared by the
// window (Node) and the gallery page (browser).
//
// To extend:
//   a new option     add its name to a slot of a base below, and a drawing for it to each
//                    design (designs/*.js); a design without a drawing shows it as "none".
//   a new slot       add it to the bases; designs read look.<slot> if they know it.
//   a new base       add an entry to CATALOG.bases (its slots, and lashes or not).
//   a new agent      nothing to do: an agent not listed gets a color from its name and the
//                    base "any". To choose, list it under "agents" in the settings file:
//                    "agents": { "klaus": { "name": "Klaus", "color": "#a48bf5", "base": "boy" } }
// A name repeated in a slot is drawn more often.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FaceLooks = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const HAIR = ['black', 'brown', 'chestnut', 'blond', 'red', 'grey', 'white'];
  const GLASSES = ['none', 'none', 'none', 'round', 'square'];
  const BOY_HAIR = ['crop', 'sidepart', 'curly', 'spiky', 'buzz'], GIRL_HAIR = ['bob', 'long', 'ponytail', 'bun', 'curls'];

  const CATALOG = {
    hairColors: { black: '#2b2320', brown: '#5a3a22', chestnut: '#8a5a2b', blond: '#d9b45a', red: '#b5532a', grey: '#9aa0ad', white: '#e8e4da' },
    bases: {
      boy:  { slots: { hairStyle: BOY_HAIR, hairColor: HAIR, glasses: GLASSES, facial: ['none', 'none', 'moustache', 'beard', 'goatee'] } },
      girl: { lashes: true, slots: { hairStyle: GIRL_HAIR, hairColor: HAIR, glasses: GLASSES, extra: ['none', 'none', 'earrings', 'band'] } },
      any:  { slots: { hairStyle: [...BOY_HAIR, ...GIRL_HAIR], hairColor: HAIR, glasses: GLASSES,
                       facial: ['none', 'none', 'none', 'moustache', 'goatee'], extra: ['none', 'none', 'none', 'earrings'] } },
    },
    // name, color, dark (the color of eyes, brows and mouth), base. More come from the settings file.
    agents: {
      claude: { name: 'Claude', color: '#a48bf5', dark: '#2f2363', base: 'any' },
      codex:  { name: 'Codex',  color: '#63c2ba', dark: '#103f3b', base: 'any' },
    },
    // Slots that make two faces easy to tell apart at a glance, most telling first.
    telling: ['hairStyle', 'hairColor', 'facial', 'glasses', 'extra'],
  };

  function hsl(h, s, l) {
    const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
  }
  const shade = hex => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.3).toString(16).padStart(2, '0')).join('');
  // The full definition of an agent: its entry, completed with its base's slots. An agent
  // nobody listed gets a color from its name, so new agents appear without any setup.
  function agentDef(agent) {
    const key = String(agent || 'claude').toLowerCase();
    let a = CATALOG.agents[key];
    if (!a) a = CATALOG.agents[key] = { name: key.charAt(0).toUpperCase() + key.slice(1), color: hsl(hash(key) % 360, 0.5, 0.68), base: 'any' };
    if (!a.slots) {
      const base = CATALOG.bases[a.base] || CATALOG.bases.any;
      a.slots = base.slots;
      if (a.lashes === undefined) a.lashes = !!base.lashes;
      if (!a.name) a.name = key.charAt(0).toUpperCase() + key.slice(1);
      if (!/^#[0-9a-f]{6}$/i.test(a.color || '')) a.color = hsl(hash(key) % 360, 0.5, 0.68);
      if (!/^#[0-9a-f]{6}$/i.test(a.dark || '')) a.dark = shade(a.color);
    }
    return a;
  }
  // Agents from the settings file replace or add to the built-in ones.
  function configure(agents) {
    for (const [key, def] of Object.entries(agents || {})) if (def && typeof def === 'object') CATALOG.agents[key.toLowerCase()] = { ...def };
  }

  function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // One draw of a look for a session; `attempt` gives further draws for the same session.
  function draw(agent, session, attempt = 0) {
    const r = rng(hash(agent + ':' + session + ':' + attempt)), slots = agentDef(agent).slots, look = { agent };
    for (const slot of Object.keys(slots)) look[slot] = slots[slot][Math.floor(r() * slots[slot].length)];
    return look;
  }
  // How different two looks are: the earlier a slot is in `telling`, the more it counts.
  function distance(a, b) {
    let d = 0;
    CATALOG.telling.forEach((slot, i) => { if ((a[slot] || 'none') !== (b[slot] || 'none')) d += CATALOG.telling.length - i; });
    return d;
  }
  // The look for a new session: of a few draws, the one farthest from its nearest
  // neighbor in `others`, among those that share hair style and color with none of them
  // if there are any. The same session and the same others always give the same look.
  function assign(agent, session, others = [], attempts = 16) {
    let best = null, bestScore = -1;
    for (let n = 0; n < attempts; n++) {
      const look = draw(agent, session, n);
      if (!others.length) return look;
      const clash = others.some(o => o.hairStyle === look.hairStyle && o.hairColor === look.hairColor);
      const score = (clash ? 0 : 1000) + Math.min(...others.map(o => distance(look, o)));
      if (score > bestScore) { best = look; bestScore = score; }
    }
    return best;
  }
  const describe = look => [look.hairColor + ' ' + look.hairStyle, ...['glasses', 'facial', 'extra'].map(s => look[s] && look[s] !== 'none' ? look[s] + (s === 'glasses' ? ' glasses' : '') : '')]
    .filter(Boolean).join(', ');

  return { CATALOG, agentDef, configure, draw, assign, distance, describe };
});
