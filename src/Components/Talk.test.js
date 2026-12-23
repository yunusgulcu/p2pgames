import { assert, test } from "vitest";
import { heardOf } from "./Talk";

const heard = (said, me = 1) => heardOf({ by: 1, name: "Ayşe", ...said }, me);

test("what's said to a partner alone is heard by the two of them", () => {
  const alone = { by: 2, to: 4, text: "alone" };
  for (const me of [2, 4]) assert.equal(heard(alone, me).text, "alone");
  for (const me of [1, 3, null]) assert.isNull(heard(alone, me));
  assert.equal(heard({ text: "all" }, null).text, "all"); // watching
});

test("only words, cut to fit, or a clip that is one, come of another page's", () => {
  assert.lengthOf(heard({ text: "x".repeat(500) }).text, 80);
  const clip = { type: "audio/mp4", secs: 3, data: "AAAA" };
  assert.deepEqual(heard({ clip: { ...clip, more: 1 } }).clip, clip);
  const odd = [
    null,
    { text: { type: "script" } },
    { text: 7 },
    { text: "a", by: "1" },
    { clip: { ...clip, type: "text/html" } },
    { clip: { ...clip, data: "<b>" } },
    { clip: { ...clip, secs: 900 } },
  ];
  for (const said of odd) assert.isNull(said && heard(said));
  assert.isNull(heardOf(null, 1));
});
