import { expect, test } from "./test";
import { NET, NEXT, START, around, setState, settings, stateOf } from "./seats";

// The card tables with no file of their own, and Mahjong, whose tiles are
// held as cards are: each one's buttons and hand at every size
const NEXT_ROUND = /^(Next round|Sonraki el)$/;
const SUITS = "♠♥♣♦";
const RANKS = { J: 11, Q: 12, K: 13, A: 14 };
const card = (name) =>
  SUITS.indexOf(name.at(-1)) * 13 +
  (RANKS[name.slice(0, -1)] ?? Number(name.slice(0, -1))) -
  2;
const cards = (names) => names.split(" ").map(card);
const held = (page, name) =>
  page.locator(`.cd-hand [data-card="${card(name)}"]`);
const button = (page, name) =>
  page.locator(".cd-acts").getByRole("button", { name });
const EMPTY = Array(5).fill(null);

test("pişti: a lone card taken by its like is a pişti, the last card ends the deal @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await around(browser, info, "pisti", {
    others: ["Bora"],
  });
  await setState(ayse, "pisti", {
    hands: [cards("5♠ 9♦"), cards("5♥ 2♣"), null, null],
    deck: cards("K♠ K♥ K♣ K♦ 3♠ 3♥ 3♣ 3♦"),
    pile: cards("7♠"),
    hidden: 0,
    turn: 0,
  });
  await expect(held(bora, "5♥")).toBeVisible(NET);
  await expect(held(bora, "5♠")).toHaveCount(0);
  await held(ayse, "9♦").click();
  await setState(ayse, "pisti", { pile: cards("5♠"), turn: 1 });
  await held(bora, "5♥").click(NET);
  await expect
    .poll(async () => (await stateOf(ayse, "pisti")).bonus[1], NET)
    .toBe(10);
  // the deal's last cards: nobody takes, so the table goes to who last did
  await setState(ayse, "pisti", {
    hands: [cards("5♠"), cards("2♣"), null, null],
    deck: [],
    pile: cards("7♠"),
    turn: 0,
    score: [0, 150, 0, 0],
  });
  await held(ayse, "5♠").click();
  await held(bora, "2♣").click(NET);
  await expect
    .poll(async () => (await stateOf(ayse, "pisti")).winners, NET)
    .toEqual([1]);
  await ayse.getByRole("button", { name: NEXT }).click();
  await expect(ayse.getByRole("button", { name: START })).toBeVisible();
});

test("king: a hand named and played against bots, the next one dealt @sizes", async ({
  browser,
}, info) => {
  const [page] = await around(browser, info, "king", { bots: 3 });
  await setState(page, "king", { phase: "call", turn: 0, caller: 0 });
  await page.locator(".kg-calls .penalty").first().click();
  await expect
    .poll(async () => (await stateOf(page, "king")).phase)
    .toBe("play");
  // its last trick, hers to lead
  await setState(page, "king", {
    hands: [cards("A♠"), cards("3♠"), cards("4♠"), cards("5♠")],
    trick: [],
    taken: [3, 3, 3, 3],
    turn: 0,
  });
  await held(page, "A♠").click();
  // the next is a bot's to deal
  await expect
    .poll(async () => (await stateOf(page, "king")).hand, NET)
    .toBe(2);
  expect((await stateOf(page, "king")).rows).toHaveLength(1);
  await expect(page.locator(".cd-hand .cd-card")).toHaveCount(13);
});

test("poker: a raise called, checked down to the cards shown, the pot paid out @sizes", async ({
  browser,
}, info) => {
  const pages = await around(browser, info, "poker", { others: ["Bora"] });
  const [ayse, bora] = pages;
  const poker = () => stateOf(ayse, "poker");
  const acts = async (name) => {
    const { turn } = await poker();
    await button(pages[turn], name).click(NET);
    await expect
      .poll(async () => {
        const now = await poker();
        return now.phase === "over" || now.turn !== turn || !!now.board.length;
      }, NET)
      .toBe(true);
  };
  // each sees their own two cards
  const own = (page) => page.locator(".cd-hand .cd-card");
  await expect(own(ayse)).toHaveCount(2);
  await expect(own(bora)).toHaveCount(2);
  await acts(/^(Raise to|Artır|Bet|Bahis)/);
  await acts(/^(Call|Gör)/);
  await expect
    .poll(async () => (await poker()).board.length, NET)
    .toBeGreaterThanOrEqual(3);
  for (let n = 0; n < 6; n++) {
    const { turn, last, phase } = await poker();
    if (phase === "over") break;
    await button(pages[turn], /^(Check|Pas)/).click(NET);
    await expect.poll(async () => (await poker()).last.n, NET).not.toBe(last.n);
    // both pages have it before the next press
    const { n } = (await poker()).last;
    for (const page of pages)
      await expect
        .poll(async () => (await stateOf(page, "poker")).last.n, NET)
        .toBe(n);
  }
  const { phase, score } = await poker();
  expect(phase).toBe("over");
  expect(score[0] + score[1]).toBe(2000);
  await expect(bora.locator(".pk-shown")).toHaveCount(2, NET);
  await ayse.getByRole("button", { name: NEXT_ROUND }).click();
  await expect.poll(async () => (await poker()).hand).toBe(2);
});

test("21: a bet, a card more, a stand, and the dealer pays @sizes", async ({
  browser,
}, info) => {
  const [page] = await around(browser, info, "twentyone");
  const state = () => stateOf(page, "twentyone");
  await button(page, /^(Bet|Bahis)/).click();
  // hers to play, 12 and the dealer 17, a 7 the next card
  await setState(page, "twentyone", {
    phase: "play",
    turn: 0,
    at: 0,
    hands: [[{ cards: cards("5♠ 7♦"), bet: 50, pays: null }], ...EMPTY],
    dealer: cards("10♠ 7♣"),
    shoe: cards("2♠ 3♠ 4♠ 7♥"),
    score: [950, 0, 0, 0, 0, 0],
    last: { n: 99, kind: "deal", seat: 0 },
  });
  await button(page, /^(Hit|Kart çek)/).click();
  await button(page, /^(Stay|Kal)/).click();
  await expect.poll(async () => (await state()).phase).toBe("over");
  expect((await state()).score[0]).toBe(1050);
  await page.getByRole("button", { name: NEXT_ROUND }).click();
  await expect.poll(async () => (await state()).phase).toBe("bet");
});

test("old maid: a card taken makes a pair, the king left ends the round @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await around(browser, info, "oldmaid", {
    others: ["Bora"],
  });
  await setState(ayse, "oldmaid", {
    hands: [cards("9♠"), cards("9♥ K♠"), ...EMPTY.slice(1)],
    from: 1,
    turn: 0,
    phase: "play",
  });
  await expect(held(bora, "K♠")).toBeVisible(NET);
  await expect(ayse.locator("[data-out]")).toHaveCount(2);
  await ayse.locator('[data-out="0"]').click();
  await expect
    .poll(async () => (await stateOf(bora, "oldmaid")).rows.at(-1)?.by, NET)
    .toBe(1);
  await ayse.getByRole("button", { name: NEXT_ROUND }).click();
  await expect
    .poll(async () => (await stateOf(bora, "oldmaid")).phase, NET)
    .toBe("play");
});

test("mahjong: a tile thrown, one claimed, a hand won against bots @sizes", async ({
  browser,
}, info) => {
  const [page] = await around(browser, info, "mahjong", { bots: 3 });
  const state = () => stateOf(page, "mahjong");
  const tile = (n) => page.locator(".cd-hand .mj-tile").nth(n);
  // a finger's first tap lifts a tile, its second throws it
  const twice = info.project.use.hasTouch;
  // four pungs and a pair, on the last tile drawn
  const kinds = [0, 0, 0, 5, 5, 5, 10, 10, 10, 15, 15, 15, 20, 20];
  const mine = kinds.map((k, i) => k * 4 + (i % 3));
  const others = Array.from({ length: 136 }, (_, i) => i).filter(
    (i) => !mine.includes(i) && !kinds.includes(Math.floor(i / 4)),
  );
  // the bots' from all over: with a suit each, one won on the first tile thrown
  const hands = [0, 1, 2].map((k) =>
    Array.from({ length: 13 }, (_, i) => others[i * 9 + k]),
  );
  const set = (own, drawn) =>
    setState(page, "mahjong", {
      hands: [own, ...hands],
      melds: [[], [], [], []],
      wall: others.filter((i) => !hands.flat().includes(i)),
      drawn,
      phase: "play",
      turn: 0,
      asks: [],
      asked: null,
    });
  await set(mine, mine[13]);
  const { thrown } = await state();
  await tile(0).click();
  if (twice) await tile(0).click();
  await expect.poll(async () => (await state()).thrown).toBeGreaterThan(thrown);
  await set(mine, mine[13]);
  await page
    .locator(".cd-acts")
    .getByRole("button", { name: /^(Win|Bitir)/ })
    .click();
  await expect
    .poll(async () => (await state()).rows.at(-1))
    .toMatchObject({ by: 0 });
  await page.getByRole("button", { name: NEXT_ROUND }).click();
  await expect.poll(async () => (await state()).hand).toBe(2);
});

test("21 and poker: the next round comes by itself, but not once that's off in Settings", async ({
  browser,
}, info) => {
  // round the arc in turn, yours in its middle
  const [page] = await around(browser, info, "twentyone", { bots: 2 });
  const plates = await page
    .locator(".tb-seat .tb-plate")
    .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
  expect(plates).toHaveLength(3);
  const [mine, next, last] = plates;
  expect(next.x).toBeLessThan(mine.x);
  expect(last.x).toBeGreaterThan(mine.x);
  expect(next.y).toBeLessThan(mine.y);

  await page.evaluate(() => sessionStorage.setItem("autoNext", "1"));
  const state = (key) => async () => (await stateOf(page, "twentyone"))?.[key];
  const over = () =>
    setState(page, "twentyone", {
      phase: "over",
      turn: 0,
      hands: [[{ cards: cards("5♠ 7♦"), bet: 50, pays: 0 }], ...EMPTY],
      dealer: cards("10♠ 7♣"),
      rows: [{ points: [-50, 0, 0, 0, 0, 0] }],
    });
  await over();
  await expect(page.locator(".tb-rest")).toBeVisible();
  await expect.poll(state("round"), { timeout: 9000 }).toBe(2);
  await settings(page);
  await page
    .getByLabel(/^(Next round starts by itself|Sonraki el kendiliğinden)/)
    .uncheck();
  await page.keyboard.press("Escape");
  await over();
  await expect(page.getByRole("button", { name: NEXT_ROUND })).toBeVisible();
  await expect(page.locator(".tb-rest")).toHaveCount(0);
  await page.waitForTimeout(6500);
  expect(await state("round")()).toBe(2);
});

test("poker: what you're in for is what you've put in over the whole hand", async ({
  browser,
}, info) => {
  const [page] = await around(browser, info, "poker", { bots: 1 });
  await setState(page, "poker", {
    put: [120, 120, 0, 0, 0, 0],
    bets: [0, 0, 0, 0, 0, 0],
    board: cards("5♠ 7♦ 9♣"),
    phase: "play",
    turn: 0,
  });
  await expect(
    page.getByText(/^(You're in for|Bu elde koyduğun)\s+120$/),
  ).toBeVisible();
});
