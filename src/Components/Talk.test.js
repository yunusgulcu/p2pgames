import { assert, test } from "vitest";
import { heardOf } from "./Talk";

const heard = (said) => heardOf({ by: 1, name: "Ayşe", ...said });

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
  assert.isNull(heardOf(null));
});
