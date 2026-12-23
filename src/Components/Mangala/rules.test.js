import { assert, test } from "vitest";
import { sum } from "lodash-es";
import * as rules from "./rules";
import { shown } from "./show";
import bot from "./bot";

const IDS = ["a", "b"];
// a game with so many stones in each pit: seat 0's six, its store, seat 1's
function from(counts, turn = 0) {
  let id = 0;
  const pits = counts.map((n) => Array.from({ length: n }, () => id++));
  return { ...rules.newGame(null, IDS), pits, turn };
}
const E = [0, 0, 0, 0, 0, 0, 0];

test("sown one by one, the first back in its pit; the last in the store plays again", () => {
  const s = rules.newGame(null, IDS);
  const a = rules.sow(s, 0, 3);
  assert.deepEqual(rules.countsOf(a).slice(0, 8), [4, 4, 4, 1, 5, 5, 1, 4]);
  assert.equal(a.turn, 0);
  assert.isTrue(a.last.again);
  // one alone goes to the next pit, and the turn to the other
  const b = rules.sow(a, 0, 3);
  assert.deepEqual(rules.countsOf(b).slice(0, 7), [4, 4, 4, 0, 6, 5, 1]);
  assert.equal(b.turn, 1);
  assert.isUndefined(rules.sow(b, 1, 0));
  assert.deepEqual(rules.undo(b, 0).pits, a.pits);
});

test("the last making the other's pit even takes it; odd, it doesn't", () => {
  // from pit 5: 5, the store, 7: three there become four
  const even = rules.sow(
    from([1, 0, 0, 0, 0, 3, 0, 3, 5, 0, 0, 0, 0, 0]),
    0,
    5,
  );
  assert.deepEqual(rules.countsOf(even), [
    1,
    0,
    0,
    0,
    0,
    1,
    5,
    0,
    5,
    ...E.slice(2),
  ]);
  const odd = rules.sow(from([1, 0, 0, 0, 0, 3, 0, 2, 5, 0, 0, 0, 0, 0]), 0, 5);
  assert.equal(rules.countsOf(odd)[7], 3);
});

test("the last in an empty pit of one's own takes it with the one across, if it has any", () => {
  const took = rules.sow(
    from([2, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 6, 0, 0]),
    0,
    0,
  );
  assert.deepEqual(rules.countsOf(took), [
    1,
    0,
    0,
    1,
    0,
    0,
    7,
    1,
    ...E.slice(1),
  ]);
  const none = rules.sow(
    from([2, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]),
    0,
    0,
  );
  assert.deepEqual(rules.countsOf(none).slice(0, 7), [1, 1, 0, 1, 0, 0, 0]);
});

test("round the board, the other's store passed by", () => {
  const s = rules.sow(from([0, 0, 0, 0, 0, 10, 0, 0, 0, 0, 0, 0, 0, 0]), 0, 5);
  // 5, the store, the other's six, then 0 and 1: alone there, none across
  assert.equal(rules.countsOf(s)[13], 0);
  assert.equal(s.last.to.join(), "5,6,7,8,9,10,11,12,0,1");
});

test("a side run out sweeps up the other's, and the most stones win", () => {
  const s = rules.sow(from([0, 0, 0, 0, 0, 1, 20, 9, 0, 0, 0, 0, 1, 17]), 0, 5);
  assert.deepEqual(rules.countsOf(s), [...E.slice(1), 31, ...E.slice(1), 17]);
  assert.deepEqual(s.winner, { seat: 0 });
  assert.deepEqual(s.score, [1, 0]);
  assert.isFalse(s.last.again);
  const even = rules.sow(
    from([0, 0, 0, 0, 0, 1, 20, 3, 0, 0, 0, 0, 0, 24]),
    0,
    5,
  );
  assert.isTrue(even.draw);
  assert.isNull(even.winner);
});

test("called by the one who can't win any more", () => {
  const s = from([1, 0, 0, 0, 0, 1, 25, 1, 0, 0, 0, 0, 0, 20]);
  assert.equal(rules.beaten(s), 1);
  assert.isUndefined(rules.concede(s, 0));
  assert.deepEqual(rules.concede(s, 1).winner, { seat: 0 });
  assert.isNull(rules.beaten(rules.newGame(null, IDS)));
});

test("bots play whole games: every stone there at every step, as it's shown too", () => {
  for (let g = 0; g < 5; g++) {
    let s = rules.newGame(null, IDS);
    for (let i = 0; s.turn !== null; i++) {
      assert.isBelow(i, 300);
      const was = s;
      s = bot.play(s, s.turn, 3);
      assert.deepEqual(s.pits.flat().sort(), was.pits.flat().sort());
      assert.deepEqual(
        rules.countsOf(s),
        rules.outcome(rules.countsOf(was), was.turn, s.last.from).counts,
      );
      // as it starts, all but the hand's where they were
      const first = shown(s, 0);
      assert.deepEqual(first.pits, was.pits.with(s.last.from, []));
      for (let ms = 0; ms < s.last.ms; ms += 50) {
        const { pits, hand } = shown(s, ms);
        assert.equal(
          sum(pits.map((p) => p.length)) + (hand?.stones.length ?? 0),
          48,
        );
      }
      assert.equal(shown(s, s.last.ms).pits, s.pits);
    }
    assert.equal(s.pits[6].length + s.pits[13].length, 48);
  }
});
