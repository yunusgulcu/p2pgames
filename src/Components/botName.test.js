import { assert, test } from "vitest";
import {
  ANIMALS,
  BOT_NAMES,
  MOODS,
  botName,
  initial,
  nameFor,
} from "./botName";

test("every bot name its own first letter", () => {
  const letters = BOT_NAMES.map(initial);
  assert.equal(new Set(letters).size, letters.length);
});

test("a face's letter: the first letter, a bot's 🤖 passed over", () => {
  assert.equal(initial("ayşe"), "A");
  assert.equal(initial("🤖 Muhtar"), "M");
  assert.equal(initial(""), "");
});

test("a bot's name starts with a letter no one in the room has", () => {
  const room = ["Ayşe", "Burak", "🤖 Cimri", undefined];
  for (let i = 0; i < 50; i++) {
    const name = botName(room);
    assert.match(name, /^🤖 /);
    assert.notInclude(["A", "B", "C"], initial(name));
  }
  // the first of those free, then the last
  assert.equal(
    botName(room, () => 0),
    "🤖 Çaycı",
  );
  assert.equal(
    botName(room, () => 0.999),
    "🤖 Zübük",
  );
});

test("the name picked for an id is the same each time, and one of ours", () => {
  for (const id of ["u1", "V1StGXR8_Z5jdHi6B-myT", "", undefined]) {
    const [mood, animal, ...more] = nameFor(id).split(" ");
    assert.include(MOODS, mood);
    assert.include(ANIMALS, animal);
    assert.lengthOf(more, 0);
    assert.equal(nameFor(id), nameFor(id));
  }
  assert.notEqual(nameFor("u1"), nameFor("u2"));
});

test("every letter taken: a name no bot here has", () => {
  const room = [...BOT_NAMES.map((n) => `🤖 ${n}`).slice(1), "Ayşe"];
  assert.equal(
    botName(room, () => 0),
    "🤖 Abi",
  );
});
