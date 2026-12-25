import { expect, test } from "./test";
import {
  NET,
  NEXT,
  againstBot,
  bothSides,
  enter,
  help,
  movedOnReload,
  pick,
  room,
  settings,
  sitDown,
} from "./seats";

// Go at the table: two browsers, or one device playing both sides. Its
// state through the dev-only window.go.
const PASS = /^(Pass|Pas)$/;
const BOARD = /^(Board|Tahta)/;
const game = (page) => page.evaluate(() => window.go?.get());
const point = (page, row, col) => page.locator(`[data-at="${row * 9 + col}"]`);
const stones = async (page) =>
  (await game(page)).stones.filter((s) => s !== null).length;

async function twoPlayers(browser, info) {
  const at = room("go");
  const black = await sitDown(browser, info, at, "go", "Ayşe", 0);
  const white = await sitDown(browser, info, at, "go", "Bora", 1);
  await expect.poll(() => game(black), NET).toBeTruthy();
  await expect.poll(() => game(white), NET).toBeTruthy();
  return { black, white };
}

// stones put in turn, each seen on the other page
async function moves(black, white, ...list) {
  for (const [i, [row, col]] of list.entries()) {
    const [page, other] = i % 2 ? [white, black] : [black, white];
    const n = (await game(page)).last.n;
    await point(page, row, col).click();
    await expect.poll(async () => (await game(other)).last.n, NET).toBe(n + 1);
  }
}

test("a capture, a ko refused, two passes: counted on both pages @sizes", async ({
  browser,
}, info) => {
  const { black, white } = await twoPlayers(browser, info);
  // black takes white's (1,1) with (1,2): the ko shape
  await moves(
    black,
    white,
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
    [2, 1],
    [2, 2],
    [8, 8],
    [1, 3],
    [1, 2],
  );
  expect((await game(white)).taken).toEqual([1, 0]);
  await expect(white.locator(".go-stone.going, .go-stone")).not.toHaveCount(0);
  // retaking at once is refused, said to white
  await point(white, 1, 1).click();
  await expect(white.locator("[role=status]")).toHaveText(/Ko/);
  expect(await stones(white)).toBe(8);
  // two passes: over, white ahead by komi and more
  await white.getByRole("button", { name: PASS }).click();
  await expect(black.locator(".go-own")).not.toHaveCount(0, NET);
  await black.getByRole("button", { name: PASS }).click();
  for (const page of [black, white]) {
    await expect.poll(async () => (await game(page)).winner, NET).toBeTruthy();
    await expect(page.locator(".go-said")).toHaveCount(1);
  }
  const { winner, area } = await game(black);
  expect(area[1] - area[0]).toBe(winner.seat ? winner.by : -winner.by);
  const points = winner.seat ? ["1", "0"] : ["0", "1"];
  await expect(black.locator(".tb-points")).toHaveText(points);
  await white.getByRole("button", { name: NEXT }).click();
  await expect.poll(() => stones(black), NET).toBe(0);
});

// P passes, on your turn only; N deals the next game once it's over, the
// two changing colours, each one's score going with them
test("keys: P passes on your turn, N deals the next game", async ({
  browser,
}, info) => {
  const { black, white } = await twoPlayers(browser, info);
  await white.keyboard.press("p");
  expect((await game(white)).passes).toBeFalsy();
  await black.keyboard.press("p");
  await expect.poll(async () => (await game(white)).passes, NET).toBe(1);
  await white.keyboard.press("p");
  await expect.poll(async () => (await game(black)).winner, NET).toBeTruthy();
  const { id } = await game(black);
  await black.keyboard.press("n");
  await expect.poll(async () => (await game(white)).id, NET).not.toBe(id);
  // white won by komi: black now, and first to move
  expect((await game(white)).score).toEqual([1, 0]);
  await expect(
    black.locator(".tb-plate", { hasText: "Bora" }).locator(".tb-points"),
  ).toHaveText("1", NET);
  await point(white, 4, 4).click();
  await expect.poll(async () => (await game(black)).stones[40], NET).toBe(0);
  await point(black, 4, 5).click();
  await expect.poll(async () => (await game(white)).stones[41], NET).toBe(1);
});

test("a reload shows the board as it is: no stone coming down", async ({
  browser,
}, info) => {
  const { black, white } = await twoPlayers(browser, info);
  await moves(black, white, [4, 4], [4, 5]);
  const most = await movedOnReload(white, ".go-stone", () =>
    expect(white.locator(".go-stone")).toHaveCount(2, NET),
  );
  expect(most).toBe(0);
});

test("one device, face to face: a word to each, the far side turned", async ({
  browser,
}, info) => {
  const page = await sitDown(browser, info, room("go"), "go", "Ayşe", 0);
  await bothSides(page, true);
  await expect.poll(() => game(page), NET).toBeTruthy();
  await point(page, 4, 4).click();
  // white's turn: white's bowl passes, on white's side, turned to white
  await expect(page.locator(".go-side.far.over")).toHaveCount(1);
  await expect(page.locator(".go-side.far button.go-bowl")).toHaveCount(1);
  await page.getByRole("button", { name: PASS }).click();
  await expect(page.locator(".go-said")).toHaveCount(2);
  // white takes the pass back, at white's side
  await page.locator(".go-side.far .tb-undo").click();
  expect((await game(page)).passes).toBe(0);
});

test("a 13×13 board, picked in the table's settings", async ({
  browser,
}, info) => {
  const page = await sitDown(browser, info, room("go"), "go", "Ayşe", 0);
  await bothSides(page, false);
  await expect.poll(() => game(page), NET).toBeTruthy();
  await settings(page);
  await page.getByRole("combobox", { name: BOARD }).selectOption("13");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await game(page)).stones.length).toBe(169);
  await expect(page.locator(".go-point")).toHaveCount(169);
  // the far corner, on the bigger board
  await page.locator('[data-at="168"]').click();
  expect((await game(page)).stones[168]).toBe(0);
});

test("a bot answers each stone", async ({ browser }, info) => {
  const page = await againstBot(browser, info, room("go"), "go");
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  await point(page, 4, 4).click();
  await expect.poll(() => stones(page)).toBe(2);
  expect((await game(page)).turn).toBe(0);
});

test("? in the corner: how to play, closed by a tap outside", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("go"), "go", "Ayşe");
  await help(page).click();
  await expect(page.getByRole("dialog")).toContainText(/7[.,]5/);
  await page.mouse.click(5, 300);
  await expect(page.locator(".how-to")).toHaveCount(0);
});

// pinned, How to play stays while the table's played, till × or ?; no pin
// where the card covers the table
test("? pinned stays open while you play @sizes", async ({ browser }, info) => {
  const page = await againstBot(browser, info, room("go"), "go");
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  await help(page).click();
  const pin = page.getByRole("button", { name: /^(Keep it open|Açık tut)$/ });
  if (info.project.name !== "desktop") return expect(pin).toBeHidden();
  await pin.click();
  await point(page, 4, 4).click();
  await expect.poll(() => stones(page)).toBe(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".how-to")).toHaveCount(1);
  await help(page).click();
  await expect(page.locator(".how-to")).toHaveCount(0);
  // opened again, not pinned
  await help(page).click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
});

// a game that crashes (its shared state, broken here on purpose) shows the
// error in its place, the menu still there to take the room elsewhere
test("a game that crashes leaves the menu to go elsewhere", async ({
  browser,
}, info) => {
  const page = await sitDown(browser, info, room("go"), "go", "Ayşe", 0);
  await page.evaluate(() => window.go.set({ broken: true }));
  const plate = page.locator("#error-page");
  await expect(plate).toContainText("Something went wrong at this table");
  // tried again, it's as broken
  await plate.getByRole("button", { name: "Try again" }).click();
  await expect(plate).toBeVisible();
  // nothing here tells us of it: its own words are there, to do it with
  await expect(plate.locator("q")).not.toBeEmpty();
  await plate.getByRole("button", { name: "Another game" }).click();
  await page
    .locator(".site-menu .games")
    .getByRole("button", { name: "Backgammon" })
    .click();
  await expect(page.locator(".bg-board")).toBeVisible();
});

// the site's buttons, from the first frame they're drawn in till the table's
// row has them: one place, one size, one look
test("the buttons at the top left stay put while a room loads @sizes", async ({
  browser,
}, info) => {
  const looks = () => {
    window.looks = new Set();
    // as painted: an observer made last is told last, after Okey's own has
    // sized the table (Okey/Board.jsx)
    const look = (_, seen) => {
      seen.disconnect();
      for (const b of document.querySelectorAll(".menu-toggle")) {
        const { x, y, width, height } = b.getBoundingClientRect();
        const { backgroundColor } = getComputedStyle(b);
        if (width)
          window.looks.add(
            [...[x, y, width, height].map(Math.round), backgroundColor].join(),
          );
      }
      next();
    };
    const next = () =>
      requestAnimationFrame(() =>
        new ResizeObserver(look).observe(document.documentElement),
      );
    next();
  };
  const page = await enter(browser, info, room("go"), "okey", "Ayşe", looks);
  await expect(page.locator(".top-row")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => [...window.looks])).toHaveLength(1);
});

// and so does one that can't be loaded (the network gone just then)
test("a game that can't load leaves the menu to go elsewhere", async ({
  browser,
}, info) => {
  const page = await sitDown(browser, info, room("go"), "go", "Ayşe", 0);
  await page.route("**/Components/Backgammon/index.jsx*", (r) => r.abort());
  await pick(page, /^(Backgammon|Tavla)$/);
  const plate = page.locator("#error-page");
  await expect(plate).toContainText("This game couldn't be loaded");
  await pick(page, /^(Chess|Satranç)$/);
  await expect(page.locator(".top-row")).toBeVisible();
  await expect(page.locator("#error-page")).toHaveCount(0);
  // or tried again, once the network's back: loaded, the room still at it
  await pick(page, /^(Backgammon|Tavla)$/);
  await expect(plate).toBeVisible();
  await page.unroute("**/Components/Backgammon/index.jsx*");
  await plate.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".bg-board")).toBeVisible(NET);
});

// pages open since before a deploy, the game's file gone from the site: each
// reloads into the new build by itself, all at once, and the room is still
// at the game picked
test("a game gone with a deploy is loaded by a reload", async ({
  browser,
}, info) => {
  const { black, white } = await twoPlayers(browser, info);
  const loads = [0, 0];
  for (const [i, page] of [black, white].entries()) {
    page.on("load", () => loads[i]++);
    await page.route("**/Components/Backgammon/index.jsx*", (r) =>
      loads[i] ? r.continue() : r.abort(),
    );
    await page.route("**/version.json", (r) =>
      r.fulfill({ json: { build: 9 } }),
    );
  }
  await pick(black, /^(Backgammon|Tavla)$/);
  for (const page of [black, white])
    await expect(page.locator(".bg-board")).toBeVisible(NET);
  expect(loads).toEqual([1, 1]);
});
