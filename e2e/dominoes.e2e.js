import { expect, test } from "./test";
import { BOT, NET, SIT, START, drawn, enter, room } from "./seats";
import { fits } from "./fits";

// Dominoes: two to four, two browsers or against bots. Its state through the
// dev-only window.dominoes.
const TILES = Array.from({ length: 7 }, (_, a) =>
  Array.from({ length: 7 - a }, (_, i) => `${a}${a + i}`),
).flat();
const ids = (names) => names.split(" ").map((x) => TILES.indexOf(x));
const NEXT_ROUND = /^(Next round|Sonraki el)$/;

const game = (page) => page.evaluate(() => window.dominoes?.get());
const seat = (page, s) => page.locator(".tb-seat").nth(s);
const tile = (page, name) =>
  page.locator(`.dm-hand [data-tile="${TILES.indexOf(name)}"]`);
const laid = (page) => page.locator("[data-laid]");
const sit = async (page, s) => {
  await seat(page, s).getByRole("button", { name: SIT }).click();
  await drawn(page);
};
async function set(page, hands, more = {}) {
  await page.evaluate(
    (next) => {
      const now = window.dominoes.get();
      const inIt = now.players.flatMap((id, s) => (id ? [s] : []));
      window.dominoes.set({
        ...now,
        ...next,
        hands: now.players.map((id, s) => id && next.hands[inIt.indexOf(s)]),
        last: { n: now.last.n + 1, kind: "draw", seat: 0 },
      });
    },
    { hands: hands.map(ids), turn: 0, line: [], ends: null, ...more },
  );
  await drawn(page);
}

test("dominoes: laid by a tap, at the end picked, by a drag; drawn for; the round's end @sizes", async ({
  browser,
}, info) => {
  const at = room("dominoes");
  const ayse = await enter(browser, info, at, "dominoes", "Ayşe");
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "dominoes", "Bora");
  await sit(bora, 1);
  await expect(seat(ayse, 1)).toContainText("Bora", NET);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(async () => !!(await game(bora)), NET).toBe(true);
  await set(ayse, ["35 33 56", "05 00"], { yard: ids("11 13") });
  await expect(tile(bora, "05")).toBeVisible(NET);
  // each page shows its own tiles alone
  await expect(tile(bora, "35")).toHaveCount(0);
  await tile(ayse, "35").click();
  await expect(laid(bora)).toHaveCount(1, NET);
  await tile(bora, "05").click();
  await expect(laid(ayse)).toHaveCount(2, NET);
  // 3 at the left, 0 at the right: the 3-3 fits one end, and goes there
  await tile(ayse, "56").click();
  expect((await game(ayse)).turn).toBe(0);
  await tile(ayse, "33").click();
  await expect(laid(bora)).toHaveCount(3, NET);
  expect((await game(ayse)).ends).toEqual([3, 0]);
  // one that fits both: the end tapped
  await set(ayse, ["03 56", "12"], {
    line: [{ tile: ids("03")[0] + 1, end: null }],
    ends: [0, 3],
    yard: ids("22 23"),
  });
  await tile(ayse, "03").click();
  await expect(laid(ayse)).toHaveCount(1);
  await ayse.locator('[data-end="0"]').click();
  await expect.poll(async () => (await game(ayse)).ends).toEqual([3, 3]);
  // Bora draws till one fits, 2-3 the first, and drags it there
  await expect(laid(bora)).toHaveCount(2, NET);
  await bora.locator(".dm-yard").click();
  await expect(bora.locator(".dm-hand button")).toHaveCount(2);
  const from = await tile(bora, "23").boundingBox();
  await bora.mouse.move(from.x + 10, from.y + 10);
  await bora.mouse.down();
  await bora.mouse.move(from.x - 20, from.y - 20, { steps: 3 });
  const to = await bora.locator('[data-end="1"]').boundingBox();
  await bora.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 4,
  });
  await bora.mouse.up();
  await expect.poll(async () => (await game(bora)).ends).toEqual([3, 2]);
  // Ayşe out of tiles: every dot left is hers, and the next round's start
  await set(ayse, ["26", "12 66"], {
    line: (await game(ayse)).line,
    ends: [3, 2],
    yard: [],
  });
  await tile(ayse, "26").click();
  await expect
    .poll(async () => (await game(bora)).score, NET)
    .toEqual([15, 0, 0, 0]);
  await expect(bora.locator(".dm-left li")).toHaveCount(2);
  await ayse.getByRole("button", { name: NEXT_ROUND }).click();
  await expect(bora.locator(".dm-hand button")).toHaveCount(7, NET);
  expect((await game(bora)).turn).toBe(0);
});

test("dominoes: against two bots, played by the keys, a long line and hand on the screen @sizes", async ({
  browser,
}, info) => {
  const page = await enter(
    browser,
    info,
    room("dominoes"),
    "dominoes",
    "Ayşe",
    () => {
      sessionStorage.botPace = "9999999";
    },
  );
  await sit(page, 0);
  for (let n = 2; n >= 1; n--) {
    await page.getByRole("button", { name: BOT }).last().click();
    await expect(page.getByRole("button", { name: BOT })).toHaveCount(n);
  }
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  await set(page, ["12 34", "56", "66"], { yard: ids("00 24") });
  await page.keyboard.press("ArrowRight");
  await expect(tile(page, "12")).toHaveClass(/spot-on/);
  await page.keyboard.press("Space");
  await expect(laid(page)).toHaveCount(1);
  const line = (await game(page)).line;
  // none fits: drawn for by its key, the turn still hers
  await set(page, ["34 56", "55", "66"], {
    line,
    ends: [1, 2],
    yard: ids("24 00"),
  });
  await page.keyboard.press("d");
  await expect(page.locator(".dm-hand button")).toHaveCount(3);
  await page.keyboard.press("d");
  await expect(page.locator(".dm-hand button")).toHaveCount(4);
  // twelve laid, ten in hand
  const long = "00 01 12 22 23 33 34 44 45 55 56 66";
  await set(page, ["02 03 04 05 06 13 14 15 16 24", "25", "26"], {
    line: ids(long).map((tile, i) => ({ tile, end: i ? 1 : null })),
    ends: [0, 6],
    yard: ids("35 36 46"),
  });
  await expect(laid(page)).toHaveCount(12);
  await fits(page, ".tb-seat, .top-row button, .dm-board, .dm-yard, .dm-hand");
  await fits(page, "[data-laid] .dm-body");
  await fits(page, ".dm-hand button");
  // a tile picked: a finger's size to tap at each end
  await tile(page, "06").click();
  const end = await page.locator('[data-end="1"]').boundingBox();
  expect(Math.min(end.width, end.height)).toBeGreaterThanOrEqual(44);
});
