import { assert, test } from "vitest";
import { act } from "./bot";
import { R, TABLE, kindOf, newGame, place, rack, shoot } from "./rules";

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

test("two bots play a game to its end", async () => {
  let game = newGame(null, ids);
  let n = 0;
  while (!game.winner && n++ < 400) game = await act(game, game.turn);
  assert.isOk(game.winner, `${n} shots`);
  assert.isTrue(game.score[game.winner.seat] === 1);
  assert.isTrue(
    game.balls.every(
      (b) => !b || (b.x > 0 && b.y > 0 && b.x < TABLE.wide && b.y < TABLE.high),
    ),
  );
  assert.equal(kindOf(8), null);
}, 30000);
