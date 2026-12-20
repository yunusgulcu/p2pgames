import { assert, test } from "vitest";
import { CAGE, RADIUS, balls, step } from "./drum";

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

test("a ball taken out leaves the rest to it", () => {
  const b = balls(90);
  b.on[0] = 0;
  const was = b.p.slice(0, 3);
  run(b, 1, 0.5);
  assert.deepEqual([...b.p.slice(0, 3)], [...was]);
});
