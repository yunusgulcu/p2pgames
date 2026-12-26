import { afterEach, expect, test, vi } from "vitest";
import { AMERICANO } from "./rulesets";
import { readState, unnamed } from "./sync";

afterEach(() => vi.unstubAllGlobals());

// a lobby as another page wrote it, its rules under a name of its own
const typed = { ...AMERICANO, id: "x1", name: "words of my own" };
const lobby = (setup, rules = null) =>
  new Map([
    ["lobby/seats", []],
    ["lobby/setup", setup],
    ["lobby/rules", rules],
  ]);

test("a room by a link reads its rules under the name they were given", () => {
  vi.stubGlobal("location", { pathname: "/k7qp" });
  expect(readState(lobby(typed)).setup).toBe(typed);
  expect(unnamed(typed)).toBe(typed);
});

test("a public table reads rules by a preset's own name or as Custom, and writes them so", () => {
  vi.stubGlobal("location", { pathname: "/okey" });
  const { setup, rules } = readState(lobby(typed, typed));
  expect(setup).toEqual({ ...typed, name: "Custom" });
  expect(rules.name).toBe("Custom");
  // a preset, changed or not, and under whatever name it came
  const changed = { ...AMERICANO, name: "more words", turnSeconds: 30 };
  expect(readState(lobby(changed)).setup).toEqual({
    ...changed,
    name: AMERICANO.name,
  });
  expect(readState(lobby(AMERICANO)).setup).toEqual(AMERICANO);
  // the same one each time it's read, and what a page writes
  expect(readState(lobby(typed)).setup).toBe(unnamed(typed));
  expect(unnamed(null)).toBeNull();
});
