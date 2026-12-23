import { assert, test } from "vitest";
import { found, offered, wordsOf, withEmote } from "./emotes";

const emotes = new Map([
  ["EZ", "/ez"],
  ["peepoSad", "/sad"],
  ["peepoHappy", "/happy"],
]);

test("an emote is a whole word, as it's written", () => {
  assert.deepEqual(wordsOf("gg EZ ez EZ!", emotes), [
    { word: "gg" },
    { word: " " },
    { word: "EZ", src: "/ez" },
    { word: " " },
    { word: "ez" },
    { word: " " },
    { word: "EZ!" },
  ]);
  assert.deepEqual(wordsOf("constructor", emotes), [{ word: "constructor" }]);
});

test("the last word finds them, and the one picked takes its place", () => {
  assert.lengthOf(offered("gg", emotes), 3);
  assert.deepEqual(offered("gg PEEPOs", emotes), ["peepoSad"]);
  const near = new Map(["POGGERS", "widePog", "PoG", "Pog"].map((n) => [n]));
  assert.deepEqual(found("Pog", near), ["Pog", "PoG", "POGGERS", "widePog"]);
  assert.equal(withEmote("gg PEEPOs", "peepoSad"), "gg peepoSad ");
  assert.equal(withEmote("gg", "EZ"), "gg EZ ");
  assert.equal(withEmote("", "EZ"), "EZ ");
});
