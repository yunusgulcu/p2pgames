import { assert, test } from "vitest";
import { act } from "./bot";
import {
  R,
  TABLE,
  eightTo,
  kindOf,
  newGame,
  place,
  rack,
  shoot,
} from "./rules";

const ids = ["a", "b"];
const at = (x, y) => ({ x, y, r: R, m: 1 });
// a table with only these on it, the break played
const lying = (balls, more) => ({
  ...newGame(null, ids),
  balls: Array.from({ length: 16 }, (_, n) => balls[n] ?? null),
  broken: true,
  ...more,
});
const KINDS = { kinds: ["solid", "stripe"] };

test("racked, the 8's in the middle and none touch", () => {
  const balls = rack();
  assert.equal(balls.filter(Boolean).length, 16);
  for (let a = 1; a < 16; a++)
    for (let b = a + 1; b < 16; b++)
      assert.isAtLeast(
        Math.hypot(balls[a].x - balls[b].x, balls[a].y - balls[b].y),
        2 * R,
      );
  assert.closeTo(balls[8].y, 0.635, 1e-9);
});

test("the first ball potted after the break gives the kinds, and plays on", () => {
  // a 3 by the far side's middle pocket, straight up from the white
  const game = lying({
    0: at(1.27, 0.8),
    3: at(1.27, 0.3),
    9: at(2, 1),
    8: at(0.3, 1),
  });
  const next = shoot(game, 0, 0, -1.6);
  assert.deepEqual(next.last.potted, [3]);
  assert.isFalse(next.last.foul);
  assert.deepEqual(next.kinds, ["solid", "stripe"]);
  assert.equal(next.turn, 0);
});

test("another's ball met first, or none, is a foul: the white in hand", () => {
  const game = lying(
    { 0: at(1, 0.6), 9: at(1.5, 0.6), 3: at(2, 1), 8: at(0.3, 1) },
    KINDS,
  );
  const wrong = shoot(game, 0, 1, 0);
  assert.isTrue(wrong.last.foul && wrong.hand);
  assert.equal(wrong.turn, 1);
  assert.isTrue(shoot(game, 0, 0, 0.4).last.foul);
  assert.isUndefined(place(wrong, 0, 1, 1));
  assert.isUndefined(place(wrong, 1, 0.3, 1));
  const put = place(wrong, 1, 1, 1);
  assert.closeTo(put.balls[0].y, 1, 1e-9);
  assert.equal(put.turn, 1);
  assert.isFalse(shoot(put, 1, 1, 0.2).last.n === put.last.n);
});

test("the 8 wins once yours are all in, and loses it before", () => {
  const eight = { 0: at(1.27, 0.8), 8: at(1.27, 0.3), 9: at(2, 1) };
  assert.deepEqual(shoot(lying(eight, KINDS), 0, 0, -1.6).winner, { seat: 0 });
  const early = lying({ ...eight, 3: at(0.4, 1) }, KINDS);
  assert.deepEqual(shoot(early, 0, 0, -1.6).winner, { seat: 1 });
});

test("across: the 8 only wins in the pocket across from the last of yours", () => {
  // the 3 up into the far side's middle pocket, then the 8 in one of the two
  const after = (mode) =>
    shoot(
      lying(
        { 0: at(1.27, 0.8), 3: at(1.27, 0.3), 8: at(1.6, 0.6), 9: at(2, 1) },
        { ...KINDS, mode },
      ),
      0,
      0,
      -1.6,
    );
  const [next, any] = [after("across"), after("any")];
  assert.equal(next.into.solid, 1);
  assert.equal(eightTo(next, 0), 4);
  assert.isNull(eightTo(next, 1));
  assert.isNull(eightTo(any, 0));
  const pot = ({ mode, into }, way) => {
    const balls = { 0: at(1.27, 0.635), 8: at(1.27, 0.635 + way * 0.3) };
    const game = lying(balls, { ...KINDS, mode, into });
    return shoot(game, 0, 0, way * 1.6).winner;
  };
  assert.deepEqual(pot(next, 1), { seat: 0 });
  assert.deepEqual(pot(next, -1), { seat: 1 });
  assert.deepEqual(pot(any, -1), { seat: 0 });
  // each corner's the one diagonally across
  const corner = (p) =>
    eightTo(
      lying(
        { 0: at(1, 1), 8: at(2, 1) },
        { ...KINDS, mode: "across", into: { solid: p } },
      ),
      0,
    );
  for (const [p, { x, y }] of TABLE.pockets.entries()) {
    const to = TABLE.pockets[corner(p)];
    assert.closeTo(to.x + x, TABLE.wide, 1e-9);
    assert.closeTo(to.y + y, TABLE.high, 1e-9);
  }
});

test.each(["any", "across"])(
  "two bots play a game to its end: %s",
  async (mode) => {
    let game = newGame(null, ids, mode);
    let n = 0;
    while (!game.winner && n++ < 400) game = await act(game, game.turn);
    assert.isOk(game.winner, `${n} shots`);
    assert.isTrue(game.score[game.winner.seat] === 1);
    assert.isTrue(
      game.balls.every(
        (b) =>
          !b || (b.x > 0 && b.y > 0 && b.x < TABLE.wide && b.y < TABLE.high),
      ),
    );
    assert.equal(kindOf(8), null);
  },
  30000,
);
