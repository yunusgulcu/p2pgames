import { assert, test } from "vitest";
import { ROUNDS, judge, marked, newGame, next, sumOf } from "./rules";

const game = { ...newGame(null, ["a", "b", "c"], "tr"), letter: "i" };
const sheet = (words, struck = []) => ({ words, struck, done: true });

test("a word is 10, one written twice 5, the only one 20", () => {
  const cells = marked(game, [
    sheet(["İpek", "İzmir", "inek"]),
    sheet(["ilker", " izmir ", ""]),
    sheet(["", "Ankara", ""]),
  ]);
  assert.deepEqual(
    cells.map((c) => c.slice(0, 3).map((x) => x.points)),
    [
      [10, 5, 20],
      [10, 5, 0],
      [0, 0, 0],
    ],
  );
  assert.equal(sumOf(cells[0]), 35);
});

test("a dotless ı isn't an i", () => {
  const [[a, b]] = marked(game, [sheet(["Işık", "Isparta"])]);
  assert.isTrue(a.out && b.out);
});

test("more than half of the others strike a word out", () => {
  const words = ["ibo", "", ""];
  const one = marked(game, [sheet(words), sheet([], ["0/0"]), sheet([])]);
  assert.isFalse(one[0][0].out);
  const two = marked(game, [
    sheet(words, ["0/0"]),
    sheet([], ["0/0"]),
    sheet([], ["0/0"]),
  ]);
  assert.isTrue(two[0][0].out);
  assert.equal(two[0][0].struck, 2);
  // the other of two decides
  assert.isTrue(marked(game, [sheet(words), sheet([], ["0/0"])])[0][0].out);
});

test("so many letters, none twice, and the most points win", () => {
  let state = newGame(null, ["a", "b"], "en");
  const seen = [];
  for (let i = 0; i < ROUNDS; i++) {
    seen.push(state.letter);
    const l = state.letter;
    state = next(judge(state), [sheet([l + "a"]), sheet([l + "b", l + "c"])]);
  }
  assert.equal(new Set(seen).size, ROUNDS);
  assert.isNull(state.turn);
  assert.deepEqual(state.winners, [1]);
  assert.deepEqual(state.score.slice(0, 2), [50, 150]);
  assert.deepEqual(newGame(state, ["a", "b"], "en").score, [0, 0]);
});

test("the leader gone before the end: the best of those still here wins", () => {
  const game = {
    ...newGame(null, ["a", "b", "c"]),
    round: ROUNDS,
    score: [90, 20, 40],
  };
  const end = next(game, [null, null, null], [null, "b", "c"]);
  assert.deepEqual(end.winners, [2]);
});
