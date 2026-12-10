// node docs/img/make_strip.js > docs/img/faces.svg — the picture in the README, drawn by the
// window's own code: one face in six moods, then a cast of session looks.
const path = require('path');
const looks = require(path.join(__dirname, '../../window/looks'));
const designs = require(path.join(__dirname, '../../window/designs'));
const { CATALOG, agentDef } = looks;
looks.configure({
  klaus: { name: 'Klaus', color: '#a48bf5', dark: '#2f2363', base: 'boy' },
  kaiti: { name: 'Kaiti', color: '#63c2ba', dark: '#103f3b', base: 'girl' },
  gaia: { name: 'Gaia', color: '#8ccb84', dark: '#1d4719', base: 'girl' },
});
const W = 880, H = 330, CELL = 136, SIZE = 104;
const face = (look, expr, x, y, cls) => designs.soft.draw(look, { blink: false, gaze: 0, ...expr }, CATALOG, agentDef(look.agent))
  .replace('<svg ', `<svg x="${x}" y="${y}" width="${SIZE}" height="${SIZE * 1.1}" ${cls ? `class="${cls}" ` : ''}`);
const label = (s, x, y, fill = '#aab2c8', size = 13) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" fill="${fill}">${s}</text>`;

const moods = [
  ['stuck', { v: -0.75, a: 0.9, p: 0.4 }, 'V −0.75'], ['uneasy', { v: -0.3, a: 0.6, p: 0.4 }, 'V −0.3'],
  ['idling', { v: 0, a: 0.1, p: 0.3 }, 'V 0'], ['thinking', { v: 0.3, a: 0.5, p: 0.85 }, 'V +0.3'],
  ['pleased', { v: 0.6, a: 0.6, p: 0.3 }, 'V +0.6'], ['delighted', { v: 0.95, a: 0.95, p: 0.1 }, 'V +0.95'],
];
const hero = { agent: 'klaus', hairStyle: 'curly', hairColor: 'brown', glasses: 'square', facial: 'none' };
const left = (W - moods.length * CELL) / 2;
let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif">
<style>.scan .pupils { animation: scan 2.6s ease-in-out infinite; } @keyframes scan { 0%, 100% { transform: translateX(-3px); } 50% { transform: translateX(3px); } }</style>
<rect width="${W}" height="${H}" rx="18" fill="#1f2536"/>\n`;
moods.forEach(([name, expr, v], i) => {
  const x = left + i * CELL + (CELL - SIZE) / 2;
  out += face(hero, expr, x, 14, name === 'thinking' ? 'scan' : '') + label(name, x + SIZE / 2, 146, '#e8ebf5', 14) + label(v, x + SIZE / 2, 164) + '\n';
});
out += `<line x1="40" x2="${W - 40}" y1="182" y2="182" stroke="#343c52"/>\n`;
const cast = [], n = 8, small = 0.62, step = (W - 80) / n;
['klaus', 'kaiti', 'klaus', 'kaiti', 'gaia', 'klaus', 'kaiti', 'gaia'].forEach((agent, i) => {
  const look = looks.assign(agent, 'readme-' + i, cast); cast.push(look);
  const x = 40 + i * step + (step - SIZE * small) / 2;
  out += `<g transform="translate(${x} 198) scale(${small})">` + face(look, { v: 0.2 + 0.09 * i, a: 0.35 + 0.07 * i, p: 0.3 }, 0, 0) + '</g>'
    + label(agentDef(agent).name, x + SIZE * small / 2, 290, agentDef(agent).color, 13) + '\n';
});
out += label('every session gets its own look, every agent its own color', W / 2, 316, '#7f88a3', 12) + '\n</svg>';
process.stdout.write(out + '\n');
