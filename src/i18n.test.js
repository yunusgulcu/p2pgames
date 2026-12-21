import { readFileSync } from "node:fs";
import { assert, test } from "vitest";
import { t } from "./i18n";
import { RULES } from "./Components/HowToPlay";
import { ANIMALS, MOODS } from "./Components/botName";

test("every message the rules return has a Turkish version", () => {
  const rules = [
    "Okey/game.js",
    "Okey/okey.js",
    "Okey/rulesets.js",
    "Backgammon/rules.js",
    "TicTacToe/rules.js",
    "Go/rules.js",
    "Gomoku/rules.js",
    "FourInARow/rules.js",
    "Checkers/rules.js",
    "Batak/rules.js",
    "Tombala/rules.js",
  ]
    .map((f) => readFileSync(`src/Components/${f}`, "utf8"))
    .join("\n");
  const messages = [...rules.matchAll(/(?:return|why:) "([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.isNotEmpty(messages);
  for (const m of messages) assert.notEqual(t(m, true), m, m);
});

test("every game setting, and what it does, has a Turkish version", () => {
  const src = readFileSync("src/Components/Okey/GameSettings.jsx", "utf8");
  const start = src.indexOf("const GROUPS");
  const groups = src.slice(start, src.indexOf("const isSwitch", start));
  // the headings and what each setting does: the keys are camelCase
  const texts = [...groups.matchAll(/"([^"]+)"/g)]
    .map((m) => m[1])
    .filter((m) => /^[A-Z]/.test(m));
  assert.isAbove(texts.length, 35);
  for (const m of texts) assert.notEqual(t(m, true), m, m);
  assert.equal(t("default: 20", true), "varsayılan: 20");
});

test("messages with names and numbers translate both ways", () => {
  assert.equal(
    t("Give the others 7s to take the discard", true),
    "Diğerlerine taşı almaları için 7 sn ver",
  );
  assert.equal(
    t("Ali wants Ayşe's red 4", true),
    "Ali, Ayşe'nin kırmızı 4'ünü istiyor",
  );
  assert.equal(
    t("Yunus wants Serdar's red 9", true),
    "Yunus, Serdar'ın kırmızı 9'unu istiyor",
  );
  assert.equal(
    t("Ali, Ece, Bora want Yunus's black 6", true),
    "Ali, Ece ve Bora, Yunus'un siyah 6'sını istiyor",
  );
  assert.equal(
    t("Ece wants Gül's fake okey", true),
    "Ece, Gül'ün sahte okeyini istiyor",
  );
  assert.equal(
    t("Open with 101+ or 5 pairs", true),
    "101+ sayıyla ya da 5 çiftle aç",
  );
  assert.equal(
    t("Open with exactly: 3'lü küt + 3'lü seri", false),
    "Open with exactly: set of 3 + run of 3",
  );
  assert.equal(t("No tiles left", true), "Taş kalmadı"); // not "(.+) left"
  assert.equal(
    t("Ayşe put the tile back: +101", true),
    "Ayşe taşı geri bıraktı: +101",
  );
  assert.equal(
    t("You opened with pairs: 2 tiles a turn", true),
    "Çift açtın: elde en fazla 2 taş işlersin",
  );
  assert.equal(t("Ali & Can win with 38", true), "Ali & Can kazandı: 38");
  assert.equal(t("Elden", false), "from hand");
  assert.equal(t("Elden", true), "Elden");
});

test("every game's How to play reads in Turkish, and in English as written", () => {
  for (const { title, lines } of Object.values(RULES).flatMap(Object.values)) {
    for (const line of [title, ...lines]) {
      // names the same in Turkish
      if (
        ![
          "Go",
          "Okey",
          "Dama",
          "Batak",
          "Tombala",
          "101",
          "Americano",
        ].includes(line)
      ) {
        assert.notEqual(t(line, true), line, line);
      }
      assert.equal(t(line, false), line, line);
    }
  }
});

test("a name picked for a new player reads in Turkish", () => {
  for (const word of [...MOODS, ...ANIMALS]) {
    assert.notEqual(t(word, true), word, word);
  }
});
