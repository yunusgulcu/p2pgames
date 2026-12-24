import { expect, test } from "./test";
import { BOT, MENU, NET, START, enter, reopen, room, settings } from "./seats";

// Tombala at the table: players who cover their own cards and call, and a
// page that only watches, as a TV would. Its state through the
// dev-only window.tombala.
const game = (page) => page.evaluate(() => window.tombala?.get());
// the ball's number, its keycap (B) beside it in its text
const ball = (n) => new RegExp(`^${n}(?!\\d)`);
// the roll for who starts on, as on the site (useRoll.js): this table has
// no turns, so none is rolled and Start deals
const rolls = () => (sessionStorage.roll = "1");
const LINE = /^(Line!|Çinko!)$/;
const DRAW = /^(Draw a number|Sayı çek)$/;
const STAND = /^(Stand|Kalk)$/;
const NOT_YET = /^(Not yet!|Henüz değil!)$/;
// a card picked from the spread: a seat taken, no plates to sit at
const pick = (page, k) => page.locator(".tm-pick").nth(k);
const cell = (page, n) =>
  page.locator(".tm-card.mine .tm-num").getByText(String(n), { exact: true });
// the cage's crank: taken left of its axle, over the cage, and dragged
// round, as a hand would, a twelfth of a turn a moment, from the twelfth
// `from` to `to`, not let go
const crank = async (page, from, to) => {
  const cage = page.locator(".tm-cage");
  const box = await cage.boundingBox();
  const [fx, fy] = (await cage.getAttribute("data-axle")).split(" ");
  const x = box.x + box.width * fx;
  const y = box.y + box.height * fy;
  const r = box.width * 0.4;
  const at = (k) => {
    const a = Math.PI + (k / 12) * 2 * Math.PI;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  };
  if (!from) {
    await page.mouse.move(...at(0));
    await page.mouse.down();
  }
  for (let k = from + 1; k <= to; k++) {
    await page.mouse.move(...at(k));
    // drawn, however slow the page, before it goes on
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
};
// numbers out of the bag, as though drawn
const drawn = (page, numbers) =>
  page.evaluate((numbers) => {
    const g = window.tombala.get();
    const n = g.last.n + 1;
    const number = numbers.at(-1);
    window.tombala.set({
      ...g,
      drawn: numbers,
      last: { n, kind: "draw", number, seat: 0 },
    });
  }, numbers);

test("a card is its player's till they call; a call, wrong then right, is checked on every page, the first line taken @sizes", async ({
  browser,
}, info) => {
  const at = room("tombala");
  const ayse = await enter(browser, info, at, "tombala", "Ayşe", rolls);
  // her card picked from the spread: hers on Bora's page too, not his to
  // take, and dealt to her
  await pick(ayse, 3).click();
  await expect(pick(ayse, 3)).toHaveAttribute("aria-pressed", "true");
  const numbers = await pick(ayse, 3).locator(".tm-num").allTextContents();
  const bora = await enter(browser, info, at, "tombala", "Bora", rolls);
  await expect(pick(bora, 3)).toBeDisabled(NET);
  // tapped again it's put back, free on both pages, the only way to stand
  // here: ⋯ has none
  await pick(ayse, 3).click();
  await expect(pick(bora, 3)).toBeEnabled(NET);
  await expect(pick(ayse, 3)).toHaveAttribute("aria-pressed", "false");
  await pick(ayse, 3).click();
  await expect(pick(bora, 3)).toBeDisabled(NET);
  await ayse.getByRole("button", { name: MENU }).click();
  await expect(ayse.locator(".table-menu")).toBeVisible();
  await expect(ayse.getByRole("button", { name: STAND })).toHaveCount(0);
  await ayse.keyboard.press("Escape");
  // told to pick one, with her at the table already, till he has
  await expect(bora.locator(".tm-pick")).toHaveCount(10);
  await expect(bora.locator(".tm-ask")).toBeVisible();
  await expect(ayse.locator(".tm-ask")).toHaveCount(0);
  await pick(bora, 0).click();
  await expect(bora.locator(".tm-ask")).toHaveCount(0);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  await expect(ayse.locator(".tm-card.mine .tm-num")).toHaveText(numbers);

  // either draws: the bag's theirs
  await bora.getByRole("button", { name: DRAW }).click();
  await expect.poll(async () => (await game(ayse)).drawn.length, NET).toBe(1);
  expect((await game(ayse)).turn).toBe(1);

  const row = (await game(ayse)).cards[0].rows[0].filter((n) => n !== null);
  await drawn(ayse, row.slice(0, 4));
  // all five covered, one by its digits typed
  for (const n of row.slice(1)) await cell(ayse, n).click();
  await ayse.keyboard.type(String(row[0]));
  await expect(ayse.locator(".tm-card.mine .tm-num.on")).toHaveCount(5);
  // a disc hides its number: dragged aside it shows, let go it's back
  const spot = await cell(ayse, row[1]).boundingBox();
  const [x, y] = [spot.x + spot.width / 2, spot.y + spot.height / 2];
  const disc = () =>
    ayse.evaluate(
      ([x, y]) => document.elementFromPoint(x, y).className === "tm-disc",
      [x, y],
    );
  expect(await disc()).toBe(true);
  await ayse.mouse.move(x, y);
  await ayse.mouse.down();
  await ayse.mouse.move(x, y - spot.height, { steps: 4 });
  await expect.poll(disc).toBe(false);
  await ayse.mouse.up();
  await expect.poll(disc).toBe(true);
  await expect(ayse.locator(".tm-card.mine .tm-num.on")).toHaveCount(5);
  // Bora sees his own card alone
  await expect(bora.locator(".tm-card")).toHaveCount(1);
  await expect(bora.locator(".tm-check")).toHaveCount(0);

  // too soon: why to her alone, her card checked on both pages
  await ayse.getByRole("button", { name: LINE }).click();
  await expect(ayse.locator("[role=status]")).toHaveText(
    `${row[4]} ${info.project.use.locale === "tr-TR" ? "henüz çekilmedi" : "hasn't been drawn"}`,
  );
  for (const page of [ayse, bora]) {
    const check = page.locator(".tm-check");
    await expect(check.locator(".tm-verdict")).toHaveText(NOT_YET, NET);
    await expect(check.locator(".tm-caller")).toHaveText("Ayşe");
    await expect(check.locator(".tm-num.wrong")).toHaveText(String(row[4]));
  }
  expect((await game(ayse)).prizes).toHaveLength(0);

  // the next number closes the check; then called right
  await drawn(ayse, row);
  await expect(bora.locator(".tm-check")).toHaveCount(0, NET);
  await ayse.getByRole("button", { name: LINE }).click();
  for (const page of [ayse, bora]) {
    await expect
      .poll(async () => (await game(page)).prizes[0]?.seats, NET)
      .toEqual([0]);
    await expect(page.locator(".tm-prizes .taken")).toHaveAttribute(
      "title",
      "Ayşe",
    );
    const check = page.locator(".tm-check");
    await expect(check.locator(".tm-verdict")).toHaveText(
      /^(First line!|Birinci çinko!)$/,
    );
    await expect(check.locator(".tm-num.full")).toHaveCount(5);
  }
  // a tap closes it, on that page alone, once it's been up five seconds
  await bora.locator(".tm-prizes").click();
  await expect(bora.locator(".tm-check")).toHaveCount(1);
  await expect(async () => {
    await bora.locator(".tm-prizes").click();
    await expect(bora.locator(".tm-check")).toHaveCount(0, { timeout: 200 });
  }).toPass();
  await expect(ayse.locator(".tm-check")).toHaveCount(1);
  // Bora's card has no full row: his checked on hers
  await bora.getByRole("button", { name: LINE }).click();
  await expect(bora.locator("[role=status]")).toHaveText(
    /^(Not two full rows yet|Henüz iki dolu sıran yok)$/,
  );
  await expect(ayse.locator(".tm-check .tm-caller")).toHaveText("Bora", NET);
});

test("a page that doesn't sit is the room's TV: the board of ninety, the cage turned live by a crank, no card till a call's checked", async ({
  browser,
}, info) => {
  test.slow();
  const at = room("tombala");
  // the cages the SVG one, as their WebGL's software
  const ayse = await enter(browser, info, at, "tombala", "Ayşe");
  await pick(ayse, 0).click();
  const bora = await enter(browser, info, at, "tombala", "Bora");
  await expect(pick(bora, 0)).toBeDisabled(NET);
  await pick(bora, 1).click();
  await bora.getByRole("button", { name: START }).click();
  await expect.poll(() => game(ayse), NET).toBeTruthy();
  const tv = await enter(browser, info, at, "tombala", "TV");
  await expect(tv.locator(".tm-pano")).toHaveCount(1, NET);
  await expect(tv.locator(".tm-card")).toHaveCount(0);
  // the crank turned half way: the TV's drum turns with it
  await crank(ayse, 0, 6);
  const turned = () =>
    tv.locator(".tm-drum").evaluate((g) => parseFloat(g.style.rotate) || 0);
  await expect.poll(turned, NET).toBeGreaterThan(60);
  // once round and down again a ball drops in the holder; let go there, the
  // drum brings it to the top, where it comes out
  await crank(ayse, 6, 20);
  expect((await game(ayse)).drawn).toHaveLength(0);
  await ayse.mouse.up();
  await expect.poll(async () => (await game(ayse)).drawn.length, NET).toBe(1);
  const [first] = (await game(ayse)).drawn;
  await expect(tv.locator(".tm-ball")).toHaveText(ball(first), NET);
  await expect(tv.locator(".tm-pano li.last")).toHaveText(String(first));
  // one more by a tap, right after: the cage turns itself longer for it, and
  // it's shown nowhere till that's done
  await ayse.getByRole("button", { name: DRAW }).click();
  await expect.poll(async () => (await game(tv)).drawn.length, NET).toBe(2);
  expect((await game(tv)).last.spin).toBeGreaterThan(5000);
  await expect(tv.locator(".tm-ball")).toHaveText(ball(first));
  await ayse.getByRole("button", { name: LINE }).click();
  await expect(tv.locator(".tm-check .tm-verdict")).toHaveText(NOT_YET, NET);
  await expect(tv.locator(".tm-check .tm-card")).toHaveCount(1);
  // the 3D cage's crank turned too: a little, a frame of it taking a second
  // in software
  await ayse.addInitScript(() => (window.cage3d = true));
  await ayse.setViewportSize({ width: 667, height: 320 });
  await ayse.reload();
  await expect(ayse.locator("canvas.tm-cage")).toHaveCount(1, NET);
  await expect(ayse.getByRole("button", { name: DRAW })).toBeEnabled(NET);
  const was = await turned();
  await crank(ayse, 0, 3);
  await expect
    .poll(async () => Math.abs((await turned()) - was), NET)
    .toBeGreaterThan(20);
});

test("bots take cards, cover and call by themselves, and a game with them goes on after the site's closed @sizes", async ({
  browser,
}, info) => {
  const page = await enter(
    browser,
    info,
    room("tombala"),
    "tombala",
    "Ayşe",
    rolls,
  );
  await pick(page, 1).click();
  const bot = page.getByRole("button", { name: BOT });
  const { width, height } = page.viewportSize();
  for (const n of [2, 3]) {
    await bot.click();
    await expect(page.locator(".tm-pick .tb-face")).toHaveCount(n);
  }
  // each a card nobody else has, none of it off the screen
  await expect(pick(page, 1)).toHaveAttribute("aria-pressed", "true");
  for (const button of [bot, page.getByRole("button", { name: START })]) {
    const box = await button.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.9);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  await page.getByRole("button", { name: START }).click();
  await expect.poll(() => game(page), NET).toBeTruthy();
  const { cards } = await game(page);
  const row = (s, r) => cards[s].rows[r].filter((n) => n !== null);

  // the first bot's row out: it calls the first line, in its own time
  await page.evaluate(() => sessionStorage.setItem("botPace", "100"));
  await drawn(page, row(1, 0));
  await expect
    .poll(async () => (await game(page)).prizes.map((p) => p.seats), NET)
    .toEqual([[1]]);
  await expect(page.locator(".tm-check .tm-caller")).toContainText("🤖");
  // a prize's check goes at Escape, once it's been cheered
  await expect(async () => {
    await page.keyboard.press("Escape");
    await expect(page.locator(".tm-check")).toHaveCount(0, { timeout: 200 });
  }).toPass(NET);
  const own = row(0, 0)[0];
  await cell(page, own).click();
  await expect(page.locator(".tm-card.mine .tm-num.on")).toHaveCount(1);

  // back with the bots, her cover, and no call shown again
  const back = await reopen(page, "tombala", "Ayşe");
  await expect(back.locator(".tm-card.mine .tm-num.on")).toHaveText([
    String(own),
  ]);
  await back.waitForTimeout(500);
  await expect(back.locator(".tm-check")).toHaveCount(0);
  await drawn(
    back,
    cards[2].rows.flat().filter((n) => n !== null),
  );
  await expect.poll(async () => (await game(back)).winners, NET).toEqual([2]);
});

test("how far apart the draws are is the table's to pick", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("tombala"), "tombala", "Ayşe");
  const gap = page.getByLabel(/^(Between two draws|İki çekiliş arası)/);
  await settings(page);
  await expect(gap).toHaveValue("10");
  await gap.selectOption("20");
  await page.keyboard.press("Escape");
  await pick(page, 3).click();
  await page.getByRole("button", { name: BOT }).first().click();
  await page.getByRole("button", { name: START }).click();
  await expect.poll(async () => !!(await game(page)), NET).toBe(true);
  await page.getByRole("button", { name: DRAW }).click();
  // the first by itself, the next the picked time after it
  await expect.poll(async () => (await game(page)).drawn.length).toBe(1);
  const [first] = (await game(page)).drawn;
  await expect(page.locator(".tm-ball")).toHaveText(ball(first), NET);
  await page.getByRole("button", { name: DRAW }).click();
  await expect.poll(async () => (await game(page)).drawn.length).toBe(2);
  const { spin } = (await game(page)).last;
  expect(spin).toBeGreaterThan(15000);
  expect(spin).toBeLessThanOrEqual(20000);
});
