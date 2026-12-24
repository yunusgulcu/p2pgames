import { assert, test } from "vitest";
import bot from "./bot";
import {
  LINE,
  PIECE,
  QUEEN,
  TO,
  leftOf,
  newGame,
  next,
  place,
  shoot,
} from "./rules";

const ids = ["a", "b"];
const at = (x, y) => ({ x, y, ...PIECE });
// a board with only these on it, seat 0 (white) to strike from the middle
const lying = (discs, more) => {
  const game = newGame(null, ids);
  return {
    ...game,
    discs: game.discs.map((d, n) => (n ? (discs[n] ?? null) : d)),
    ...more,
  };
};
// a piece by the far left pocket, and the striker's way to send it in
const CORNER = at(0.06, 0.06);
const into = (game) => {
  const put = place(game, 0, 0.45);
  const { x, y } = put.discs[0];
  // where the striker is as they meet, on the far side from the pocket
  const d = (PIECE.r + 0.0206) / Math.SQRT2;
  const [dx, dy] = [CORNER.x + d - x, CORNER.y + d - y];
  const v = Math.hypot(dx, dy) / 1.5;
  return shoot(put, 0, dx / v, dy / v);
};
const COVERED = { queen: { by: 1, covered: true } };
const rest = { 2: at(0.4, 0.4), 10: at(0.5, 0.3), 11: at(0.5, 0.35) };

test("nine each and the queen, none touching", () => {
  const { discs } = newGame(null, ids);
  assert.equal(discs.filter(Boolean).length, 20);
  for (let a = 0; a < 20; a++)
    for (let b = a + 1; b < 20; b++)
      assert.isAtLeast(
        Math.hypot(discs[a].x - discs[b].x, discs[a].y - discs[b].y),
        discs[a].r + discs[b].r,
      );
});

test("the striker lies on your own line, on no piece", () => {
  const game = newGame(null, ids);
  assert.equal(place(game, 0, 0.2).discs[0].y, LINE[0]);
  assert.isUndefined(place(game, 0, 0.05));
  assert.isUndefined(place(game, 1, 0.2));
});

test("one of your own in, you strike again; one of theirs, you don't", () => {
  const own = into(lying({ ...rest, 1: CORNER }, COVERED));
  assert.deepEqual(own.last.potted, [1]);
  assert.equal(own.turn, 0);
  const theirs = into(lying({ ...rest, 12: CORNER }, COVERED));
  assert.deepEqual(theirs.last.potted, [12]);
  assert.equal(theirs.turn, 1);
  assert.equal(theirs.discs[0].y, LINE[1]);
});

test("the queen's to be covered, or she's back", () => {
  const game = into(lying({ ...rest, [QUEEN]: CORNER }));
  assert.deepEqual(game.queen, { by: 0, covered: false });
  assert.equal(game.turn, 0);
  const missed = shoot(game, 0, 0.3, 0);
  assert.isNull(missed.queen);
  assert.isOk(missed.discs[QUEEN]);
  assert.equal(missed.turn, 1);
  const covered = into({ ...game, discs: game.discs.with(1, CORNER) });
  assert.deepEqual(covered.queen, { by: 0, covered: true });
});

test("the last one in takes the board: what's left of theirs, and the queen", () => {
  const { 10: a, 11: b } = rest;
  const board = { 1: CORNER, 10: a, 11: b };
  const hers = into(lying(board, COVERED));
  assert.equal(hers.phase, "over");
  assert.deepEqual(hers.score, [2, 0]);
  const queen = { by: 0, covered: true };
  assert.deepEqual(into(lying(board, { queen })).score, [5, 0]);
  const late = { queen, score: [22, 0] };
  assert.deepEqual(into(lying(board, late)).score, [24, 0]);
  const won = into(lying(board, { queen, score: [21, 0] }));
  assert.deepEqual(won.score, [26, 0]);
  assert.deepEqual(won.winner, { seat: 0 });
  const after = next(hers);
  assert.equal(after.white, 1);
  assert.equal(after.turn, 1);
});

test("the last one doesn't go in before the queen", () => {
  const game = into(
    lying({ 1: CORNER, 10: at(0.5, 0.3), [QUEEN]: at(0.4, 0.4) }),
  );
  assert.equal(leftOf(game, 0), 1);
  assert.equal(game.turn, 1);
});

test("two bots play a game to its end", () => {
  let game = newGame(null, ids);
  let n = 0;
  while (!game.winner && n++ < 1500)
    game = game.phase === "over" ? next(game) : bot.play(game, game.turn);
  assert.isOk(game.winner, `${n} strikes, ${game.board} boards`);
  assert.isTrue(Math.max(...game.score) >= TO || game.board >= 8);
}, 60000);
