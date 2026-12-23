import { expect, test } from "./test";
import { BOT, NET, NEXT, SIT, START, drawn, enter, room } from "./seats";

// Memory: two to six round its cards, two browsers or against bots. Its
// state through the dev-only window.memory.
const game = (page) => page.evaluate(() => window.memory?.get());
const card = (page, i) => page.locator(`[data-card="${i}"]`);
const twin = ({ cards }, i) =>
  cards.findIndex((c, k) => c === cards[i] && k !== i);
const other = ({ cards }, i) => cards.findIndex((c) => c !== cards[i]);
const seat = (page, s) => page.locator(".tb-seat").nth(s);
const sit = async (page, s) => {
  await seat(page, s).getByRole("button", { name: SIT }).click();
  await drawn(page);
};

test("memory: a card turned is seen by all, a pair is its finder's, others turn back @sizes", async ({
  browser,
}, info) => {
  const at = room("memory");
  const ayse = await enter(browser, info, at, "memory", "Ayşe");
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "memory", "Bora");
  await sit(bora, 1);
  await expect(seat(ayse, 1)).toContainText("Bora", NET);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  const g = await game(ayse);
  // a pair: hers on both pages, and she goes again
  await card(ayse, 0).click();
  await expect(card(bora, 0)).toHaveAccessibleName(g.cards[0], NET);
  await card(ayse, twin(g, 0)).click();
  await expect(bora.locator(".mm-card.taken")).toHaveCount(2, NET);
  await expect(seat(bora, 0).locator(".tb-points")).toHaveText("1");
  // two that differ: up a moment on both pages, then back, his turn
  const left = g.cards.findIndex((c) => c !== g.cards[0]);
  const wrong = g.cards.findIndex(
    (c) => ![g.cards[0], g.cards[left]].includes(c),
  );
  await card(ayse, left).click();
  await card(ayse, wrong).click();
  await Promise.all(
    [ayse, bora].map(async (page) => {
      const up = page.locator(".mm-card.up:not(.taken)");
      await expect(up).toHaveCount(2, NET);
      await expect(up).toHaveCount(0, NET);
    }),
  );
  expect((await game(bora)).turn).toBe(1);
  // the last pair his: the game's end on both pages
  await bora.evaluate(() => {
    const now = window.memory.get();
    const last = now.cards[0];
    const taken = now.cards.map((c) => (c === last ? null : 1));
    const n = now.last.n + 1;
    const score = [0, 17, 0, 0, 0, 0];
    window.memory.set({
      ...now,
      taken,
      score,
      last: { n, kind: "turn", at: [] },
    });
  });
  await expect(ayse.locator(".mm-card.taken")).toHaveCount(34, NET);
  await drawn(bora);
  await card(bora, 0).click();
  await card(bora, twin(g, 0)).click();
  for (const page of [ayse, bora])
    await expect(page.locator(".mm-side p")).toHaveText(/Bora/, NET);
  await ayse.getByRole("button", { name: NEXT }).click();
  await expect(bora.locator(".mm-lobby")).toBeVisible(NET);
});

test("memory: played by the keys, against five bots, every card a finger's size @sizes", async ({
  browser,
}, info) => {
  const page = await enter(
    browser,
    info,
    room("memory"),
    "memory",
    "Ayşe",
    () => {
      sessionStorage.botPace = "9999999";
    },
  );
  await sit(page, 0);
  for (let n = 4; n >= 0; n--) {
    await page.getByRole("button", { name: BOT }).last().click();
    await expect(page.getByRole("button", { name: BOT })).toHaveCount(n);
  }
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  const g = await game(page);
  await page.keyboard.press("ArrowRight");
  const on = page.locator(".mm-card.spot-on");
  await expect(on).toHaveCount(1);
  const i = Number(await on.getAttribute("data-card"));
  await page.keyboard.press("Space");
  await expect(card(page, i)).toHaveAccessibleName(g.cards[i]);
  // all of it on the screen, clear of the seats and the buttons
  const { width, height } = page.viewportSize();
  const boxes = [];
  for (const el of await page
    .locator(".tb-seat, .mm-board, .top-row button")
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
  const one = await card(page, 0).boundingBox();
  expect(Math.min(one.width, one.height)).toBeGreaterThanOrEqual(44);
  await page.mouse.click(1, height - 1);
  await card(page, other(g, i)).click();
  await expect.poll(async () => (await game(page)).turn).toBe(1);
});

test("memory: a new game while two that differ are still up", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("memory"), "memory", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "9999999"));
  await sit(page, 0);
  const bots = page.getByRole("button", { name: BOT });
  await expect(bots).toHaveCount(5);
  await bots.last().click();
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  const g = await game(page);
  await card(page, 0).click();
  await card(page, other(g, 0)).click();
  await expect(page.locator(".mm-card.up")).toHaveCount(2);
  await page.evaluate(() => window.memory.set(null));
  await expect(page.locator(".mm-lobby")).toBeVisible();
  await expect(page.locator(".mm-card.up")).toHaveCount(0);
});
