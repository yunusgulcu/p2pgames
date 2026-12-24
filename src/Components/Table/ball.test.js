import { assert, test } from "vitest";
import { LAID, capOf, markAt, turned } from "./ball";

const near = (a, b) => a.forEach((n, i) => assert.closeTo(n, b[i], 1e-9));

test("a ball rolled a quarter on has its front where it's going", () => {
  const quarter = Math.PI / 2;
  near(turned(LAID, 1, 0, 0, 1, quarter)[2], [1, 0, 0]);
  near(turned(LAID, 0, -1, 0, 1, quarter)[2], [0, -1, 0]);
  // spun on the spot, its front stays up and its right goes round
  const spun = turned(LAID, 0, 0, 1, 1, quarter);
  near(spun[2], [0, 0, 1]);
  near(spun[0], [0, 1, 0]);
  assert.equal(turned(LAID, 0, 0, 0, 1, 1), LAID);
});

test("a mark or a cap on the far side isn't drawn", () => {
  const [right, down, front] = LAID;
  assert.match(markAt(right, down, front, 2), /^matrix\(1\.000 0\.000 /);
  assert.equal(markAt(right, down, [0, 0, -1], 2), "scale(0)");
  assert.equal(capOf([0, 0, -1], 3, 0.5), "");
  assert.notInclude(capOf([0, 0, 1], 3, 0.5), "NaN");
  assert.notInclude(capOf([0, 1, 0], 3, 0.5), "NaN");
});
