import { assert, test } from "vitest";
import bot from "./bot";
import { place } from "./layout";
import {
  TILES,
  closeSeat,
  dealNext,
  draw,
  fits,
  joinSeat,
  newGame,
  play,
  whyNoDraw,
} from "./rules";

const id = (a, b) => TILES.findIndex(([x, y]) => x === a && y === b);
const ids = (...tiles) => tiles.map(([a, b]) => id(a, b));
const at = (hands, yard = [], more = {}) => ({
  ...newGame(null, ["a", "b", "c", "d"].slice(0, hands.length), "100", {
    starter: 0,
  }),
  hands,
  yard,
  ...more,
});

test("28 tiles, seven each; four hold them all", () => {
  assert.equal(TILES.length, 28);
  const two = newGame(null, ["a", null, "b", null], "100", { starter: 2 });
  assert.deepEqual([two.yard.length, two.turn], [14, 2]);
  const four = newGame(null, ["a", "b", "c", "d"]);
  assert.deepEqual(
    [four.yard.length, new Set(four.hands.flat()).size],
    [0, 28],
  );
});

test("laid at either end by its number, turned to fit", () => {
  let s = at([ids([1, 5], [3, 5], [6, 6]), ids([1, 2], [0, 0])], [1, 2]);
  assert.isUndefined(play(s, 1, id(1, 2), 1), "out of turn");
  s = play(s, 0, id(1, 5), 1);
  assert.deepEqual([s.ends, s.turn], [[1, 5], 1]);
  assert.deepEqual(fits(s, id(1, 2)), [0]);
  assert.isUndefined(play(s, 1, id(1, 2), 1));
  assert.isUndefined(play(s, 1, id(0, 0), 0));
  s = play(s, 1, id(1, 2), 0);
  assert.deepEqual(s.ends, [2, 5]);
  s = play(s, 0, id(3, 5), 1);
  assert.deepEqual(s.ends, [2, 3]);
});

test("drawn till one fits, never with one in hand; the yard empty, passed", () => {
  let s = at(
    [ids([5, 5], [4, 4]), ids([0, 1], [0, 2])],
    ids([0, 0], [5, 6], [1, 1]),
  );
  s = play(s, 0, id(5, 5), 1);
  s = draw(s, 1);
  assert.equal(s.turn, 1, "1-1 doesn't fit: again");
  s = draw(s, 1);
  assert.equal(whyNoDraw(s, 1), "You have a tile to play");
  assert.isUndefined(draw(s, 1));
  assert.deepEqual(s.hands[1].length, 4);
  // the last of the yard no use: on to the next
  s = at([ids([5, 5], [4, 5]), ids([0, 1], [0, 2])], ids([0, 0]));
  s = draw(play(s, 0, id(5, 5), 1), 1);
  assert.deepEqual([s.turn, s.last.passed], [0, [1]]);
});

test("out of tiles: every pip left, and the next round's start; to 100", () => {
  let s = at([ids([1, 1]), ids([6, 6], [0, 5]), ids([0, 1])], [], {
    score: [0, 0, 0],
  });
  const won = play(s, 0, id(1, 1), 1);
  assert.deepEqual(won.rows, [{ points: [18, 0, 0], by: 0 }]);
  assert.deepEqual([won.phase, won.turn, won.winners], ["over", 0, null]);
  const next = dealNext(won);
  assert.deepEqual([next.round, next.turn, next.line], [2, 0, []]);
  s = play({ ...s, score: [82, 0, 0] }, 0, id(1, 1), 1);
  assert.deepEqual([s.winners, s.turn], [[0], null]);
});

test("no one can play: the fewest pips take them all; as few, nobody", () => {
  let s = at([ids([1, 1], [2, 2]), ids([0, 3]), ids([6, 6])]);
  s = play(s, 0, id(1, 1), 1);
  assert.deepEqual(s.rows, [{ points: [0, 19, 0], by: 1 }]);
  assert.equal(s.turn, 1);
  s = at([ids([1, 1], [0, 3]), ids([0, 3])]);
  s = play(s, 0, id(1, 1), 1);
  assert.deepEqual([s.rows[0].by, s.score, s.turn], [null, [0, 0], 0]);
});

test("a seat closed gives its tiles back; one more takes seven, or waits", () => {
  let s = newGame(null, ["a", "b", "c", null], "100", { starter: 1 });
  assert.equal(joinSeat(s, 3, "d").hands[3].length, 7);
  s = closeSeat(s, 1);
  assert.deepEqual([s.turn, s.starter, s.yard.length], [2, 2, 14]);
  s = { ...s, yard: s.yard.slice(8) };
  assert.isUndefined(joinSeat(s, 1, "e"));
  assert.deepEqual(joinSeat({ ...s, phase: "over" }, 1, "e").hands[1], []);
});

test("one more takes the yard's last seven: whoever had to draw passes", () => {
  const yard = ids([0, 0], [0, 1], [0, 2], [0, 3], [1, 1], [1, 2], [6, 6]);
  const s = at([ids([2, 2]), ids([5, 5]), ids([3, 3])], yard, {
    players: ["a", "b", "c", null],
    score: [0, 0, 0, 0],
    line: [{ tile: id(5, 6), end: null }],
    ends: [5, 6],
  });
  const next = joinSeat({ ...s, hands: [...s.hands, null] }, 3, "d");
  assert.deepEqual([next.turn, next.last.passed], [1, [0]]);
});

test("bots play a game to its end, and the line never lies over itself", () => {
  for (let game = 0; game < 40; game++) {
    let s = newGame(null, ["a", "b", "c", "d"].slice(0, 2 + (game % 3)));
    while (s.turn !== null) {
      s = s.phase === "over" ? dealNext(s) : bot.play(s, s.turn);
      assert.isOk(s);
      assert.equal(
        new Set([...s.hands.flat(), ...s.yard]).size + s.line.length,
        28,
      );
      const { size, tiles } = place(s.line);
      // each tile's box, on the board and clear of the others
      const boxes = tiles.map(({ x, y, upright }) => {
        const [w, h] = upright ? [0.5, 1] : [1, 0.5];
        return [x - w, y - h, x + w, y + h];
      });
      const over = boxes.some((a, i) =>
        boxes.some(
          (b, k) =>
            k > i &&
            Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1e-6 &&
            Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1e-6,
        ),
      );
      if (over || Math.max(...boxes.flat().map(Math.abs)) > size / 2)
        assert.fail(JSON.stringify(s.line));
    }
    assert.isAtLeast(s.score[s.winners[0]], 100);
  }
});
