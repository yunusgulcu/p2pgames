// Tombala, after https://tr.wikipedia.org/wiki/Tombala: the numbers 1 to
// 90 in a bag, drawn one at a time; each card has three rows, and the first
// to cover a whole row calls the first çinko, the first with two the
// second, the first with the whole card tombala, the biggest prize; those
// who make tombala at the same time share it.
// The card, which that page leaves open, follows the 90-ball ticket of
// https://en.wikipedia.org/wiki/Tombola_(game): three rows of nine columns,
// five numbers to a row, fifteen to a card; each column holds its ten
// (1-9, 10-19 … 80-90), at least one of them, smallest at the top. The
// cards come in strips of six, as https://en.wikipedia.org/wiki/Bingo_(British_version)'s
// tickets do, every number on one card of a strip: two cards of a strip
// share no number, so never a row made on both by one draw.
// The table's own choices, where the reference is silent:
// - as many players as come: a box's usually 24 or 30 cards, this one a
//   strip more whenever the players need it, the same box all evening in a
//   room (`seeded`)
// - the players pick their cards before the game, face up from a spread
//   (each its colour and its number in the box); the spread starts as OUT
//   cards and one more comes out of the box for each taken, FREE always
//   to choose from, so the picks stay in few strips; each strip
//   chosen so that its rows share as few numbers as they can with those
//   before it, and a seat that picked none dealt the first free card that
//   shares fewest with those dealt
// - any seated player draws, whenever they like; the reference has one
//   person draw them all, as the one who last drew holds the bag (`turn`)
//   here
// - a çinko shared as tombala is: called on the same draw
// - a call takes every prize the card makes at once, in order; a wrong one
//   costs nothing
// - each prize taken counts one, each sharer's too: a tally of the
//   evening's prizes by each name, not a ranking
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - cards: each seat's card from the spread, { rows: three of nine, a
//   number or null; color; no, its number in the box }; null for a seat
//   empty at the deal
// - drawn: the numbers out of the bag, in order
// - prizes: { seats, at } for each taken, in order (first çinko, second,
//   tombala), `at` the draws there were when it was called
// - start: who held the bag first; turn: who holds it, null once it's over
// - winner, winners: tombala's, once it's called
// - last: { n, kind, number, prize, seat, spin }, what happened last: a
//   number drawn, a call
// What each player has covered is theirs alone (index.jsx's `marks`),
// numbers handed to a call; so is the card they picked (its `pick`).

export const ALL = 90;
export const ROWS = 3;
const COLS = 9;
const PER_ROW = 5;
export const PRIZES = ["First line", "Second line", "Tombala"];

const shuffle = (list, rand) => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// column c's numbers: 1-9, then each ten, 80-90 the last
const column = (c) =>
  Array.from(
    { length: c === 0 ? 9 : c === COLS - 1 ? 11 : 10 },
    (_, i) => (c === 0 ? 1 : c * 10) + i,
  );
export const STRIP = 6;
export const COLORS = 12;
const OUT = 10;
const FREE = 4;

// the same numbers, from 0 to 1, every time for the same text (a room's
// name): mulberry32 over a hash of it
export function seeded(text) {
  let a = 1779033703 ^ text.length;
  for (const ch of text) {
    a = Math.imul(a ^ ch.charCodeAt(0), 3432918353);
    a = (a << 13) | (a >>> 19);
  }
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// how many of each column the six cards of a strip hold: one to three,
// fifteen a card, a column's numbers all
function counts(rand) {
  for (;;) {
    const m = Array.from({ length: STRIP }, () => Array(COLS).fill(1));
    const room = Array(STRIP).fill(15 - COLS);
    let ok = true;
    for (const c of shuffle([...Array(COLS).keys()], rand)) {
      for (let e = column(c).length - STRIP; e > 0 && ok; e--) {
        const can = [...room.keys()].filter((k) => room[k] && m[k][c] < 3);
        const most = Math.max(...can.map((k) => room[k]));
        const best = can.filter((k) => room[k] === most);
        const k = best[Math.floor(rand() * best.length)];
        if (k === undefined) ok = false;
        else {
          m[k][c]++;
          room[k]--;
        }
      }
    }
    if (ok) return m;
  }
}

// the rows each column's numbers go in, `n[c]` of them: five a row
function rowsOf(n, rand) {
  for (;;) {
    const left = [PER_ROW, PER_ROW, PER_ROW];
    const at = [];
    const order = shuffle([...Array(COLS).keys()], rand).sort(
      (a, b) => n[b] - n[a],
    );
    for (const c of order)
      at[c] = shuffle([0, 1, 2], rand)
        .sort((a, b) => left[b] - left[a])
        .slice(0, n[c])
        .sort();
    for (const c of order) for (const r of at[c]) left[r]--;
    if (left.every((x) => x === 0)) return at;
  }
}

// six cards, every number on one of them
export function newStrip(rand = Math.random) {
  const m = counts(rand);
  const at = m.map((n) => rowsOf(n, rand));
  const cards = m.map(() =>
    Array.from({ length: ROWS }, () => Array(COLS).fill(null)),
  );
  for (let c = 0; c < COLS; c++) {
    const numbers = shuffle(column(c), rand);
    m.forEach((n, k) => {
      const mine = numbers.splice(0, n[c]).sort((a, b) => a - b);
      at[k][c].forEach((r, i) => (cards[k][r][c] = mine[i]));
    });
  }
  return cards;
}

// how much two lots of cards' rows share: the numbers each two share,
// squared, so a row sharing one with many beats one sharing many with one
const clash = (a, b) => {
  let sum = 0;
  for (const x of a)
    for (const y of b) {
      const shared = x.filter((n) => n !== null && y.includes(n)).length;
      sum += shared * shared;
    }
  return sum;
};
const rowsIn = (cards) => cards.flat();

// the box's first `strips` strips, each of many tried the one sharing
// least with those before it, its cards mixed, six colours to a strip;
// each card its number in the box, in the order they come out of it. A
// bigger box from the same `rand` begins as the smaller one did.
export function newSpread(rand = Math.random, strips = 4) {
  const box = [];
  for (let s = 0; s < strips; s++) {
    const before = rowsIn(box.map((card) => card.rows));
    let best = null;
    let least = Infinity;
    for (let k = 0; k < (s ? 40 : 1); k++) {
      const strip = newStrip(rand);
      const c = clash(rowsIn(strip), before);
      if (c < least) [best, least] = [strip, c];
    }
    shuffle(best, rand).forEach((rows, i) =>
      box.push({
        rows,
        color: ((s % 2) * STRIP + i) % COLORS,
        no: box.length + 1,
      }),
    );
  }
  return box;
}

// how many of the box's cards are out, `own` of them taken: OUT, then
// one more for each taken past what leaves FREE
export const shownOf = (own) => Math.max(OUT, own.size + FREE);

// who holds each card of the spread (its index → a seat): the first to
// pick it, by `at`, then by seat. `picks`: each seat's { k, at }, or null
export function owners(picks) {
  const own = new Map();
  picks
    .flatMap((p, s) => (p ? [[p.at, s, p.k]] : []))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .forEach(([, s, k]) => own.has(k) || own.set(k, s));
  return own;
}

// the picks with the bots' too (`bots`: whether each seat's is one): the
// first cards nobody has picked, the same on every page
export function botPicks(picks, bots) {
  const own = owners(picks.map((p, s) => (bots[s] ? null : p)));
  let k = -1;
  return picks.map((p, s) => {
    if (!bots[s]) return p;
    do k++;
    while (own.has(k));
    return { k, at: 0 };
  });
}

// `ids`: the seated players' ids, null for an empty seat; `spread`, the
// box, `picks`, each seat's pick from it. A seat's score carries over
// while the same player sits in it; the bag goes to the next seated after
// the last game's first
export function newGame(
  prev,
  ids,
  _mode,
  rand = Math.random,
  spread = newSpread(rand),
  picks = [],
) {
  const seated = ids.flatMap((id, i) => (id === null ? [] : [i]));
  const start = prev
    ? (seated.find((i) => i > prev.start) ?? seated[0])
    : seated[0];
  const cards = ids.map(() => null);
  const own = owners(ids.map((id, s) => (id === null ? null : picks[s])));
  for (const [k, s] of own) cards[s] = spread[k];
  const taken = new Set(own.keys());
  for (const s of seated) {
    if (cards[s]) continue;
    const dealt = rowsIn(cards.filter(Boolean).map((c) => c.rows));
    const free = [...spread.keys()].filter((k) => !taken.has(k));
    const k = free.reduce((a, b) =>
      clash(spread[b].rows, dealt) < clash(spread[a].rows, dealt) ? b : a,
    );
    taken.add(k);
    cards[s] = spread[k];
  }
  return {
    cards,
    drawn: [],
    prizes: [],
    players: ids,
    score: ids.map((id, i) =>
      prev && prev.players[i] === id ? prev.score[i] : 0,
    ),
    start,
    turn: start,
    winner: null,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// any number still in the bag, or null
export function anyLeft(state, rand = Math.random) {
  const left = Array.from({ length: ALL }, (_, i) => i + 1).filter(
    (n) => !state.drawn.includes(n),
  );
  return left[Math.floor(rand() * left.length)] ?? null;
}

// a number out of the bag, by a seated player; `spin`, how long the cage
// turns itself for it, in ms, 0 for one brought up by its crank (crank.js)
export function draw(state, seat, number = anyLeft(state), spin = 0) {
  if (state.turn === null || !number || state.drawn.includes(number)) return;
  return {
    ...state,
    drawn: [...state.drawn, number],
    turn: seat,
    last: { n: state.last.n + 1, kind: "draw", number, seat, spin },
  };
}

export function whyNotDraw(state) {
  if (state.drawn.length >= ALL) return "The cage is empty";
}

// the rows of `seat`'s card all covered (`marks`) with numbers drawn
const fullRows = (state, seat, marks) =>
  state.cards[seat].rows.filter((row) =>
    row.every((n) => n === null || (marks.includes(n) && state.drawn.has(n))),
  ).length;

const withDrawn = (state) => ({ ...state, drawn: new Set(state.drawn) });

// the prize a call goes for, as its button names it: the next one open,
// or once tombala's taken, a share of it (nothing's drawn after it)
export const aim = (state) => Math.min(state.prizes.length, PRIZES.length - 1);

// `seat` calls with what it's covered: each prize its card makes, the ones
// taken on this draw shared, the open ones in order
export function call(state, seat, marks) {
  if (!state.cards[seat]) return;
  const s = withDrawn(state);
  const rows = fullRows(s, seat, marks);
  const k = state.drawn.length;
  let gained = [];
  const prizes = state.prizes.map((p, i) => {
    if (p.at !== k || p.seats.includes(seat) || rows <= i) return p;
    gained.push(i);
    return { ...p, seats: [...p.seats, seat] };
  });
  // after tombala, only a share of it
  while (state.turn !== null && prizes.length < rows) {
    gained.push(prizes.length);
    prizes.push({ seats: [seat], at: k });
  }
  if (!gained.length) return;
  const won = prizes.length === PRIZES.length;
  const winners = won ? prizes.at(-1).seats : null;
  return {
    ...state,
    prizes,
    score: state.score.with(seat, state.score[seat] + gained.length),
    turn: won ? null : state.turn,
    winner: won ? { seat: winners[0] } : null,
    ...(won && { winners }),
    last: { n: state.last.n + 1, kind: "call", prize: gained.at(-1), seat },
  };
}

// why `seat`'s call takes nothing, said to them alone: what the prize asks
// that the card hasn't, a number covered that hasn't been drawn
export function whyNotCall(state, seat, marks) {
  const i = aim(state);
  if (call(state, seat, marks)) return;
  const covered = state.cards[seat].rows.filter((row) =>
    row.every((n) => n === null || marks.includes(n)),
  );
  const early = covered
    .flat()
    .find((n) => n !== null && !state.drawn.includes(n));
  if (covered.length > i && early) return `${early} hasn't been drawn`;
  return ["Not a full row yet", "Not two full rows yet", "Not a full card yet"][
    i
  ];
}
