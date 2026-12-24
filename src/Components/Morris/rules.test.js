import { assert, test } from "vitest";
import bot, { turns } from "./bot";
import { MILLS, NEXT, newGame, play, take, takable, undo } from "./rules";

const board = (own, other) =>
  Array.from({ length: 24 }, (_, i) =>
    own.includes(i) ? 0 : other.includes(i) ? 1 : null,
  );
const moving = (own, other, mode) => ({
  ...newGame(null, ["a", "b"], mode),
  cells: board(own, other),
  hand: [0, 0],
});

test("sixteen mills, and a step only along the lines", () => {
  assert.equal(MILLS.length, 16);
  assert.sameMembers(NEXT[0], [1, 7]);
  assert.sameMembers(NEXT[9], [8, 10, 1, 17]);
});

test("a mill takes a piece, one in a mill only when there's no other", () => {
  const state = {
    ...newGame(null, ["a", "b"]),
    cells: board([0, 1], [16, 17, 18, 12]),
  };
  const mill = play(state, 0, 2);
  assert.isTrue(mill.taking);
  assert.equal(mill.turn, 0);
  assert.isUndefined(play(mill, 0, 5));
  assert.deepEqual(takable(mill, 0), [12]);
  assert.isUndefined(take(mill, 0, 16));
  const took = take(mill, 0, 12);
  assert.equal(took.turn, 1);
  assert.sameMembers(takable(took, 0), [16, 17, 18]);
  assert.isTrue(undo(took, 0).taking);
});

test("down to two, or with no move left, the game's lost", () => {
  const state = moving([0, 1, 3, 20], [12, 14, 8]);
  const won = take(play(state, 0, 2, 3), 0, 8);
  assert.deepEqual(won.winner, { seat: 0 });
  assert.deepEqual(won.score, [1, 0]);
  // shut in, in a corner
  const shut = moving([1, 7, 15, 9, 4, 11, 13], [0, 8, 5, 6], "walk");
  assert.isNull(play(shut, 0, 14, 13)?.winner ?? null);
});

test("three left fly anywhere, unless the table has them walk", () => {
  const cells = [
    [0, 1, 4],
    [12, 14, 8, 20],
  ];
  assert.isOk(play(moving(...cells), 0, 18, 4));
  assert.isUndefined(play(moving(...cells, "walk"), 0, 18, 4));
});

test("the same position a third time is a draw", () => {
  let state = moving([0, 2, 12, 16], [6, 4, 10, 22]);
  for (const [to, from] of Array(3)
    .fill([
      [1, 0],
      [5, 6],
      [0, 1],
      [6, 5],
    ])
    .flat())
    state = play(state, state.turn, to, from) ?? state;
  assert.isTrue(state.draw);
});

test("the bot closes a mill, and plays a game to its end", () => {
  const state = moving([0, 1, 3, 20, 22], [12, 14, 8, 10, 17]);
  assert.isTrue(bot.play(state, 0).taking);
  let game = newGame(null, ["a", "b"]);
  for (let i = 0; i < 400 && game.turn !== null; i++) {
    const all = turns(game, game.turn);
    game = game.turn ? all[(i * 7) % all.length] : bot.play(game, 0);
  }
  assert.isNull(game.turn);
});
