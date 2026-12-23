import { assert, test } from "vitest";
import { PLACES, hold, mark, newGame, roll, worth } from "./rules";
import bot from "./bot";

const at = (name) => PLACES.findIndex(([n]) => n === name);
const start = (ids = ["a", null, "b"]) => newGame(null, ids);
// dice made to order
const fixed = (dice) => {
  const left = [...dice];
  return () => left.shift();
};

test("what each place on the card gives", () => {
  const gives = (name, dice, points) =>
    assert.equal(worth(at(name), dice), points, `${name} ${dice}`);
  gives("Ones", [1, 1, 1, 3, 4], 3);
  gives("Sixes", [2, 3, 6, 6, 6], 18);
  gives("Full house", [2, 2, 5, 5, 5], 19);
  gives("Full house", [5, 5, 5, 5, 5], 0);
  gives("Four of a kind", [4, 5, 5, 5, 5], 20);
  gives("Four of a kind", [5, 5, 5, 5, 5], 20);
  gives("Four of a kind", [4, 4, 5, 5, 5], 0);
  gives("Little straight", [5, 1, 3, 2, 4], 30);
  gives("Little straight", [2, 3, 4, 5, 6], 0);
  gives("Big straight", [2, 3, 4, 5, 6], 30);
  gives("Choice", [1, 1, 3, 3, 5], 13);
  gives("Yacht", [4, 4, 4, 4, 4], 50);
  gives("Yacht", [4, 4, 4, 4, 1], 0);
});

test("three rolls, dice kept between, then a mark and the next player", () => {
  let s = start();
  assert.isUndefined(mark(s, 0, 0), "nothing rolled yet");
  assert.isUndefined(hold(s, 0, [true, true, true, true, true]));
  assert.isUndefined(roll(s, 2), "out of turn");
  s = roll(s, 0, fixed([6, 6, 1, 2, 3]));
  s = hold(s, 0, [true, true, false, false, false]);
  s = roll(s, 0, fixed([6, 4, 5]));
  assert.deepEqual(s.dice, [6, 6, 6, 4, 5]);
  s = roll(s, 0, fixed([6, 1, 2]));
  assert.isUndefined(roll(s, 0), "a fourth");
  s = mark(s, 0, at("Sixes"));
  assert.deepEqual([s.score[0], s.turn, s.rolls], [18, 2, 0]);
  s = roll({ ...s, turn: 0 }, 0);
  assert.isUndefined(mark(s, 0, at("Sixes")), "used");
});

test("bots fill every card, and do well at it; the most points win", () => {
  let total = 0;
  for (let k = 0; k < 4; k++) {
    let s = start();
    for (let n = 0; s.turn !== null; n++) {
      assert.isBelow(n, 200);
      s = bot.play(s, s.turn);
    }
    assert.isTrue(s.cards[0].every((v) => v !== null));
    assert.equal(s.score[s.winners[0]], Math.max(...s.score));
    assert.notInclude(s.winners, 1, "nobody's seat");
    total += s.score[0] + s.score[2];
  }
  assert.isAbove(total / 8, 120);
});
