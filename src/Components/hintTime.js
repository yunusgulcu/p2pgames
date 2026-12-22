// When a hint shows (Hint.jsx), counted in minutes of play, kept on the
// device from one visit to the next (useStore.js's useHints): `played`, how
// long each move's been there to make, `rest`, how long before another hint
// may show. A move not made in FIRST minutes may be hinted at; then once in
// ODDS minutes or so, never two within REST, one not taken up is left alone
// till it's been there AGAIN minutes more.
export const FIRST = 10;
export const REST = 10;
export const AGAIN = 60;
export const ODDS = 5;

// A minute played with `tips` there to make: what's kept now, and with
// `room` for one on the screen, the hint to show, any of those due
export function minute({ done, played, rest }, tips, room, random) {
  const left = tips.filter((id) => !done.includes(id));
  const now = { ...played };
  for (const id of left) now[id] = (now[id] ?? 0) + 1;
  const due = left.filter((id) => now[id] >= FIRST);
  const wait = Math.max(rest - 1, 0);
  if (!room || wait || !due.length || random() >= 1 / ODDS)
    return { played: now, rest: wait, tip: null };
  const tip = due[Math.floor(random() * due.length)];
  now[tip] = FIRST - AGAIN;
  return { played: now, rest: REST, tip };
}
