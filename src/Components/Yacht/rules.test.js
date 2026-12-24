import { assert, test } from "vitest";
import {
  PLACES,
  closeSeat,
  hold,
  joinSeat,
  mark,
  missed,
  newGame,
  roll,
  worth,
} from "./rules";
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
  gives("Little straight", [4, 1, 3, 2, 2], 15);
  gives("Little straight", [3, 4, 5, 6, 1], 15);
  gives("Little straight", [2, 3, 4, 5, 6], 15);
  gives("Little straight", [1, 2, 3, 5, 6], 0);
  gives("Big straight", [5, 1, 3, 2, 4], 30);
  gives("Big straight", [2, 3, 4, 5, 6], 30);
  gives("Big straight", [1, 3, 4, 5, 6], 0);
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

test("Ones to Sixes: 63 between them give 35 more, 62 nothing", () => {
  const card = [3, 6, 9, 12, 15, null, null, null, null, null, 20, null];
  const sixes = (ones) => {
    const cards = [card.with(0, ones), null, card];
    return mark(
      { ...start(), cards, dice: [6, 6, 6, 1, 1], rolls: 1 },
      0,
      at("Sixes"),
    ).score[0];
  };
  assert.equal(sixes(3), 63 + 20 + 35);
  assert.equal(sixes(2), 62 + 20);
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

test("a seat closed: the next plays on, or the game's over if it was the last to", () => {
  const s = roll(start(["a", "b", "c"]), 0);
  const left = closeSeat(s, 0);
  assert.deepEqual([left.turn, left.rolls, left.cards[0]], [1, 0, null]);
  // not theirs: the turn goes on as it was
  assert.deepEqual([closeSeat(s, 1).turn, closeSeat(s, 1).rolls], [0, 1]);
  const full = Array(PLACES.length).fill(1);
  const end = closeSeat(
    {
      ...s,
      turn: 2,
      cards: [full, full, full.with(0, null)],
      score: [12, 9, 99],
    },
    2,
  );
  assert.deepEqual([end.turn, end.winners], [null, [0]]);
});

test("one who joins has the card of whoever's last, unless it's full", () => {
  let s = start(["a", null, "b"]);
  s = mark(
    roll(s, 0, () => 6),
    0,
    at("Sixes"),
  );
  s = mark(
    roll(s, 2, () => 1),
    2,
    at("Ones"),
  );
  const next = joinSeat(s, 1, "c");
  assert.deepEqual([next.cards[1], next.score[1]], [s.cards[2], 5]);
  const full = Array(PLACES.length).fill(0);
  assert.isUndefined(
    joinSeat({ ...s, score: [30, 0, 0], cards: s.cards.with(2, full) }, 1, "c"),
  );
});

test("the bonus is missed once Ones to Sixes are filled with under 63", () => {
  const card = [3, 6, 9, 12, 15, 18, ...Array(6).fill(null)];
  assert.isFalse(missed(card), "63");
  assert.isFalse(missed(card.with(5, null)), "one to go");
  assert.isTrue(missed(card.with(0, 2)));
});
