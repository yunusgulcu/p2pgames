import { givenTo } from "../Table/match";

// Amiral battı (https://tr.wikipedia.org/wiki/Amiral_batt%C4%B1_(oyun)): each lays
// five ships, 5, 4, 3, 3 and 2 squares long, on a sea of ten by ten the
// other can't see, none over another; then a shot each in turn, said to be
// a hit or a miss, and a ship sunk once all of it's hit. The first to sink
// all five wins. The two take turns to shoot first, as at every table here.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - fleets: each seat's ships, [{ at, down }…] by SHIPS, `at` its first
//   square; null till they've laid them, `turn` the one to
// - shots: on each seat's sea, a square's null, "hit" or "miss"
// - start: who shoots first
// - last: { n, kind: "new" | "place" | "shot" | "resign", seat, at, hit,
//   sunk: the ship's index or null }
export const SIDE = 10;
export const SHIPS = [5, 4, 3, 3, 2];
const SEA = SIDE * SIDE;

export function newGame(prev, ids, mode, rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  const start = !same
    ? (rolled?.starter ?? 0)
    : prev.shots.flat().every((s) => s === null)
      ? prev.start
      : 1 - prev.start;
  return {
    players: ids,
    fleets: [null, null],
    shots: [Array(SEA).fill(null), Array(SEA).fill(null)],
    score: same ? prev.score : [0, 0],
    start,
    turn: start,
    winner: null,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// a ship's squares, or null off the sea
export function squaresOf({ at, down }, length) {
  const [x, y] = [at % SIDE, Math.floor(at / SIDE)];
  if ((down ? y : x) + length > SIDE) return null;
  return Array.from({ length }, (_, i) => at + i * (down ? SIDE : 1));
}

export function fits(fleet) {
  const all = fleet.map((ship, i) => ship && squaresOf(ship, SHIPS[i]));
  if (all.length !== SHIPS.length || !all.every(Boolean)) return false;
  return new Set(all.flat()).size === all.flat().length;
}

export function anyFleet() {
  for (;;) {
    const fleet = SHIPS.map(() => ({
      at: Math.floor(Math.random() * SEA),
      down: Math.random() < 0.5,
    }));
    if (fits(fleet)) return fleet;
  }
}

export const laying = (state) => state.fleets.includes(null);

export function place(state, seat, fleet) {
  if (state.turn !== seat || state.fleets[seat] || !fits(fleet)) return;
  const fleets = state.fleets.with(seat, fleet);
  return {
    ...state,
    fleets,
    turn: fleets.includes(null) ? 1 - seat : state.start,
    last: { n: state.last.n + 1, kind: "place", seat },
  };
}

// the ships of `seat`'s sunk so far, by index
export const sunkOf = ({ fleets, shots }, seat) =>
  (fleets[seat] ?? []).flatMap((ship, i) =>
    squaresOf(ship, SHIPS[i]).every((at) => shots[seat][at] === "hit")
      ? [i]
      : [],
  );

export function fire(state, seat, at) {
  const other = 1 - seat;
  if (state.turn !== seat || laying(state) || state.shots[other][at] !== null)
    return;
  const ship = state.fleets[other].findIndex((s, i) =>
    squaresOf(s, SHIPS[i]).includes(at),
  );
  const hit = ship >= 0;
  const shots = state.shots.with(
    other,
    state.shots[other].with(at, hit ? "hit" : "miss"),
  );
  const next = { ...state, shots };
  const sunk = sunkOf(next, other);
  const won = sunk.length === SHIPS.length;
  return {
    ...next,
    turn: won ? null : other,
    winner: won ? { seat } : null,
    score: won ? state.score.with(seat, state.score[seat] + 1) : state.score,
    last: {
      n: state.last.n + 1,
      kind: "shot",
      ...{ seat, at, hit },
      sunk: hit && sunk.includes(ship) ? ship : null,
    },
  };
}

export function resign(state, seat) {
  if (state.turn === null) return;
  return givenTo(state, 1 - seat, "resign");
}
