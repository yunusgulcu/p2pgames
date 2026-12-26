import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { nameFor } from "./Components/botName";
import { PUBLIC, codeOf, publicRoom, shown } from "./publicRooms";

afterEach(() => vi.unstubAllGlobals());

test("a public room by any of its names, and its next tables", () => {
  const yacht = { game: "yacht", name: "yacht", n: 1, id: "yacht" };
  for (const code of ["yacht", "yat", "Yat", "yacht-1"])
    expect(publicRoom(code)).toEqual(yacht);
  expect(publicRoom("yat-2")).toEqual({ ...yacht, n: 2, id: "yacht-2" });
  expect(publicRoom("blackjack-3")).toMatchObject({
    game: "twentyone",
    id: "21-3",
  });
  expect(publicRoom("tavla")).toMatchObject({ mode: "tavla" });
  expect(publicRoom("adamasmaca")).toMatchObject({
    game: "hangman",
    mode: "tr",
    id: "adamasmaca",
  });
  for (const code of ["", "k7qp", "yachts", "yacht-0", "yacht-100"])
    expect(publicRoom(code)).toBeNull();
});

test("every way to play has a public room, and no name is two's", () => {
  const menu = readFileSync("src/Components/Menu.jsx", "utf8");
  const plays = [
    ...menu.matchAll(/\bgame: "(\w+)",(?:\s*mode: "(\w+)")?(\s*first:)?/g),
  ];
  expect(plays.length).toBeGreaterThan(40);
  for (const [, game, mode, first] of plays)
    for (const lang of ["tr", "en"]) {
      const code = codeOf({ game, mode, first: first && (() => lang) });
      expect(PUBLIC[code], `${game} ${mode}`).toMatchObject({ game });
    }
  const names = Object.entries(PUBLIC).flatMap(([c, { also }]) => [c, ...also]);
  expect(new Set(names).size).toBe(names.length);
});

test("in a public room a player is who their id says, whatever name their page sent", () => {
  const typed = { id: "u1", name: "words of my own", color: "red" };
  // a room by a link: as they named themselves
  vi.stubGlobal("location", { pathname: "/k7qp" });
  expect(shown(typed)).toBe(typed);
  vi.stubGlobal("location", { pathname: "/yacht-2" });
  expect(shown(typed)).toEqual({ ...typed, name: nameFor("u1") });
  // the same one each time it's read
  expect(shown(typed)).toBe(shown(typed));
  // whose seat they play meanwhile too
  expect(shown({ ...typed, away: "u2", awayName: "more words" })).toMatchObject(
    { name: nameFor("u1"), awayName: nameFor("u2") },
  );
  // a bot by a bot's name, and no other
  const bot = { id: "b1", bot: true, name: "🤖 Muhtar" };
  expect(shown(bot).name).toBe("🤖 Muhtar");
  expect(shown({ ...bot, name: "🤖 words" }).name).toBe("🤖 Abi");
  expect(shown(null)).toBeNull();
});
