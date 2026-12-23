import { assert, test } from "vitest";
import * as rules from "./rules";
import bot from "./bot";

const IDS = ["a", "b"];

test("every line has its one or two boxes, every box its four lines", () => {
  const counts = Array.from({ length: rules.LINES }, (_, i) =>
    rules.boxesBy(i),
  );
  assert.equal(counts.flat().length, 4 * rules.N ** 2);
  assert.isTrue(counts.every((b) => b.length === 1 || b.length === 2));
});

test("the fourth line closes a box, drawn again, and is taken back whole", () => {
  let s = rules.newGame(null, IDS);
  const [top, foot, left, right] = rules.sidesOf(0);
  for (const at of [top, foot, left]) s = rules.draw(s, s.turn, at);
  assert.equal(s.turn, 1);
  assert.isUndefined(rules.draw(s, 1, left));
  const shut = rules.draw(s, 1, right);
  assert.equal(shut.boxes[0], 1);
  assert.equal(shut.turn, 1);
  const back = rules.undo(shut, 1);
  assert.isNull(back.boxes[0]);
  assert.isNull(back.lines[right]);
  assert.equal(back.turn, 1);
});

test("bots draw every line: every box someone's, the most win a point", () => {
  let s = rules.newGame(null, IDS);
  let called;
  for (let i = 0; s.turn !== null; i++) {
    assert.isBelow(i, rules.LINES);
    s = bot.play(s, s.turn);
    const lost = rules.beaten(s);
    if (lost !== null) called ??= [lost, rules.concede(s, lost)];
  }
  const won = rules.boxesWon(s, 0) > rules.boxesWon(s, 1) ? 0 : 1;
  assert.equal(rules.boxesWon(s, 0) + rules.boxesWon(s, 1), rules.N ** 2);
  assert.deepEqual(s.winner, { seat: won });
  assert.equal(s.score[won], 1);
  if (called) assert.deepEqual(called[1].winner, { seat: won });
});
