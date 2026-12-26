import { assert, test } from "vitest";
import { COMMON } from "../commonWords";
import bot from "./bot";
import {
  LIVES,
  again,
  guess,
  isWord,
  letterOf,
  lettersOf,
  newGame,
  think,
  whyNot,
  wrong,
} from "./rules";

const game = (word, mode = "tr") =>
  think(newGame(null, ["a", "b"], mode), 0, word);

test("a word is letters of its language, three to twelve", () => {
  const state = newGame(null, ["a", "b"], "tr");
  assert.isUndefined(whyNot(state, "ağaç"));
  assert.isDefined(whyNot(state, "two words"));
  assert.isDefined(whyNot(state, "el"));
  assert.equal(think(state, 0, "KIZIL").word, "kızıl");
  assert.equal(think(state, 0, "İncir").word, "incir");
  assert.isUndefined(think(state, 1, "elma"));
});

test("letters found win for whoever guesses, six wrong for the other", () => {
  let state = game("elma");
  for (const l of "elm") state = guess(state, 1, l);
  assert.equal(state.turn, 1);
  assert.isUndefined(guess(state, 1, "e"));
  assert.deepEqual(guess(state, 1, "a").winner, { seat: 1 });
  let lost = game("elma");
  for (const l of "bcdfg") lost = guess(lost, 1, l);
  assert.isNull(lost.winner);
  assert.equal(wrong(lost).length, LIVES - 1);
  assert.deepEqual(guess(lost, 1, "z").winner, { seat: 0 });
});

test("the thinker changes each game; a key types its Turkish letter", () => {
  let won = game("elma");
  for (const l of "elma") won = guess(won, 1, l);
  const next = newGame(won, ["a", "b"], "tr");
  assert.equal(next.thinks, 1);
  assert.deepEqual(next.score, [0, 1]);
  assert.equal(letterOf("I", "tr"), "ı");
  assert.equal(letterOf("q", "tr"), null);
});

test("every common word can be one, and the bot finds what it thinks of", () => {
  for (const mode of ["tr", "en"]) {
    for (const w of COMMON[mode]) {
      assert.isUndefined(whyNot({ mode }, w), w);
      assert.isTrue([...w].every((l) => lettersOf(mode).includes(l)));
    }
    assert.equal(new Set(COMMON[mode]).size, COMMON[mode].length, mode);
    let state = game(COMMON[mode][4], mode);
    while (state.turn !== null) state = bot.play(state, 1);
    assert.isNotNull(state.winner);
  }
});

test("at a public table the word is one the word list has, or one everyone knows", () => {
  const has = (w) => ["kitap", "apple"].includes(w);
  assert.isTrue(isWord({ mode: "tr", word: "kitap" }, has));
  assert.isTrue(isWord({ mode: "en", word: "apple" }, has));
  // a bot's, whatever the list has
  for (const mode of ["tr", "en"])
    for (const word of COMMON[mode])
      if (!whyNot({ mode }, word))
        assert.isTrue(
          isWord({ mode, word }, () => false),
          word,
        );
  // letters that are no word, words of one's own, and what's no word at all
  for (const word of [
    "qwxq",
    "seniseviyorum",
    "ki tap",
    "",
    null,
    7,
    ["kitap"],
  ])
    assert.isFalse(isWord({ mode: "tr", word }, has), String(word));
  // letters of another language's, though the list had it
  assert.isFalse(isWord({ mode: "en", word: "çay" }, () => true));
});

test("a word that isn't one is its thinker's to think of again, the score as it was", () => {
  const junk = { ...game("elma"), word: "qwxq", tried: ["q"], score: [2, 1] };
  const back = again(junk);
  assert.include(back, { word: null, turn: 0, thinks: 0, winner: null });
  assert.deepEqual(back.tried, []);
  assert.deepEqual(back.score, [2, 1]);
  assert.equal(back.last.n, junk.last.n + 1);
  assert.equal(think(back, 0, "armut").word, "armut");
});
