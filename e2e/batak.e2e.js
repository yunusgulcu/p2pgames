import { expect, test } from "./test";
import {
  BOT,
  MENU,
  NET,
  NEXT,
  SIT,
  START,
  TURN_TIME,
  WAIT_ALL,
  CHECK,
  BACK,
  enter,
  join,
  pick,
  room,
  settings,
  siteMenu,
  SAVED,
  turnLeft,
} from "./seats";

// Batak at the table: a player in the first seat, bots in the other three,
// a deal played through. Its state through the dev-only window.batak.
const game = (page) => page.evaluate(() => window.batak?.get());
const PASS = /^(Pass|Pas)$/;
const NEW_GAME = /^(New Game|Yeni oyun)$/;
const STAND = /^(Stand|Kalk)$/;
const ASK = /^(Ask to watch|İzleme isteği gönder): Ayşe$/;
const ACCEPT = /^(Accept|Kabul et)$/;
const LET = /^(Let Ece play|Ece oynasın)$/;
const SURE = /^(Sure\? Tap again|Emin misin\? Tekrar dokun)$/;
const IM_BACK = /^(I'm back|Geldim)$/;
const DEAL = /^(Deal|Dağıt)$/;
const END_GAME = /^(End the game|Oyunu bitir)$/;
const ENDING =
  /^(The game ends after this deal|Oyun bu dağıtımdan sonra bitiyor)$/;
const DEALS = { name: /^(Match|Maç)/ };
const STATS = /^(Your stats|İstatistiklerin)$/;
const ROWS = /^(Hand in two rows|Eldeki kartlar iki sırada)$/;
// a card in your hand tapped where a finger finds it, by its top left
// corner, the strip that shows past the card laid over it (on a phone
// upright, all that does)
const CORNER = { position: { x: 8, y: 14 } };

// the table full, waiting for its Start; the match's length (`deals`)
// picked in the settings first, if given, then started; the bots moving
// `pace` ms apart (SLOW: as good as never)
const SLOW = "60000";
async function withBots(browser, info, deals, pace = "100") {
  const page = await enter(browser, info, room("batak"), "batak", "Ayşe");
  await page
    .locator('[data-seat="0"]')
    .getByRole("button", { name: SIT })
    .click();
  await page.evaluate((pace) => sessionStorage.setItem("botPace", pace), pace);
  for (const seat of [1, 2, 3]) {
    await page
      .locator(`[data-seat="${seat}"]`)
      .getByRole("button", { name: BOT })
      .click();
  }
  // nothing dealt till someone starts it
  await expect(page.getByRole("button", { name: START })).toBeVisible();
  expect(await game(page)).toBeFalsy();
  if (deals) {
    await settings(page);
    await page.getByRole("combobox", DEALS).selectOption(deals);
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: START }).click();
  await expect.poll(() => game(page), NET).toBeTruthy();
  return page;
}

// Ayşe's turns till the match has played `deals` deals: a pass, or the
// least bid when it's hers to take, trumps, or a card; one she can't play
// says why first, and one goes by its key (`keyed` holds the card)
async function playTo(page, deals, keyed) {
  for (let i = 0; i < 400; i++) {
    const s = await game(page);
    if ((s.rows?.length ?? 0) >= deals) return;
    if (s.turn === 0 && s.phase === "bid") {
      const bids = page.locator(".bk-bids button:enabled");
      await expect(bids.first()).toBeVisible();
      const pass = page.locator(".bk-bids").getByRole("button", {
        name: PASS,
      });
      await ((await pass.count()) ? pass : bids.first()).click();
    } else if (s.turn === 0 && s.phase === "trump") {
      await page.locator(".bk-suits button").first().click();
    } else if (s.turn === 0 && s.phase === "play") {
      const played = s.last.n;
      // a card it can't play says why, and stays
      const no = page.locator(".bk-hand .cd-card.no");
      if (await no.count()) {
        await no.first().click(CORNER);
        await expect(page.getByRole("status")).toBeVisible();
        expect((await game(page)).last.n).toBe(played);
      }
      // a card by its key once, 1 the first you can play; tapped after
      const first = page.locator(".bk-hand [data-legal]").first();
      if (!keyed.card) {
        keyed.card = Number(await first.getAttribute("data-card"));
        await page.keyboard.press("1");
        // gone from her hand: the next bot may already have played after it
        await expect
          .poll(async () => (await game(page)).hands[0])
          .not.toContain(keyed.card);
      } else await first.click(CORNER);
      await expect.poll(async () => (await game(page)).last.n).not.toBe(played);
    }
    await page.waitForTimeout(100);
  }
  throw new Error(`${deals} deals not played`);
}

test("a match with three bots: its length, every card legal, the sheet, the winner", async ({
  browser,
}, info) => {
  test.setTimeout(180000);
  // the match's length, picked in the settings before its Start
  const page = await withBots(browser, info, "4");
  expect((await game(page)).deals).toBe(4);
  // 13 cards in your hand, none of the others'
  await expect(page.locator(".bk-hand .cd-card")).toHaveCount(13);
  const keyed = {};
  await playTo(page, 1, keyed);
  // the deal's points on the sheet and by each name; then the next seat,
  // a bot, deals the next deal by itself
  const one = await game(page);
  expect(one.rows[0].points).toEqual(one.score);
  // the table clapping for a bid made, "awww" for one gone down
  const heard = () => page.evaluate(() => window.tableRounds ?? []);
  const said = [one.rows[0].points[one.rows[0].bidder] > 0 ? "clap" : "aww"];
  await expect.poll(heard).toEqual(said);
  await expect(page.locator(".tb-points")).toHaveText(one.score.map(String));
  // the next seat's deal: a bot's by itself, or Ayşe's tap
  const dealer = (one.rows[0].dealer + 1) % 4;
  if (dealer === 0) {
    await page.getByRole("button", { name: /^(Deal|Dağıt)$/ }).click();
  }
  await expect
    .poll(async () => {
      const s = await game(page);
      return [s.round, s.dealer];
    }, NET)
    .toEqual([2, dealer]);
  await expect(page.locator(".bk-hand .cd-card")).toHaveCount(13);
  // shortened: this deal the match's last
  await page.evaluate(() =>
    window.batak.set({ ...window.batak.get(), deals: 2 }),
  );
  await playTo(page, 2, keyed);
  const end = await game(page);
  expect(end.turn).toBeNull();
  const top = Math.max(...end.score);
  expect(end.winners).toEqual([0, 1, 2, 3].filter((s) => end.score[s] === top));
  await expect(page.locator(".bk-won")).toHaveText(/(wins?!|kazandı!)$/);
  // the match's applause, and nothing of its own for its last deal
  await expect.poll(() => page.evaluate(() => window.tableApplause)).toBe(1);
  expect(await heard()).toEqual(said);
  // the last trick lies a moment, the card that took it lit, then slides
  // to its taker and is gone
  const gathered = page.locator(".bk-trick .cd-card.gather");
  await expect(gathered).toHaveCount(4);
  await expect(page.locator(".bk-trick .took")).toHaveCount(1);
  await expect
    .poll(() =>
      gathered.evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).opacity),
      ),
    )
    .toEqual(["0", "0", "0", "0"], NET);
  await expect(page.locator(".bk-hand .cd-card")).toHaveCount(0);
  // the sheet: a row a deal, the totals the plates'
  await page.locator(".scores summary").click();
  // titles by the players' names, a tap on one opening them all
  await page.locator(".scores thead .title").first().click();
  await expect(page.locator(".awards tr.tapped")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".scores tbody tr")).toHaveCount(2);
  await expect(page.locator(".scores tfoot td")).toHaveText(
    end.score.map(String),
  );
  await page.keyboard.press("Escape");
  // a new match: back to waiting for its Start, then from nothing
  await page.getByRole("button", { name: NEXT }).click();
  await expect.poll(() => game(page), NET).toBeFalsy();
  await page.getByRole("button", { name: START }).click();
  await expect
    .poll(async () => {
      const s = await game(page);
      return [s.round, s.score];
    }, NET)
    .toEqual([1, [0, 0, 0, 0]]);
  await expect(page.locator(".bk-hand .cd-card")).toHaveCount(13);
  // the match played, kept on the device (a second after): its players
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: SAVED }).click();
  await expect(page.locator(".saves > li").first()).toContainText("Ayşe");
  await page.keyboard.press("Escape");
  // and in the stats, under Batak; the cards' and the table's sounds
  // credited
  await siteMenu(page).click();
  await expect(page.locator(".site-menu footer")).toContainText(
    "Kenney, Pixabay & Freesound",
  );
  await page.getByRole("button", { name: STATS }).click();
  await expect(
    page.locator(".dialog.stats h4", { hasText: /^Batak$/ }),
  ).toHaveCount(1);
  // the stats, then the menu they opened from
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /^(How to play|Nasıl oynanır)$/ })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Batak");
});

// An endless match (∞ in the settings): no length, so the sheet has only
// the deals played and the one being played.
test("an endless match: picked as ∞, its sheet only what's been dealt", async ({
  browser,
}, info) => {
  const page = await withBots(browser, info, "0");
  expect((await game(page)).deals).toBe(0);
  await page.locator(".scores summary").click();
  await expect(page.locator(".scores tbody tr")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await settings(page);
  await expect(
    page.getByRole("combobox", DEALS).locator("option:checked"),
  ).toHaveText("∞");
  await page.keyboard.press("Escape");
  const row = { dealer: 3, bidder: 1, contract: 5, trump: 0 };
  const played = {
    rows: [{ ...row, points: [1, 6, 3, 3] }],
    score: [1, 6, 3, 3],
  };
  const end = async () => {
    await page.getByRole("button", { name: MENU }).click();
    await page.getByRole("button", { name: END_GAME }).click();
    await page.locator(".table-menu button.armed").click();
  };
  // a deal played, the next one bid in, Ayşe's to bid (the bots' passed):
  // ended from ⋯, it plays on to its end, said at the table, End gone
  await page.evaluate(
    (p) =>
      window.batak.set({
        ...window.batak.get(),
        ...p,
        bids: [null, 0, 0, 0],
        turn: 0,
      }),
    played,
  );
  await end();
  await expect(page.getByText(ENDING)).toBeVisible();
  expect((await game(page)).ending).toBe(true);
  expect((await game(page)).winners).toBeNull();
  await page.getByRole("button", { name: MENU }).click();
  await expect(page.getByRole("button", { name: END_GAME })).toHaveCount(0);
  await page.keyboard.press("Escape");
  // between deals, seat 1's lead, Ayşe's to deal next (a bot's would deal
  // by itself): ended from ⋯ at once, seat 1 wins it
  await page.evaluate(
    (p) =>
      window.batak.set({
        ...window.batak.get(),
        ...p,
        ending: false,
        phase: "over",
        turn: 0,
        points: [1, 6, 3, 3],
      }),
    played,
  );
  await end();
  await expect(page.locator(".bk-won")).toHaveText(
    /^🤖 \p{L}+ (wins!|kazandı!)$/u,
  );
  expect((await game(page)).winners).toEqual([1]);
  await expect(page.getByRole("button", { name: NEXT })).toBeVisible();
});

// The room waits for everyone (⋯ → Settings): a hand's end waits for its
// players' Deal, a bot due to deal never dealing by itself; switched off,
// the bot deals as before.
test("a hand's end waits for the players' Deal, and a bot deals once it's off", async ({
  browser,
}, info) => {
  test.setTimeout(180000);
  const page = await withBots(browser, info);
  await settings(page);
  await page.getByRole("combobox", { name: WAIT_ALL }).selectOption("all");
  await page.keyboard.press("Escape");
  const keyed = {};
  // the next deal a bot's, the one after Ayşe
  const toBot = () =>
    page.evaluate(() => window.batak.set({ ...window.batak.get(), turn: 1 }));
  const over = () =>
    expect.poll(async () => (await game(page)).phase, NET).toBe("over");
  await playTo(page, 1, keyed);
  await over();
  await toBot();
  // not dealt by itself, the bot's pace long past
  await page.waitForTimeout(1500);
  expect((await game(page)).round).toBe(1);
  // Ayşe's Deal, the one player's: dealt, from the bot's seat
  await page.getByRole("button", { name: DEAL }).click();
  await expect
    .poll(async () => {
      const s = await game(page);
      return [s.round, s.dealer];
    }, NET)
    .toEqual([2, 1]);
  // the next hand's end, waiting switched off: the bot deals by itself
  await playTo(page, 2, keyed);
  await over();
  await toBot();
  await page.waitForTimeout(1500);
  expect((await game(page)).round).toBe(2);
  await settings(page);
  await page.getByRole("combobox", { name: WAIT_ALL }).selectOption("off");
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await game(page)).round, NET).toBe(3);
});

// A ready check after a break (⋯): a bot's turn waits too, its pace long
// past, till both players have pressed Ready; then it plays on.
test("a ready check holds a bot's turn till both players are back", async ({
  browser,
}, info) => {
  const at = room("batak");
  const page = await enter(browser, info, at, "batak", "Ayşe");
  await page
    .locator('[data-seat="0"]')
    .getByRole("button", { name: SIT })
    .click();
  await page.evaluate(() => sessionStorage.setItem("botPace", "100"));
  const bora = await enter(browser, info, at, "batak", "Bora");
  await bora
    .locator('[data-seat="1"]')
    .getByRole("button", { name: SIT })
    .click();
  for (const seat of [2, 3]) {
    await page
      .locator(`[data-seat="${seat}"]`)
      .getByRole("button", { name: BOT })
      .click();
  }
  await page.getByRole("button", { name: START }).click();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: CHECK }).click();
  await expect(bora.locator(".ready-plate")).toHaveCount(1, NET);
  // Bora's plate says whom it waits for, above his hand
  await expect(bora.locator(".ready-waiting")).toHaveText("Ayşe");
  const plate = await bora.locator(".ready-plate").boundingBox();
  const hand = await bora.locator(".bk-hand").boundingBox();
  expect(plate.y + plate.height).toBeLessThanOrEqual(hand.y);
  // a bot's turn: it waits
  await page.evaluate(() =>
    window.batak.set({ ...window.batak.get(), turn: 2 }),
  );
  await page.waitForTimeout(1500);
  const { last, turn } = await game(page);
  expect(turn).toBe(2);
  // both back: it plays
  for (const p of [page, bora]) {
    await p.getByRole("button", { name: BACK }).click();
  }
  await expect
    .poll(async () => (await game(page)).last.n, NET)
    .not.toBe(last.n);
  // a check outlives ⋯ → New Game: back to waiting, its Start held till
  // both are back
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: CHECK }).click();
  await expect(bora.locator(".ready-plate")).toHaveCount(1, NET);
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: NEW_GAME }).click();
  await page.locator(".table-menu button.armed").click();
  await expect.poll(() => game(bora), NET).toBeFalsy();
  await expect(bora.locator(".ready-plate")).toHaveCount(1);
  await expect(page.getByRole("button", { name: START })).toHaveCount(0);
  for (const p of [page, bora]) {
    await p.getByRole("button", { name: BACK }).click();
  }
  await expect(page.getByRole("button", { name: START })).toBeVisible(NET);
});

// A deal's end, the room not waiting for everyone: Deal is any player's,
// not only the next dealer's, and deals from the dealer's seat.
test("any player deals the next deal, from its dealer's seat", async ({
  browser,
}, info) => {
  const at = room("batak");
  const page = await enter(browser, info, at, "batak", "Ayşe");
  await page
    .locator('[data-seat="0"]')
    .getByRole("button", { name: SIT })
    .click();
  const bora = await enter(browser, info, at, "batak", "Bora");
  await bora
    .locator('[data-seat="1"]')
    .getByRole("button", { name: SIT })
    .click();
  for (const seat of [2, 3]) {
    await page
      .locator(`[data-seat="${seat}"]`)
      .getByRole("button", { name: BOT })
      .click();
  }
  await page.getByRole("button", { name: START }).click();
  await expect.poll(() => game(bora), NET).toBeTruthy();
  // the deal over, Bora's to deal next
  await page.evaluate(() =>
    window.batak.set({
      ...window.batak.get(),
      phase: "over",
      turn: 1,
      points: [0, 0, 0, 0],
    }),
  );
  await expect(bora.getByRole("button", { name: DEAL })).toBeVisible(NET);
  await page.getByRole("button", { name: DEAL }).click();
  await expect
    .poll(async () => {
      const s = await game(bora);
      return [s.round, s.dealer];
    }, NET)
    .toEqual([2, 1]);
});

// one move for whoever's turn it is on `page`, seated at `seat`: a pass,
// or the least bid when it's theirs to take, trumps, or the first card it
// may play; the card played, if one was
async function move(page, seat) {
  const s = await game(page);
  if (s.turn !== seat) return null;
  if (s.phase === "bid") {
    const pass = page.locator(".bk-bids").getByRole("button", { name: PASS });
    await (
      (await pass.count())
        ? pass
        : page.locator(".bk-bids button:enabled").first()
    ).click();
  } else if (s.phase === "trump") {
    await page.locator(".bk-suits button").first().click();
  } else if (s.phase === "play") {
    const card = page.locator(".bk-hand [data-legal]").first();
    const played = Number(await card.getAttribute("data-card"));
    await card.click(CORNER);
    return played;
  }
  await expect.poll(async () => (await game(page)).last.n).not.toBe(s.last.n);
  return null;
}

test("two at the table: each sees only their own hand, the other's card across @sizes", async ({
  browser,
}, info) => {
  test.setTimeout(120000);
  const at = room("batak");
  const a = await enter(browser, info, at, "batak", "Ayşe");
  await a.locator('[data-seat="0"]').getByRole("button", { name: SIT }).click();
  const b = await enter(browser, info, at, "batak", "Bora");
  await b.locator('[data-seat="2"]').getByRole("button", { name: SIT }).click();
  await a.evaluate(() => sessionStorage.setItem("botPace", "100"));
  for (const seat of [1, 3]) {
    await a
      .locator(`[data-seat="${seat}"]`)
      .getByRole("button", { name: BOT })
      .click();
  }
  // the full table waits for a Start, either player's: Bora's deals it,
  // and the deal both see first is the one that stays
  await b.getByRole("button", { name: START }).click();
  await expect.poll(() => game(a), NET).toBeTruthy();
  await expect.poll(() => game(b), NET).toBeTruthy();
  const { id } = await game(a);
  expect((await game(b)).id).toBe(id);
  const shown = (page) =>
    page
      .locator(".bk-hand .cd-card")
      .evaluateAll((els) => els.map((el) => Number(el.dataset.card)));
  // the seat's hand as the game has it now
  const own = async (page, seat) =>
    JSON.stringify(await shown(page)) ===
    JSON.stringify((await game(page)).hands[seat]);
  await expect.poll(() => own(a, 0), NET).toBe(true);
  await expect.poll(() => own(b, 2), NET).toBe(true);
  expect(await shown(a)).not.toEqual(await shown(b));
  expect((await game(a)).id).toBe(id);
  expect((await game(b)).id).toBe(id);
  // played on till Ayşe plays a card Bora has still to answer: it lies at
  // the top of his table, across from him
  for (let i = 0; i < 300; i++) {
    const s = await game(a);
    const early = s.phase === "play" && s.turn === 0 && s.trick.length <= 1;
    const played = await move(a, 0);
    if (early && played !== null) {
      await expect(
        b.locator(`.bk-trick .at-top[data-card="${played}"]`),
      ).toHaveCount(1, NET);
      return;
    }
    await move(b, 2);
    await a.waitForTimeout(100);
  }
  throw new Error("Ayşe never led or followed early in a trick");
});

// Ayşe's bid: a pass, or the least she may when she can't pass
async function bidOnce(page) {
  const bids = page.locator(".bk-bids button:enabled");
  await expect(bids.first()).toBeVisible();
  const pass = page.locator(".bk-bids").getByRole("button", { name: PASS });
  await ((await pass.count()) ? pass : bids.first()).click();
}

test("a bid taken back by its bidder, till the next one speaks", async ({
  browser,
}, info) => {
  const page = await withBots(browser, info);
  // the bots speak first (Ayşe deals the first deal); the one after her
  // slow to answer
  await expect
    .poll(async () => {
      const s = await game(page);
      return s.phase === "bid" && s.turn === 0;
    }, NET)
    .toBe(true);
  await page.evaluate(() => sessionStorage.setItem("botPace", "60000"));
  const before = (await game(page)).bids;
  await bidOnce(page);
  const undo = page.locator(".bk-undo");
  await expect(undo).toBeVisible();
  expect((await game(page)).bids[0]).not.toBeNull();
  // back as it was, hers to bid again
  await undo.click();
  await expect.poll(async () => (await game(page)).bids).toEqual(before);
  expect((await game(page)).turn).toBe(0);
  await expect(undo).toHaveCount(0);
  // once the next one's spoken (or she's named trumps), hers to keep
  await page.evaluate(() => sessionStorage.setItem("botPace", "100"));
  await bidOnce(page);
  const s = await game(page);
  if (s.phase === "trump" && s.turn === 0) {
    await expect(undo).toBeVisible();
    await page.locator(".bk-suits button").first().click();
  }
  await expect(undo).toHaveCount(0);
});

test("trumps named by the bidder alone, the others shown a ? by the bid @sizes", async ({
  browser,
}, info) => {
  const page = await withBots(browser, info, null, SLOW);
  const won = (bidder) =>
    page.evaluate((bidder) => {
      const g = window.batak.get();
      window.batak.set({
        ...g,
        phase: "trump",
        bids: [0, 0, 0, 0].with(bidder, 5),
        bidder,
        contract: 5,
        trump: null,
        turn: bidder,
        back: null,
        last: { n: g.last.n + 1, kind: "bid", seat: bidder, bid: 5 },
      });
    }, bidder);
  await won(1);
  await expect(page.locator('[data-seat="1"] .bk-trumps')).toHaveText("?");
  await expect(page.locator(".bk-suits")).toHaveCount(0);
  await won(0);
  await expect(page.locator(".bk-suits button:enabled")).toHaveCount(4);
});

// the middle says whose bid it is (Felt.jsx): on another's turn their name,
// nothing to tap; on yours the bids you may make, each its own tap; what's
// been bid by each seat's name
for (const at of ["", "upright: "]) {
  test(`${at}the bids are there to tap on your turn alone, whose it is said on another's`, async ({
    browser,
  }, info) => {
    const page = await withBots(browser, info, null, SLOW);
    await expect(page.locator(".bk-hand .cd-card")).toHaveCount(13, NET);
    await expect(page.locator(".cd-flights .cd-card")).toHaveCount(0, NET);
    const ask = (turn, bids) =>
      page.evaluate(
        (now) => window.batak.set({ ...window.batak.get(), ...now }),
        {
          ...{ phase: "bid", bidder: null, contract: null, trump: null },
          ...{ dealer: 3, back: null, turn, bids },
        },
      );
    const bids = page.locator(".bk-bids");
    const said = (s) => page.locator(`.bk-seat[data-seat="${s}"] .bk-chip`);
    await ask(1, [6, null, null, null]);
    const plate = page.locator('.bk-seat[data-seat="1"] .tb-plate .name');
    await expect(page.locator(".bk-speaks")).toContainText(
      await plate.textContent(),
    );
    await expect(bids).toHaveCount(0);
    await expect(said(0)).toHaveText("6");

    await ask(0, [6, 7, 0, null]);
    await expect(page.locator(".bk-speaks")).toHaveCount(0);
    await expect(bids.locator("button")).toHaveText([
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      PASS,
    ]);
    await expect(said(1)).toHaveText("7");
    await expect(said(2)).toHaveText(PASS);
    for (const b of await bids.locator("button").all()) {
      const r = await b.boundingBox();
      expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(43.5);
    }
    await bids.getByRole("button", { name: "9", exact: true }).click();
    await expect.poll(async () => (await game(page)).bids[0]).toBe(9);
    await ask(0, [6, 7, 0, null]);
    await bids.getByRole("button", { name: PASS }).click();
    await expect.poll(async () => (await game(page)).bids[0]).toBe(0);
  });
}

// your hand in two rows if you'd like it, this device's setting (⋯ →
// Settings), kept for every game; on a phone upright it is anyway, and
// on the shortest screen one row, two leaving the bids no room
test("a hand in two rows, as this device's settings say", async ({
  browser,
}, info) => {
  const page = await withBots(browser, info, null, SLOW);
  const cards = page.locator(".bk-hand .cd-card");
  await expect(cards).toHaveCount(13, NET);
  await expect(page.locator(".cd-flights .cd-card")).toHaveCount(0, NET);
  const rows = async () =>
    new Set(
      await cards.evaluateAll((els) =>
        els.map((el) => Math.round(el.getBoundingClientRect().top)),
      ),
    ).size;
  expect(await rows()).toBe(1);
  await settings(page);
  await page.getByRole("checkbox", { name: ROWS }).check();
  await page.keyboard.press("Escape");
  await expect.poll(rows).toBe(2);
  const kept = await page.evaluate(() => localStorage.getItem("hand-rows"));
  expect(JSON.parse(kept).state.rows).toBe(true);
});

// a card by its name: "AS" the ace of spades, "10H", "2C", "QD"
const SUITS = { S: 0, H: 1, C: 2, D: 3 };
const RANKS = { J: 11, Q: 12, K: 13, A: 14 };
const card = (name) =>
  SUITS[name.at(-1)] * 13 +
  (RANKS[name.slice(0, -1)] ?? +name.slice(0, -1)) -
  2;
const ranks = (from, suit) =>
  Array.from({ length: 15 - from }, (_, i) => card(`${from + i}${suit}`));

test("a card picked before your turn is played once it comes, if it may be", async ({
  browser,
}, info) => {
  const page = await withBots(browser, info, null, SLOW);
  // seat 1 bid, spades trumps, its lead; Ayşe holds hearts and the two of
  // clubs, seat 1 the other clubs and the two of hearts, seat 2 diamonds,
  // seat 3 spades: seat 1 leads the ace of clubs, Ayşe has to follow
  await page.evaluate(() => sessionStorage.setItem("botPace", "1500"));
  const hands = [
    [...ranks(3, "H"), card("2C")],
    [...ranks(3, "C"), card("2H")],
    ranks(2, "D"),
    ranks(2, "S"),
  ];
  await page.evaluate((hands) => {
    const g = window.batak.get();
    window.batak.set({
      ...g,
      phase: "play",
      bids: [0, 5, 0, 0],
      bidder: 1,
      contract: 5,
      trump: 0,
      hands,
      turn: 1,
      back: null,
      last: { n: g.last.n + 1, kind: "trump", seat: 1, suit: 0 },
    });
  }, hands);
  const at = (name) => page.locator(`.bk-hand [data-card="${card(name)}"]`);
  // one card picked: a tap again puts it back, another changes it
  await at("KH").click(CORNER);
  await expect(at("KH")).toHaveAttribute("aria-pressed", "true");
  await at("KH").click(CORNER);
  await expect(at("KH")).toHaveAttribute("aria-pressed", "false");
  await at("AH").click(CORNER);
  await at("QH").click(CORNER);
  await expect(page.locator('.bk-hand [aria-pressed="true"]')).toHaveCount(1);
  await expect(at("QH")).toHaveAttribute("aria-pressed", "true");
  // her turn: a heart may not go on the clubs led; said, and it goes back
  await expect(page.getByRole("status")).toHaveText(
    /^(Follow the suit led|Yerdeki renkten oynamalısın)$/,
    { timeout: 10000 },
  );
  const s = await game(page);
  expect([s.turn, s.trick.length]).toEqual([0, 3]);
  await expect(at("QH")).not.toHaveClass(/picked/);
  await at("2C").click(CORNER);
  // seat 3 trumped it and leads: the jack picked meanwhile goes after it
  await expect.poll(async () => (await game(page)).turn).toBe(3);
  await at("JH").click(CORNER);
  await expect
    .poll(async () => (await game(page)).last, { timeout: 10000 })
    .toMatchObject({ seat: 0, card: card("JH") });
  expect((await game(page)).trick.map((p) => p.seat)).toEqual([3, 0]);
});

// a turn's time runs for a bid, a trump or a card, and never at a hand's
// end, which waits for its players
test("a bid out of time makes itself, and a hand's end has no time", async ({
  browser,
}, info) => {
  const page = await withBots(browser, info, null, SLOW);
  await settings(page);
  await page
    .locator("label", { hasText: TURN_TIME })
    .locator("select")
    .selectOption("30");
  await page.keyboard.press("Escape");
  const { id, last } = await page.evaluate(() => window.batak.get());
  await turnLeft(page, `${id}.${last.n + 1}`, 1500);
  await page.evaluate(() => {
    const g = window.batak.get();
    const n = g.last.n + 1;
    window.batak.set({
      ...g,
      phase: "bid",
      turn: 0,
      since: n,
      last: { ...g.last, n },
    });
  });
  await expect(page.locator('[data-seat="0"] .tb-time')).toBeVisible();
  await expect.poll(async () => (await game(page)).bids[0]).not.toBeNull();
  await page.evaluate(() => {
    const g = window.batak.get();
    const last = { ...g.last, n: g.last.n + 1 };
    const rows = [{ bidder: 1, trump: 0, points: [1, 5, 2, 3] }];
    const over = { phase: "over", turn: 0, points: rows[0].points, rows };
    window.batak.set({ ...g, ...over, bidder: 1, trump: 0, last });
  });
  await expect(page.getByRole("button", { name: DEAL })).toBeVisible();
  await expect(page.locator(".tb-time")).toHaveCount(0);
});

// everyone who joins sits down by themselves, the room's first page too, at
// whichever game it plays; whoever stands up stays up
test("each page that joins sits down by itself, the first one too", async ({
  browser,
}, info) => {
  const at = room("batak");
  const ayse = await join(browser, info, at, "Ayşe");
  // the first page of a new room, at the game it opens on
  await expect
    .poll(() => ayse.evaluate(() => window.okey?.get()?.players[0].user?.name))
    .toBe("Ayşe");
  await pick(ayse, /^Batak$/);
  const plate = (page, seat) => page.locator(`[data-seat="${seat}"] .tb-plate`);
  await expect(plate(ayse, 0)).toContainText("Ayşe");
  const bora = await join(browser, info, at, "Bora");
  await expect(plate(bora, 1)).toContainText("Bora", NET);
  await expect(plate(ayse, 1)).toContainText("Bora", NET);
  await bora.getByRole("button", { name: MENU }).click();
  await bora.getByRole("button", { name: STAND }).click();
  await expect(plate(ayse, 1)).not.toContainText("Bora", NET);
  await bora.waitForTimeout(500);
  await expect(plate(bora, 1)).not.toContainText("Bora");
});

// a hand watched by its player's leave (Watching.jsx), then played for them
// while they're away, their name and score staying on the seat
test("a hand is watched, then played for its player, who takes it back @sizes", async ({
  browser,
}, info) => {
  const page = await withBots(browser, info, null, SLOW);
  const at = new URL(page.url()).pathname.slice(1);
  const ece = await enter(browser, info, at, "batak", "Ece");
  await expect.poll(() => game(ece), NET).toBeTruthy();
  await expect(ece.locator(".bk-hand")).toHaveCount(0);
  await ece.getByRole("button", { name: MENU }).click();
  await ece.getByRole("button", { name: ASK }).click();
  await page.getByRole("button", { name: ACCEPT }).click(NET);
  // hers, to be seen and not touched
  const cards = ece.locator(".bk-hand .cd-card");
  await expect(cards).toHaveCount(13, NET);
  await expect(cards.first()).toBeDisabled();
  await page.evaluate(() => {
    const g = window.batak.get();
    const last = { ...g.last, n: g.last.n + 1 };
    const bids = [null, null, null, null];
    window.batak.set({ ...g, phase: "bid", bids, turn: 0, last });
  });
  await expect.poll(async () => (await game(ece)).turn, NET).toBe(0);
  await expect(ece.locator(".bk-bids")).toHaveCount(0);
  // Ece plays for her
  await page.getByRole("button", { name: MENU }).click();
  const item = page
    .locator(".table-menu .menu button")
    .filter({ hasText: LET });
  await item.click();
  await page.getByRole("button", { name: SURE }).click();
  await expect(ece.locator(".bk-bids")).toBeVisible(NET);
  const plate = ece.locator('[data-seat="0"] .tb-plate');
  await expect(plate).toContainText("Ayşe");
  await expect(plate.locator(".stand")).toBeVisible();
  // her own hand still in sight, not hers to play now
  await expect(page.locator(".bk-hand .cd-card")).toHaveCount(13);
  await expect(page.locator(".bk-bids")).toHaveCount(0);
  await ece.locator(".bk-bids button").first().click();
  await expect.poll(async () => (await game(page)).bids[0], NET).toBe(5);
  // and she's back
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: IM_BACK }).click();
  await expect(cards.first()).toBeDisabled(NET);
  await expect(page.locator(".bk-hand .cd-card").first()).toBeEnabled();
  await expect(plate.locator(".stand")).toHaveCount(0);
});

// your seat taken, the middle stays where it was, the others' too
test("sitting down moves nothing on the table @sizes", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("batak"), "batak", "Ayşe");
  const where = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".bk-middle, .bk-seat .tb-mark")].map(
        (el) => {
          const r = el.getBoundingClientRect();
          return [r.left + r.width / 2, r.top + r.height / 2];
        },
      ),
    );
  const me = page.locator(".bk-seat.me");
  const sit = me.getByRole("button", { name: SIT });
  await expect(sit).toBeVisible();
  const before = await where();
  await sit.click();
  await expect(me).toContainText("Ayşe");
  // (a plate centred on half a pixel)
  const moved = (await where()).map((at, i) =>
    Math.hypot(at[0] - before[i][0], at[1] - before[i][1]),
  );
  expect(Math.max(...moved)).toBeLessThan(1.5);
});

// the roll before a game on, as on the site (useRoll.js)
test("everyone sits in the order they rolled, the highest speaking first", async ({
  browser,
}, info) => {
  const rolls = () => {
    sessionStorage.roll = "1";
    sessionStorage.botPace = "200";
  };
  const page = await enter(
    browser,
    info,
    room("batak"),
    "batak",
    "Ayşe",
    rolls,
  );
  const at = (s) => page.locator(`[data-seat="${s}"]`);
  await at(0).getByRole("button", { name: SIT }).click();
  for (const s of [1, 2, 3])
    await at(s).getByRole("button", { name: BOT }).click();
  await page.getByRole("button", { name: START }).click();
  const roll = page.locator(".roll-plate button");
  await expect(async () => {
    if (await roll.count()) await roll.click({ timeout: 300 });
    await expect(page.locator(".ready-says")).toHaveText(
      / (starts|başlıyor)$/,
      { timeout: 300 },
    );
  }).toPass({ timeout: 20000 });
  const order = await page.locator(".roll-seat > span").allTextContents();
  await expect.poll(() => game(page), NET).toBeTruthy();
  // the last of them deals, so the first speaks first
  expect((await game(page)).dealer).toBe(3);
  for (const [s, name] of order.entries())
    await expect(at(s)).toContainText(name.replace("🤖 ", ""));
});
