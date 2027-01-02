import { assert, test } from "vitest";
import { sum } from "lodash-es";
import { rankOf } from "../Cards/cards";
import bot from "./bot";
import { closeSeat, newGame, play, worth } from "./rules";

const ids = ["a", "b", "c", "d"];
const J = 9; // a jack of spades, 22 of hearts

test("four on the table, four each, no jack face up or under the deck", () => {
  for (let i = 0; i < 40; i++) {
    const s = newGame(null, ids);
    assert.equal(s.pile.length, 4);
    assert.deepEqual(
      s.hands.map((h) => h.length),
      [4, 4, 4, 4],
    );
    assert.notEqual(rankOf(s.pile.at(-1)), 11);
    assert.notEqual(rankOf(s.deck[0]), 11);
    assert.equal(new Set([...s.deck, ...s.pile, ...s.hands.flat()]).size, 52);
  }
});

const at = (pile, hand, more) => ({
  ...newGame(null, ids),
  pile,
  hidden: 0,
  hands: [hand, [1], [2], [3]],
  ...more,
});

test("the same number or a jack takes the pile; one alone is a pişti", () => {
  assert.equal(play(at([5, 6], [19, 30]), 0, 19).won[0].length, 3);
  assert.equal(play(at([5, 6], [19, 30]), 0, 30).pile.length, 3);
  assert.equal(play(at([5, 6], [J, 30]), 0, J).last.bonus, 0);
  assert.equal(play(at([5], [18, 30]), 0, 18).bonus[0], 10);
  assert.equal(play(at([J], [22, 30]), 0, 22).bonus[0], 20);
  assert.equal(play(at([5], [J, 30]), 0, J).bonus[0], 0);
});

test("the last card makes no pişti; the most cards are 3 points", () => {
  const state = {
    ...at([5], [18]),
    deck: [],
    hands: [[18], [], [], []],
    won: [[12], [], [], []],
  };
  const done = play(state, 0, 18);
  assert.equal(done.phase, "over");
  // an ace, and the most cards, each partner's
  assert.deepEqual(done.score, [4, 0, 4, 0]);
});

test("sixteen points a deal but for piştis; bots play to the goal", () => {
  let state = newGame(null, ids, "101");
  while (state.phase === "play") state = bot.play(state, state.turn);
  const { points, bonus } = state.rows[0];
  assert.include([13, 16], sum(points) - sum(bonus));
  assert.equal(sum(Array.from({ length: 52 }, (_, i) => worth(i))), 13);
  while (state.turn !== null) state = bot.play(state, state.turn);
  assert.isAtLeast(Math.max(...state.score), 101);
});

test("a bot doesn't know the face-down cards someone else took", () => {
  // spades and hearts of a number: a card and the one 13 on
  const [four, five] = [3, 4];
  const game = {
    ...newGame(null, ["a", "b"]),
    hands: [[four, five], [30]],
    pile: [],
    hidden: 0,
    turn: 0,
  };
  const took = (under) => {
    const won = [[], [...under, 20, 33]];
    const state = { ...game, won, under: { seat: 1, cards: under } };
    return bot.play(state, 0).last.card;
  };
  // three fours or three fives under it: the same card laid
  const fours = [four + 13, four + 26, four + 39];
  assert.equal(took(fours), took(fours.map((c) => c + 1)));
});

test("three left play on to the deal's end", () => {
  let state = closeSeat(newGame(null, ids), 0);
  assert.equal(state.turn, 1);
  while (state.phase === "play") state = bot.play(state, state.turn);
  assert.isNull(state.rows[0].points[0]);
});
