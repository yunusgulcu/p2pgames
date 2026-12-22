import { assert, test } from "vitest";
import { saidNow } from "./Talk";

const say = (by, text, to = null, at = 1) => ({ say: { by, to, text, at } });
const texts = (states, me) => saidNow(states, me).map((s) => s.text);

test("what's said to a partner alone shows to the two of them", () => {
  const states = [say(1, "all"), say(2, "alone", 4), {}, { say: null }];
  assert.deepEqual(texts(states, 4), ["all", "alone"]);
  assert.deepEqual(texts(states, 2), ["all", "alone"]);
  assert.deepEqual(texts(states, 1), ["all"]);
  assert.deepEqual(texts(states, null), ["all"]); // watching
});

test("a seat's newest shows, and nothing but words, cut to fit", () => {
  assert.deepEqual(texts([say(1, "b", null, 2), say(1, "a")], 1), ["b"]);
  const odd = [say(1, { type: "script" }), say(2, 7), say(3, "x".repeat(500))];
  assert.deepEqual(
    texts(odd, 1).map((s) => s.length),
    [80],
  );
});
