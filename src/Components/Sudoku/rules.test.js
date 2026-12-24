import { assert, test } from "vitest";
import { ALL, GIVEN, PEERS, boardOf, make, newGame, ways } from "./rules";

test("a puzzle has one way to be solved, and it's the one kept", () => {
  for (const [level, n] of Object.entries(GIVEN)) {
    const { given, solved } = make(n);
    assert.equal(ways(given), 1, level);
    assert.isAtLeast(given.filter(Boolean).length, n);
    for (const i of ALL) {
      assert.isFalse(PEERS[i].some((p) => solved[p] === solved[i]));
      if (given[i]) assert.equal(given[i], solved[i]);
    }
  }
});

test("the newest digit in a square counts, and one given stays", () => {
  const game = newGame(null, ["a", "b"], "easy");
  const at = game.given.indexOf(0);
  const fixed = game.given.findIndex(Boolean);
  const right = game.solved[at];
  const wrong = (right % 9) + 1;
  const { squares, did } = boardOf(game, [
    { at, v: wrong, seat: 0 },
    { at, v: right, seat: 1 },
    { at: fixed, v: 0, seat: 0 },
  ]);
  assert.deepEqual(squares[at], { v: right, by: 1, notes: [] });
  assert.deepEqual(did, [0, 1]);
  assert.equal(squares[fixed].v, game.given[fixed]);
});

test("a digit twice is told, notes go in and out, and full is done", () => {
  const game = newGame(null, ["a"], "easy");
  const at = game.given.indexOf(0);
  const peer = PEERS[at].find((p) => game.given[p]);
  const bad = boardOf(game, [{ at, v: game.given[peer], seat: 0 }]);
  assert.isTrue(bad.twice.has(at) && bad.twice.has(peer));
  const notes = [3, 1, 3].map((note) => ({ at, note, seat: 0 }));
  assert.deepEqual(boardOf(game, notes).squares[at].notes, [1]);
  const all = ALL.map((i) => ({ at: i, v: game.solved[i], seat: 0 }));
  assert.isTrue(boardOf(game, all).done);
  assert.isFalse(boardOf(game, all.slice(1)).done && !game.given[0]);
});
