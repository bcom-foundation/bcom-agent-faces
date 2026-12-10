// The example faces of the About page: one look, with one quantity of the reading varied
// along each row. Drawn by the same code as the window's faces.
(function () {
  const looks = window.FaceLooks, design = window.FaceDesigns.soft;
  const look = { agent: 'claude', hairStyle: 'curly', hairColor: 'brown', glasses: 'square', facial: 'none' };
  const rest = { v: 0.35, a: 0.55, p: 0.2, blink: false, gaze: 0 };
  const rows = {
    v: [[-0.8, '−0.8'], [0, '0'], [0.9, '+0.9']],
    a: [[0.05, '0.05'], [0.5, '0.5'], [1, '1']],
    p: [[0.1, 'in 0.1'], [0.5, 'in 0.5'], [0.9, 'in 0.9']],
  };
  for (const el of document.querySelectorAll('.row[data-axis]')) {
    const axis = el.dataset.axis;
    el.innerHTML = rows[axis].map(([x, label]) =>
      '<figure>' + design.draw(look, { ...rest, [axis]: x }, looks.CATALOG, looks.agentDef(look.agent)) + '<figcaption>' + label + '</figcaption></figure>').join('');
  }
})();
