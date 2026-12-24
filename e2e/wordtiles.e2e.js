import { expect, test } from "./test";
import {
  BOT,
  NET,
  NEXT,
  SIT,
  START,
  TURN_TIME,
  drawn,
  enter,
  pick,
  room,
  siteMenu,
  turnLeft,
} from "./seats";

// Word tiles at the table: two browsers, or one against the bot. Its state
// through the dev-only window.wordtiles.
const game = (page) => page.evaluate(() => window.wordtiles?.get());
const square = (page, at) => page.locator(`.wt-board [data-at="${at}"]`);
const tile = (page, l) =>
  page.locator(`.wt-rack [data-tile="${l}"]:enabled`).first();
const PLAY = /^(Play|Oyna)/;
const go = (page) => page.getByRole("button", { name: PLAY });
const ENGLISH = /^(English|İngilizce)$/;
const MIDDLE = 84;
const DOTS = /^(Table menu|Masa menüsü)$/;
// the roll for who starts on, as on the site (useRoll.js)
const rolls = () => (sessionStorage.roll = "1");

const sit = async (page, seat) => {
  await page
    .locator(".tb-seat")
    .nth(seat)
    .getByRole("button", { name: SIT })
    .click();
  await drawn(page);
};
// the hands, and more of the game, as though dealt so
const deal = (page, hands, more) =>
  page.evaluate(
    ([hands, more]) => {
      const g = window.wordtiles.get();
      const all = g.hands.map((h, s) => (h ? [...hands[s]] : null));
      window.wordtiles.set({ ...g, hands: all, turn: 0, ...more });
    },
    [hands, more],
  );
// two at the English table, dealt
async function two(browser, info, at = room("words")) {
  const ayse = await enter(browser, info, at, "wordtiles", "Ayşe");
  await ayse.getByRole("button", { name: ENGLISH }).click();
  await sit(ayse, 0);
  const bora = await enter(browser, info, at, "wordtiles", "Bora");
  await expect(bora.locator(".tb-seat").first()).toContainText("Ayşe", NET);
  await sit(bora, 1);
  await ayse.getByRole("button", { name: START }).click(NET);
  await expect.poll(async () => (await game(bora))?.mode, NET).toBe("en");
  return [ayse, bora];
}
const drag = async (page, from, to) => {
  const [a, b] = [await from.boundingBox(), await to.boundingBox()];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
};

test("the table's first language is that of whoever opens it, then the one picked, kept while the room's at another game", async ({
  browser,
}, info) => {
  const at = room("words");
  const ayse = await enter(browser, info, at, "wordtiles", "Ayşe");
  const on = (page) => page.locator(".wt-languages [aria-current=true]");
  await expect(on(ayse)).toHaveText(
    info.project.use.locale?.startsWith("tr") ? /Türkçe/ : /English/,
  );
  await ayse.getByRole("button", { name: /^(Mixed|Karışık)$/ }).click();
  await pick(ayse, /^Go$/);
  await expect(ayse.locator(".wt-board")).toHaveCount(0);
  await pick(ayse, /^(Word tiles|Kelime taşları)$/);
  await expect(on(ayse)).toHaveText(/Mixed|Karışık/);
  // no matter the language of whoever comes later
  const bora = await enter(browser, info, at, "wordtiles", "Bora");
  await expect(on(bora)).toHaveText(/Mixed|Karışık/, NET);
});

test("words laid by taps on both pages, scored; out of tiles wins, and the next game waits to start @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await two(browser, info);
  await deal(ayse, ["catsxyz", "dogx"], { bag: [] });
  // each sees their own tiles alone
  await expect(bora.locator('.wt-rack [data-tile="d"]')).toHaveCount(1, NET);
  await expect(bora.locator('.wt-rack [data-tile="c"]')).toHaveCount(0);
  await square(ayse, MIDDLE - 1).click();
  for (const l of "cats") await tile(ayse, l).click();
  await expect(go(ayse)).toContainText("26");
  // hers alone till she plays it
  await expect(square(bora, MIDDLE).locator(".wt-tile")).toHaveCount(0);
  await go(ayse).click();
  await expect
    .poll(async () => (await game(bora)).score.slice(0, 2), NET)
    .toEqual([26, 0]);
  await expect(bora.locator(".wt-said")).toContainText("Ayşe +26 CATS");
  // down to the s: a second tap turns it
  await square(bora, MIDDLE + 2 - 39).click();
  await square(bora, MIDDLE + 2 - 39).click();
  for (const l of "dog") await tile(bora, l).click();
  await go(bora).click();
  await expect.poll(async () => (await game(ayse)).moves.length, NET).toBe(2);
  expect((await game(ayse)).moves[1].words).toEqual(["dogs"]);
  // his last tile over the o makes "ox": out, he gains what she holds
  await deal(ayse, ["", "x"], { turn: 1 });
  await deal(ayse, ["z", "x"], { turn: 1 });
  await expect
    .poll(async () => (await game(bora)).hands[1], NET)
    .toEqual(["x"]);
  await tile(bora, "x").click();
  await square(bora, MIDDLE + 2 - 26 + 1).click();
  await go(bora).click();
  await expect.poll(async () => (await game(ayse)).turn, NET).toBe(null);
  expect((await game(ayse)).ends.slice(0, 2)).toEqual([-8, 8]);
  await expect(ayse.locator(".wt-said")).toContainText(/Bora/);
  // in his stats by its language, though the menu has it once
  await siteMenu(bora).click();
  await bora
    .getByRole("button", { name: /^(Your stats|İstatistiklerin)$/ })
    .click();
  await expect(bora.locator(".dialog.stats")).toContainText(
    /Word tiles English|Kelime taşları İngilizce/,
  );
  // the stats, then the menu under them
  await bora.keyboard.press("Escape");
  await expect(bora.locator(".dialog.stats")).toHaveCount(0);
  await bora.keyboard.press("Escape");
  await expect(bora.locator(".site-menu")).toHaveCount(0);
  await bora.getByRole("button", { name: NEXT }).click();
  await expect(ayse.getByRole("button", { name: START })).toBeVisible(NET);
});

test("typed: a K goes in the word and doesn't knock; a word not in the list is refused; a joker takes the letter you haven't", async ({
  browser,
}, info) => {
  const [ayse] = await two(browser, info);
  await deal(ayse, ["skiq?ab", "dog"]);
  await ayse.keyboard.press("ArrowRight");
  await ayse.keyboard.type("skq");
  await ayse.keyboard.press("Enter");
  await expect(ayse.locator("[role=status]")).toHaveText(/SKQ isn't/);
  expect((await game(ayse)).turn).toBe(0);
  await ayse.keyboard.press("Backspace");
  // no n in hand
  await ayse.keyboard.type("in");
  await expect(square(ayse, MIDDLE + 3).locator(".joker")).toHaveText("N");
  // Escape takes them back, and they're put down again
  await ayse.keyboard.press("Escape");
  await expect(ayse.locator(".wt-square.put")).toHaveCount(0);
  await ayse.keyboard.press("Escape");
  await ayse.keyboard.press("ArrowDown");
  await ayse.keyboard.type("skin");
  await ayse.keyboard.press("Enter");
  await expect.poll(async () => (await game(ayse)).turn).toBe(1);
  const { board, moves } = await game(ayse);
  expect(board[MIDDLE + 39]).toBe("n?");
  expect(moves[0].words).toEqual(["skin"]);
});

test("dragged: a tile to a square, a joker asking its letter, on to another, and back to the rack", async ({
  browser,
}, info) => {
  const [ayse] = await two(browser, info);
  await deal(ayse, ["at?", "dog"]);
  await drag(ayse, tile(ayse, "?"), square(ayse, MIDDLE - 1));
  await ayse.locator(".wt-letters").getByRole("button", { name: "C" }).click();
  await drag(ayse, tile(ayse, "a"), square(ayse, MIDDLE + 5));
  await drag(ayse, square(ayse, MIDDLE + 5), square(ayse, MIDDLE));
  await drag(ayse, tile(ayse, "t"), square(ayse, MIDDLE + 1));
  await expect(go(ayse)).toBeEnabled();
  await drag(ayse, square(ayse, MIDDLE + 1), ayse.locator(".wt-shuffle"));
  await expect(tile(ayse, "t")).toBeEnabled();
  await drag(ayse, tile(ayse, "t"), square(ayse, MIDDLE + 1));
  await go(ayse).click();
  await expect
    .poll(async () => (await game(ayse)).moves[0]?.words)
    .toEqual(["cat"]);
});

test("a word tried while the other plays: hers alone, a tile back once its square's taken, played on her turn", async ({
  browser,
}, info) => {
  const [ayse, bora] = await two(browser, info);
  await deal(ayse, ["catsxyz", "dogsxyz"], { turn: 1 });
  await square(ayse, MIDDLE - 1).click();
  for (const l of "cat") await tile(ayse, l).click();
  await expect(go(ayse)).toBeDisabled();
  await expect(square(bora, MIDDLE).locator(".wt-tile")).toHaveCount(0);
  // his word down over the a
  await square(bora, MIDDLE).click();
  await square(bora, MIDDLE).click();
  await bora.keyboard.type("dog");
  await bora.keyboard.press("Enter");
  await expect.poll(async () => (await game(ayse)).turn, NET).toBe(0);
  await expect(square(ayse, MIDDLE)).toContainText("D");
  await expect(ayse.locator(".wt-square.put")).toHaveCount(2);
  await expect(tile(ayse, "a")).toBeEnabled();
  // refused, the word that isn't one shown where it lies
  await go(ayse).click();
  await expect(ayse.locator(".wt-square.wrong")).toHaveCount(3);
  await ayse.keyboard.press("Escape");
  await square(ayse, MIDDLE + 39).click();
  await tile(ayse, "s").click();
  await expect(square(ayse, MIDDLE + 39).locator(".wt-points")).toHaveText(
    "10",
  );
  await go(ayse).click();
  await expect
    .poll(async () => (await game(bora)).moves[1]?.words, NET)
    .toEqual(["dogs"]);
});

test("a joker waiting for its letter goes back once its square's taken", async ({
  browser,
}, info) => {
  const [ayse, bora] = await two(browser, info);
  await deal(ayse, ["?atsxyz", "dogsxyz"], { turn: 1 });
  await square(ayse, MIDDLE).click();
  await tile(ayse, "?").click();
  await expect(ayse.locator(".wt-letters")).toBeVisible();
  await square(bora, MIDDLE).click();
  await bora.keyboard.type("dog");
  await bora.keyboard.press("Enter");
  await expect.poll(async () => (await game(ayse)).turn, NET).toBe(0);
  await expect(ayse.locator(".wt-letters")).toHaveCount(0);
  await expect(tile(ayse, "?")).toBeEnabled();
});

test("a tile dragged along the rack takes its place there, on anyone's turn", async ({
  browser,
}, info) => {
  const [ayse] = await two(browser, info);
  await deal(ayse, ["catsxyz", "dog"], { turn: 1 });
  const order = () =>
    ayse
      .locator(".wt-rack [data-tile]")
      .evaluateAll((els) => els.map((el) => el.dataset.tile).join(""));
  await drag(ayse, tile(ayse, "z"), tile(ayse, "a"));
  expect(await order()).toBe("czatsxy");
  await drag(ayse, tile(ayse, "c"), tile(ayse, "y"));
  expect(await order()).toBe("zatsxyc");
});

test("a new game while a tile's dragged leaves the table standing", async ({
  browser,
}, info) => {
  const [ayse] = await two(browser, info);
  await deal(ayse, ["catsxyz", "dog"]);
  const z = await tile(ayse, "z").boundingBox();
  await ayse.mouse.move(z.x + z.width / 2, z.y + z.height / 2);
  await ayse.mouse.down();
  await ayse.mouse.move(z.x - 100, z.y + 100, { steps: 5 });
  await expect(ayse.locator(".wt-ghost")).toBeVisible();
  await deal(ayse, ["cat", "dog"]);
  await expect(ayse.locator(".wt-ghost")).toHaveCount(0);
  await ayse.mouse.up();
  await expect(ayse.locator(".wt-rack [data-tile]")).toHaveCount(3);
});

test("tiles swapped, then a pass, end the turn", async ({ browser }, info) => {
  const [ayse, bora] = await two(browser, info);
  await deal(ayse, ["catsxyz", "dogsxyz"]);
  const swap = (page) =>
    page.getByRole("button", { name: /^(Swap \/ Pass|Değiştir \/ Pas)/ });
  await swap(ayse).click();
  await tile(ayse, "x").click();
  await tile(ayse, "y").click();
  await ayse.getByRole("button", { name: /^(Swap|Değiştir) 2/ }).click();
  await expect.poll(async () => (await game(bora)).turn, NET).toBe(1);
  expect((await game(bora)).hands[0].join("")).toMatch(/^catsz/);
  await swap(bora).click();
  await bora.getByRole("button", { name: /^(Pass|Pas)/ }).click();
  await expect.poll(async () => (await game(ayse)).turn, NET).toBe(0);
  expect((await game(ayse)).still).toBe(2);
});

test("five of the six seats roll for who starts, on the bigger board, and the bots play mixed", async ({
  browser,
}, info) => {
  const at = room("words");
  const page = await enter(browser, info, at, "wordtiles", "Ayşe", rolls);
  await page.evaluate(() => sessionStorage.setItem("botPace", "100"));
  await page.getByRole("button", { name: /^(Mixed|Karışık)$/ }).click();
  await sit(page, 0);
  for (const n of [4, 3, 2, 1]) {
    await page.getByRole("button", { name: BOT }).last().click();
    await expect(page.getByRole("button", { name: BOT })).toHaveCount(n);
  }
  await page.getByRole("button", { name: START }).click();
  // till it's settled, a tie thrown again
  await expect(async () => {
    const roll = page.getByRole("button", { name: /^(Roll|Zar at)/ });
    if (await roll.isVisible()) await roll.click();
    expect((await game(page))?.mode).toBe("mixed");
  }).toPass(NET);
  // her pass when it's her turn; the bots' words
  await expect(async () => {
    const pass = page.getByRole("button", { name: /^(Swap \/ Pass)/ });
    if (await pass.isEnabled()) {
      await pass.click();
      await page.getByRole("button", { name: /^Pass/ }).click();
    }
    const { moves } = await game(page);
    expect(moves.filter((m) => m.words?.length).length).toBeGreaterThan(3);
  }).toPass(NET);
  const { hands, board } = await game(page);
  expect(hands[1]).toBe(null);
  expect(board).toHaveLength(15 * 15);
});

test("@sizes six at the table: everyone's name and score there, nothing over anything else", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("words"), "wordtiles", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "100000"));
  const clear = async (...what) => {
    const { width, height } = page.viewportSize();
    const boxes = [];
    for (const one of await page.locator(what.join(", ")).all())
      if (await one.isVisible()) boxes.push(await one.boundingBox());
    boxes.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.y).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      expect(a.y + a.height).toBeLessThanOrEqual(height);
      for (const b of boxes.slice(i + 1))
        expect(
          a.x + a.width <= b.x + 1 ||
            b.x + b.width <= a.x + 1 ||
            a.y + a.height <= b.y + 1 ||
            b.y + b.height <= a.y + 1,
        ).toBe(true);
    });
  };
  await sit(page, 0);
  for (let n = 4; n >= 0; n--) {
    await page.getByRole("button", { name: BOT }).last().click();
    await expect(page.getByRole("button", { name: BOT })).toHaveCount(n);
  }
  await clear(".tb-seat", ".wt-board", ".top-row button");
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  await deal(page, Array(6).fill("cat"));
  await expect(page.locator(".tb-seat .name")).toHaveCount(6);
  await expect(page.locator(".tb-seat .tb-points")).toHaveCount(6);
  await clear(
    ".tb-seat",
    ".wt-board",
    ".wt-rack button",
    ".wt-buttons button",
    ".top-row button",
  );
  // over, what each had left and the next game's button all there
  await deal(page, ["", ...Array(5).fill("catdogs")], {
    turn: null,
    bag: [],
    ends: [50, -10, -10, -10, -10, -10],
    winners: [0],
    winner: { seat: 0 },
  });
  await expect(page.locator(".wt-left li")).toHaveCount(6);
  await clear(
    ".tb-seat",
    ".wt-board",
    ".wt-left li",
    ".tb-next",
    ".top-row button",
  );
});

test("upright: a finger drags a tile, shown over it, to the square under the tile @phone", async ({
  browser,
}, info) => {
  const [ayse] = await two(browser, info);
  await deal(ayse, ["cat", "dog"]);
  // real touches, which the browser can take over to scroll or zoom
  const cdp = await ayse.context().newCDPSession(ayse);
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  const a = await tile(ayse, "a").boundingBox();
  const b = await square(ayse, MIDDLE).boundingBox();
  const [x, y] = [a.x + a.width / 2, a.y + a.height / 2];
  // the finger a tile's height under the square
  const [toX, toY] = [b.x + b.width / 2, b.y + b.height / 2 + a.height];
  await touch("touchStart", x, y);
  for (let i = 1; i <= 8; i++)
    await touch("touchMove", x + ((toX - x) * i) / 8, y + ((toY - y) * i) / 8);
  await expect(ayse.locator(".wt-ghost")).toBeVisible();
  await expect(square(ayse, MIDDLE)).toHaveClass(/drop/);
  await touch("touchEnd");
  await expect(square(ayse, MIDDLE).locator(".wt-tile")).toContainText("A");
  // a tap takes it back
  await square(ayse, MIDDLE).tap();
  await expect(ayse.locator(".wt-square.put")).toHaveCount(0);
});

test("@sizes a hint keeps clear of your tiles and buttons", async ({
  browser,
}, info) => {
  const page = await enter(
    browser,
    info,
    room("words"),
    "wordtiles",
    "Ayşe",
    () => {
      sessionStorage.setItem("hints", "20");
      sessionStorage.setItem("botPace", "100000");
    },
  );
  await page.getByRole("button", { name: SIT }).first().click();
  await page.getByRole("button", { name: BOT }).first().click();
  await page.getByRole("button", { name: START }).click();
  const hint = page.locator(".table-hint");
  await expect(hint).toBeVisible();
  const plate = await hint.boundingBox();
  for (const one of await page
    .locator(".wt-rack button, .wt-buttons button")
    .all()) {
    const box = await one.boundingBox();
    expect(
      box.y >= plate.y + plate.height ||
        box.y + box.height <= plate.y ||
        box.x >= plate.x + plate.width ||
        box.x + box.width <= plate.x,
    ).toBe(true);
  }
});

test("a turn out of time plays the word on the board, or passes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await two(browser, info);
  await ayse.getByRole("button", { name: DOTS }).click();
  await ayse.getByRole("button", { name: /^(Settings|Ayarlar)$/ }).click();
  await ayse
    .locator("label", { hasText: TURN_TIME })
    .locator("select")
    .selectOption("30");
  await ayse.keyboard.press("Escape");
  // both see it run, on her plate, and she by her rack too
  await expect(ayse.locator(".tb-time:not(.stands)")).toHaveCount(2);
  await expect(bora.locator(".tb-time:not(.stands)")).toHaveCount(1, NET);
  // her turn from here, a second and a half of its time left
  const short = async (hand) => {
    const { id, last } = await game(ayse);
    await turnLeft(ayse, `${id}.${last.n + 1}`, 1500);
    await ayse.evaluate((hand) => {
      const g = window.wordtiles.get();
      const n = g.last.n + 1;
      const last = { n, kind: "pass" };
      const hands = g.hands.with(0, [...hand]);
      window.wordtiles.set({ ...g, hands, turn: 0, last, since: n });
    }, hand);
  };
  await deal(ayse, ["cat", "dog"]);
  await square(ayse, MIDDLE - 1).click();
  await ayse.keyboard.type("cat");
  await short("cat");
  await expect.poll(async () => (await game(ayse)).turn, NET).toBe(1);
  expect((await game(ayse)).moves.at(-1).words).toEqual(["cat"]);
  // his time now, on both pages, hers over
  await expect(ayse.locator(".tb-time:not(.stands)")).toHaveCount(1, NET);
  // nothing on the board: a pass
  await short("xyz");
  await expect.poll(async () => (await game(ayse)).turn, NET).toBe(1);
  expect((await game(ayse)).moves.at(-1).words).toEqual([]);
  // his page gone, his time stands
  await bora.close({ runBeforeUnload: true });
  await expect(ayse.locator(".tb-time.stands")).toHaveCount(1, NET);
});

test("a hand is watched by its player's leave, and touched by no one else", async ({
  browser,
}, info) => {
  const at = room("words");
  const [ayse] = await two(browser, info, at);
  await deal(ayse, ["cat", "dog"]);
  const ece = await enter(browser, info, at, "wordtiles", "Ece");
  const tiles = ece.locator(".wt-rack [data-tile]");
  const where = ece.getByText(/^(Ask to watch from ⋯|İzlemek için ⋯.*)$/);
  await expect(where).toBeVisible(NET);
  await expect(tiles).toHaveCount(0);
  await ece.getByRole("button", { name: DOTS }).click();
  await ece
    .getByRole("button", {
      name: /^(Ask to watch|İzleme isteği gönder): Ayşe$/,
    })
    .click();
  await expect(where).toHaveCount(0);
  await ayse
    .getByRole("button", { name: /^(Accept|Kabul et)$/ })
    .click({ timeout: NET.timeout });
  // hers, face up, none of it to be taken
  await expect(tiles).toHaveCount(3, NET);
  expect(
    await tiles.evaluateAll((els) => els.map((e) => e.dataset.tile).join("")),
  ).toBe("cat");
  for (const one of await tiles.all()) await expect(one).toBeDisabled();
  await expect(ece.locator(".wt-buttons")).toHaveCount(0);
  // for everyone to see
  for (const page of [ayse, ece])
    await expect(page.locator(".tb-seat").first().locator(".eyes")).toBeVisible(
      NET,
    );
  // till she ends it
  await ayse.getByRole("button", { name: DOTS }).click();
  await ayse
    .getByRole("button", {
      name: /^(No more watching for|Artık izlemesin): Ece$/,
    })
    .click();
  await expect(tiles).toHaveCount(0, NET);
  await expect(ayse.locator(".eyes")).toHaveCount(0);
});
