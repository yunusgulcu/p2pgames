import { assert, test } from "vitest";
import { AGAIN, FIRST, REST, minute } from "./hintTime";

// `minutes` of play from `kept`: when each hint showed
function play(minutes, tips, kept = {}, room = true, random = Math.random) {
  let state = { done: [], played: {}, rest: 0, ...kept };
  const shown = [];
  for (let m = 1; m <= minutes; m++) {
    const { tip, ...next } = minute(state, tips, room, random);
    state = { ...state, ...next };
    if (tip) shown.push([m, tip]);
  }
  return { state, shown };
}
const always = () => 0;

test("none till there's been time to play, and never for a move made", () => {
  assert.isEmpty(play(FIRST - 1, ["a", "b"], {}, true, always).shown);
  const { shown } = play(300, ["a", "b"], { done: ["a"] });
  assert.isNotEmpty(shown);
  assert.isTrue(shown.every(([m, tip]) => m >= FIRST && tip === "b"));
});

test("one at a time, apart, the same one not again for long", () => {
  const { shown } = play(2000, ["a", "b", "c"]);
  const last = {};
  shown.forEach(([m, tip], i) => {
    if (i) assert.isAtLeast(m - shown[i - 1][0], REST);
    if (last[tip]) assert.isAtLeast(m - last[tip], AGAIN);
    last[tip] = m;
  });
  assert.hasAllKeys(last, ["a", "b", "c"]);
});

test("with no room on the screen the minutes count, and it shows later", () => {
  const { state, shown } = play(30, ["a"], {}, false, always);
  assert.isEmpty(shown);
  assert.deepEqual(play(1, ["a"], state, true, always).shown, [[1, "a"]]);
});
