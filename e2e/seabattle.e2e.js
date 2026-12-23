import { expect, test } from "./test";
import {
  BOT,
  MENU,
  NET,
  NEXT,
  SETTINGS,
  SIT,
  drawn,
  enter,
  room,
  TURN_TIME,
} from "./seats";

// Sea battle: two browsers, or one against the bot. Its state through the
// dev-only window.seabattle.
const game = (page) => page.evaluate(() => window.seabattle?.get());
const sea = (page) => page.locator(".tb-middle .bs-sea");
const ship = (page, i) => page.locator(`.bs-sea.lay [data-ship="${i}"]`);
const seat = (page, s) => page.locator(".tb-seat").nth(s);
const READY = /^(Ready|Hazırım)$/;
const SHUFFLE = /^(Shuffle|Karıştır)/;
const sit = async (page, s) => {
  await seat(page, s).getByRole("button", { name: SIT }).click();
  await drawn(page);
};
const square = (page, at) => sea(page).locator(`[data-at="${at}"]`);
// fires at a square: a finger aims with its first tap
const fire = async (page, at, touch) => {
  if (!touch) return square(page, at).click();
  await square(page, at).tap();
  await expect(square(page, at)).toHaveClass(/aim/);
  await square(page, at).tap();
};
// both fleets in rows from the left, as though laid so
const lay = (page, turn = 0) =>
  page.evaluate((turn) => {
    const g = window.seabattle.get();
    const rows = [0, 1, 2, 3, 4].map((i) => ({ at: i * 10, down: false }));
    const last = { n: g.last.n + 1, kind: "place", seat: 1 };
    window.seabattle.set({ ...g, fleets: [rows, rows], turn, last });
  }, turn);

test("seabattle: ships laid out of sight, shots seen by both, five sunk win @sizes", async ({
  browser,
}, info) => {
  const { hasTouch } = info.project.use;
  const at = room("seabattle");
  const ayse = await enter(browser, info, at, "seabattle", "Ayşe");
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "seabattle", "Bora");
  await sit(bora, 1);
  await expect.poll(() => game(ayse), NET).toBeTruthy();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  // Bora's ready before his turn to: his go in once hers are
  await bora.getByRole("button", { name: READY }).click();
  expect((await game(bora)).fleets).toEqual([null, null]);
  await ayse.getByRole("button", { name: SHUFFLE }).click();
  await ayse.getByRole("button", { name: READY }).click();
  await expect
    .poll(async () => (await game(ayse)).fleets.includes(null), NET)
    .toBe(false);
  // none of the other's to be seen, your own beside it
  await expect(sea(ayse).locator(".bs-ship")).toHaveCount(0);
  await expect(ayse.locator(".bs-sea.own .bs-ship")).toHaveCount(5);
  await lay(ayse);
  await expect
    .poll(async () => (await game(bora)).last.n, NET)
    .toBe((await game(ayse)).last.n);
  await fire(ayse, 40, hasTouch);
  await expect(bora.locator(".bs-sea.own .bs-shot.hit")).toHaveCount(1, NET);
  await fire(bora, 99, hasTouch);
  await expect(ayse.locator(".bs-sea.own .bs-shot.miss")).toHaveCount(1, NET);
  // sunk, it shows
  await fire(ayse, 41, hasTouch);
  await expect(sea(ayse).locator(".bs-ship.sunk")).toHaveCount(1);
  // all but the last square
  await bora.evaluate(() => {
    const g = window.seabattle.get();
    const long = [5, 4, 3, 3, 2];
    const shots = g.shots[1].map((s, at) =>
      at % 10 < long[Math.floor(at / 10)] && at !== 4 ? "hit" : s,
    );
    const last = { n: g.last.n + 1, kind: "place", seat: 1 };
    window.seabattle.set({ ...g, shots: [g.shots[0], shots], turn: 0, last });
  });
  await expect(sea(ayse).locator(".bs-shot.hit")).toHaveCount(16, NET);
  await fire(ayse, 4, hasTouch);
  for (const page of [ayse, bora])
    await expect(page.locator(".bs-words p").first()).toHaveText(/Ayşe/, NET);
  await bora.getByRole("button", { name: NEXT }).click();
  await expect(ayse.locator(".bs-sea.lay")).toBeVisible(NET);
  expect((await game(ayse)).start).toBe(1);
});

test("seabattle: a ship dragged and turned, the keys, a bot shooting back, all on the screen @sizes", async ({
  browser,
}, info) => {
  const page = await enter(
    browser,
    info,
    room("seabattle"),
    "seabattle",
    "Ayşe",
  );
  await page.evaluate(() => sessionStorage.setItem("botPace", "50"));
  await sit(page, 0);
  // hidden from each other: not both on one device
  await page.getByRole("button", { name: MENU }).click();
  await expect(page.locator(".table-menu")).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: /^(Play both sides|İki tarafı da oyna)$/,
    }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
  // the other seat's, once this one's taken
  await expect(page.getByRole("button", { name: BOT })).toHaveCount(1);
  await page.getByRole("button", { name: BOT }).click();
  await expect.poll(() => game(page), NET).toBeTruthy();
  const fits = async () => {
    const { width, height } = page.viewportSize();
    const boxes = [];
    for (const el of await page
      .locator(".tb-seat, .bs-sea, .bs-buttons button, .top-row button")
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
  };
  await expect(sea(page)).toHaveClass(/lay/);
  await fits();
  // the short one dragged into every corner till one takes it, then turned
  const box = await sea(page).boundingBox();
  const one = box.width / 10;
  const where = () => ship(page, 4).getAttribute("transform");
  const before = await where();
  for (const [x, y] of [
    [0.5, 0.5],
    [9.5, 0.5],
    [0.5, 9.5],
    [9.5, 9.5],
  ]) {
    const from = await ship(page, 4).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + x * one, box.y + y * one, { steps: 5 });
    await page.mouse.up();
    if ((await where()) !== before) break;
  }
  expect(await where()).not.toBe(before);
  // and by the keys
  await page.keyboard.press("s");
  await ship(page, 4).focus();
  const shuffled = await where();
  await page.keyboard.press("ArrowLeft");
  if ((await where()) === shuffled) await page.keyboard.press("ArrowRight");
  expect(await where()).not.toBe(shuffled);
  await page.keyboard.press("Enter");
  await expect(page.locator(".bs-sea.own .bs-ship")).toHaveCount(5, NET);
  await fits();
  // the bot may have the first shot
  await expect(page.locator(".bs-sea.open")).toBeVisible(NET);
  const shotAt = await page.locator(".bs-sea.own .bs-shot").count();
  const on = page.locator(".bs-square.spot-on");
  await drawn(page);
  await page.keyboard.press("ArrowRight");
  await expect(on).toHaveAttribute("data-at", "44");
  await page.keyboard.press("Space");
  await expect(sea(page).locator(".bs-shot")).toHaveCount(1);
  await expect(page.locator(".bs-sea.own .bs-shot")).toHaveCount(
    shotAt + 1,
    NET,
  );
  // still where it was, for the next shot
  await page.keyboard.press("ArrowRight");
  await expect(on).toHaveAttribute("data-at", "45");
  await expect(page.locator(".bs-sea.open")).toBeVisible(NET);
  await drawn(page);
  await page.keyboard.press("Space");
  await expect(sea(page).locator(".bs-shot")).toHaveCount(2);
});

test("seabattle: out of time, your ships go in as you laid them", async ({
  browser,
}, info) => {
  const page = await enter(
    browser,
    info,
    room("seabattle"),
    "seabattle",
    "Ayşe",
  );
  await sit(page, 0);
  // the other seat's, once this one's taken
  await expect(page.getByRole("button", { name: BOT })).toHaveCount(1);
  await page.getByRole("button", { name: BOT }).click();
  await expect(sea(page)).toHaveClass(/lay/, NET);
  const lies = () =>
    page
      .locator(".bs-ship")
      .evaluateAll((all) => all.map((s) => s.getAttribute("transform")));
  const laid = await lies();
  // a turn's clock on, a second and a half of it left
  await page.evaluate(() => {
    const g = window.seabattle.get();
    const n = g.last.n + 1;
    const count = { key: `${g.id}.${n}`, left: 1500 };
    localStorage.setItem("turn-time", JSON.stringify(count));
    const last = { n, kind: "new" };
    window.seabattle.set({ ...g, turn: 0, last, since: n });
  });
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: SETTINGS }).click();
  await page
    .locator("label", { hasText: TURN_TIME })
    .locator("select")
    .selectOption("30");
  await page.keyboard.press("Escape");
  await expect(page.locator(".bs-sea.own .bs-ship")).toHaveCount(5, NET);
  expect((await lies()).slice(-5)).toEqual(laid);
});
