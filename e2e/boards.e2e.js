import { expect, test } from "./test";
import {
  NET,
  NEXT,
  START,
  againstBot,
  around,
  room,
  setState,
  sitDown,
  stateOf,
} from "./seats";

// Nine men's morris, the wall race and Hangman, each played by its own
// presses at every size
const two = async (browser, info, game) => {
  const at = room(game);
  const ayse = await sitDown(browser, info, at, game, "Ayşe", 0);
  const bora = await sitDown(browser, info, at, game, "Bora", 1);
  for (const page of [ayse, bora])
    await expect
      .poll(() => page.evaluate((g) => window[g].get()?.players, game), NET)
      .toHaveLength(2);
  await expect
    .poll(async () => (await stateOf(ayse, game)).players.every(Boolean), NET)
    .toBe(true);
  return [ayse, bora];
};

test("morris: three in a row take a piece, and the last but two win @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await two(browser, info, "morris");
  const point = (page, i) => page.locator(`[data-point="${i}"]`);
  // a piece put down by each
  const cells = Array(24).fill(null);
  await setState(ayse, "morris", { cells, hand: [9, 9], turn: 0 });
  await point(ayse, 0).click();
  await expect
    .poll(async () => (await stateOf(bora, "morris")).turn, NET)
    .toBe(1);
  await point(bora, 9).click();
  await expect
    .poll(async () => (await stateOf(ayse, "morris")).cells[9], NET)
    .toBe(1);
  // all down: one of Ayşe's three from a mill, Bora down to three
  const laid = cells.map((_, i) =>
    [0, 1, 3, 20].includes(i) ? 0 : [9, 12, 23].includes(i) ? 1 : null,
  );
  await setState(ayse, "morris", { cells: laid, hand: [0, 0], turn: 0 });
  await point(ayse, 3).click();
  await point(ayse, 2).click();
  await expect
    .poll(async () => (await stateOf(ayse, "morris")).taking)
    .toBeTruthy();
  await point(ayse, 12).click();
  await expect
    .poll(async () => (await stateOf(bora, "morris")).winner?.seat, NET)
    .toBe(0);
  await ayse.getByRole("button", { name: NEXT }).click();
  await expect
    .poll(async () => (await stateOf(ayse, "morris")).turn)
    .not.toBe(null);
});

test("morris: a bot answers", async ({ browser }, info) => {
  const page = await againstBot(browser, info, room("morris"), "morris");
  await expect
    .poll(() => page.evaluate(() => window.morris.get()?.turn))
    .toBe(0);
  await page.locator('[data-point="4"]').click();
  await expect
    .poll(async () => (await stateOf(page, "morris")).cells.filter(Boolean))
    .toEqual([1]);
});

test("wall race: a wall across the way, a step, and the far side reached @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await around(browser, info, "wallrace", {
    others: ["Bora"],
  });
  const race = (page) => stateOf(page, "wallrace");
  await setState(ayse, "wallrace", { turn: 0 });
  const [x, y] = (await race(ayse)).pawns[1];
  // a finger's first tap shows the wall, its second builds it
  const groove = ayse.locator(`[data-groove="h${x}-${y === 0 ? 0 : y - 1}"]`);
  if (info.project.use.hasTouch) {
    await groove.tap();
    await expect(ayse.locator(".wr-wall.aim")).toHaveCount(1);
    expect((await race(ayse)).walls).toEqual([]);
    // on the wall itself, pulsing there
    const { x, y, width, height } = await groove.boundingBox();
    await ayse.touchscreen.tap(x + width / 2, y + height / 2);
  } else await groove.click();
  await expect.poll(async () => (await race(bora)).walls, NET).toHaveLength(1);
  // Bora goes round it, a step aside
  await bora.locator(`[data-square="${x - 1}-${y}"]`).click(NET);
  await expect
    .poll(async () => (await race(ayse)).pawns[1], NET)
    .not.toEqual([x, y]);
  // Ayşe a step from the far side
  const now = await race(ayse);
  await setState(ayse, "wallrace", {
    turn: 0,
    walls: [],
    pawns: now.pawns.with(0, [2, 1]),
  });
  await ayse.locator('[data-square="2-0"]').click();
  await expect.poll(async () => (await race(bora)).winners, NET).toEqual([0]);
  const { id, start } = await race(ayse);
  await ayse.getByRole("button", { name: NEXT }).click();
  // the games won go on into the next one, which the other starts
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(async () => (await race(bora))?.id ?? id, NET).not.toBe(id);
  const next = await race(bora);
  expect(next.score.slice(0, 2)).toEqual([1, 0]);
  expect(next.turn).toBe(1 - start);
});

test("hangman: a word thought of stays its thinker's, found letter by letter @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await two(browser, info, "hangman");
  await setState(ayse, "hangman", {
    thinks: 0,
    turn: 0,
    word: null,
    tried: [],
    mode: "en",
  });
  await ayse.locator(".hm-think input").fill("tea");
  await ayse.locator(".hm-think button").click();
  const key = (l) =>
    bora.locator(".hm-keys button").filter({ hasText: new RegExp(`^${l}$`) });
  await expect(key("T")).toBeEnabled(NET);
  // Bora sees none of it, Ayşe all
  await expect(bora.locator(".hm-letter")).toHaveCount(0);
  await expect(ayse.locator(".hm-letter")).toHaveCount(3);
  await key("T").click();
  await key("X").click();
  await expect(ayse.locator(".hm-missed")).toHaveText("X", NET);
  await expect(bora.locator(".hm-letter")).toHaveText(["T"]);
  await key("E").click();
  await key("A").click();
  await expect
    .poll(async () => (await stateOf(ayse, "hangman")).winner?.seat, NET)
    .toBe(1);
  await ayse.getByRole("button", { name: NEXT }).click();
  // and it's Bora's to think of one
  await expect(bora.locator(".hm-think input")).toBeVisible(NET);
});
