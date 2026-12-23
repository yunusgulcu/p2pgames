import { afterEach, expect, test, vi } from "vitest";
import { EMOTES } from "../../src/Components/emotes";
import { addressOf, onRequestGet as picture } from "./emote/[[path]].js";

const S = "01FHPDFPMG000DWASEV07BSCYM";
const answers = (by) =>
  vi.stubGlobal("fetch", (url) => Promise.resolve(by(new URL(url).hostname)));
afterEach(() => vi.unstubAllGlobals());

test("a picture comes from 7TV and BTTV alone, and only a picture", async () => {
  expect(addressOf(["7tv", S])).toContain(S);
  for (const path of [
    undefined,
    ["7tv"],
    ["7tv", "../../x"],
    ["7tv", S, "x"],
    ["evil.example.com", S],
  ])
    expect(addressOf(path)).toBeNull();
  const get = () => picture({ params: { path: ["7tv", S] } });
  const typed = (type) => () =>
    new Response("x", { headers: { "Content-Type": type } });
  answers(typed("image/webp"));
  expect((await get()).status).toBe(200);
  answers(typed("image/svg+xml"));
  expect((await get()).status).toBe(502);
  expect((await picture({ params: { path: ["x"] } })).status).toBe(404);
});

test("every emote offered has an address there, and no everyday word is one", () => {
  for (const src of EMOTES.values())
    expect(addressOf(src.split("/").slice(3))).toBeTruthy();
  for (const word of ["hi", "ok", "gg", "bye"])
    expect(EMOTES.has(word)).toBe(false);
});
