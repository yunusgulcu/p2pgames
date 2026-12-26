import { assert, test } from "vitest";
import { outline } from "./cut";
import {
  SIZES,
  boardOf,
  homeOf,
  lieOf,
  newGame,
  turned,
  unturned,
} from "./rules";
import { bounded, closer, shown, showing } from "./look";
import { fit } from "./room";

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
  assert.deepEqual(at[2], [4.6, 2.2, false]);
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

test("a piece stays where it's let go, and on another screen is on its table", () => {
  const game = newGame(null, ["a", "b"], "24");
  const [big, small] = [
    [-5, -2, 16, 8],
    [-0.6, -3, 7.2, 10],
  ];
  const lies = (move, upright, box) =>
    lieOf(boardOf(game, [{ p: 3, seat: 0, ...move }]), 3, upright, box);
  assert.deepEqual(lies({ x: -4.5, y: -1.8 }, false, big), [-4.5, -1.8]);
  assert.deepEqual(lies({ x: 2, y: -2.8, up: true }, true, small), [2, -2.8]);
  // beside the frame where there's no table beside it: over it
  assert.isBelow(lies({ x: -3, y: 1, up: true }, true, small)[1], -1);
  // over the frame on a phone: beside it on a wide screen
  assert.isBelow(lies({ x: 2, y: -2, up: true }, false, big)[0], -1);
});

test("a piece let go on a name goes to the nearest bare felt", () => {
  const room = {
    box: [0, 0, 10, 6],
    taken: [
      [0, 0, 3, 1],
      [0, 1, 3, 1],
    ],
  };
  assert.deepEqual(fit(room, [5, 5]), [5, 5]);
  assert.deepEqual(fit(room, [12, -4]), [9, 0]);
  assert.deepEqual(fit(room, [2.6, 0.2]), [3, 0.2]);
  assert.deepEqual(fit(room, [0.5, 1.5]), [0.5, 2]);
});

test("looked at closer, the same point stays put and the view on the table", () => {
  const room = { box: [-5, -2, 16, 8], scale: 40 };
  const least = [-2, -0.5, 10, 5];
  const whole = { x: -2, y: -0.5, zoom: 1 };
  const near = closer(room, least, whole, 2, [3, 2]);
  assert.equal(near.zoom, 2);
  // as far along the view as before
  assert.closeTo((3 - near.x) * 2, 3 - whole.x, 1e-9);
  assert.closeTo((2 - near.y) * 2, 2 - whole.y, 1e-9);
  // off again, all of it as it was, however far it had gone
  const back = closer(
    room,
    least,
    bounded(room, least, { ...near, x: 90 }),
    0.1,
    [3, 2],
  );
  assert.closeTo(back.x, -2, 1e-9);
  assert.closeTo(back.y, -0.5, 1e-9);
  // a piece out of it brought in
  const [x, , w] = shown(room, least, showing(room, least, near, [10, 2]));
  assert.isAtMost(10 + 1, x + w + 1e-9);
});
