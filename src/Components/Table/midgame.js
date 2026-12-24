import { minBy } from "lodash-es";

// A game for more or fewer players, one of them out of it or in it while
// it's played (⋯): who's in it and whose turn it is. What they have in it is
// its rules' own (`closeSeat`, `joinSeat` in each).
const inGame = ({ players }) => players.flatMap((id, s) => (id ? [s] : []));

// an empty seat closed, the turn, if it was theirs, the next one's
export function seatOut(state, seat) {
  const next = { ...state, players: state.players.with(seat, null) };
  const inIt = inGame(next);
  return {
    ...next,
    turn:
      state.turn === seat
        ? (inIt.find((s) => s > seat) ?? inIt[0])
        : state.turn,
    last: { n: state.last.n + 1, kind: "close", seat },
  };
}

export const seatIn = (state, seat, id) => ({
  ...state,
  players: state.players.with(seat, id),
  last: { n: state.last.n + 1, kind: "join", seat },
});

// whoever's last, whom one who joins is level with: the least points, or
// the least `by`
export const lastOf = (state, by = (s) => state.score[s]) =>
  minBy(inGame(state), by);

// the next seat round the table from `seat`, of those `inIt` says are
export function after(seats, seat, inIt = Boolean) {
  const n = seats.length;
  for (let i = 1; i <= n; i++) {
    const to = (seat + i) % n;
    if (inIt(seats[to], to)) return to;
  }
}
