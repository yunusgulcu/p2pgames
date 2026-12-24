import { pick } from "lodash-es";
import { givenTo } from "../Table/match";

// Chess, by FIDE's Laws (https://handbook.fide.com/chapter/E012023): seat 0
// plays white from the bottom rows (as seat 0 sees it), seat 1 black. The
// table's own: a draw the Laws let a player claim (a position three times,
// fifty moves each with no pawn moved and nothing taken) comes by itself.
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - cells: the squares row by row, from the top as seat 0 sees it, each a
//   piece { id, seat, kind } or null, `kind` p n b r q k; a piece keeps its
//   id as it moves, to slide (Checkers/Board.jsx)
// - castle: the rooks' squares a king may still castle with
// - passed: the square a pawn has just gone two over, while one of the
//   other's could take it there, or null
// - quiet: moves since a pawn's or a capture; seen: each position's hash
//   since then
// - taken: each seat's pieces the other took, by kind
// - check: the seat whose king is in check, or null
// - draw: what made it one, or false
// - back: { seat, was }, the last move's and what was before it, its
//   mover's to take back till the other moves
// - last: { n, kind: "hop", from, to, took }, what happened last

const N = 8;
export const rowOf = (i) => Math.floor(i / N);
export const colOf = (i) => i % N;
const at = (r, c) => (r >= 0 && r < N && c >= 0 && c < N ? r * N + c : -1);

const BACK = "rnbqkbnr";
const STRAIGHT = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
const DIAGONAL = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const ALL = [...STRAIGHT, ...DIAGONAL];
const KNIGHT = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];
const WAYS = { r: STRAIGHT, b: DIAGONAL, q: ALL, k: ALL, n: KNIGHT };
const FLIES = "rbq";
// what a pawn may become, the queen first
export const BECOMES = ["q", "r", "b", "n"];

const other = (seat) => 1 - seat;
const ahead = (seat) => (seat === 0 ? -1 : 1);
const lastRow = (seat) => (seat === 0 ? 0 : N - 1);
const kingHome = (seat) => (seat === 0 ? 60 : 4);

function setUp() {
  const cells = Array(N * N).fill(null);
  for (let c = 0; c < N; c++) {
    [
      [0, 1, BACK[c]],
      [1, 1, "p"],
      [6, 0, "p"],
      [7, 0, BACK[c]],
    ].forEach(([r, seat, kind], k) => {
      cells[at(r, c)] = { id: k * N + c, seat, kind };
    });
  }
  return cells;
}

// `ids`: the seated players' ids: the score carries over while the same
// two play on
export function newGame(prev, ids) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  return {
    cells: setUp(),
    players: ids,
    score: same ? prev.score : [0, 0],
    turn: 0,
    castle: [56, 63, 0, 7],
    passed: null,
    quiet: 0,
    seen: [],
    taken: [[], []],
    check: null,
    back: null,
    winner: null,
    draw: false,
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  };
}

// whether a piece of `by`'s could take on `i`
export function attacked(cells, i, by) {
  const [r, c] = [rowOf(i), colOf(i)];
  for (const dc of [-1, 1]) {
    const p = cells[at(r - ahead(by), c + dc)];
    if (p?.seat === by && p.kind === "p") return true;
  }
  for (const [dr, dc] of KNIGHT) {
    const p = cells[at(r + dr, c + dc)];
    if (p?.seat === by && p.kind === "n") return true;
  }
  for (const [dr, dc] of ALL) {
    for (let k = 1; ; k++) {
      const to = at(r + k * dr, c + k * dc);
      if (to < 0) break;
      const p = cells[to];
      if (!p) continue;
      const fits =
        p.kind === "q" ||
        p.kind === (dr && dc ? "b" : "r") ||
        (p.kind === "k" && k === 1);
      if (p.seat === by && fits) return true;
      break;
    }
  }
  return false;
}

const kingOf = (cells, seat) =>
  cells.findIndex((p) => p?.kind === "k" && p.seat === seat);
export const inCheck = ({ cells }, seat) =>
  attacked(cells, kingOf(cells, seat), other(seat));

// every move the pieces of the seat to move make, its king left in check or
// not: { from, to, over: the square of what it takes, rook: its castling
// rook's [from, to] }; `takes`: only those that take
export function reach({ cells, turn, castle, passed }, takes) {
  const out = [];
  cells.forEach((p, from) => {
    if (p?.seat !== turn) return;
    const [r, c] = [rowOf(from), colOf(from)];
    if (p.kind === "p") {
      const dr = ahead(turn);
      for (const dc of [-1, 1]) {
        const to = at(r + dr, c + dc);
        if (to < 0) continue;
        if (cells[to]?.seat === other(turn)) out.push({ from, to, over: to });
        if (to === passed) out.push({ from, to, over: at(r, c + dc) });
      }
      const one = at(r + dr, c);
      if (takes || cells[one]) return;
      out.push({ from, to: one });
      const two = at(r + 2 * dr, c);
      if (r === lastRow(other(turn)) + dr && !cells[two])
        out.push({ from, to: two });
      return;
    }
    for (const [dr, dc] of WAYS[p.kind]) {
      for (let k = 1; ; k++) {
        const to = at(r + k * dr, c + k * dc);
        if (to < 0 || cells[to]?.seat === turn) break;
        if (cells[to]) out.push({ from, to, over: to });
        else if (!takes) out.push({ from, to });
        if (cells[to] || !FLIES.includes(p.kind)) break;
      }
    }
    // castling: nothing between the two, and the king neither in check nor
    // crossing a square where it would be
    if (p.kind !== "k" || takes || from !== kingHome(turn)) return;
    for (const rook of castle) {
      if (rowOf(rook) !== r) continue;
      const way = Math.sign(colOf(rook) - c);
      let clear = true;
      for (let k = from + way; k !== rook; k += way) clear &&= !cells[k];
      const safe = (i) => !attacked(cells, i, other(turn));
      if (clear && safe(from) && safe(from + way)) {
        out.push({ from, to: from + 2 * way, rook: [rook, from + way] });
      }
    }
  });
  return out;
}

const become = (p, to, as) =>
  p.kind === "p" && rowOf(to) === lastRow(p.seat) ? { ...p, kind: as } : p;

// the position after `m`, a pawn on the last row turned into `as`
export function after(pos, { from, to, over, rook }, as = "q") {
  const cells = pos.cells.slice();
  const p = cells[from];
  if (over !== undefined) cells[over] = null;
  cells[from] = null;
  cells[to] = become(p, to, as);
  if (rook) {
    cells[rook[1]] = cells[rook[0]];
    cells[rook[0]] = null;
  }
  const gone = (i) =>
    i === from || i === to || (p.kind === "k" && rowOf(i) === rowOf(from));
  const two = p.kind === "p" && Math.abs(to - from) === 2 * N;
  const castle = pos.castle.some(gone)
    ? pos.castle.filter((i) => !gone(i))
    : pos.castle;
  return {
    cells,
    turn: other(pos.turn),
    castle,
    passed: two ? (from + to) / 2 : null,
  };
}

// what a move taken back brings back
const KEPT = [
  ...["cells", "turn", "castle", "passed", "quiet", "seen", "taken"],
  "check",
];

// the moves there are, none leaving the king in check, worked out once a
// state
const known = new WeakMap();
export function moves(state) {
  if (state.turn === null) return [];
  if (!known.has(state)) {
    const ok = (m) => !inCheck(after(state, m), state.turn);
    known.set(state, reach(state).filter(ok));
  }
  return known.get(state);
}

export const movable = (state) => [...new Set(moves(state).map((m) => m.from))];
export const targets = (state, from) =>
  moves(state).flatMap((m) => (m.from === from ? [m.to] : []));

// where the piece on `from` could go once the other has moved, whatever
// stands in its way now: a move planned ahead of the turn
export function plans({ cells, castle }, from) {
  const p = cells[from];
  const beside = (i) =>
    Math.abs(colOf(i) - colOf(from)) === 1 &&
    rowOf(i) === rowOf(from) + ahead(p.seat);
  // alone on the board, but for what a pawn might take
  const cleared = cells.map((_, i) => {
    if (i === from) return p;
    return p.kind === "p" && beside(i) ? { ...p, seat: other(p.seat) } : null;
  });
  const alone = { cells: cleared, turn: p.seat, castle, passed: null };
  return reach(alone).map((m) => m.to);
}

// whether the pawn on `from` turns into something else at `to`
export const promotes = ({ cells, turn }, from, to) =>
  cells[from]?.kind === "p" && rowOf(to) === lastRow(turn);

// why the piece on `from` can't go (to `to`), said to the one whose turn it
// is: only of a king in check, the rest being how the piece goes
export function whyNot(state, from, to) {
  const goes = reach(state).some(
    (m) => m.from === from && (to === undefined || m.to === to),
  );
  if (!goes || targets(state, from).some((x) => to === undefined || x === to))
    return;
  if (inCheck(state, state.turn)) return "Your king is in check";
  return "That would leave your king in check";
}

// a position's hash (FNV-1a), the same when the same pieces stand on the
// same squares with the same moves to make
function hash({ cells, turn, castle, passed }) {
  let h = 0x811c9dc5;
  const add = (n) => (h = Math.imul(h ^ n, 0x01000193));
  cells.forEach((p) => add(p ? p.kind.charCodeAt(0) * 2 + p.seat : 1));
  [turn, ...castle.toSorted(), 99, passed ?? 98].forEach(add);
  return (h >>> 0).toString(36);
}

// too little left to mate with, however the two play: the kings with a
// knight or a bishop at most, or bishops all on one colour
function bare(cells) {
  const left = cells.flatMap((p, i) =>
    p && p.kind !== "k" ? [[p.kind, (rowOf(i) + colOf(i)) % 2]] : [],
  );
  if (left.length < 2) return left.every(([kind]) => "nb".includes(kind));
  return left.every(([kind, on]) => kind === "b" && on === left[0][1]);
}

export function hop(state, seat, from, to, as = "q") {
  if (state.turn !== seat || !BECOMES.includes(as)) return;
  const m = moves(state).find((x) => x.from === from && x.to === to);
  if (!m) return;
  const pos = after(state, m, as);
  // a pawn gone two over counts only while it can be taken there
  if (pos.passed !== null) {
    const takes = (x) => x.to === pos.passed && x.over !== x.to && x.over;
    if (!moves({ ...pos }).some(takes)) pos.passed = null;
  }
  const took = m.over === undefined ? null : state.cells[m.over];
  const still = !took && state.cells[from].kind !== "p";
  const quiet = still ? state.quiet + 1 : 0;
  // (the game's first position too, not yet seen by a move to it)
  const before = still ? state.seen : [];
  const seen = [...(before.length ? before : [hash(state)]), hash(pos)];
  const check = inCheck(pos, pos.turn);
  const stuck = !moves(pos).length;
  const won = stuck && check;
  const draw =
    (stuck && !check && "Stalemate: a draw") ||
    (bare(pos.cells) && "Too few pieces left to win: a draw") ||
    (seen.filter((h) => h === seen.at(-1)).length > 2 &&
      "The same position three times: a draw") ||
    (quiet >= 100 && !won && "50 moves with nothing taken: a draw");
  const { last, score } = state;
  return {
    ...state,
    ...pos,
    quiet,
    seen,
    taken: took
      ? state.taken.with(took.seat, [...state.taken[took.seat], took.kind])
      : state.taken,
    check: check ? pos.turn : null,
    turn: won || draw ? null : pos.turn,
    winner: won ? { seat } : null,
    draw,
    score: won ? score.with(seat, score[seat] + 1) : score,
    back: won || draw ? null : { seat, was: pick(state, KEPT) },
    last: { n: last.n + 1, kind: "hop", from, to, took: !!took },
  };
}

export function undo(state, seat) {
  if (state.back?.seat !== seat) return;
  return {
    ...state,
    ...state.back.was,
    back: null,
    last: { n: state.last.n + 1, kind: "undo" },
  };
}

// given up, the other's the game
export function resign(state, seat) {
  if (state.turn === null) return;
  return givenTo(state, other(seat), "resign");
}
