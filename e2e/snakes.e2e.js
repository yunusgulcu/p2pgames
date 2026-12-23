import { expect, test } from "./test";
import {
  BOT,
  MENU,
  NET,
  NEXT,
  SIT,
  START,
  drawn,
  enter,
  join,
  reopen,
  room,
} from "./seats";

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
// an item of ⋯, its second tap too
const menu = async (page, name) => {
  await page.getByRole("button", { name: MENU }).click();
  await page.locator(".menu").getByRole("button", { name }).first().click();
  await page.locator(".menu button.armed").click();
  await drawn(page);
};
// this page's next throw
const throws = (page, n) =>
  page.evaluate((n) => {
    const real = Math.random;
    Math.random = () => {
      // the throw's own: the die's flight and its sound are random too
      if (!new Error().stack.includes("/rules.js")) return real();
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

test("a game against bots goes on after the site's closed, everyone in their seats", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("snakes"), "snakes", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "100"));
  // a bot, her, a seat left empty, and a bot
  await sit(page, 1);
  for (const s of [0, 3]) {
    await seat(page, s).getByRole("button", { name: BOT }).click();
    await drawn(page);
  }
  await page.getByRole("button", { name: START }).click();
  await expect(die(page)).toBeEnabled(NET);
  await throws(page, 1);
  await die(page).click();
  await expect(die(page)).toBeEnabled(NET);
  const names = await page.locator(".tb-seat .name").allTextContents();
  const { id, score } = await game(page);

  const back = await reopen(page, "snakes", "Ayşe");
  expect((await game(back)).id).toBe(id);
  expect((await game(back)).score).toEqual(score);
  await expect(back.locator(".tb-seat .name")).toHaveText(names);
  // hers to throw, and the bots play on, round to her
  await throws(back, 1);
  await die(back).click();
  await expect
    .poll(async () => {
      const { turn, last } = await game(back);
      return turn === 1 && last.seat === 0;
    }, NET)
    .toBe(true);
});

test("a bot added from ⋯, and someone who comes, join a game in play, level with whoever's last", async ({
  browser,
}, info) => {
  const at = room("snakes");
  const page = await enter(browser, info, at, "snakes", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "60000"));
  await sit(page, 0);
  await seat(page, 1).getByRole("button", { name: BOT }).click();
  await page.getByRole("button", { name: START }).click();
  await expect.poll(() => game(page), NET).toBeTruthy();
  await page.evaluate(() => {
    const g = window.snakes.get();
    const last = { n: g.last.n + 1, kind: "new" };
    window.snakes.set({ ...g, score: g.score.with(0, 30).with(1, 20), last });
  });
  await menu(page, BOT);
  expect((await game(page)).score.slice(0, 4)).toEqual([30, 20, 20, null]);
  await expect(piece(page, 2)).toHaveCount(1);
  // sat down by himself, in the game once he says so
  const bora = await join(browser, info, at, "Bora");
  await expect(seat(bora, 3)).toContainText("Bora", NET);
  await expect(piece(bora, 3)).toHaveCount(0);
  await menu(bora, /^(Join this game|Bu oyuna katıl)$/);
  await expect(piece(page, 3)).toHaveAttribute("data-square", "20", NET);
  expect((await game(page)).turn).toBe(0);
});

test("an empty seat stops the game at its turn till it's closed in ⋯", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("snakes"), "snakes", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "60000"));
  await sit(page, 0);
  for (const s of [1, 2]) {
    await seat(page, s).getByRole("button", { name: BOT }).click();
    await drawn(page);
  }
  await page.getByRole("button", { name: START }).click();
  await expect(die(page)).toBeEnabled(NET);
  await menu(page, /^(Free seat|Yeri boşalt): /);
  await throws(page, 1);
  await die(page).click();
  await drawn(page);
  expect((await game(page)).turn).toBe(1);
  await menu(page, /^(Close seat: Player 2|Yeri kapat: Oyuncu 2)$/);
  expect((await game(page)).turn).toBe(2);
  await expect(page.locator(".tb-seat")).toHaveCount(2);
  await expect(piece(page, 1)).toHaveCount(0);
  // the two left stay
  await menu(page, /^(Free seat|Yeri boşalt): /);
  await page.getByRole("button", { name: MENU }).click();
  await expect(
    page.getByRole("button", { name: /^(Close seat|Yeri kapat)/ }),
  ).toHaveCount(0);
});
