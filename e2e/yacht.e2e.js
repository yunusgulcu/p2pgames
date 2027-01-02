import { expect, test } from "./test";
import {
  BOT,
  LANGUAGE,
  MENU,
  NET,
  NEXT,
  SETTINGS,
  SIT,
  START,
  drawn,
  enter,
  room,
  siteMenu,
  sitDown,
} from "./seats";

// Yacht: two browsers, or against bots, its dice set through the dev-only
// window.yacht.
const game = (page) => page.evaluate(() => window.yacht?.get());
const die = (page, i) => page.locator(".yt-die").nth(i);
const place = (page, i) => page.locator(`.yt-place[data-at="${i}"]`);
// what's in a player's column there
const mark = (page, i, s) => place(page, i).locator(".yt-mark").nth(s);
const [SIXES, CHOICE, YACHT] = [5, 10, 11];
const ROLL = /^(Roll|Zar at)/;
const seat = (page, s) => page.locator(".tb-seat").nth(s);
const sit = async (page, s) => {
  await seat(page, s).getByRole("button", { name: SIT }).click();
  await drawn(page);
};
const put = (page, more) =>
  page.evaluate((more) => {
    const g = window.yacht.get();
    const last = { n: g.last.n + 1, kind: "keep", seat: g.turn };
    window.yacht.set({ ...g, last, ...more });
  }, more);

test("yacht: dice rolled and kept in sight of both, a place marked, the most points win @sizes", async ({
  browser,
}, info) => {
  const at = room("yacht");
  const ayse = await enter(browser, info, at, "yacht", "Ayşe");
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "yacht", "Bora");
  await sit(bora, 1);
  await expect(seat(ayse, 1)).toContainText("Bora", NET);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  await expect(bora.getByRole("button", { name: ROLL })).toHaveCount(0);
  await expect(die(ayse, 0)).toBeDisabled();
  await ayse.getByRole("button", { name: ROLL }).click();
  await expect.poll(async () => (await game(bora)).rolls, NET).toBe(1);
  await put(ayse, { dice: [6, 6, 6, 2, 3] });
  for (const i of [0, 1, 2]) {
    await die(ayse, i).click();
    await expect(die(ayse, i)).toHaveClass(/kept/);
  }
  await expect(bora.locator(".yt-die.kept")).toHaveCount(3, NET);
  await ayse.getByRole("button", { name: ROLL }).click();
  await drawn(ayse);
  expect((await game(ayse)).dice.slice(0, 3)).toEqual([6, 6, 6]);
  await put(ayse, { dice: [6, 6, 6, 2, 3] });
  // nothing there: only a second tap takes it
  await place(ayse, YACHT).click();
  await drawn(ayse);
  expect((await game(ayse)).turn).toBe(0);
  await place(ayse, SIXES).click();
  await expect
    .poll(async () => (await game(bora)).score, NET)
    .toEqual(expect.arrayContaining([18]));
  // in her column on both sheets, Bora's lit
  for (const page of [ayse, bora]) {
    await expect(mark(page, SIXES, 0)).toHaveText("18");
    await expect(mark(page, SIXES, 1)).toHaveText("");
    await expect(mark(page, SIXES, 1)).toHaveClass(/up/);
  }
  // and said beside it, to both
  for (const page of [ayse, bora])
    await expect(page.locator(".tb-says p").last()).toHaveText(
      /^Ayşe: (Sixes|Altılar), 18$/,
    );
  await expect(ayse.locator(".yt-sub").first()).toContainText("18");
  // Bora's turn, by the keys: a die kept, and all but the last places used
  await bora.keyboard.press("Enter");
  await expect(die(bora, 1)).toBeEnabled();
  await drawn(bora);
  await bora.keyboard.press("2");
  await expect(die(bora, 1)).toHaveClass(/kept/);
  const { cards } = await game(bora);
  const full = Array(12).fill(1);
  // his Ones to Sixes 63, 35 more
  await put(bora, {
    dice: [4, 4, 4, 4, 4],
    cards: cards.with(0, full).with(1, full.with(5, 58).with(11, null)),
  });
  await place(bora, YACHT).click();
  for (const page of [ayse, bora])
    await expect(page.locator(".tb-says p").first()).toHaveText(/Bora/, NET);
  expect((await game(bora)).score.slice(0, 2)).toEqual([12, 68 + 50 + 35]);
  await expect(ayse.locator(".yt-sub .got").first()).toContainText("63");
  // hers 6, the bonus crossed out, on its own line or the sum's
  const crossed = ayse.locator(".yt-sub .missed, .yt-bonus s");
  await expect(crossed).toHaveText(["6/63", "+35"]);
  // kept in her stats: both their scores, the highest first
  await siteMenu(ayse).click();
  await ayse
    .getByRole("button", { name: /^(Your stats|İstatistiklerin)$/ })
    .click();
  await expect(ayse.locator(".dialog.stats dl.wide > div")).toHaveText([
    /^1\. Bora, .*153$/,
    /^2\. Ayşe \((you|sen)\), .*12$/,
  ]);
  await ayse.keyboard.press("Escape");
  await ayse.keyboard.press("Escape");
  await ayse.getByRole("button", { name: NEXT }).click();
  await expect(bora.locator(".tb-lobby")).toBeVisible(NET);
});

test("yacht: five bots play round to you, all of it on the screen, a finger's size @sizes", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("yacht"), "yacht", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "30"));
  await sit(page, 0);
  const bots = page.getByRole("button", { name: BOT });
  for (let n = 5; n > 0; n--) {
    await expect(bots).toHaveCount(n);
    await bots.last().click();
  }
  await page.getByRole("button", { name: START }).click();
  const roll = page.getByRole("button", { name: ROLL });
  await expect(roll).toBeVisible(NET);
  await drawn(page);
  // everyone at the head of a column, no list beside them
  await expect(page.locator(".tb-seats")).toHaveCount(0);
  await expect(
    page.locator(".yt-half").first().locator(".tb-face"),
  ).toHaveCount(6);
  const { width, height } = page.viewportSize();
  const boxes = [];
  for (const el of await page
    .locator(".yt-die, .yt-place, .yt-roll, .yt-total, .top-row button")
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
  for (const el of await page.locator(".yt-die, .yt-place, .yt-roll").all()) {
    const box = await el.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.9);
  }
  await roll.click();
  await drawn(page);
  // by the arrows: the first die, then over to the sheet, beside the tray or
  // over it
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".yt-die.spot-on")).toHaveCount(1);
  await expect(async () => {
    // by way of any die lying further up
    await page.keyboard.press(width > height ? "ArrowLeft" : "ArrowUp");
    await expect(page.locator(".yt-place.spot-on")).toHaveCount(1, {
      timeout: 300,
    });
  }).toPass();
  await place(page, CHOICE).click();
  // all five have been, and it's round to her again
  await expect
    .poll(async () => {
      const { turn, cards } = await game(page);
      return turn === 0 && cards.every((c) => c.some((v) => v !== null));
    }, NET)
    .toBe(true);
});

test("yacht: in ⋯ Enter presses the button Tab moved to, and a language picked there names the games", async ({
  browser,
}, info) => {
  const page = await sitDown(browser, info, room("yacht"), "yacht", "Ayşe", 0);
  await page.evaluate(() => sessionStorage.setItem("botPace", "100"));
  await page.getByRole("button", { name: BOT }).first().click();
  await page.getByRole("button", { name: START }).click();
  await expect(page.getByRole("button", { name: ROLL })).toBeVisible(NET);
  await page.getByRole("button", { name: MENU }).click();
  const item = page.getByRole("button", { name: SETTINGS });
  for (let i = 0; i < 30; i++) {
    if (await item.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(item).toBeFocused();
  await page.keyboard.press("Enter");
  const language = page.getByRole("combobox", { name: LANGUAGE });
  await expect(language).toBeVisible();
  expect((await game(page)).rolls).toBe(0);
  for (const [lang, chess] of [
    ["tr", "Satranç"],
    ["en", "Chess"],
  ]) {
    await language.selectOption(lang);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await page.keyboard.press("Escape");
    await siteMenu(page).click();
    await expect(
      page.locator(".games button", { hasText: chess }).first(),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: MENU }).click();
    await item.click();
  }
});
