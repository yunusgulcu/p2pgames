import { expect, test } from "./test";
import { BOT, NET, NEXT, SIT, START, drawn, enter, room } from "./seats";

// Kızma birader: two browsers, or against bots, its throws made to order.
// Its state through the dev-only window.ludo.
const game = (page) => page.evaluate(() => window.ludo?.get());
const piece = (page, id) => page.locator(`[data-piece="${id}"]`);
const die = (page) => page.locator(".tb-die");
const seat = (page, s) => page.locator(".tb-seat").nth(s);
const sit = async (page, s) => {
  await seat(page, s).getByRole("button", { name: SIT }).click();
  await drawn(page);
};
// a tap `dx` px off a piece's middle, once it's slid to its square: one that
// can move hops, never still
const tap = async (page, id, dx = 0) => {
  await piece(page, id).evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const box = await piece(page, id).boundingBox();
  await page.mouse.click(box.x + box.width / 2 + dx, box.y + box.height / 2);
};
// the next throws of this page's die
const throws = (page, ...numbers) =>
  page.evaluate((numbers) => {
    const real = Math.random;
    window.throws = numbers;
    // the throws' own: the die's flight and its sound are random too
    Math.random = () =>
      window.throws.length && new Error().stack.includes("/rules.js")
        ? (window.throws.shift() - 0.5) / 6
        : real();
  }, numbers);
const place = (page, more) =>
  page.evaluate((more) => {
    const g = window.ludo.get();
    const last = { n: g.last.n + 1, kind: "new" };
    window.ludo.set({ ...g, die: null, ...more, last });
  }, more);

test("ludo: a six brings a piece out, one landed on goes back, four home win @sizes", async ({
  browser,
}, info) => {
  const at = room("ludo");
  const ayse = await enter(browser, info, at, "ludo", "Ayşe");
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "ludo", "Bora");
  await sit(bora, 1);
  await expect(seat(ayse, 1)).toContainText("Bora", NET);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  await expect(die(bora)).toBeDisabled();
  await throws(ayse, 6);
  await die(ayse).click();
  await expect(die(bora)).toHaveAttribute("data-n", "6", NET);
  await expect(ayse.locator(".ld-piece.can")).toHaveCount(4);
  await tap(ayse, "0-1");
  await expect(piece(bora, "0-1")).toHaveAttribute("data-far", "0", NET);
  expect((await game(ayse)).turn).toBe(0);
  // onto Bora's, three on: it's there till she comes, then in its yard
  await place(ayse, { pieces: [[19, -1, -1, 1], [2, 5, -1, -1], null, null] });
  await expect(piece(bora, "0-0")).toHaveAttribute("data-far", "19", NET);
  await throws(ayse, 3);
  await die(ayse).click();
  await expect(ayse.locator(".ld-piece.can")).toHaveCount(2);
  // a tap beside it is its own
  await tap(ayse, "0-0", -22);
  await expect(piece(bora, "0-0")).toHaveAttribute("data-far", "22", NET);
  await expect(piece(bora, "1-0")).toHaveAttribute("data-far", "-1", NET);
  // his turn; then her last one home, by the exact number
  expect((await game(ayse)).turn).toBe(1);
  await place(ayse, {
    pieces: [[39, 41, 42, 43], [2, 0, -1, -1], null, null],
    turn: 0,
  });
  await expect(piece(ayse, "0-0")).toHaveAttribute("data-far", "39");
  await throws(ayse, 1);
  await die(ayse).click();
  // one piece to move: the die again moves it
  await die(ayse).click();
  for (const page of [ayse, bora])
    await expect(page.locator(".tb-says p")).toHaveText(/Ayşe/, NET);
  await bora.getByRole("button", { name: NEXT }).click();
  await expect(ayse.locator(".tb-lobby")).toBeVisible(NET);
});

test("ludo: by the keys, against three bots, all of it on the screen @sizes", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("ludo"), "ludo", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "50"));
  await sit(page, 0);
  const bots = page.getByRole("button", { name: BOT });
  for (let n = 3; n > 0; n--) {
    await expect(bots).toHaveCount(n);
    await bots.last().click();
  }
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  await place(page, {
    pieces: [[4, 12, 20, 41], ...Array(3).fill(Array(4).fill(-1))],
  });
  await drawn(page);
  const { width, height } = page.viewportSize();
  const boxes = [];
  for (const el of await page
    .locator(".tb-seat, .ld-board, .tb-die, .top-row button")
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
  await page.keyboard.press("Space");
  await expect(page.locator(".ld-piece.can")).toHaveCount(4);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".ld-piece.spot-on")).toHaveCount(1);
  await page.keyboard.press("Space");
  // moved, and the bots play round to her again
  await expect
    .poll(async () => (await game(page)).last.n, NET)
    .toBeGreaterThan(6);
  await expect.poll(async () => (await game(page)).turn, NET).toBe(0);
});
