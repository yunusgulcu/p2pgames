import { assert, test } from "vitest";
import {
  follow,
  nearest,
  newCrank,
  spinFor,
  stopAt,
  takeHold,
  toTop,
  turnBy,
} from "./crank";

// turned by `deg` in steps of `by`: [the turn it was at, what happened]
function turn(crank, deg, by, choose = () => 7) {
  const seen = [];
  for (let k = 0; k < Math.abs(deg / by); k++) {
    const had = crank.pick;
    const out = turnBy(crank, by, choose);
    if (had === null && crank.pick !== null) seen.push([crank.angle, "in"]);
    if (out !== null) seen.push([crank.angle, out]);
  }
  return seen;
}

test("a ball drops in at the bottom once they're mixed, and comes out at the top, either way round", () => {
  assert.deepEqual(turn(newCrank(), 1440, 10), [
    [540, "in"],
    [720, 7],
    [1260, "in"],
    [1440, 7],
  ]);
  const back = turn(newCrank(), -730, -10);
  assert.deepEqual(
    back.map(([, what]) => what),
    ["in", 7],
  );
  assert.closeTo(back[1][0], -720, 10);
});

test("rocked to and fro none drops in; one in the holder comes out whichever way it's brought up", () => {
  const crank = newCrank();
  for (let k = 0; k < 9; k++)
    assert.isEmpty([...turn(crank, 300, 10), ...turn(crank, -300, -10)]);
  turn(crank, 560, 10);
  assert.equal(crank.pick, 7);
  assert.deepEqual(
    turn(crank, -210, -10).map(([, what]) => what),
    [7],
  );
});

test("turned fast it misses neither, and with nothing to draw it just turns", () => {
  assert.deepEqual(
    turn(newCrank(), 800, 200).map(([, what]) => what),
    ["in", 7],
  );
  const crank = newCrank();
  assert.isEmpty(turn(crank, 2000, 10, () => null));
  assert.equal(crank.angle, 2000);
});

test("let go with a ball in the holder, the turn left to the top brings it out, either way", () => {
  for (const way of [1, -1]) {
    const crank = newCrank();
    turn(crank, way * 600, way * 10);
    assert.equal(crank.pick, 7);
    assert.equal(
      turnBy(crank, way * toTop(crank.angle, way), () => null),
      7,
    );
    assert.closeTo(crank.angle, way * 720, 0.1);
  }
});

test("asked for right after a number, the drum turns longer: as far apart as the table picked", () => {
  assert.equal(spinFor(0), 10000);
  assert.equal(spinFor(2000), 8000);
  assert.equal(spinFor(2000, 20), 18000);
  assert.equal(spinFor(0, 5), 5000);
  assert.equal(spinFor(60000), 5000);
});

test("by itself it stops with the holder up; another page's angle is this one's, turns apart", () => {
  assert.equal(stopAt(100, 2), 720);
  assert.equal(stopAt(-170, 2), 720);
  assert.equal(nearest(10, 1080), 1090);
  assert.equal(nearest(350, 0), -10);
});

test("taken anywhere, by its handle or not, it goes the way the hand does from the start", () => {
  for (const from of [0, 90, 180, 270]) {
    const at = (deg) => {
      const a = ((from + deg) * Math.PI) / 180;
      return [0.4 + 1.6 * Math.sin(a), 0.2 + 1.6 * Math.cos(a)];
    };
    const hand = takeHold(at(0), 0);
    let angle = 0;
    for (let deg = 30; deg <= 180; deg += 30) angle += follow(hand, at(deg));
    assert.isAbove(angle, 120);
    assert.isBelow(angle, 240);
  }
});

test("the crank goes round with the hand, whatever circle it makes, never thrown", () => {
  // [how wide, how tall, its middle off the crank's, x and y]
  for (const [wide, tall, x, y] of [
    [1, 1, 0, 0],
    [1.4, 1, 0, 0],
    [0.8, 0.7, 0.7, 0.1],
    [0.6, 1.1, 0.5, 0],
    [2.2, 1.7, 0.5, 0.3],
  ])
    for (const way of [1, -1]) {
      const at = (deg) => {
        const a = (deg * Math.PI) / 180;
        return [x + wide * Math.sin(a), y + tall * Math.cos(a)];
      };
      const hand = takeHold(at(0), 0);
      let angle = 0;
      for (let deg = 6; deg <= 1080; deg += 6) {
        const by = follow(hand, at(way * deg)) * way;
        assert.isAbove(by, -1);
        assert.isBelow(by, 20);
        // once the first turn's found its middle
        if (deg > 360) angle += by;
      }
      assert.closeTo(angle, 720, 10);
    }
});
