import { assert, test } from "vitest";
import bot from "./bot";
import {
  R,
  RED,
  TABLE,
  TO,
  against,
  counted,
  newGame,
  resign,
  shoot,
} from "./rules";

const ids = ["a", "b"];
const at = (x, y) => ({ x, y, r: R, m: 1 });
const lying = (balls, more) => ({
  ...newGame(null, ids),
  balls,
  opening: false,
  ...more,
});
const way = (...all) => all.map((n) => ({ at: n }));

test("three cushions before the second ball make the point, whenever the first", () => {
  assert.isTrue(counted(way(1, -1, -1, -1, 2)).made);
  assert.isTrue(counted(way(-1, -1, -1, 1, 2)).made);
  assert.isTrue(counted(way(-1, 2, -1, 2, -1, 1)).made);
  assert.isFalse(counted(way(1, -1, -1, 2, -1)).made);
  assert.isFalse(counted(way(1, -1, -1, -1, -1)).made);
  assert.deepEqual(counted(way(-1, 1, -1, -1, 2), 1), {
    ...{ first: 1, met: 2, rails: 2, made: false },
  });
  assert.equal(counted([]).met, 0);
});

test("a cushion it lies against doesn't count played straight into", () => {
  assert.equal(against(at(R, 0.5), -1, 0.2), 1);
  assert.equal(against(at(R, 0.5), 1, 0.2), 0);
  assert.equal(against(at(TABLE.wide - R, R), 1, -1), 2);
});

test("a miss passes the turn; each plays their own ball", () => {
  const game = newGame(null, ids);
  const missed = shoot(game, 0, -1, 0);
  assert.isFalse(missed.last.made);
  assert.equal(missed.turn, 1);
  assert.isUndefined(shoot(missed, 0, 1, 0));
  const theirs = shoot(missed, 1, 0, 1);
  assert.equal(theirs.last.k, 1);
  assert.deepEqual(theirs.balls[RED], missed.balls[RED]);
});

// a shot that scores, looked for as the bot does
async function scoring(game) {
  for (let i = 0; i < 60; i++) {
    const next = await bot.play(game, game.turn);
    if (next.last.made) return next;
  }
}

test("a point plays on, the last one wins", async () => {
  const balls = [at(0.7, 0.4), at(2.2, 0.3), at(2, 1)];
  const next = await scoring(lying(balls));
  assert.deepEqual(next.points, [1, 0]);
  assert.equal(next.turn, 0);
  assert.equal(next.run, 1);
  const { vx, vy, spin } = next.last;
  const won = shoot(lying(balls, { points: [TO - 1, 0] }), 0, vx, vy, spin);
  assert.deepEqual(won.winner, { seat: 0 });
  assert.deepEqual(won.score, [1, 0]);
  assert.equal(won.last.kind, "shot");
  // the opening shot has to meet the red first: of the same way over the
  // same places, the red at the one or the other, one's a point
  const swapped = [balls[0], balls[2], balls[1]];
  const made = [balls, swapped].map(
    (b) => shoot(lying(b, { opening: true }), 0, vx, vy, spin).last.made,
  );
  assert.sameMembers(made, [true, false]);
}, 30000);

test("the opening shot changes sides, its player's ball beside the spot", () => {
  const game = newGame(null, ids);
  assert.isAbove(game.balls[0].y, game.balls[1].y);
  const again = newGame(resign(shoot(game, 0, -1, 0), 1), ids);
  assert.equal(again.turn, 1);
  assert.isAbove(again.balls[1].y, again.balls[0].y);
  assert.deepEqual(again.score, [1, 0]);
});
