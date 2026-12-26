import { assert, test } from "vitest";
import { free, keeps, nearest, play, sight, softest } from "./discs";

const table = {
  wide: 2,
  high: 1,
  pockets: [{ x: 2, y: 0.5, r: 0.06 }],
  slow: 0.5,
  bounce: 0.8,
  knock: 1,
};
const at = (x, y) => ({ x, y, r: 0.03, m: 1 });

test("a straight hit sends the other on and stops the first there", () => {
  const { end, first, potted } = play(
    table,
    [at(0.5, 0.5), at(1, 0.5)],
    0,
    1,
    0,
  );
  assert.equal(first, 1);
  assert.closeTo(end[0].x, 0.94, 0.02);
  assert.isAbove(end[1].x, 1.3);
  assert.closeTo(end[1].y, 0.5, 1e-9);
  assert.isEmpty(potted);
});

test("hard enough, it's potted, and the shot ends", () => {
  const { end, potted, frames } = play(
    table,
    [at(0.5, 0.5), at(1, 0.5)],
    0,
    2.5,
    0,
  );
  assert.deepEqual(potted, [[1, 0]]);
  assert.isNull(end[1]);
  assert.isNull(frames.at(-1)[2]);
});

test("off a cushion it comes back slower, and the same each time", () => {
  const shot = () => play(table, [at(1, 0.2), at(0.2, 0.8)], 0, 0.3, 1.7);
  assert.deepEqual(shot(), shot());
  assert.deepEqual(shot().railed, [0]);
});

test("the sight stops where the ball will meet another", () => {
  const seen = sight(table, [at(0.5, 0.5), at(1, 0.5)], 0, 1, 0);
  assert.equal(seen.at, 1);
  assert.closeTo(seen.x, 0.94, 1e-9);
  assert.closeTo(seen.nx, 1, 1e-9);
  assert.isNull(sight(table, [at(0.5, 0.5), at(1, 0.5)], 0, 0, 1).at);
  assert.isFalse(free(table, [at(0.5, 0.5)], 0.52, 0.5, 0.03));
  assert.isTrue(free(table, [at(0.5, 0.5)], 0.57, 0.5, 0.03));
});

// a table of balls, which roll and spin
const cloth = {
  ...{ wide: 2, high: 1, pockets: [], bounce: 0.85, knock: 0.96 },
  ...{ slide: 1.96, slow: 0.3, grip: 0.2, nose: 0.2, dull: 0.4 },
};

test("hit high a ball follows on, hit low it comes back", () => {
  const long = { ...cloth, wide: 40 };
  const after = (top) =>
    play(long, [at(20, 0.5), at(20.5, 0.5)], 0, 3.4, 0, [0, top]).end[0].x;
  assert.isAbove(after(0.4), 20.55);
  assert.isBelow(after(-0.5), 20.3);
});

// TP A.30's own figures: 0.746 of the cue's speed there, 1.275 in the middle
test("hit off its middle it gives up speed for its spin", () => {
  assert.equal(keeps([0, 0]), 1);
  assert.closeTo(keeps([0.3, -0.4]), 0.746 / 1.275, 0.001);
  // the hardest draw comes back about a table, not four
  const long = { ...cloth, wide: 40, high: 40 };
  const { path, end } = play(
    long,
    [at(20, 20), at(21, 20)],
    0,
    7.5,
    0,
    [0, -0.5],
  );
  assert.closeTo(path[0].x - end[0].x, 3, 0.8);
});

test("hit on its right it leaves a cushion to the right, never bent before it", () => {
  // up the table: its right is the right
  const way = (side) =>
    play(cloth, [at(1, 0.5)], 0, 0, -3.4, [side, 0]).path.slice(0, 2);
  assert.equal(way(0.5)[0].x, 1);
  assert.isAbove(way(0.5)[1].x, 1.1);
  assert.isBelow(way(-0.5)[1].x, 0.9);
  assert.closeTo(way(0)[1].x, 1, 1e-9);
});

test("no ball gains speed, and all stop on the table", () => {
  const balls = [at(0.3, 0.3), at(1, 0.5), at(1.5, 0.52), at(1.56, 0.6)];
  const { frames, end } = play(cloth, balls, 0, 6, 1.7, [0.5, 0.1]);
  for (const c of end) {
    assert.isTrue(c.x >= 0.03 && c.x <= 1.97 && c.y >= 0.03 && c.y <= 0.97);
  }
  const most = Math.sqrt(6 * 6 + 1.7 * 1.7) / 60;
  for (let i = 1; i < frames.length; i++)
    assert.isAtMost(
      Math.hypot(...[0, 1].map((k) => frames[i][k] - frames[i - 1][k])),
      most * 1.001,
    );
});

// The very same numbers on every engine: a Math.sin, or anything else each
// rounds its own way, changes them. A changed table or law of the balls
// changes them too: then they're written anew.
test("a few shots, held to the last bit", () => {
  const bits = (n) => new BigUint64Array(new Float64Array([n]).buffer)[0];
  const balls = [at(0.3, 0.3), at(1, 0.5), at(1.5, 0.52), at(1.56, 0.6)];
  const shots = [
    play(cloth, balls, 0, 3.1, 0.9, [0.3, -0.4]),
    play(cloth, balls, 2, -2.3, 1.9, [-0.5, 0]),
    play(table, balls, 0, 2.7, 0.8),
  ];
  const sum = shots
    .flatMap(({ end }) => end.flatMap((c) => (c ? [c.x, c.y] : [])))
    .reduce((h, n) => BigInt.asUintN(64, (h ^ bits(n)) * 1099511628211n), 7n);
  assert.equal(sum.toString(16), "9a18a82b15ad2315");
});

test("an aim starts at the nearest of yours with nothing before it", () => {
  const near = at(1, 0.5);
  const far = at(0.5, 0.95);
  const discs = [at(0.5, 0.5), at(0.8, 0.5), near, far];
  assert.equal(nearest(table, discs, 0, [2, 3]), far);
  assert.equal(nearest(table, discs, 0, [2]), near);
  assert.equal(nearest(table, discs, 0, [1, 2, 3]), discs[1]);
  assert.isUndefined(nearest(table, discs, 0, []));
});

test("the weakest shot goes a quarter of the table, sliding or rolling", () => {
  for (const t of [table, cloth]) {
    const { end } = play(t, [at(0.5, 0.5)], 0, softest(t), 0);
    assert.closeTo(end[0].x - 0.5, t.wide / 4, 0.03);
  }
});
