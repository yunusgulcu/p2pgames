import { assert, test } from "vitest";
import * as rules from "./rules";
import bot from "./bot";

const IDS = ["a", "b"];

test("S-O-S made by its O, or either S, and written again", () => {
  let s = rules.newGame(null, IDS);
  s = rules.write(s, 0, 0, "S");
  s = rules.write(s, 1, 2, "S");
  const o = rules.write(s, 0, 1, "O");
  assert.deepEqual(o.made, [{ seat: 0, line: [0, 1, 2] }]);
  assert.equal(o.turn, 0);
  assert.equal(rules.undo(o, 0).made.length, 0);
  // two at once, from the S they share: down, and across
  const { N } = rules;
  s = { ...rules.newGame(null, IDS), cells: Array(N * N).fill(null) };
  for (const [at, l] of [
    [1, "O"],
    [2, "S"],
    [N, "O"],
    [2 * N, "S"],
  ])
    s.cells[at] = l;
  assert.equal(rules.write(s, 0, 0, "S").made.length, 2);
  assert.isUndefined(rules.write(s, 0, 1, "S"));
  assert.isUndefined(rules.write(s, 0, 0, "X"));
  // not round the sheet's edge
  s.cells = Array(N * N)
    .fill(null)
    .with(N - 1, "S")
    .with(N, "O");
  assert.equal(rules.makes(s.cells, N + 1, "S").length, 0);
});

test("a full sheet: the most win, as many each a draw", () => {
  for (let g = 0; g < 20; g++) {
    let s = rules.newGame(null, IDS);
    for (let i = 0; s.turn !== null; i++) {
      assert.isBelow(i, rules.N ** 2);
      s = bot.play(s, s.turn);
    }
    const [a, b] = [0, 1].map((x) => rules.madeBy(s, x));
    assert.equal(s.draw, a === b);
    if (a !== b) assert.deepEqual(s.winner, { seat: a > b ? 0 : 1 });
  }
});
