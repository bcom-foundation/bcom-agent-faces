// The order of the small faces when the user has arranged them by hand.
//
// "manual" is the list of session keys as the user left them. Sessions in it come first,
// in that order; a session that is not in it (a new one) follows, in the automatic order.

// keys: the sessions in automatic order. Returns them arranged.
function arrange(keys, manual) {
  const rank = new Map(manual.map((k, i) => [k, i]));
  const placed = keys.filter(k => rank.has(k)).sort((a, b) => rank.get(a) - rank.get(b));
  return placed.concat(keys.filter(k => !rank.has(k)));
}

// The order after the face "from" is dropped on the face "to": it takes that place, and
// the faces between the two move by one.
function move(keys, from, to) {
  const i = keys.indexOf(from), j = keys.indexOf(to);
  if (i < 0 || j < 0 || i === j) return keys.slice();
  const rest = keys.filter(k => k !== from);
  rest.splice(rest.indexOf(to) + (i < j ? 1 : 0), 0, from);
  return rest;
}

module.exports = { arrange, move };
