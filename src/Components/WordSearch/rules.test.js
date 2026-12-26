import { assert, test } from "vitest";
import {
  SIDE,
  WORDS,
  boardOf,
  hidden,
  line,
  newGame,
  rude,
  wordAt,
} from "./rules";

const ends = (game, word) => {
  for (let from = 0; from < SIDE * SIDE; from++)
    for (let to = 0; to < SIDE * SIDE; to++)
      if (wordAt(game, { from, to }) === word) return { from, to };
  return null;
};

test("a line goes along, down and across, and no other way", () => {
  assert.deepEqual(line(0, 2), [0, 1, 2]);
  assert.deepEqual(line(2 * SIDE, 0), [2 * SIDE, SIDE, 0]);
  assert.deepEqual(line(0, 2 * SIDE + 2), [0, SIDE + 1, 2 * SIDE + 2]);
  assert.deepEqual(line(0, 2 * SIDE + 1), []);
  assert.deepEqual(line(5, 5), []);
});

test("every word is in the grid, and whoever marks it first has found it", () => {
  for (const mode of ["tr", "en"]) {
    const game = newGame(null, ["a", "b"], mode);
    assert.equal(game.words.length, WORDS);
    assert.isTrue(game.grid.every((l) => [...l].length === 1));
    const marks = game.words.map((w) => ends(game, w));
    assert.isTrue(marks.every(Boolean), mode);
    const back = { from: marks[0].to, to: marks[0].from };
    const { found, did, done } = boardOf(game, [
      { ...marks[0], seat: 1 },
      { ...back, seat: 0 },
      { from: 0, to: 0, seat: 0 },
    ]);
    assert.equal(found.get(game.words[0]).seat, 1);
    assert.deepEqual([did, done], [[0, 1], false]);
    assert.isTrue(
      boardOf(
        game,
        marks.map((m) => ({ ...m, seat: 0 })),
      ).done,
    );
  }
});

test("the letters between spell nothing rude, any way", () => {
  const grid = Array(SIDE * SIDE).fill("x");
  assert.isFalse(rude(grid));
  const at = line(3 * SIDE + 7, 6 * SIDE + 4);
  const hidden = grid.map((l, i) =>
    at.includes(i) ? "kcuf"[at.indexOf(i)] : l,
  );
  assert.isTrue(rude(hidden));
  assert.isFalse(rude(hidden, ["fuck"]));
  for (let i = 0; i < 150; i++) {
    const { grid: full, words } = newGame(null, ["a"], "en");
    assert.isFalse(rude(full, words));
  }
});

test("a public page reads the words of ours in the grid, and no letters another page laid between them", () => {
  for (const mode of ["tr", "en"]) {
    const game = { ...newGame(null, ["a"], mode), id: "k3j2" };
    const read = hidden(game);
    assert.deepEqual(read.words, game.words);
    assert.deepEqual(hidden(game), read);
    for (const w of game.words) {
      const { from, to } = ends(game, w);
      assert.equal(wordAt(read, { from, to }), w);
    }
    const wrote = {
      ...game,
      grid: game.grid.map((l, i) => (i < 5 ? "merha"[i] : l)),
      words: [...game.words.slice(0, 9), "merhabalar"],
    };
    const now = hidden(wrote);
    assert.notInclude(now.words, "merhabalar");
    assert.notEqual(now.grid.slice(0, 5).join(""), "merha");
  }
  const none = hidden({ mode: "en", id: "x", grid: null, words: null });
  assert.deepEqual(none.words, []);
  assert.lengthOf(none.grid, SIDE * SIDE);
});
