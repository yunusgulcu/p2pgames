import { assert, test } from "vitest";
import {
  HINTS,
  TIMES,
  choose,
  close,
  foundBy,
  isIt,
  isWord,
  newGame,
  next,
  seenAs,
  skips,
} from "./rules";

const start = (mode = "tr") => newGame(null, ["a", "b", "c", null], mode);
const drawing = () => ({ ...start(), phase: "draw", word: "ışık" });

test("whoever draws picks one of three words", () => {
  const game = start();
  assert.equal(new Set(game.words).size, 3);
  assert.isUndefined(choose(game, 1, game.words[0]));
  assert.isUndefined(choose(game, 0, "nope"));
  assert.equal(choose(game, 0, game.words[2]).word, game.words[2]);
});

test("the word counts in any case, in its own language's", () => {
  assert.isTrue(isIt(drawing(), " IŞIK "));
  assert.isFalse(isIt(drawing(), "işik"));
  assert.isTrue(isIt({ word: "icecream", mode: "en" }, "Ice cream"));
});

test("a guess is one of the words there are to draw, or not", () => {
  assert.isTrue(isWord(start(), start().words[0].toLocaleUpperCase("tr")));
  assert.isFalse(isWord(start(), "qwxq"));
});

test("a drawer gone before picking is skipped, by one page alone", () => {
  const game = start();
  const left = [null, "b", "c", null];
  assert.isFalse(skips(game, game.players, 1));
  assert.isTrue(skips(game, left, 1));
  assert.isFalse(skips(game, left, 2));
  assert.isFalse(skips(game, left, undefined));
  assert.isFalse(skips(drawing(), left, 1));
  assert.equal(next(game, left).turn, 1);
});

test("the sooner it's found the more it's worth, and to its drawer too", () => {
  const guesses = [
    { seat: 1, text: "mum" },
    { seat: 0, text: "ışık" },
    { seat: 2, text: "ışık" },
    { seat: 2, text: "ışık" },
    { seat: 1, text: "Işık" },
  ];
  assert.deepEqual(foundBy(drawing(), guesses), [2, 1]);
  const over = close(drawing(), guesses);
  assert.deepEqual(over.score, [8, 8, 10, 0]);
  assert.equal(over.rows[0].word, "ışık");
  assert.isUndefined(close(over, guesses));
});

test("everyone draws as many times, then the most points win", () => {
  let game = start();
  const drew = [];
  while (game.turn !== null) {
    drew.push(game.turn);
    game = choose(game, game.turn, game.words[0]);
    game = next(close(game, [{ seat: 2, text: game.word }]));
  }
  assert.deepEqual(drew, Array(TIMES).fill([0, 1, 2]).flat());
  assert.deepEqual(game.winners, [2]);
});

test("a letter shows at each hint, never the first", () => {
  const word = { word: "kalem" };
  assert.deepEqual(seenAs(word, 0).join(""), "_____");
  assert.deepEqual(seenAs(word, HINTS[0]).join(""), "__l__");
  assert.deepEqual(seenAs(word, HINTS[1]).join(""), "__l_m");
});
