import { expect, test } from "./test";
import { NET, NEXT, againstBot, drawn, room, sitDown } from "./seats";

// Dots and boxes, and SOS, on Tic-tac-toe's paper: two browsers, or one
// against the bot. Their state through the dev-only window.dots, window.sos.
const game = (page, name) => page.evaluate((n) => window[n]?.get(), name);

async function two(browser, info, name) {
  const at = room(name);
  const blue = await sitDown(browser, info, at, name, "Ayşe", 0);
  const red = await sitDown(browser, info, at, name, "Bora", 1);
  await expect.poll(() => game(blue, name), NET).toBeTruthy();
  await expect.poll(() => game(red, name), NET).toBeTruthy();
  return [blue, red];
}

// `page` does `what`, seen on `other` too
async function seen(page, other, name, what) {
  const { n } = (await game(page, name)).last;
  await what();
  const now = async () => (await game(other, name)).last.n;
  await expect.poll(now, NET).toBe(n + 1);
  await drawn(other);
}

test("dots and boxes: a box closed is its closer's, who draws again; the most win @sizes", async ({
  browser,
}, info) => {
  const [blue, red] = await two(browser, info, "dots");
  const line = (page, i) => page.locator(`[data-line="${i}"]`);
  // the top left box's four: 0 across the top, 5 its foot, 30 and 31 down
  for (const [k, i] of [0, 5, 30, 31].entries()) {
    const [page, other] = k % 2 ? [red, blue] : [blue, red];
    await seen(page, other, "dots", () => line(page, i).click());
  }
  for (const page of [blue, red]) {
    await expect(page.locator(".db-box")).toHaveCount(1);
    expect((await game(page, "dots")).turn).toBe(1);
  }
  await red.getByRole("button", { name: /^(Undo|Geri al)$/ }).click();
  await expect(blue.locator(".db-box")).toHaveCount(0, NET);
  // all but the last line drawn, 12 boxes each: it's red's
  await blue.evaluate(() => {
    const g = window.dots.get();
    const boxes = g.boxes.map((_, i) => (i === 24 ? null : i % 2));
    const lines = g.lines.map((_, i) => (i === 59 ? null : i % 2));
    const last = { n: g.last.n + 1, kind: "undo" };
    window.dots.set({ ...g, boxes, lines, turn: 1, back: null, last });
  });
  await expect(red.locator(".db-line")).toHaveCount(59, NET);
  await line(red, 59).click();
  for (const page of [blue, red]) {
    await expect(page.locator(".tt-margin p")).toHaveText(/Bora/, NET);
  }
  await blue.getByRole("button", { name: NEXT }).click();
  await expect(red.locator(".db-line")).toHaveCount(0, NET);
});

test("dots and boxes: under the pointer, the line it would draw", async ({
  browser,
}, info) => {
  const [blue] = await two(browser, info, "dots");
  const ink = () =>
    blue
      .locator('[data-line="8"] + .db-would')
      .evaluate((el) => getComputedStyle(el).stroke);
  expect(await ink()).toBe("rgba(0, 0, 0, 0)");
  await blue.locator('[data-line="8"]').hover();
  await expect.poll(ink).toBe("rgba(31, 61, 153, 0.35)");
});

test("SOS: the letter picked is written, S-O-S is its maker's, who writes again @sizes", async ({
  browser,
}, info) => {
  const [blue, red] = await two(browser, info, "sos");
  const cell = (page, i) => page.locator(`[data-cell="${i}"]`);
  const pick = (page, l) => page.getByRole("radio", { name: l });
  const box = await pick(blue, "O").boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await seen(blue, red, "sos", () => cell(blue, 7).click());
  await pick(red, "O").click();
  await drawn(red);
  await seen(red, blue, "sos", () => cell(red, 8).click());
  // by its key too
  await blue.keyboard.press("o");
  await expect(pick(blue, "O")).toBeChecked();
  await blue.keyboard.press("s");
  await expect(pick(blue, "S")).toBeChecked();
  await seen(blue, red, "sos", () => cell(blue, 9).click());
  for (const page of [blue, red]) {
    await expect(page.locator(".so-made")).toHaveCount(1);
    expect((await game(page, "sos")).turn).toBe(0);
  }
  // only the one writing has the letters
  await expect(pick(red, "O")).toHaveCount(0);
});

for (const name of ["dots", "sos"]) {
  test(`a bot answers at ${name}`, async ({ browser }, info) => {
    const page = await againstBot(browser, info, room(name), name);
    await expect.poll(async () => (await game(page, name))?.turn, NET).toBe(0);
    await page
      .locator(name === "dots" ? '[data-line="0"]' : '[data-cell="0"]')
      .click();
    await expect.poll(async () => (await game(page, name)).last.n).toBe(3);
    expect((await game(page, name)).turn).toBe(0);
  });
}
