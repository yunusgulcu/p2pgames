import { afterEach, expect, test, vi } from "vitest";
import { BUILD, firstAt, newerAt } from "./version";

afterEach(() => vi.unstubAllGlobals());

test("a newer build at the table is reloaded for, at a public one only if it's the site's", () => {
  const at = (pathname, site, ...pages) => {
    vi.stubGlobal("location", { pathname });
    return newerAt(new Map(pages.entries()), "x1", site);
  };
  const ours = { build: BUILD, deal: "x1" };
  const newer = { build: BUILD + 5, deal: "x1" };
  expect(at("/k7qp", 0, ours, newer)).toEqual({
    newest: BUILD + 5,
    kept: true,
  });
  // its game not come yet
  const early = { ...newer, deal: undefined };
  expect(at("/k7qp", 0, ours, early).kept).toBe(false);
  expect(at("/yacht", BUILD, ours, newer).kept).toBe(false);
  expect(at("/yacht", 0, ours, newer).kept).toBe(false);
  // whatever they say, the same one: a page reloads for it once
  for (const build of [BUILD + 1, BUILD + 5, BUILD + 9])
    expect(at("/yacht", BUILD + 5, ours, { ...newer, build })).toEqual({
      newest: BUILD + 5,
      kept: true,
    });
  expect(at("/yacht", BUILD + 5, ours).kept).toBe(false);
});

test("the table's first page is one that has its game, not one where it broke off", () => {
  const pages = new Map([
    [3, { user: {} }],
    [5, { deal: "" }], // no game dealt yet
    [9, { deal: "x1" }],
  ]);
  expect(firstAt(pages)).toBe(5);
});
