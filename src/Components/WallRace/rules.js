import { seatOut } from "../Table/midgame";

// A race across a board of nine squares by nine, with walls, two to four
// players: each starts in the middle of a side, and whoever first stands on
// any square of the side across wins. A turn steps to the next square, up,
// down or across, or puts up a wall two squares long between squares, for
// good.
// - No wall may cross or lie on another, nor leave anyone no way across.
// - A piece next to yours is jumped, onto the square behind it; with a wall,
//   the edge or another piece there, onto either square beside it.
// - Twenty walls, shared out evenly: 10 each for two, 6 for three, 5 for
//   four.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`, the
// games each has won while the same players sit):
// - side: each seat's, where it starts: 0 the bottom, then round to the
//   left; null for one not in it
// - pawns: each seat's [x, y], from the top left; null, its game closed
// - walls: { x, y, on, seat }: its middle at the corner right and below the
//   square x, y, lying `on` "h" across or "v" down
// - left: the walls each has left
// - back: { seat, was }, the last turn, its player's to take back till the
//   next one's
// - last: { n, kind: "step" | "wall", seat }

export const SIZE = 9;
export const MID = 4;
const START = [
  [MID, SIZE - 1],
  [0, MID],
  [MID, 0],
  [SIZE - 1, MID],
];
// whether [x, y] is on the side across from `side`
export const across = (side, [x, y]) =>
  [y === 0, x === SIZE - 1, y === SIZE - 1, x === 0][side];
const WAYS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const same = ([a, b], [c, d]) => a === c && b === d;
const inside = ([x, y]) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export function newGame(prev, ids, mode, rolled) {
  const again = !!prev && ids.every((id, i) => prev.players[i] === id);
  const seats = ids.flatMap((id, i) => (id ? [i] : []));
  // two sit across from each other
  const sides = seats.length === 2 ? [0, 2] : [0, 1, 2, 3];
  const side = ids.map((id, i) => (id ? sides[seats.indexOf(i)] : null));
  const after = (s) => seats.find((i) => i > s) ?? seats[0];
  const start = again
    ? prev.last.kind === "new"
      ? prev.start
      : after(prev.start)
    : (rolled?.starter ?? seats[0]);
  return {
    players: ids,
    side,
    pawns: side.map((s) => (s === null ? null : START[s])),
    walls: [],
    left: ids.map((id) => (id ? Math.floor(20 / seats.length) : 0)),
    score: again ? prev.score : ids.map(() => 0),
    start,
    turn: start,
    back: null,
    winners: null,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// whether a wall stands between a square and the one next to it, `way`
export function walled(walls, [x, y], [dx, dy]) {
  const [on, a, b] = dx
    ? ["v", [Math.min(x, x + dx), y - 1], [Math.min(x, x + dx), y]]
    : ["h", [x - 1, Math.min(y, y + dy)], [x, Math.min(y, y + dy)]];
  return walls.some(
    (w) => w.on === on && (same([w.x, w.y], a) || same([w.x, w.y], b)),
  );
}

// the squares a seat's piece can step to
export function steps({ pawns, walls }, seat) {
  const at = pawns[seat];
  const taken = (p) => pawns.some((q) => q && same(p, q));
  const go = (from, way) => {
    const to = [from[0] + way[0], from[1] + way[1]];
    return inside(to) && !walled(walls, from, way) ? to : null;
  };
  const out = WAYS.flatMap((way) => {
    const to = go(at, way);
    if (!to) return [];
    if (!taken(to)) return [to];
    const over = go(to, way);
    if (over && !taken(over)) return [over];
    return WAYS.filter(([dx]) => !dx !== !way[0])
      .map((side) => go(to, side))
      .filter((p) => p && !taken(p));
  });
  return out.filter((p, i) => out.findIndex((q) => same(p, q)) === i);
}

// how many steps from every square to the side across, the pieces aside: a
// square walled off has none
export function toGo(walls, side) {
  const far = Array(SIZE * SIZE).fill(Infinity);
  const queue = far.flatMap((_, i) => {
    const p = [i % SIZE, Math.floor(i / SIZE)];
    return across(side, p) ? [p] : [];
  });
  for (const [x, y] of queue) far[y * SIZE + x] = 0;
  for (const p of queue) {
    const n = far[p[1] * SIZE + p[0]] + 1;
    for (const way of WAYS) {
      const q = [p[0] + way[0], p[1] + way[1]];
      const i = q[1] * SIZE + q[0];
      if (!inside(q) || far[i] <= n || walled(walls, p, way)) continue;
      far[i] = n;
      queue.push(q);
    }
  }
  return far;
}
export const farOf = ({ pawns, side }, walls, seat) =>
  toGo(walls, side[seat])[pawns[seat][1] * SIZE + pawns[seat][0]];

// why a wall can't stand there, or nothing
export function whyNot(state, seat, { x, y, on }) {
  if (!state.left[seat]) return "You have no walls left";
  const hit = state.walls.some(
    (w) =>
      same([w.x, w.y], [x, y]) ||
      (w.on === on &&
        (on === "h"
          ? w.y === y && Math.abs(w.x - x) === 1
          : w.x === x && Math.abs(w.y - y) === 1)),
  );
  if (hit) return "There's a wall in the way";
  const walls = [...state.walls, { x, y, on }];
  const shut = state.pawns.some(
    (p, s) => p && farOf(state, walls, s) === Infinity,
  );
  if (shut) return "Everyone has to be left a way across";
}

// (one shut in by pieces and walls, with none left to put up, is passed by)
export function next(state) {
  const n = state.pawns.length;
  let to = state.turn;
  // once round at most: from another page there may be no one (fair.js)
  for (let i = 0; i < n; i++) {
    to = (to + 1) % n;
    if (state.pawns[to] && (state.left[to] || steps(state, to).length)) break;
  }
  return to;
}
const was = ({ pawns, walls, left }) => ({ pawns, walls, left });

export function step(state, seat, to) {
  if (state.turn !== seat || !steps(state, seat).some((p) => same(p, to)))
    return;
  const won = across(state.side[seat], to);
  const pawns = state.pawns.with(seat, to);
  return {
    ...state,
    pawns,
    turn: won ? null : next({ ...state, pawns }),
    winners: won ? [seat] : null,
    score: won ? state.score.with(seat, state.score[seat] + 1) : state.score,
    back: won ? null : { seat, was: was(state) },
    last: { n: state.last.n + 1, kind: "step", seat },
  };
}

export function build(state, seat, { x, y, on }) {
  if (state.turn !== seat || whyNot(state, seat, { x, y, on })) return;
  if (!(x >= 0 && y >= 0 && x < SIZE - 1 && y < SIZE - 1)) return;
  const walls = [...state.walls, { x, y, on, seat }];
  return {
    ...state,
    walls,
    left: state.left.with(seat, state.left[seat] - 1),
    turn: next({ ...state, walls }),
    back: { seat, was: was(state) },
    last: { n: state.last.n + 1, kind: "wall", seat },
  };
}

export function undo(state, seat) {
  if (state.back?.seat !== seat) return;
  return {
    ...state,
    ...state.back.was,
    turn: seat,
    back: null,
    last: { n: state.last.n + 1, kind: "undo", seat },
  };
}

// a seat closed: its piece off the board, its walls standing
export function closeSeat(state, seat) {
  const out = {
    ...seatOut(state, seat),
    pawns: state.pawns.with(seat, null),
    side: state.side.with(seat, null),
    left: state.left.with(seat, 0),
    score: state.score.with(seat, 0),
    back: null,
  };
  return state.turn === seat
    ? { ...out, turn: next({ ...out, turn: seat }) }
    : out;
}
