import { expect, test } from "./test";
import { MENU, NET, NEXT, againstBot, drawn, room, sitDown } from "./seats";

// Chess at the table, on the checkers' board: two browsers, or one against
// the bot. Its state through the dev-only window.chess.
const game = (page) => page.evaluate(() => window.chess?.get());
const at = (sq) => (8 - sq[1]) * 8 + sq.charCodeAt(0) - 97;
const square = (page, sq) => page.locator(`.ck-square[data-at="${at(sq)}"]`);

// `page` moves, e2e4, seen by `other` too
async function move(page, other, m) {
  const { n } = (await game(page)).last;
  await square(page, m.slice(0, 2)).click();
  await drawn(page);
  await square(page, m.slice(2)).click();
  await expect.poll(async () => (await game(other)).last.n, NET).toBe(n + 1);
  await drawn(other);
}

test("mate wins: said and scored on both pages, then sides change for a new game @sizes", async ({
  browser,
}, info) => {
  const at = room("chess");
  const white = await sitDown(browser, info, at, "chess", "Ayşe", 0);
  const black = await sitDown(browser, info, at, "chess", "Bora", 1);
  await expect.poll(() => game(white), NET).toBeTruthy();
  await expect.poll(() => game(black), NET).toBeTruthy();
  await move(white, black, "f2f3");
  await move(black, white, "e7e5");
  await move(white, black, "g2g4");
  await move(black, white, "d8h4");
  for (const page of [white, black]) {
    await expect(page.locator(".ck-said")).toHaveText(/Bora/);
    await expect(page.locator(".ck-square.check")).toHaveCount(1);
  }
  await expect(white.locator(".tb-points")).toHaveText(["1", "0"]); // the far side first
  await white.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await game(black)).last.kind, NET).toBe("new");
  // Bora's white now, their score with them
  expect((await game(black)).score).toEqual([1, 0]);
});

test("a pawn on the last row becomes what's picked, or stays @sizes", async ({
  browser,
}, info) => {
  const page = await againstBot(browser, info, room("chess"), "chess");
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  await page.evaluate(() => {
    const g = window.chess.get();
    const cells = Array(64).fill(null);
    cells[8] = { id: 1, seat: 0, kind: "p" };
    cells[63] = { id: 2, seat: 0, kind: "k" };
    cells[23] = { id: 3, seat: 1, kind: "k" };
    window.chess.set({ ...g, cells, castle: [], turn: 0 });
  });
  await drawn(page);
  const ask = page.getByRole("dialog");
  const go = async () => {
    await square(page, "a7").click();
    await drawn(page);
    await square(page, "a8").click();
    await expect(ask.getByRole("button")).toHaveCount(4);
  };
  await go();
  for (const b of await ask.getByRole("button").all()) {
    const box = await b.boundingBox();
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  // left where it was: on Escape, or a tap beside
  await page.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  await go();
  await page.locator(".cs-becomes").click({ position: { x: 5, y: 5 } });
  await expect(ask).toHaveCount(0);
  expect((await game(page)).cells[8].kind).toBe("p");
  // the arrows, and Space on the third along: the bishop's before the knight
  await go();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect.poll(async () => (await game(page)).cells[0]?.kind).toBe("b");
});

test("a bot answers, a move of a piece that's pinned is told why, and ⋯ resigns", async ({
  browser,
}, info) => {
  const page = await againstBot(browser, info, room("chess"), "chess");
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  await square(page, "e2").click();
  await drawn(page);
  await square(page, "e4").click();
  await expect.poll(async () => (await game(page)).last.n).toBe(3);
  await page.evaluate(() => {
    const g = window.chess.get();
    const cells = Array(64).fill(null);
    cells[60] = { id: 1, seat: 0, kind: "k" };
    cells[52] = { id: 2, seat: 0, kind: "n" };
    cells[4] = { id: 3, seat: 1, kind: "r" };
    cells[0] = { id: 4, seat: 1, kind: "k" };
    window.chess.set({ ...g, cells, castle: [], turn: 0 });
  });
  await drawn(page);
  await square(page, "e2").click();
  await expect(
    page.getByText(
      /^(That would leave your king in check|Bu hamle şahını açıkta bırakır)$/,
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: /^(Resign|Terk et)$/ }).click();
  await page.locator("button.armed").click();
  await expect.poll(async () => (await game(page)).winner?.seat).toBe(1);
  expect((await game(page)).score).toEqual([0, 1]);
});
