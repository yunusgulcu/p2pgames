import { assert, test } from "vitest";
import {
  HOME,
  TRACK,
  YARD,
  closeSeat,
  joinSeat,
  movable,
  move,
  newGame,
  roll,
} from "./rules";
import { spotOf } from "./show";
import bot from "./bot";

const start = (ids = ["a", "b", null, null]) => newGame(null, ids);
const set = (pieces, more) => ({
  ...start(),
  pieces: [...pieces, null, null],
  ...more,
});
const NONE = Array(4).fill(YARD);

test("a six brings a piece out and rolls again; three tries at it", () => {
  let s = start();
  s = roll(roll(s, 0, 3), 0, 5);
  assert.deepEqual([s.turn, s.tries, s.die], [0, 2, null]);
  assert.equal(roll(s, 0, 1).turn, 1);
  s = roll(s, 0, 6);
  assert.isUndefined(roll(s, 0, 6), "moved first");
  s = move(s, 0, 2);
  assert.deepEqual([s.pieces[0], s.turn], [[YARD, YARD, 0, YARD], 0]);
  // on its start it has to make way while others wait
  s = { ...s, pieces: s.pieces.with(0, [5, YARD, 0, YARD]) };
  assert.deepEqual(movable({ ...s, die: 3 }), [2]);
  assert.deepEqual(movable({ ...s, die: 6 }), [2]);
  assert.deepEqual(movable({ ...s, die: 5 }), [0], "its way taken by its own");
});

test("landing on another sends it to its yard, but not from its start", () => {
  // two sit across: b's start is square 20
  const s = set([
    [17, YARD, YARD, YARD],
    [0, 5, YARD, YARD],
  ]);
  assert.deepEqual(movable({ ...s, die: 3 }), []);
  const near = { ...s, pieces: s.pieces.with(0, [22, YARD, YARD, YARD]) };
  const hit = move({ ...near, die: 3 }, 0, 0);
  assert.deepEqual(hit.pieces[1], [0, YARD, YARD, YARD]);
  assert.deepEqual(hit.last.sent, { seat: 1, piece: 1, from: 5 });
});

test("home by the exact number, passing none there; all four win", () => {
  const s = set([[38, 41, 43, 42], NONE], { score: [3, 0, 0, 0] });
  assert.deepEqual(movable({ ...s, die: 5 }), [], "past the end");
  assert.deepEqual(movable({ ...s, die: 3 }), [], "taken");
  const passing = set([[38, 40, YARD, YARD], NONE]);
  assert.deepEqual(movable({ ...passing, die: 3 }), [1], "over its own");
  const won = move({ ...s, die: 2 }, 0, 0);
  assert.deepEqual([won.turn, won.winners, won.score[0]], [null, [0], 4]);
});

test("the track's squares go round once, side by side", () => {
  for (const q of [0, 1, 2, 3]) {
    const way = Array.from({ length: HOME }, (_, far) => spotOf(q, far, 0));
    assert.equal(new Set(way.map(String)).size, HOME);
    way.slice(1).forEach(([x, y], i) => {
      const [a, b] = way[i];
      assert.equal(Math.abs(x - a) + Math.abs(y - b), 1, `${q} ${i}`);
    });
  }
  assert.deepEqual(spotOf(0, TRACK / 2, 0), spotOf(2, 0, 0));
});

test("bots play four to the end, no two pieces on a square", () => {
  let s = start(["a", "b", "c", "d"]);
  let n = 0;
  for (; s.turn !== null && n < 20000; n++) {
    s = bot.play(s, s.turn);
    const all = s.pieces.flatMap((own, seat) =>
      own.flatMap((far, p) =>
        far < 0 ? [] : [String(spotOf(s.quarter[seat], far, p))],
      ),
    );
    assert.equal(new Set(all).size, all.length);
  }
  assert.isNull(s.turn);
  assert.equal(s.score[s.winner.seat], 4);
});

test("a seat closed takes its pieces, and its throw, with it", () => {
  const s = { ...start(["a", "b", "c", null]), turn: 1, die: 6, tries: 1 };
  const left = closeSeat(s, 1);
  assert.deepEqual([left.turn, left.die, left.tries], [2, null, 0]);
  assert.isNull(left.pieces[1]);
  // the others where they were, the turn passing between them
  assert.deepEqual(left.quarter, [0, null, 2, null]);
  assert.equal(move({ ...left, die: 6 }, 2, 0).pieces[2][0], 0);
  assert.equal(closeSeat({ ...s, turn: 0 }, 1).die, 6);
});

test("one who joins is as far as whoever's last, in a quarter of their own", () => {
  const s = set([
    [30, 41, 42, 43],
    [40, 5, 10, YARD],
  ]);
  const next = joinSeat(s, 2, "c");
  assert.deepEqual(next.quarter, [0, 2, 1, null]);
  assert.deepEqual(next.pieces[2], [40, 5, 10, YARD]);
  assert.equal(next.score[2], next.score[1]);
  // a piece that would be on another's waits in the yard
  const taken = s.pieces.with(0, [15, 41, 42, 43]);
  const on = joinSeat({ ...s, pieces: taken }, 2, "c");
  assert.deepEqual(on.pieces[2], [40, YARD, 10, YARD]);
  // and one on its start, which would shut the way of a die thrown
  const shut = set([
    [7, 41, 42, 43],
    [0, 41, 42, 43],
  ]);
  const thrown = { ...shut, die: 3 };
  assert.deepEqual(movable(thrown), [0]);
  const more = joinSeat(thrown, 2, "c");
  assert.deepEqual(more.pieces[2], [YARD, 41, 42, 43]);
  assert.deepEqual(movable(more), [0]);
});
