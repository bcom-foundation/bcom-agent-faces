// Design "soft": a rounded head in the agent's color, with hair and accessories.
//
//   draw(look, expr, catalog, agent) -> SVG string     (agent: the agent's definition, looks.agentDef)
//   look  { agent, hairStyle, hairColor, glasses, facial, extra }   (looks.js)
//   expr  { v, a, p, blink, gaze, scan }   valence -1..1, arousal 0..1, internal share of
//         planning 0..1, eyes closed, a fixed sideways gaze -1..1, or scan: pupils centered
//         so that the page can move them itself (they are the group with class "pupils")
//
// Each trait is drawn from a table keyed by the option's name (HAIR, FACIAL, GLASSES,
// EXTRA). A new option is one more entry; an option with no entry is not drawn.
// Hair is written in the coordinates of a head centered at (60, 50), 31 wide by 34
// high, and scaled onto this design's head, so the same shapes can serve other designs.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.FaceDesigns = root.FaceDesigns || {}).soft = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const mix = (c1, c2, t) => {
    const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    const a = h(c1), b = h(c2);
    return '#' + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join('');
  };
  const dots = (pts, f) => pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" ${f}/>`).join('');
  const CROP = 'M29 44 Q27 14 60 13 Q93 14 91 44 Q86 28 60 27 Q34 28 29 44 Z';
  const FRINGE = 'M29 44 Q30 16 60 15 Q90 16 91 44 Q76 30 60 31 Q44 30 29 44 Z';
  const SWEPT = 'M28 46 Q24 12 62 12 Q96 14 92 46 Q90 30 72 27 Q48 36 28 46 Z';

  // f is the fill attribute; each entry returns what lies behind the head and in front of it.
  const HAIR = {
    crop:     f => ({ front: `<path d="${CROP}" ${f}/>` }),
    sidepart: f => ({ front: `<path d="${SWEPT}" ${f}/>` }),
    curly:    f => ({ front: dots([[33, 32, 9], [42, 22, 9], [55, 16, 9], [68, 16, 9], [80, 23, 9], [88, 33, 9]], f) }),
    spiky:    f => ({ front: `<polygon points="29,44 31,22 40,30 44,12 54,26 60,8 67,26 77,12 80,30 89,22 91,44 80,32 60,28 40,32" ${f}/>` }),
    buzz:     f => ({ front: `<path d="M30 42 Q30 17 60 16 Q90 17 90 42 Q84 26 60 25 Q36 26 30 42 Z" ${f} opacity="0.6"/>` }),
    bob:      f => ({ back: `<path d="M24 50 Q22 10 60 10 Q98 10 96 50 L98 80 Q90 86 84 80 L84 50 L36 50 L36 80 Q30 86 22 80 Z" ${f}/>`, front: `<path d="${FRINGE}" ${f}/>` }),
    long:     f => ({ back: `<path d="M24 50 Q22 10 60 10 Q98 10 96 50 L100 104 Q90 108 82 102 L84 50 L36 50 L38 102 Q30 108 20 104 Z" ${f}/>`, front: `<path d="${SWEPT}" ${f}/>` }),
    ponytail: f => ({ back: `<ellipse cx="98" cy="58" rx="9" ry="23" transform="rotate(-14 98 58)" ${f}/><circle cx="91" cy="36" r="6" ${f}/>`, front: `<path d="${CROP}" ${f}/>` }),
    bun:      f => ({ back: `<circle cx="60" cy="9" r="12" ${f}/>`, front: `<path d="${FRINGE}" ${f}/>` }),
    curls:    f => ({ back: dots([[25, 40, 11], [23, 56, 11], [27, 72, 11], [95, 40, 11], [97, 56, 11], [93, 72, 11], [36, 24, 11], [50, 15, 11], [70, 15, 11], [84, 24, 11]], f),
                      front: dots([[40, 28, 7], [52, 23, 7], [64, 22, 7], [76, 26, 7]], f) }),
  };
  // Drawn in this design's own coordinates. `over` puts the part above the mouth.
  const FACIAL = {
    moustache: hair => ({ over: true, lowerMouth: 3, svg: `<path d="M45 76 Q53 68 60 74 Q67 68 75 76 Q67 82 60 78 Q53 82 45 76 Z" fill="${hair}"/>` }),
    beard:     hair => ({ svg: `<path d="M10 70 L10 112 L110 112 L110 70 Q100 103 60 104 Q20 103 10 70 Z" fill="${hair}" clip-path="url(#softhead)"/>` }),
    goatee:    hair => ({ svg: `<ellipse cx="60" cy="104" rx="11" ry="5" fill="${hair}" clip-path="url(#softhead)"/>` }),
  };
  const GLASSES = {
    round:  (dark, ey) => `<g fill="rgba(255,255,255,.1)" stroke="${dark}" stroke-width="2.8"><circle cx="42" cy="${ey}" r="14"/><circle cx="78" cy="${ey}" r="14"/><path d="M56 ${ey} L64 ${ey}" fill="none"/></g>`,
    square: (dark, ey) => `<g fill="rgba(255,255,255,.1)" stroke="${dark}" stroke-width="2.8"><rect x="28" y="${ey - 12}" width="28" height="24" rx="6"/><rect x="64" y="${ey - 12}" width="28" height="24" rx="6"/><path d="M56 ${ey} L64 ${ey}" fill="none"/></g>`,
  };
  const HAIR_FRAME = 'transform="translate(60 12) scale(1.61 1.2) translate(-60 -16)"';
  const EXTRA = {
    earrings: () => `<circle cx="9" cy="80" r="4.2" fill="#e8c36a"/><circle cx="111" cy="80" r="4.2" fill="#e8c36a"/>`,
    band:     () => `<g ${HAIR_FRAME}><path d="M31 33 Q60 13 89 33" fill="none" stroke="#ff8fb0" stroke-width="3.2" stroke-linecap="round"/></g>`,
  };

  function draw(look, expr, catalog, agent) {
    const ag = agent || { color: '#a48bf5', dark: '#2f2363' };
    const hairColor = catalog.hairColors[look.hairColor] || '#5a3a22', dark = ag.dark;
    const v = expr.v, a = expr.a, p = expr.p, blink = !!expr.blink, gaze = expr.gaze || 0;
    const fy = 4, ey = 55 + fy;
    const open = blink ? 0.06 : 0.3 + 0.7 * a, ry = Math.max(1, 10 * open);
    const gx = expr.scan ? 0 : gaze ? 3.6 * gaze : -4 * p, gy = expr.scan || gaze ? 0 : -3 * p * Math.min(1, ry / 8);
    const tilt = v < 0 ? (a > 0.5 ? 1 : -1) * (-v) * 6 : -v * 1.5;   // anger lowers the inner brow ends, sadness raises them
    const by = 34 + fy - 5 * a;
    const facial = FACIAL[look.facial] ? FACIAL[look.facial](hairColor) : null;
    const c = 18 * v, w = 13 + 4 * Math.abs(v), my = 84 + fy + (facial && facial.lowerMouth || 0) - c / 2;
    const head = mix(ag.color, '#7c86a6', clamp(-v, 0, 1) * 0.8);
    const hair = HAIR[look.hairStyle] ? HAIR[look.hairStyle](`fill="${hairColor}"`) : {};
    const mouth = (v > 0.25 && a > 0.45 && !blink)
      ? `<path d="M${60 - w} ${my} Q60 ${my + c * 0.45} ${60 + w} ${my} Q60 ${my + c * (0.9 + 0.8 * a)} ${60 - w} ${my} Z" fill="${dark}"/>`
      : `<path d="M${60 - w} ${my} Q60 ${my + c} ${60 + w} ${my}" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>`;
    const glasses = GLASSES[look.glasses] ? GLASSES[look.glasses](dark, ey) : '';
    const lashes = ag.lashes ? `<g stroke="${dark}" stroke-width="2.6" stroke-linecap="round"><path d="M32 ${ey - 3} L27 ${ey - 8}"/><path d="M88 ${ey - 3} L93 ${ey - 8}"/></g>` : '';
    const extra = EXTRA[look.extra] ? EXTRA[look.extra]() : '';
    const pr = Math.min(4.6, ry * 0.75), blush = clamp(v, 0, 1) * 0.55;
    return `<svg viewBox="0 -6 120 132">
      <defs><clipPath id="softhead"><rect x="10" y="12" width="100" height="96" rx="42"/></clipPath></defs>
      <g ${HAIR_FRAME}>${hair.back || ''}</g>
      <rect x="10" y="12" width="100" height="96" rx="42" fill="${head}"/>
      <circle cx="27" cy="${76 + fy}" r="8" fill="#ff8fb0" opacity="${blush}"/><circle cx="93" cy="${76 + fy}" r="8" fill="#ff8fb0" opacity="${blush}"/>
      <ellipse cx="42" cy="${ey}" rx="9.5" ry="${ry}" fill="#f4f1ff"/><ellipse cx="78" cy="${ey}" rx="9.5" ry="${ry}" fill="#f4f1ff"/>
      <g class="pupils"><ellipse cx="${42 + gx}" cy="${ey + gy}" rx="4.6" ry="${pr}" fill="${dark}"/><ellipse cx="${78 + gx}" cy="${ey + gy}" rx="4.6" ry="${pr}" fill="${dark}"/></g>
      <g stroke="${dark}" stroke-width="3.6" stroke-linecap="round"><path d="M31 ${by - 0.4 * tilt} L51 ${by + tilt}"/><path d="M89 ${by - 0.4 * tilt} L69 ${by + tilt}"/></g>
      ${facial && !facial.over ? facial.svg : ''}${mouth}${facial && facial.over ? facial.svg : ''}
      <g ${HAIR_FRAME}>${hair.front || ''}</g>${extra}${glasses}${lashes}
    </svg>`;
  }

  return { id: 'soft', name: 'Soft', draw, options: { hairStyle: Object.keys(HAIR), facial: Object.keys(FACIAL), glasses: Object.keys(GLASSES), extra: Object.keys(EXTRA) } };
});
