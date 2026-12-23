import { assert, test } from "vitest";
import {
  CARDS,
  PICTURES,
  closeSeat,
  joinSeat,
  newGame,
  turn,
  twinOf,
} from "./rules";
import bot from "./bot";

const start = (ids = ["a", null, "b", "c"]) => newGame(null, ids);
const other = (state, at) =>
  state.cards.findIndex(
    (c, i) => c !== state.cards[at] && state.taken[i] === null,
  );

test("eighteen pairs, each picture twice, a picture one sign", () => {
  assert.equal(new Set(PICTURES).size, PICTURES.length);
  const { cards } = start();
  assert.equal(cards.length, CARDS);
  assert.equal(new Set(cards).size, CARDS / 2);
});

test("a pair is its finder's, who goes again; others pass the turn", () => {
  let s = start();
  s = turn(s, 0, 0);
  assert.equal(s.turn, 0);
  assert.isUndefined(turn(s, 0, 0), "the same card twice");
  assert.isUndefined(turn(s, 2, 1), "out of turn");
  s = turn(s, 0, twinOf(s, 0));
  assert.deepEqual([s.turn, s.score[0], s.taken[0]], [0, 1, 0]);
  assert.isUndefined(turn(s, 0, 0), "a card taken");
  const a = other(s, 0);
  s = turn(turn(s, 0, a), 0, other(s, a));
  assert.equal(s.turn, 2, "past the empty seat");
  assert.equal(s.missed.at.length, 2);
  assert.isNull(s.up);
});

test("the most pairs win, or as many each together", () => {
  let s = start(["a", "b"]);
  const pair = (seat) => {
    const at = s.taken.indexOf(null);
    s = turn({ ...s, turn: seat }, seat, at);
    s = turn(s, seat, twinOf(s, at));
  };
  for (let k = 0; k < 17; k++) pair(k < 9 ? 0 : 1);
  assert.isNull(s.winner);
  const last = s;
  pair(1);
  assert.deepEqual([s.turn, s.winners, s.winner], [null, [0, 1], null]);
  s = last;
  pair(0);
  assert.deepEqual([s.winners, s.winner], [[0], { seat: 0 }]);
});

test("the bot plays a game out, taking the pairs it remembers", () => {
  let s = start(["a", "b"]);
  const at = s.cards.findIndex((c, i) => twinOf(s, i) > i);
  s = { ...s, seen: [at, twinOf(s, at)] };
  s = bot.play(bot.play(s, 0), 0);
  assert.equal(s.score[0], 1);
  for (let k = 0; k < 1000 && s.turn !== null; k++) s = bot.play(s, s.turn);
  assert.isNull(s.turn);
  assert.equal(s.score[0] + s.score[1], CARDS / 2);
});

test("a seat closed: its pairs gone from the count, its card turned back", () => {
  let s = start();
  const at = s.taken.indexOf(null);
  s = turn(turn(s, 0, at), 0, twinOf(s, at));
  s = closeSeat(turn(s, 0, s.taken.indexOf(null)), 0);
  assert.deepEqual([s.up, s.turn, s.score[0]], [null, 2, 0]);
  assert.equal(s.taken.filter((by) => by !== null).length, 2);
  for (let k = 0; k < 1000 && s.turn !== null; k++) s = bot.play(s, s.turn);
  assert.isNull(s.turn);
  assert.notInclude(s.winners, 0);
});

test("one who joins has as many pairs as whoever's last", () => {
  const s = joinSeat({ ...start(), score: [3, 0, 2, 4] }, 1, "d");
  assert.deepEqual([s.score, s.turn], [[3, 2, 2, 4], 0]);
});
