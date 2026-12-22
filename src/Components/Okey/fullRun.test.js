import { assert, test } from "vitest";
import { isFullRun } from "./melds";
import { createTile } from "./utils";

const run = (from, to, color = "red") =>
  Array.from({ length: to - from + 1 }, (_, i) =>
    createTile(color, from + i, 0),
  );
// the okey is blue 5
const indicator = createTile("blue", 4, 0);
const okey = createTile("blue", 5, 0);
const seri = (tiles) => isFullRun({ type: "seri", tiles }, indicator);

test("a full run is every number of a colour from 1, okeys counting, no wrap", () => {
  assert.isTrue(seri(run(1, 13)));
  assert.isTrue(seri([okey, ...run(2, 13)]));
  assert.isTrue(seri([...run(1, 6), okey, ...run(8, 13)]));
  assert.isFalse(seri(run(1, 12)));
  assert.isFalse(seri([...run(2, 13), createTile("red", 1, 0)]));
  // with numbers up to 20, 13 isn't all of them
  const twenty = { ...indicator, numbers: 20 };
  assert.isFalse(isFullRun({ type: "seri", tiles: run(1, 13) }, twenty));
  assert.isTrue(isFullRun({ type: "seri", tiles: run(1, 20) }, twenty));
});
