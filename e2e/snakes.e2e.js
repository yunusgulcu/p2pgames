import { expect, test } from "./test";
import { BOT, NET, NEXT, SIT, START, drawn, enter, room } from "./seats";

// Snakes and ladders: two browsers, or against bots, its throws made to
// order. Its state through the dev-only window.snakes.
const game = (page) => page.evaluate(() => window.snakes?.get());
const piece = (page, s) => page.locator(`[data-piece="${s}"]`);
const die = (page) => page.locator(".tb-die");
const seat = (page, s) => page.locator(".tb-seat").nth(s);
const sit = async (page, s) => {
  await seat(page, s).getByRole("button", { name: SIT }).click();
  await drawn(page);
};
// this page's next throw
const throws = (page, n) =>
  page.evaluate((n) => {
    const real = Math.random;
    Math.random = () => {
      Math.random = real;
      return (n - 0.5) / 6;
    };
  }, n);

test("snakes and ladders: up a ladder, down a snake, first to the end wins @sizes", async ({
  browser,
}, info) => {
  const at = room("snakes");
  const ayse = await enter(browser, info, at, "snakes", "Ayşe");
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "snakes", "Bora");
  await sit(bora, 1);
  await expect(seat(ayse, 1)).toContainText("Bora", NET);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  await expect(die(bora)).toBeDisabled();
  // to 4, and up its ladder
  await throws(ayse, 3);
  await die(ayse).click();
  await expect(piece(bora, 0)).toHaveAttribute("data-square", "25", NET);
  // Bora's near the end, by the key: onto 99, and down its snake
  await bora.evaluate(() => {
    const g = window.snakes.get();
    const last = { n: g.last.n + 1, kind: "new" };
    window.snakes.set({ ...g, score: g.score.with(1, 97), last });
  });
  await expect(piece(ayse, 1)).toHaveAttribute("data-square", "97", NET);
  await throws(bora, 2);
  await bora.keyboard.press("Space");
  await expect(piece(ayse, 1)).toHaveAttribute("data-square", "41", NET);
  await expect(die(ayse)).toBeEnabled(NET);
  await ayse.evaluate(() => {
    const g = window.snakes.get();
    const last = { n: g.last.n + 1, kind: "new" };
    window.snakes.set({ ...g, score: g.score.with(0, 98), last });
  });
  await throws(ayse, 5);
  await die(ayse).click();
  for (const page of [ayse, bora])
    await expect(page.locator(".tb-says p")).toHaveText(/Ayşe/, NET);
  await bora.getByRole("button", { name: NEXT }).click();
  await expect(ayse.locator(".tb-lobby")).toBeVisible(NET);
});

test("snakes and ladders: five bots play round to you, all of it on the screen @sizes", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("snakes"), "snakes", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "50"));
  await sit(page, 0);
  const bots = page.getByRole("button", { name: BOT });
  for (let n = 5; n > 0; n--) {
    await expect(bots).toHaveCount(n);
    await bots.last().click();
  }
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  const { width, height } = page.viewportSize();
  const boxes = [];
  for (const el of await page
    .locator(".tb-seat, .sn-board, .tb-die, .top-row button")
    .all())
    boxes.push(await el.boundingBox());
  boxes.forEach((a, k) => {
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width).toBeLessThanOrEqual(width);
    expect(a.y + a.height).toBeLessThanOrEqual(height);
    for (const b of boxes.slice(k + 1))
      expect(
        a.x + a.width <= b.x + 1 ||
          b.x + b.width <= a.x + 1 ||
          a.y + a.height <= b.y + 1 ||
          b.y + b.height <= a.y + 1,
      ).toBe(true);
  });
  await throws(page, 2);
  await die(page).click();
  await expect
    .poll(async () => (await game(page)).last.n, NET)
    .toBeGreaterThan(6);
  await expect.poll(async () => (await game(page)).turn, NET).toBe(0);
});
