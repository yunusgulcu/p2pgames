import { globSync, readFileSync } from "node:fs";
import { assert, test } from "vitest";
import { TR, t } from "./i18n";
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
    "Chess/rules.js",
    "Mangala/rules.js",
    "Dots/rules.js",
    "Sos/rules.js",
    "Batak/rules.js",
    "Tombala/rules.js",
    "WordTiles/rules.js",
    "Memory/rules.js",
    "Ludo/rules.js",
    "Snakes/rules.js",
    "SeaBattle/rules.js",
    "Yacht/rules.js",
    "PisYedili/rules.js",
    "Dominoes/rules.js",
    "King/rules.js",
    "Morris/rules.js",
    "WallRace/rules.js",
    "Hangman/rules.js",
  ]
    .map((f) => readFileSync(`src/Components/${f}`, "utf8"))
    .join("\n");
  const messages = [...rules.matchAll(/(?:return|why:) "([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.isNotEmpty(messages);
  for (const m of messages) assert.notEqual(t(m, true), m, m);
});

test("every game in the menu has its how to play", () => {
  const menu = readFileSync("src/Components/Menu.jsx", "utf8");
  const plays = [...menu.matchAll(/\bgame: "(\w+)",(?:\s*mode: "(\w+)")?/g)];
  assert.isAbove(plays.length, 8);
  for (const [, game, mode] of plays) {
    assert.isOk(mode ? RULES[game]?.[mode] : RULES[game], `${game} ${mode}`);
  }
});

test("every text a page shows has a Turkish version", () => {
  const src = globSync("src/**/*.{js,jsx}", {
    exclude: (f) => String(f.name ?? f).includes(".test."),
  })
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const texts = [...src.matchAll(/\bt\(\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.isAbove(texts.length, 150);
  const same = [
    "Americano",
    "Dama",
    "Elden",
    "Blackjack",
    "Mahjong",
    "Kong",
    "Pung",
    "Chow",
  ]; // the same in Turkish
  for (const m of texts) {
    if (!same.includes(m)) assert.notEqual(t(m, true), m, m);
  }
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
  assert.equal(t("Ali wants red 4", true), "Ali kırmızı 4'ü istiyor");
  assert.equal(t("Yunus wants red 9", true), "Yunus kırmızı 9'u istiyor");
  assert.equal(
    t("Ali, Ece, Bora want black 6", true),
    "Ali, Ece ve Bora siyah 6'yı istiyor",
  );
  assert.equal(t("Ece wants fake okey", true), "Ece sahte okeyi istiyor");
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
    "Çift açtın: bir turda en fazla 2 taş işlersin",
  );
  assert.equal(t("Ali & Can win with 38", true), "Ali & Can kazandı: 38");
  assert.equal(t("Elden", false), "from hand");
  assert.equal(t("Elden", true), "Elden");
});

test("every game's How to play reads in Turkish, and in English as written", () => {
  for (const { title, lines, keys = [] } of Object.values(RULES).flatMap(
    Object.values,
  )) {
    for (const line of [title, ...lines, ...keys.map(([, does]) => does)]) {
      // names the same in Turkish
      if (
        ![
          "Go",
          "Okey",
          "Dama",
          "Batak",
          "Tombala",
          "Mangala",
          "SOS",
          "101",
          "Americano",
          "Pis yedili",
          "Pişti",
          "King",
          "Poker",
          "Mahjong",
          "Sudoku",
          "21",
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

test("no line's Turkish is taken by one before it", () => {
  const taken = TR.flatMap(([re, to]) => {
    // those that are one text, nothing in them filled in
    const text = re.source.slice(1, -1).replace(/\\(.)/g, "$1");
    if (!re.test(text) || /[$]\d/.test(to)) return [];
    const got = t(text, true);
    return got === to ? [] : [`${text}: ${got}, not ${to}`];
  });
  assert.deepEqual(taken, []);
});
