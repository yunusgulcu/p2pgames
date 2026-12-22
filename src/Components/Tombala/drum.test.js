import { assert, test } from "vitest";
import {
  CAGE,
  HOLDER,
  RADIUS,
  balls,
  frame,
  holderAt,
  step,
  takeNear,
} from "./drum";
import { heardOf } from "./clatter";

// every ball in the cage, none sunk into another
function inside(b) {
  for (let i = 0; i < b.n; i++) {
    const [x, y, z] = b.p.subarray(3 * i, 3 * i + 3);
    assert.isAtMost(Math.hypot(x, y, z), CAGE - RADIUS + 1e-3);
    for (let j = i + 1; j < b.n; j++) {
      const d = Math.hypot(
        ...[0, 1, 2].map((c) => b.p[3 * j + c] - b.p[3 * i + c]),
      );
      assert.isAbove(d, 2 * RADIUS * 0.8, `${i} and ${j}`);
    }
  }
}
const run = (b, seconds, turns = 0, at = 0) => {
  let fast = 0;
  const frames = Math.round(seconds * 60);
  for (let f = 0; f < frames; f++)
    fast = step(
      b,
      at + (turns * 2 * Math.PI * f) / frames,
      at + (turns * 2 * Math.PI * (f + 1)) / frames,
      1 / 60,
    );
  return fast;
};
const meanY = (b) =>
  b.p.filter((_, c) => c % 3 === 1).reduce((s, y) => s + y, 0) / b.n;

test("ninety balls lie still at the cage's bottom", () => {
  const b = balls(90);
  const fast = run(b, 3);
  inside(b);
  assert.isBelow(fast, 0.05);
  assert.isBelow(meanY(b), -0.4);
});

test("turned, they tumble, stay in, and settle again at the bottom", () => {
  const b = balls(90);
  const before = b.p.slice();
  run(b, 2, 1.5);
  inside(b);
  const moved = Math.max(...b.p.map((v, c) => Math.abs(v - before[c])));
  assert.isAbove(moved, 0.5);
  const fast = run(b, 3, 0, 1.5 * 2 * Math.PI);
  inside(b);
  assert.isBelow(fast, 0.05);
  assert.isBelow(meanY(b), -0.4);
});

test("they're carried up as high on a fast screen as on a slow one", () => {
  const high = (hz) => {
    const b = balls(90);
    const clock = { due: 0, at: 0, fast: 0 };
    let sum = 0;
    for (let f = 1; f <= 3 * hz; f++) {
      frame(b, clock, (f / hz) * 5, 1 / hz);
      if (f > hz) sum += meanY(b) / (2 * hz);
    }
    // let go, they lie still, on a frame with no step too
    let still = 0;
    for (let f = 0; f < 4 * hz; f++)
      still = frame(b, clock, 15, 1 / hz) < 0.05 ? still + 1 : 0;
    assert.isAbove(still, hz / 4);
    return sum;
  };
  const slow = high(60);
  assert.isAbove(slow, -0.4);
  for (const hz of [30, 144, 240]) assert.closeTo(high(hz), slow, 0.05);
});

test("the ball drawn leaves from the bottom, the pile as it lay", () => {
  const b = balls(90);
  run(b, 1, 0.5);
  const places = () =>
    Array.from({ length: 90 }, (_, i) => i)
      .filter((i) => b.on[i])
      .map((i) => [...b.p.slice(3 * i, 3 * i + 3)].join());
  const before = places();
  // the holder down among them
  takeNear(b, 41, Math.PI);
  assert.equal(b.on[41], 0);
  assert.isBelow(b.p[3 * 41 + 1], -0.6);
  const after = new Set(places());
  assert.equal(after.size, 89);
  assert.equal(before.filter((at) => !after.has(at)).length, 1);
});

test("the balls go round the holder, never through it, and still lie still with it among them", () => {
  const b = balls(90);
  const clear = (angle) => {
    const [x, y] = holderAt(angle);
    for (let i = 0; i < 90; i++) {
      const d = Math.hypot(b.p[3 * i] - x, b.p[3 * i + 1] - y, b.p[3 * i + 2]);
      assert.isAbove(d, (HOLDER.wide + RADIUS) * 0.9, `ball ${i}`);
    }
  };
  let angle = 0;
  for (let f = 0; f < 300; f++) {
    const to = angle + (2 * Math.PI * 1.5) / 60;
    step(b, angle, to, 1 / 60);
    angle = to;
    clear(angle);
  }
  // stopped at any angle, one caught between it and the wires too
  for (const at of [0.5, 2, 3.14, 4.1, 5.1]) {
    run(b, 1, at / 2 / Math.PI);
    const fast = run(b, 3, 0, at);
    clear(at);
    assert.isBelow(fast, 0.1, `at ${at}`);
  }
});

test("a ball taken out leaves the rest to it", () => {
  const b = balls(90);
  b.on[0] = 0;
  const was = b.p.slice(0, 3);
  run(b, 1, 0.5);
  assert.deepEqual([...b.p.slice(0, 3)], [...was]);
});

test("they're heard as they tumble, the hardest few hits, and not lying still", () => {
  const b = balls(90);
  run(b, 3);
  b.hits.length = 0;
  run(b, 1);
  assert.equal(b.hits.length, 0);
  run(b, 1, 1);
  assert.isAbove(b.hits.length, 100);
  const heard = heardOf([1, 14, 3, 2, 5, 4, 30]);
  assert.lengthOf(heard, 5);
  assert.equal(heard[0], 1);
  assert.isBelow(heard[4], heard[2]);
});
