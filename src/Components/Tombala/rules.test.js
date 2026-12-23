import { assert, test } from "vitest";
import {
  ALL,
  botPicks,
  call,
  draw,
  newGame,
  newSpread,
  newStrip,
  owners,
  seeded,
  shownOf,
  whyNotCall,
  whyNotDraw,
} from "./rules";

const IDS = ["a", null, "b", "c"];
// numbers drawn in this order, by seat 0
const drawn = (state, numbers) => ({
  ...state,
  drawn: [...state.drawn, ...numbers],
});
const rowOf = (state, seat, r) =>
  state.cards[seat].rows[r].filter((n) => n !== null);
const numbersOf = (card) => card.flat().filter(Boolean);

test("a strip: six cards, every number on one; a card three rows of five, every column, each its own ten, rising", () => {
  for (let k = 0; k < 100; k++) {
    const strip = newStrip();
    assert.lengthOf(strip, 6);
    assert.sameMembers(
      strip.flatMap(numbersOf),
      Array.from({ length: ALL }, (_, i) => i + 1),
    );
    for (const card of strip) {
      assert.deepEqual(
        card.map((row) => row.filter((n) => n !== null).length),
        [5, 5, 5],
      );
      for (let c = 0; c < 9; c++) {
        const col = card.map((row) => row[c]).filter((n) => n !== null);
        assert.isNotEmpty(col);
        const lo = c === 0 ? 1 : c * 10;
        const hi = c === 8 ? 90 : c * 10 + 9;
        for (const n of col) assert.isTrue(n >= lo && n <= hi, `${n} in ${c}`);
        assert.deepEqual(
          col,
          [...col].sort((a, b) => a - b),
        );
      }
    }
  }
});

test("the box: twenty-four cards, four strips, two of each colour, numbered; the same for a room", () => {
  const box = newSpread(seeded("room"));
  assert.lengthOf(box, 24);
  const times = new Map();
  for (const n of box.flatMap((c) => numbersOf(c.rows)))
    times.set(n, (times.get(n) ?? 0) + 1);
  assert.equal(times.size, ALL);
  assert.isTrue([...times.values()].every((t) => t === 4));
  for (let color = 0; color < 12; color++)
    assert.lengthOf(
      box.filter((c) => c.color === color),
      2,
    );
  assert.deepEqual(
    box.map((c) => c.no),
    Array.from({ length: 24 }, (_, i) => i + 1),
  );
  assert.deepEqual(newSpread(seeded("room")), box);
  assert.notDeepEqual(newSpread(seeded("other")), box);
  // a strip more as the players need it: the same box, and six cards more
  const more = newSpread(seeded("room"), 5);
  assert.deepEqual(more.slice(0, 24), box);
  assert.lengthOf(
    new Set(more.slice(24).flatMap((c) => numbersOf(c.rows))),
    ALL,
  );
  // out of the box a strip at a time: its first six, six colours, every number once
  const first = box.slice(0, 6);
  assert.equal(new Set(first.map((c) => c.color)).size, 6);
  assert.lengthOf(new Set(first.flatMap((c) => numbersOf(c.rows))), ALL);
});

test("the spread: ten cards out, then one more for each taken past six", () => {
  const taken = (n) => new Map(Array.from({ length: n }, (_, k) => [k, k]));
  assert.deepEqual(
    [0, 1, 6, 7, 8, 12, 40].map((n) => shownOf(taken(n))),
    [10, 10, 10, 11, 12, 16, 44],
  );
});

test("each seat its pick, a card picked twice the first picker's; the rest dealt from a strip in play", () => {
  const box = newSpread(seeded("room"));
  const ids = ["a", null, "b", "c", "d"];
  const s = newGame(null, ids, null, Math.random, box, [
    { k: 5, at: 20 },
    { k: 7, at: 1 },
    { k: 5, at: 10 },
  ]);
  assert.equal(s.cards[2], box[5]);
  assert.isNull(s.cards[1], "an empty seat's pick is no one's");
  assert.notEqual(s.cards[0], box[5]);
  assert.lengthOf(new Set(s.cards.filter(Boolean)), 4);
  // none picked, up to six: one strip, no number on two cards
  const dealt = newGame(null, ids, null, Math.random, box).cards;
  const all = dealt.filter(Boolean).flatMap((c) => numbersOf(c.rows));
  assert.equal(new Set(all).size, all.length);
});

test("a card for each seat taken; the bag goes round; a seat's score stays with its player", () => {
  const s = newGame(null, IDS);
  assert.isNull(s.cards[1]);
  assert.lengthOf(s.cards.filter(Boolean), 3);
  assert.equal(s.turn, 0);
  const next = newGame({ ...s, score: [3, 0, 2, 1] }, ["a", null, "d", "c"]);
  assert.equal(next.start, 2);
  assert.deepEqual(next.score, [3, 0, 0, 1]);
  assert.equal(newGame(next, IDS).start, 3);
  assert.equal(newGame({ ...next, start: 3 }, IDS).start, 0);
});

test("every number comes out once; the drawer holds the bag; an empty bag says so", () => {
  let s = newGame(null, IDS);
  for (let k = 0; k < ALL; k++) s = draw(s, k % 2 ? 2 : 3);
  assert.sameMembers(
    s.drawn,
    Array.from({ length: ALL }, (_, i) => i + 1),
  );
  assert.equal(s.turn, 2);
  assert.isUndefined(draw(s, 0));
  assert.equal(whyNotDraw(s), "The cage is empty");
});

test("a row covered and drawn calls the first çinko; covered but not drawn is said", () => {
  const s0 = newGame(null, IDS);
  const row = rowOf(s0, 0, 1);
  const s = drawn(s0, row.slice(0, 4));
  assert.isUndefined(call(s, 0, row));
  assert.equal(whyNotCall(s, 0, row), `${row[4]} hasn't been drawn`);
  assert.equal(whyNotCall(s, 0, row.slice(0, 4)), "Not a full row yet");
  const ready = drawn(s, [row[4]]);
  // drawn but not covered: nothing
  assert.isUndefined(call(ready, 0, row.slice(0, 4)));
  const won = call(ready, 0, row);
  assert.deepEqual(won.prizes, [{ seats: [0], at: 5 }]);
  assert.equal(won.score[0], 1);
  assert.equal(won.last.kind, "call");
  assert.equal(won.turn, 0, "the game goes on");
  // called again: nothing more
  assert.isUndefined(call(won, 0, row));
  assert.equal(whyNotCall(won, 0, row), "Not two full rows yet");
});

test("a çinko made on the same draw is shared; a draw later, it isn't", () => {
  // two cards with a row each, completed by the same last number
  const s0 = newGame(null, IDS);
  const a = rowOf(s0, 0, 0);
  const b = rowOf(s0, 2, 0);
  const s = drawn(s0, [...new Set([...a, ...b])]);
  const one = call(s, 0, a);
  const both = call(one, 2, b);
  assert.deepEqual(both.prizes[0].seats, [0, 2]);
  assert.deepEqual(both.score, [1, 0, 1, 0]);
  assert.isUndefined(call(draw(one, 0), 2, b));
});

test("a whole card at once takes all three; tombala ends it and is shared", () => {
  const s0 = newGame(null, IDS);
  const card = numbersOf(s0.cards[0].rows);
  const other = numbersOf(s0.cards[3].rows);
  const s = drawn(s0, [...new Set([...card, ...other])]);
  const won = call(s, 0, card);
  assert.lengthOf(won.prizes, 3);
  assert.equal(won.score[0], 3);
  assert.isNull(won.turn);
  assert.deepEqual(won.winners, [0]);
  assert.equal(won.winner.seat, 0);
  assert.isUndefined(draw(won, 2));
  // made on the same draw: all three shared
  const shared = call(won, 3, other);
  assert.deepEqual(shared.winners, [0, 3]);
  assert.equal(shared.score[3], 3);
  // nothing made, after the end: nothing
  assert.isUndefined(call(won, 2, []));
  assert.equal(whyNotCall(won, 2, []), "Not a full card yet");
});

test("bots take the first cards nobody picked, never a player's", () => {
  const picks = [{ k: 1, at: 5 }, null, null, { k: 0, at: 9 }, null];
  const all = botPicks(picks, [false, true, true, false, false]);
  assert.deepEqual(
    [...owners(all)].sort(([a], [b]) => a - b),
    [
      [0, 3],
      [1, 0],
      [2, 1],
      [3, 2],
    ],
  );
});
