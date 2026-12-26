import { assert, test } from "vitest";
import { arcOf, ringOf } from "./arc";

test("round the arc in turn from the right, yours in the middle", () => {
  const arc = arcOf([0, 2, 3, 4, 5], 4);
  const order = [...arc].sort((a, b) => b[1]["--x"] - a[1]["--x"]);
  assert.deepEqual(
    order.map(([s]) => s),
    [2, 3, 4, 5, 0],
  );
  assert.deepEqual(arc.get(4), { "--x": 0, "--up": 0, "--ux": 0, "--uup": 0 });
  assert.isAbove(arc.get(0)["--up"], arc.get(5)["--up"]);
  // alone, and nobody's own page
  assert.equal(arcOf([3], 3).get(3)["--ux"], 0);
  assert.equal(arcOf([0, 1], undefined).size, 2);
});

test("round a whole table, yours nearest, the next on your right", () => {
  const sides = (...args) =>
    [...ringOf(...args)].map(([s, { side }]) => `${s} ${side}`);
  assert.deepEqual(sides([0, 1, 2, 3], 2), [
    "2 me",
    "3 right",
    "0 top",
    "1 left",
  ]);
  assert.deepEqual(sides([0, 1, 2, 3], 2, true)[1], "3 left");
  assert.deepEqual(sides([0, 4], 4), ["4 me", "0 top"]);
  // nobody's own page: the first nearest
  assert.equal(ringOf([1, 2, 3], undefined).get(1).side, "me");
  assert.equal(sides([0, 1, 2, 3, 4, 5], 0).length, 6);
});
