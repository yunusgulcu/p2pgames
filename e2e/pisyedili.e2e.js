import { expect, test } from "./test";
import { BOT, NET, SIT, START, drawn, enter, room } from "./seats";
import { fits } from "./fits";

// Pis yedili: two to six, two browsers or against bots. Its state through
// the dev-only window.pisyedili.
const SUITS = "♠♥♣♦";
const RANKS = { J: 11, Q: 12, K: 13, A: 14 };
const card = (name) =>
  SUITS.indexOf(name.at(-1)) * 13 +
  (RANKS[name.slice(0, -1)] ?? Number(name.slice(0, -1))) -
  2;
const cards = (names) => names.split(" ").map(card);
const NEXT_ROUND = /^(Next round|Sonraki el)$/;
const PILE = ".py-pile .cd-card";

const game = (page) => page.evaluate(() => window.pisyedili?.get());
const seat = (page, s) => page.locator(".tb-seat").nth(s);
const mine = (page, name) =>
  page.locator(`.py-hand [data-card="${card(name)}"]`);
const sit = async (page, s) => {
  await seat(page, s).getByRole("button", { name: SIT }).click();
  await drawn(page);
};
// the round as it's wanted: the seats' hands, the last card played, the deck
// what's left of the 52
async function set(page, hands, top, more = {}) {
  const held = hands.map(cards);
  const pile = [card(top)];
  const used = [...held.flat(), ...pile];
  const deck = Array.from({ length: 52 }, (_, i) => i).filter(
    (c) => !used.includes(c),
  );
  await page.evaluate(
    (next) => {
      const now = window.pisyedili.get();
      window.pisyedili.set({
        ...now,
        ...next,
        hands: now.players.map((id, s) => id && next.hands[s]),
        last: { n: now.last.n + 1, kind: "draw", seat: 0 },
      });
    },
    {
      hands: held,
      pile,
      deck,
      suit: Math.floor(pile[0] / 13),
      turn: 0,
      ...more,
    },
  );
  await drawn(page);
}

test("pis yedili: a 7 answered by drawing, a J names its suit, out of cards ends the round @sizes", async ({
  browser,
}, info) => {
  const at = room("pisyedili");
  const ayse = await enter(browser, info, at, "pisyedili", "Ayşe");
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "pisyedili", "Bora");
  await sit(bora, 1);
  await expect(seat(ayse, 1)).toContainText("Bora", NET);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(async () => !!(await game(bora)), NET).toBe(true);
  await set(ayse, ["7♠ J♥ 2♦ 9♣", "4♠ 5♦"], "9♠");
  await expect(mine(bora, "4♠")).toBeVisible(NET);
  // each page shows its own hand alone
  await expect(mine(bora, "7♠")).toHaveCount(0);
  // one that doesn't fit stays
  await mine(ayse, "2♦").click();
  expect((await game(ayse)).turn).toBe(0);
  await mine(ayse, "7♠").click();
  await expect(bora.locator(PILE)).toHaveAccessibleName("7♠", NET);
  await bora.locator(".py-deck").click();
  await expect(bora.locator(".py-hand .cd-card")).toHaveCount(5);
  await expect(seat(ayse, 1)).toContainText("5", NET);
  // the J: its suit picked, seen by both
  await set(ayse, ["J♥ 2♦", "4♠ 5♦"], "9♠");
  await mine(ayse, "J♥").click();
  await ayse.locator(".py-suits button").nth(3).click();
  await expect(bora.locator(".py-says .cd-suit")).toHaveText("♦", NET);
  // a card picked before the turn is played once it comes
  await mine(ayse, "2♦").click();
  await expect(mine(ayse, "2♦")).toHaveAttribute("aria-pressed", "true");
  await mine(bora, "5♦").click();
  // Ayşe out of cards: Bora's 4 counts
  await expect
    .poll(async () => (await game(bora)).rows, NET)
    .toEqual([{ points: [0, 4, null, null, null, null], by: 0 }]);
  await ayse.getByRole("button", { name: NEXT_ROUND }).click();
  await expect(bora.locator(".py-hand .cd-card")).toHaveCount(7, NET);
  expect((await game(bora)).turn).toBe(1);
});

test("pis yedili: against five bots, played by the keys, a hand of 21 on the screen @sizes", async ({
  browser,
}, info) => {
  const page = await enter(
    browser,
    info,
    room("pisyedili"),
    "pisyedili",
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
  const others = ["2♥", "3♥", "4♥", "5♥", "6♥"];
  await set(page, ["9♣ A♠ 3♠", ...others], "9♠");
  // the deck by its key, once to draw, again to pass
  await page.keyboard.press("d");
  await expect(page.locator(".py-hand .cd-card")).toHaveCount(4);
  await page.keyboard.press("d");
  await expect.poll(async () => (await game(page)).turn).toBe(1);
  // the arrows show at the first card, Space plays it; the ace has them all
  // draw, and it's her turn still
  await set(page, ["A♠ 3♠", ...others], "9♠");
  await page.keyboard.press("ArrowRight");
  await expect(mine(page, "A♠")).toHaveClass(/spot-on/);
  await page.keyboard.press("Space");
  await expect(page.locator(PILE)).toHaveAccessibleName("A♠");
  const now = await game(page);
  expect(now.turn).toBe(0);
  expect(now.hands.map((h) => h.length)).toEqual([1, 2, 2, 2, 2, 2]);
  // the most a hand comes to: every card a finger's width showing
  const many = [
    ..."23456789".split("").map((r) => `${r}♠`),
    ..."23456789".split("").map((r) => `${r}♣`),
    ..."23456".split("").map((r) => `${r}♦`),
  ].join(" ");
  await set(page, [many, "7♥", "8♥", "9♥", "10♥", "J♥"], "K♠", { owed: 3 });
  const hand = page.locator(".py-hand .cd-card");
  await expect(hand).toHaveCount(21);
  await fits(page, ".tb-seat, .top-row button, .py-deck, .py-pile, .py-hand");
  // in rows of seven, all in one on the desktop
  const [a, b, eighth, last] = [
    await hand.nth(0).boundingBox(),
    await hand.nth(1).boundingBox(),
    await hand.nth(7).boundingBox(),
    await hand.nth(20).boundingBox(),
  ];
  expect(b.x - a.x).toBeGreaterThanOrEqual(43);
  if (info.project.name === "desktop") expect(last.y).toBe(a.y);
  else expect(eighth.y - a.y).toBeGreaterThanOrEqual(43);
});
