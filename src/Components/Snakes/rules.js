import { lastOf, seatIn, seatOut } from "../Table/midgame";

// Yılan merdiven (https://en.wikipedia.org/wiki/Snakes_and_ladders), two to
// six players, a hundred squares back and forth from the bottom up, all
// starting on the first: the die says how many to go; from a ladder's foot
// up it, from a snake's head down it; a six goes again. The first to the
// last square wins, a number past it getting there too.
//
// The state, the same in every page (Table: `turn`, `winner`, `winners`,
// `score`, each seat's square, null for nobody):
// - thrown: the last throw, { seat, n, at }, `at` its last.n
// - last: { n, kind: "move" | "new" | "close" | "join", seat, die, from, hit, to },
//   `hit` the square the die led to, `to` where a snake or a ladder there
//   took it
export const END = 100;
export const LADDERS = {
  ...{ 4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92 },
};
export const SNAKES = {
  ...{ 27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 99: 41 },
};

export const newGame = (prev, ids, mode, rolled) => ({
  players: ids,
  score: ids.map((id) => (id ? 1 : null)),
  thrown: null,
  turn: rolled?.starter ?? ids.findIndex(Boolean),
  winner: null,
  last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
});

const d6 = () => 1 + Math.floor(Math.random() * 6);

export function roll(state, seat, die = d6()) {
  if (state.turn !== seat) return;
  const from = state.score[seat];
  const hit = Math.min(END, from + die);
  const to = LADDERS[hit] ?? SNAKES[hit] ?? hit;
  const inIt = state.players.flatMap((id, s) => (id ? [s] : []));
  const n = state.last.n + 1;
  const won = to === END;
  return {
    ...state,
    score: state.score.with(seat, to),
    thrown: { seat, n: die, at: n },
    turn: won
      ? null
      : die === 6
        ? seat
        : (inIt.find((s) => s > seat) ?? inIt[0]),
    ...(won && { winners: [seat], winner: { seat } }),
    last: { n, kind: "move", seat, die, from, hit, to },
  };
}

// a seat closed: its piece off the board
export const closeSeat = (state, seat) => ({
  ...seatOut(state, seat),
  score: state.score.with(seat, null),
});

// one more in it, on the square of whoever's last
export const joinSeat = (state, seat, id) => ({
  ...seatIn(state, seat, id),
  score: state.score.with(seat, state.score[lastOf(state)]),
});
