import { sum } from "lodash-es";

// Mangala, by the Turkish championship's rules (TAZOF, the federation of
// mind games: https://yunusemre.meb.gov.tr/meb_iys_dosyalar/2023_01/13171831_MANGALA_TURNUVA_KURALLARI.pdf):
// - the stones of one of your pits are sown one by one, the first back into
//   it, to the right and on round the board, your own store too, the
//   other's passed by; a stone alone goes to the next pit
// - the last in your store: you play again
// - the last making a pit of the other's even: all in it are yours
// - the last in an empty pit of your own, the one across not empty: both
//   are yours
// - a side with no stones left ends the game, the other side's stones all
//   going to the player whose side ran out; the most stones win, 24 each a
//   draw
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - pits: 14 lists of stones (their numbers, 0 to 47), the way they're sown:
//   seat 0's six from its left, its store, then seat 1's six and its store
// - start: who began this game; draw: true once drawn
// - back: { seat, was }, the last turn's sowing and the pits before it, its
//   player's to take back till the other plays
// - last: { n, kind: "sow", from, stones, to, took, swept, again, ms }, what
//   happened last, for it to be seen (show.js): the stones sown and the pit
//   each went to, those taken and swept up at the end, each [stone, pit],
//   whether it's the same player's turn again, how long it all takes to see

const EACH = 4;
const ALL = 12 * EACH;
// how long a stone takes to its pit, and a haul to the store (show.js)
export const STEP_MS = 230;
export const HAUL_MS = 550;

export const storeOf = (seat) => 6 + 7 * seat;
export const seatOf = (i) => (i < 7 ? 0 : 1);
export const pitsOf = (seat) => [0, 1, 2, 3, 4, 5].map((i) => i + 7 * seat);
const acrossFrom = (i) => 12 - i;

// `ids`: the seated players' ids: the score carries over while the same
// two sit in the same seats, and the other starts the next game
export function newGame(prev, ids, mode, rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  // dealt again before anyone played: the same one starts
  const start = !same
    ? (rolled?.starter ?? 0)
    : prev.last.kind === "new"
      ? prev.start
      : 1 - prev.start;
  let id = 0;
  const pit = () => Array.from({ length: EACH }, () => id++);
  return {
    pits: [0, 1].flatMap(() => [...pitsOf(0).map(pit), []]),
    players: ids,
    score: same ? prev.score : [0, 0],
    start,
    turn: start,
    back: null,
    winner: null,
    draw: false,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// What sowing `from` does, told on how many stones are in each pit: where
// each goes (`to`), the pits taken (`took`), whether it's played again, and
// at the end who sweeps up the other's side (`sweeps`), with the counts
// after it all
export function outcome(before, seat, from) {
  const counts = [...before];
  const mine = storeOf(seat);
  const haul = (pit, store) => {
    counts[store] += counts[pit];
    counts[pit] = 0;
  };
  const next = (i) => {
    const to = (i + 1) % 14;
    return to === storeOf(1 - seat) ? (to + 1) % 14 : to;
  };
  const to = [];
  let hand = counts[from];
  counts[from] = 0;
  let at = hand === 1 ? next(from) : from;
  for (; hand; hand--, at = next(at)) {
    counts[at]++;
    to.push(at);
  }
  const end = to.at(-1);
  const across = acrossFrom(end);
  let took = [];
  if (end !== mine && seatOf(end) !== seat && counts[end] % 2 === 0)
    took = [end];
  else if (end !== mine && counts[end] === 1 && seatOf(end) === seat) {
    if (counts[across]) took = [across, end];
  }
  for (const pit of took) haul(pit, mine);
  const out = [seat, 1 - seat].find(
    (s) => !sum(pitsOf(s).map((i) => counts[i])),
  );
  if (out !== undefined) pitsOf(1 - out).forEach((i) => haul(i, storeOf(out)));
  return { counts, to, took, again: end === mine, sweeps: out ?? null };
}

export const countsOf = (state) => state.pits.map((p) => p.length);

export function sow(state, seat, from) {
  if (state.turn !== seat || !pitsOf(seat).includes(from)) return;
  if (!state.pits[from].length) return;
  const { to, took, again, sweeps } = outcome(countsOf(state), seat, from);
  const pits = state.pits.map((p) => [...p]);
  const stones = pits[from];
  pits[from] = [];
  stones.forEach((stone, i) => pits[to[i]].push(stone));
  // off to a store, each remembered with the pit it was in
  const haul = (from, store) =>
    from.flatMap((i) => {
      const gone = pits[i].map((stone) => [stone, i]);
      pits[store].push(...pits[i]);
      pits[i] = [];
      return gone;
    });
  const taken = haul(took, storeOf(seat));
  const over = sweeps !== null;
  const swept = over ? haul(pitsOf(1 - sweeps), storeOf(sweeps)) : [];
  const has = (s) => pits[storeOf(s)].length;
  const won = over && has(0) !== has(1) ? (has(0) > has(1) ? 0 : 1) : null;
  const hauls = [taken, swept].filter((h) => h.length).length;
  return {
    ...state,
    pits,
    turn: over ? null : again ? seat : 1 - seat,
    winner: won === null ? null : { seat: won },
    draw: over && won === null,
    score:
      won === null ? state.score : state.score.with(won, state.score[won] + 1),
    back: over ? null : { seat, was: { pits: state.pits } },
    last: {
      ...{ n: state.last.n + 1, kind: "sow", from, stones, to },
      ...{ took: taken, swept, again: again && !over },
      ms: stones.length * STEP_MS + hauls * HAUL_MS,
    },
  };
}

export function undo(state, seat) {
  if (state.back?.seat !== seat) return;
  return {
    ...state,
    ...state.back.was,
    turn: seat,
    back: null,
    last: { n: state.last.n + 1, kind: "undo" },
  };
}

// the seat that can't win any more, more than half the stones in the
// other's store, or null
export function beaten(state) {
  if (state.turn === null) return null;
  const s = [0, 1].find((s) => state.pits[storeOf(1 - s)].length > ALL / 2);
  return s ?? null;
}

// the game called by the one who can't win it, `seat`, the other's
export function concede(state, seat) {
  if (beaten(state) !== seat) return;
  const to = 1 - seat;
  return {
    ...state,
    turn: null,
    winner: { seat: to },
    score: state.score.with(to, state.score[to] + 1),
    back: null,
    last: { n: state.last.n + 1, kind: "concede" },
  };
}
