import { afterEach, beforeEach, expect, test, vi } from "vitest";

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
