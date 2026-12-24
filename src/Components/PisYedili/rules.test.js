import { assert, test } from "vitest";
import { SUITS } from "../Cards/cards";
import bot from "./bot";
import {
  closeSeat,
  dealNext,
  draw,
  faceOf,
  joinSeat,
  legal,
  names,
  newGame,
  play,
  whyNot,
} from "./rules";

// "7♠" → its card
const RANKS = { J: 11, Q: 12, K: 13, A: 14 };
const card = (name) => {
  const rank = RANKS[name.slice(0, -1)] ?? Number(name.slice(0, -1));
  return SUITS.indexOf(name.at(-1)) * 13 + rank - 2;
};
const cards = (names) => (names ? names.split(" ").map(card) : []);
const IDS = ["a", "b", "c"];
// a round on its way: `hands`, each a list by name, `top` the last card
// played, the deck what's left of the 52 (or `deck`, the next one last)
function at(hands, top, more = {}) {
  const held = hands.map(cards);
  const pile = cards(top);
  const used = [...held.flat(), ...pile];
  const deck = Array.from({ length: 52 }, (_, i) => i).filter(
    (c) => !used.includes(c),
  );
  const s = newGame(null, IDS.slice(0, hands.length), "4", { starter: 0 });
  const suit = pile.length ? Math.floor(pile.at(-1) / 13) : s.suit;
  return { ...s, hands: held, pile, deck, suit, ...more };
}
const held = (s) => s.hands.filter(Boolean).flat();
const count = (s) => s.hands.map((h) => h.length);

test("seven each, one deck, two from five players", () => {
  const four = newGame(null, ["a", "b", null, "c", "d"], "4", { starter: 3 });
  assert.deepEqual(
    four.hands.map((h) => h?.length ?? null),
    [7, 7, null, 7, 7],
  );
  assert.equal(four.deck.length, 52 - 28);
  assert.equal(four.turn, 3);
  const five = newGame(null, ["a", "b", "c", "d", "e", null]);
  assert.equal(five.deck.length, 104 - 35);
  assert.equal(new Set([...held(five), ...five.deck]).size, 104);
});

test("a club first, without its power; drawn for till there's one", () => {
  let s = at(["7♣ 2♥", "3♣ 4♥"], "");
  assert.equal(whyNot(s, card("2♥")), "The first card is a club");
  assert.isUndefined(draw(s, 0), "one in hand");
  s = play(s, 0, card("7♣"));
  assert.deepEqual([s.owed, s.turn], [0, 1]);
  s = at(["2♥", "3♣"], "", { deck: cards("K♣ 9♠ 8♦") });
  s = draw(draw(draw(s, 0), 0), 0);
  assert.deepEqual([s.turn, s.hands[0].length], [0, 4]);
  assert.isUndefined(draw(s, 0), "no passing the first card");
  assert.deepEqual(legal(s, 0), cards("K♣"));
});

test("by suit or number; a card drawn is played or passed", () => {
  let s = at(["5♠ 9♥ K♦", "2♣ 3♣", "4♣ 6♣"], "9♠");
  assert.deepEqual(legal(s, 0), cards("5♠ 9♥"));
  assert.isUndefined(play(s, 1, card("2♣")), "out of turn");
  assert.isUndefined(play(s, 0, card("K♦")));
  s = play(s, 0, card("9♥"));
  assert.equal(s.turn, 1);
  s = { ...s, deck: cards("K♠ 2♥") };
  s = draw(s, 1);
  assert.deepEqual([s.turn, s.drew], [1, true]);
  s = draw(s, 1);
  assert.deepEqual([s.turn, s.last.kind, s.hands[1].length], [2, "pass", 3]);
  s = draw(s, 2);
  assert.equal(s.turn, 0, "nothing to play: passed by itself");
});

test("7s add up, answered by a 7 alone", () => {
  let s = at(["7♠ 2♠", "7♥ J♠ 3♦", "K♠ 4♦"], "9♠");
  s = play(s, 0, card("7♠"));
  assert.deepEqual([s.owed, s.turn], [3, 1]);
  assert.deepEqual(legal(s, 1), cards("7♥"));
  s = play(s, 1, card("7♥"));
  s = draw(s, 2);
  assert.deepEqual([s.owed, s.turn, count(s)], [0, 0, [1, 2, 8]]);
  assert.equal(whyNot(s, card("2♠")), "Play the same suit or number");
});

test("8 skips, 10 turns the way round", () => {
  let s = at(["8♠ 2♠", "2♥ 3♥", "10♠ 5♥"], "9♠");
  s = play(s, 0, card("8♠"));
  assert.equal(s.turn, 2);
  s = play(s, 2, card("10♠"));
  assert.deepEqual([s.dir, s.turn], [-1, 1]);
  // for two, an 8 is another turn
  assert.equal(play(at(["8♠ 2♠", "2♥"], "9♠"), 0, card("8♠")).turn, 0);
});

test("a J on anything but a J, naming the suit", () => {
  let s = at(["J♥ 2♠", "J♠ 9♦ 9♣", "2♥"], "9♠");
  assert.isTrue(names(s, card("J♥")));
  s = play(s, 0, card("J♥"), 3);
  assert.deepEqual(legal(s, 1), cards("9♦"));
  assert.equal(whyNot(s, card("J♠")), "No jack on a jack");
});

test("an ace: the others draw one each, its player goes again", () => {
  let s = at(["A♠ 2♠", "2♥ 3♥", "5♥"], "9♠");
  s = play(s, 0, card("A♠"));
  assert.deepEqual([s.turn, count(s)], [0, [1, 3, 2]]);
  assert.deepEqual(s.last.drawn, [0, 1, 1]);
  // the last card: still to be followed
  s = at(["A♠", "2♥"], "9♠", { deck: cards("4♦ 8♥") });
  s = play(s, 0, card("A♠"));
  assert.deepEqual([s.phase, s.turn], ["play", 0]);
  s = draw(s, 0);
  assert.deepEqual([count(s), s.turn], [[1, 2], 1]);
});

test("out of cards: the others' count, a 7 or J last more; the least win", () => {
  let s = at(["2♠", "A♥ K♥ J♦", "7♥"], "9♠", {
    deck: cards("3♣ 4♣ 5♣ 6♣ 2♣"),
    rounds: 2,
  });
  s = play(s, 0, card("2♠"));
  // 11 + 10 + 25 and the 2 the ace draws; 7 and 6 + 5 + 4
  assert.deepEqual(s.rows, [{ points: [0, 48, 22], by: 0 }]);
  assert.deepEqual([s.phase, s.turn, s.winners], ["over", 1, null]);
  s = dealNext(s);
  assert.deepEqual([s.round, s.turn, s.phase], [2, 1, "play"]);
  const last = (top) =>
    play({ ...at([top, "K♥"], "9♠"), round: 4 }, 0, card(top));
  assert.deepEqual(last("7♠").score, [0, 30, 0].slice(0, 2));
  assert.deepEqual(last("J♠").score, [0, 20]);
  assert.deepEqual([last("J♠").winners, last("J♠").turn], [[0], null]);
});

test("the deck out, the cards played are shuffled into it", () => {
  let s = at(["2♥", "3♥"], "4♠ 5♠ 6♠", { deck: [] });
  s = draw(s, 0);
  assert.equal(s.hands[0].length, 2);
  assert.deepEqual([s.pile, s.deck.length], [cards("6♠"), 1]);
  // none anywhere: the turn passes
  s = draw(at(["2♥", "3♥"], "6♠", { deck: [] }), 0);
  assert.deepEqual([s.turn, count(s)], [1, [1, 1]]);
});

test("a seat closed and one more in it, every card still there once", () => {
  const all = (s) => [...held(s), ...s.deck, ...s.pile].length;
  let s = newGame(null, ["a", null, "b", "c"], "4", { starter: 2 });
  s = { ...s, score: [5, 0, 9, 1], dir: -1 };
  s = closeSeat(s, 2);
  assert.deepEqual([s.turn, s.hands[2]], [0, null]);
  s = joinSeat(s, 1, "d");
  assert.deepEqual([s.hands[1].length, s.score[1]], [7, 5]);
  assert.equal(all(s), 52);
});

test("bots play a game to its end", () => {
  for (const n of [2, 4, 6]) {
    let s = newGame(null, ["a", "b", "c", "d", "e", "f"].slice(0, n), "4");
    let moves = 0;
    while (s.turn !== null) {
      s = s.phase === "over" ? dealNext(s) : bot.play(s, s.turn);
      assert.isOk(s);
      const every = [...held(s), ...s.deck, ...s.pile];
      assert.equal(new Set(every).size, n > 4 ? 104 : 52);
      assert.isTrue(every.every((c) => faceOf(c) < 52));
      assert.isBelow(++moves, 20000);
    }
    assert.equal(s.rows.length, 4);
    assert.equal(s.score[s.winners[0]], Math.min(...s.score));
  }
});
