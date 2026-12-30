import { assert, test } from "vitest";
import { nameFor } from "./botName";
import { heardOf, picked, plain, shownWith } from "./Talk";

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

test("in a public room what's heard is under the name picked for its sayer", () => {
  const said = heard({
    user: "u1",
    text: "👍",
    to: { name: "words", tint: 2 },
  });
  assert.deepEqual(picked(said, "Calm Owl"), {
    by: 1,
    user: "u1",
    text: "👍",
    from: { name: nameFor("u1"), tint: 0 },
    to: { name: "Calm Owl", tint: 2 },
  });
  // from no one: not heard
  assert.isNull(picked(heard({ text: "👍" }), "Calm Owl"));
});

test("one page saying it's many fills no screen: the latest twelve are shown", () => {
  let now = {};
  for (let i = 0; i < 40; i++) now = shownWith(now, { by: `u${i}`, at: i });
  assert.lengthOf(Object.keys(now), 12);
  assert.property(now, "u39");
  assert.notProperty(now, "u27");
  // the same one again takes no other's place
  now = shownWith(now, { by: "u28", at: 40 });
  assert.lengthOf(Object.keys(now), 12);
  assert.property(now, "u29");
});
