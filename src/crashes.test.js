import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { crashed, forget, spent } from "./crashes";

beforeEach(() => {
  const kept = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => kept.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

test("a table's tries are spent at its third crash, its own alone, till they're forgotten", () => {
  const tries = [1, 2, 3, 4].map(() => {
    crashed("/yacht");
    return spent("/yacht");
  });
  expect(tries).toEqual([false, false, true, true]);
  expect(spent("/yacht-2")).toBe(false);
  forget("/yacht");
  expect(spent("/yacht")).toBe(false);
});

test("where nothing can be kept, no try is ever the last", () => {
  vi.stubGlobal("sessionStorage", undefined);
  for (let i = 0; i < 5; i++) crashed("/yacht");
  expect(spent("/yacht")).toBe(false);
});
