import { assert, test } from "vitest";
import { heardOf, plain } from "./Talk";

const heard = (said) => heardOf({ by: 1, from: { name: "Ayşe" }, ...said });

test("only words, cut to fit, or a clip that is one, come of another page's", () => {
  assert.lengthOf(heard({ text: "x".repeat(500) }).text, 80);
  const clip = { type: "audio/mp4", secs: 3, data: "AAAA" };
  assert.deepEqual(heard({ clip: { ...clip, more: 1 } }).clip, clip);
  // a colour no seat has
  const { from } = heard({ text: "a", from: { name: "Can", tint: "red" } });
  assert.deepEqual(from, { name: "Can", tint: 0 });
  const odd = [
    null,
    { text: { type: "script" } },
    { text: 7 },
    { text: "a", by: "" },
    { text: "a", by: { seat: 1 } },
    { clip: { ...clip, type: "text/html" } },
    { clip: { ...clip, data: "<b>" } },
    { clip: { ...clip, secs: 900 } },
  ];
  // one without a seat, by who they are
  assert.equal(heard({ text: "a", by: "u1" }).by, "u1");
  for (const said of odd) assert.isNull(said && heard(said));
  assert.isNull(heardOf(null));
});

test("in a public room only a reaction or an emote is heard, not words", () => {
  assert.isTrue(plain({ text: "👍" }));
  assert.isTrue(plain({ text: "EZ" }));
  for (const said of [{ text: "EZ gel" }, { text: "👍👍" }, { clip: {} }])
    assert.isFalse(plain(said));
});
