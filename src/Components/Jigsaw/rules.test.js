import { assert, test } from "vitest";
import { outline } from "./cut";
import { SIZES, boardOf, homeOf, newGame, turned, unturned } from "./rules";

test("a piece let go by its place stays there, elsewhere it lies", () => {
  const game = newGame(null, ["a", "b"], "24");
  const [x, y] = homeOf(SIZES[24], 7);
  const { at, placed, did, top } = boardOf(game, [
    { p: 7, x: 3.4, y: -0.2, seat: 0 },
    { p: 7, x: x + 0.2, y: y - 0.1, seat: 1 },
    { p: 7, x: 0, y: 0, seat: 0 },
    { p: 2, x: 4.6, y: 2.2, seat: 0 },
  ]);
  assert.deepEqual(at[7], [x, y]);
  assert.equal(placed.get(7), 1);
  assert.deepEqual(did, [0, 1]);
  assert.deepEqual(at[2], [4.6, 2.2]);
  assert.equal(top.at(-1), 2);
});

test("every piece starts out of its place, and all in theirs is done", () => {
  for (const mode of Object.keys(SIZES)) {
    const game = newGame(null, ["a"], mode);
    const size = SIZES[mode];
    assert.isFalse(boardOf(game, []).done);
    assert.equal(game.strewn.length, size.wide * size.high);
    assert.isTrue(game.strewn.every(([x]) => x < -0.5 || x > size.wide - 0.5));
    const moves = game.strewn.map((_, p) => {
      const [x, y] = homeOf(size, p);
      return { p, x, y, seat: 0 };
    });
    assert.isTrue(boardOf(game, moves).done);
  }
});

test("two pieces side by side share the line between them", () => {
  const size = SIZES[24];
  const points = (path) => path.match(/-?[\d.]+/g).map(Number);
  const has = (path, x, y) => {
    const all = points(path);
    return all.some((v, i) => i % 2 === 0 && v === x && all[i + 1] === y);
  };
  // the tab's top between pieces 0 and 1, seen from each
  const [a, b] = [outline(size, 5, 0), outline(size, 5, 1)];
  const out = has(a, 1.16, 0.33) ? 0.16 : -0.16;
  assert.isTrue(has(a, 1 + out, 0.33));
  assert.isTrue(has(b, out, 0.33));
});

test("held upright, a loose piece is over or under the frame, and back", () => {
  for (const mode of Object.keys(SIZES)) {
    const size = SIZES[mode];
    for (const at of newGame(null, ["a"], mode).strewn) {
      const up = turned(size, at);
      assert.isTrue(up[1] < -0.5 || up[1] > size.high - 0.5, `${at} ${up}`);
      unturned(size, up).forEach((v, i) => assert.closeTo(v, at[i], 1e-9));
    }
    assert.deepEqual(turned(size, [1, 2]), [1, 2]);
  }
});
