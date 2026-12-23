import { expect, test } from "./test";
import {
  NET,
  NEXT,
  againstBot,
  bothSides,
  drawn,
  room,
  sitDown,
} from "./seats";

// Mangala at the table: two browsers, or one against the bot. Its state
// through the dev-only window.mangala.
const game = (page) => page.evaluate(() => window.mangala?.get());
const pit = (page, i) => page.locator(`[data-pit="${i}"]`);
const down = (page) => expect(page.locator(".mg-board.sowing")).toHaveCount(0);

// so many stones in each pit, `turn`'s to play
const set = (page, counts, turn = 0) =>
  page.evaluate(
    ([counts, turn]) => {
      let id = 0;
      const g = window.mangala.get();
      const pits = counts.map((n) => Array.from({ length: n }, () => id++));
      const last = { n: g.last.n + 1, kind: "undo" };
      window.mangala.set({ ...g, pits, turn, back: null, last });
    },
    [counts, turn],
  );

test("stones are seen sown one by one on both pages, and the most win @sizes", async ({
  browser,
}, info) => {
  const at = room("mangala");
  const red = await sitDown(browser, info, at, "mangala", "Ayşe", 0);
  const blue = await sitDown(browser, info, at, "mangala", "Bora", 1);
  await expect.poll(() => game(red), NET).toBeTruthy();
  await expect.poll(() => game(blue), NET).toBeTruthy();
  for (const i of [0, 5]) {
    const box = await pit(red, i).boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  // four from the third along: the last in the store, and played again
  await pit(red, 3).click();
  for (const page of [red, blue]) {
    await expect(page.locator(".mg-stone.held").first()).toBeVisible();
  }
  await down(red);
  await expect(red.locator(".mg-said")).toHaveText(/Ayşe/);
  expect((await game(blue)).pits[6]).toHaveLength(1);
  // the last one played, the other side's swept up
  await set(red, [0, 0, 0, 0, 0, 1, 25, 3, 0, 0, 0, 1, 0, 18]);
  await drawn(red);
  await pit(red, 5).click();
  for (const page of [red, blue]) {
    await expect(page.locator(".mg-said")).toHaveText(/Ayşe/, NET);
    await expect(page.locator('[data-store="0"] b')).toHaveText("30");
  }
  await expect(red.locator(".tb-points")).toHaveText(["0", "1"]); // the far side first
  await blue.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await game(red)).last.kind, NET).toBe("new");
  expect((await game(red)).turn).toBe(1);
});

test("a bot sows back", async ({ browser }, info) => {
  const page = await againstBot(browser, info, room("mangala"), "mangala");
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  await pit(page, 0).click();
  // its turn, or turns, and then ours again
  await expect.poll(async () => (await game(page)).last.n).toBeGreaterThan(2);
  await expect.poll(async () => (await game(page)).turn).toBe(0);
});

test("one device, face to face: nothing's played till the stones are down, and the last sowing's taken back", async ({
  browser,
}, info) => {
  const at = room("mangala");
  const page = await sitDown(browser, info, at, "mangala", "Ayşe", 0);
  await bothSides(page, true);
  await expect.poll(() => game(page), NET).toBeTruthy();
  await pit(page, 0).click();
  await drawn(page);
  await pit(page, 7).click();
  expect((await game(page)).last.from).toBe(0);
  await down(page);
  await pit(page, 7).click();
  await expect.poll(async () => (await game(page)).last.from).toBe(7);
  // blue's, at blue's side
  await page.locator(".mg-side.over .mg-undo").click();
  await expect.poll(async () => (await game(page)).turn).toBe(1);
  expect((await game(page)).pits[7]).toHaveLength(4);
});
