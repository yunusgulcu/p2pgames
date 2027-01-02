import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DATA } from "./cloudLimits";

// the site's answers in turn, and what each was asked; the live site's, where
// there is one
const asked = [];
let answers;
let kept;
beforeEach(() => {
  asked.length = 0;
  kept = new Map([["secret", "s".repeat(32)]]);
  const storage = {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => kept.set(k, String(v)),
    removeItem: (k) => kept.delete(k),
  };
  vi.stubEnv("DEV", false);
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("fetch", async (url, { body }) => {
    asked.push(JSON.parse(body));
    const status = answers.shift();
    if (!status) throw new TypeError("offline");
    return { status };
  });
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const page = async (...all) => {
  answers = all;
  const { claim } = await import("./cloud");
  const { self } = await import("./hooks/useStore");
  return { claim, self };
};

test("a page claims its player's id once, by the id and the secret alone, cloud saves off too", async () => {
  const { claim, self } = await page(0, 204);
  const { useCloud } = await import("./cloud");
  useCloud.setState({ on: false });
  const { id } = self();
  await claim(true); // out of reach
  await claim(true);
  await claim(true);
  const said = { claim: true, player: { id, secret: "s".repeat(32) } };
  expect(asked).toEqual([said, said]);
  expect(self().id).toBe(id);
});

test("an id somebody else has already is given up for a new one, in a public room alone", async () => {
  const { claim, self } = await page(403, 403, 204);
  const { id, name } = self();
  await claim(false);
  expect(self().id).toBe(id);
  await claim(true);
  expect(self().id).not.toBe(id);
  expect(self().name).toBe(name);
  expect(asked.at(-1).player.id).toBe(self().id);
  expect(kept.get("claimed")).toBe(self().id);
});

test("a save longer than the site keeps stays here, and holds up none of the others", async () => {
  const save = (game, code) => JSON.stringify([{ game, code, at: 5 }]);
  const storage = {
    "chess-save": save("g1", "x".repeat(DATA)),
    "yacht-save": save("g2", "x"),
  };
  const more = {
    getItem: (k) => storage[k] ?? kept.get(k) ?? null,
    setItem: (k, v) => kept.set(k, v),
  };
  for (const [k, value] of Object.entries(more))
    Object.defineProperty(storage, k, { value });
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", {});
  const { useCloud, turn } = await import("./cloud");
  // refusing what's too long, as the site does (functions/api/sync.js)
  vi.stubGlobal("fetch", async (url, { body }) => {
    const { put } = JSON.parse(body);
    if (put.some((i) => i.data.length > DATA)) return { ok: false };
    asked.push(put.map((i) => i.item));
    return { ok: true, json: async () => ({ items: [], since: 1 }) };
  });
  turn(true);
  await vi.waitFor(() => expect(asked).toEqual([["save:yacht:g2"]]));
  await vi.waitFor(() => expect(useCloud.getState().saves).toEqual({ g2: 5 }));
});

test("switched off, or deleted, in another tab, nothing more goes up from this one", async () => {
  const save = JSON.stringify([{ game: "g1", code: "x", at: 5 }]);
  const storage = Object.defineProperties(
    { "yacht-save": save },
    {
      getItem: { value: (k) => (k === "yacht-save" ? save : kept.get(k)) },
      setItem: { value: (k, v) => kept.set(k, v) },
    },
  );
  vi.stubGlobal("localStorage", storage);
  vi.stubGlobal("navigator", {});
  let left;
  const addEventListener = (_, go) => (left = go);
  vi.stubGlobal("document", { hidden: true, addEventListener });
  vi.stubGlobal("fetch", async () => {
    asked.push("");
    return { ok: false };
  });
  const { startCloud } = await import("./cloud");
  startCloud();
  left();
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  kept.set("cloud", JSON.stringify({ state: { on: false }, version: 0 }));
  left();
  await new Promise((done) => setTimeout(done, 50));
  expect(asked).toHaveLength(1);
});
