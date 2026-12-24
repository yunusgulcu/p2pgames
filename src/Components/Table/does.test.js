import { assert, test } from "vitest";
import { finish, inOrder, newPuzzle } from "./does";

test("every page reads the lists in the same order", () => {
  const a = [
    { n: 1, v: "a" },
    { n: 3, v: "b" },
  ];
  const b = [{ n: 1, v: "c" }];
  assert.deepEqual(
    inOrder([a, undefined, b]).map((m) => m.v + m.seat),
    ["a0", "c2", "b0"],
  );
});

test("solved, everyone in it wins, and what each did adds up", () => {
  const game = newPuzzle(null, ["a", null, "c"], "easy", {});
  const over = finish(game, ["a", null, null], [2, 0, 5], true);
  assert.deepEqual(over.winners, [0, 2]);
  assert.deepEqual(over.score, [2, 0, 5]);
  assert.deepEqual(over.players, ["a", null, "c"]);
  assert.deepEqual(finish(game, ["a"], [1], false).winners, []);
  const next = newPuzzle(over, ["a", "b", "x"], "easy", {});
  assert.deepEqual(next.score, [2, 0, 0]);
});
