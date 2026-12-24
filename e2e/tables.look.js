import { expect, test } from "./test";
import {
  BOT,
  CHECK,
  MENU,
  NET,
  SAVED,
  SETTINGS,
  SIT,
  START,
  bothSides,
  drawn,
  enter,
  pick,
  siteMenu,
  stateOf,
} from "./seats";

// Every shared table photographed, for `bun run look` alone
// (playwright.look.config.js): seats empty, waiting to start, in the middle
// of a game, at a hand's end and at the game's. The same chance and the same
// time each run, the games played on by their own bots, so two photos differ
// only by how the page draws them.

const GAMES = {
  backgammon: {},
  dama: { game: "backgammon", mode: /^Dama$/, bot: "Checkers" },
  checkers: {
    game: "backgammon",
    mode: /^(Checkers|Amerikan daması)$/,
    bot: "Checkers",
  },
  chess: { bot: "Chess", most: 60 },
  go: { bot: "Go", most: 120 },
  gomoku: {},
  fourinarow: {},
  tictactoe: {},
  supertictactoe: {
    game: "tictactoe",
    mode: /^(Tic-tac-toe Super|XOX Süper)$/,
  },
  dots: {},
  sos: {},
  mangala: {},
  morris: { most: 150 },
  seabattle: {},
  hangman: {},
  memory: {},
  ludo: { most: 900 },
  snakes: { most: 900 },
  yacht: { most: 900 },
  wallrace: { most: 60 },
  wordtiles: { most: 24 },
  batak: { most: 400 },
  dominoes: { most: 300 },
  pisyedili: { most: 300 },
  oldmaid: { most: 300 },
  pisti: { most: 400 },
  king: { most: 120 },
  poker: { most: 60 },
  twentyone: { most: 60 },
  mahjong: { most: 200 },
  pool: { most: 6 },
  threecushion: { most: 3 },
  carrom: { most: 6 },
  // no bot, or no turns: as it's dealt
  sudoku: { most: 0 },
  minesweeper: { most: 0 },
  wordsearch: { most: 0 },
  jigsaw: { most: 0 },
};
const FOLDERS = {
  backgammon: "Backgammon",
  gomoku: "Gomoku",
  fourinarow: "FourInARow",
  tictactoe: "TicTacToe",
  dots: "Dots",
  sos: "Sos",
  mangala: "Mangala",
  morris: "Morris",
  seabattle: "SeaBattle",
  hangman: "Hangman",
  memory: "Memory",
  ludo: "Ludo",
  snakes: "Snakes",
  yacht: "Yacht",
  wallrace: "WallRace",
  wordtiles: "WordTiles",
  batak: "Batak",
  dominoes: "Dominoes",
  pisyedili: "PisYedili",
  oldmaid: "OldMaid",
  pisti: "Pisti",
  king: "King",
  poker: "Poker",
  twentyone: "TwentyOne",
  mahjong: "Mahjong",
  pool: "Pool",
  threecushion: "ThreeCushion",
  carrom: "Carrom",
};

// those two can play on one device (Table's ⋯), Yours and theirs to read
const ACROSS = [
  "backgammon",
  "dama",
  "chess",
  "go",
  "gomoku",
  "fourinarow",
  "tictactoe",
  "supertictactoe",
  "dots",
  "sos",
  "mangala",
  "morris",
];
const FOLDERS_HELD = {
  backgammon: "Backgammon",
  dama: "Checkers",
  fourinarow: "FourInARow",
  go: "Go",
};

// In the page before its own scripts: chance the same each time, every place
// in the code that asks for it going through the same numbers by itself, so
// what's drawn there doesn't hang on what else was drawn before it; in a room
// named for it, the roll for who starts on (useRoll.js)
const steady = () => {
  if (location.pathname.includes("-roll-")) sessionStorage.setItem("roll", 1);
  const drawn = {};
  Math.random = () => {
    const place = new Error().stack.split("\n")[2];
    const at = (drawn[place] = ((drawn[place] ?? 7) + 0x6d2b79f5) | 0);
    let t = Math.imul(at ^ (at >>> 15), 1 | at);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  sessionStorage.setItem("botPace", "1000000000");
};

async function open(browser, info, name, game) {
  const at = `look-${name}-${info.project.name}`.slice(0, 30);
  const page = await enter(browser, info, at, game, "Ayşe", steady);
  await page.clock.install({ time: new Date("2026-01-05T12:00:00Z") });
  await expect(page.locator(".tb-fit")).toBeVisible();
  return page;
}

// what moves on the board or says so for a while is over
async function still(page) {
  await page.clock.runFor(8000);
  await drawn(page);
  // Mangala's stones drawn afresh: one that slid here is kept as it was drawn
  // on its way, a part of a pixel off
  const stones = page.locator(".mg-stones");
  if (!(await stones.count())) return;
  await stones.evaluate((el) => (el.style.display = "none"));
  await drawn(page);
  await stones.evaluate((el) => (el.style.display = ""));
  await drawn(page);
}

const shoot = async (page, name) => {
  await still(page);
  await expect.soft(page).toHaveScreenshot(`${name}.png`);
};

// The game played on by its bot in every seat, in the page, `most` moves at
// the most: how it stood halfway, a player's turn, the first time at each of
// its phases (a bid, a card to bury), once a hand was over, and once it all was
const playOn = (page, game, folder, most) =>
  page.evaluate(
    async ([game, folder, most]) => {
      const from = (file) => import(`/src/Components/${folder}/${file}.js`);
      const bot =
        folder === "Snakes"
          ? { play: (await from("rules")).roll }
          : (await from("bot")).default;
      // a bot that thinks for so long, for as many looks instead
      const now = performance.now;
      let looks = 0;
      performance.now = () => looks++ / 20;
      const over = (g) => g.turn === null || g.winner || g.winners;
      let g = window[game].get();
      const seen = [g];
      let hand = null;
      while (seen.length <= most && !over(g)) {
        const next = await bot.play(g, g.turn);
        if (!next) break;
        g = { ...next, touched: true };
        if (g.phase === "over") hand ??= seen.length;
        seen.push(g);
      }
      performance.now = now;
      const to = hand ?? seen.length - 1;
      const mid = seen.findLastIndex(
        (s, i) => i <= to * 0.6 && s.turn === 0 && s.phase !== "over",
      );
      window.look = {
        mid: seen[Math.max(mid, 0)],
        hand: hand && seen[hand],
        end: over(g) ? g : null,
        other: seen.findLast((s) => s.turn === 1),
      };
      for (const s of seen)
        if (s.phase && s.phase !== "over" && s.turn === 0)
          window.look[s.phase] ??= s;
      return Object.keys(window.look).filter(
        (k) => window.look[k] && k !== "other",
      );
    },
    [game, folder, most],
  );
const show = (page, game, at) =>
  page.evaluate(
    ([game, at]) => {
      const n = window[game].get().last.n + 1;
      const g = window.look[at];
      window[game].set({ ...g, last: { ...g.last, n: g.last.n + n } });
    },
    [game, at],
  );

// Ayşe in the first seat and a bot in each of the others
async function seated(page) {
  const sit = page.getByRole("button", { name: SIT });
  const seats = await sit.count();
  // the far seat of two is listed first
  if (seats) await sit.nth(seats === 2 ? 1 : 0).click();
  await drawn(page);
  const add = page.locator("#detail").getByRole("button", { name: BOT });
  while (await add.count()) {
    const left = await add.count();
    await add.first().click();
    await expect(add).toHaveCount(left - 1);
  }
}

for (const [name, { game = name, mode, bot, most = 300 }] of Object.entries(
  GAMES,
))
  test(`${name}: from empty seats to its end @look`, async ({
    browser,
  }, info) => {
    test.slow();
    const page = await open(browser, info, name, game);
    if (mode) await pick(page, mode);
    await expect(page.locator(".top-row")).toBeVisible();
    await shoot(page, `${name}-empty`);
    await seated(page);
    const start = page.getByRole("button", { name: START });
    if (await start.count()) {
      await shoot(page, `${name}-ready`);
      await start.click();
    }
    await expect
      .poll(() => page.evaluate((g) => !!window[g].get(), game))
      .toBe(true);
    if (!most) return shoot(page, `${name}-dealt`);
    for (const at of await playOn(page, game, bot ?? FOLDERS[game], most)) {
      await show(page, game, at);
      await shoot(page, `${name}-${at}`);
    }
  });

// two on one device, the screen flat between them: what's one's to read
// turned to them
for (const [name, { game = name, mode, bot }] of Object.entries(GAMES).filter(
  ([name]) => ACROSS.includes(name),
))
  test(`${name}: face to face @look`, async ({ browser }, info) => {
    const page = await open(browser, info, `${name}-2`, game);
    if (mode) await pick(page, mode);
    await page.getByRole("button", { name: SIT }).nth(1).click();
    await bothSides(page, true);
    await expect
      .poll(() => page.evaluate((g) => !!window[g].get(), game))
      .toBe(true);
    await playOn(page, game, bot ?? FOLDERS[game], 30);
    // its other player's turn
    await page.evaluate(() => (window.look.mid = window.look.other));
    await show(page, game, "mid");
    await shoot(page, `${name}-across`);
  });

test("tombala: cards picked, numbers drawn @look", async ({
  browser,
}, info) => {
  const page = await open(browser, info, "tombala", "tombala");
  await shoot(page, "tombala-empty");
  await page.locator(".tm-pick").nth(4).click();
  const add = page.locator("#detail").getByRole("button", { name: BOT });
  for (let n = 0; n < 3; n++) {
    await add.click();
    await drawn(page);
  }
  await shoot(page, "tombala-ready");
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  await page.evaluate(() => {
    const g = window.tombala.get();
    const drawn = Array.from({ length: 40 }, (_, i) => ((i * 37) % 90) + 1);
    const last = { n: g.last.n + 1, kind: "draw", number: drawn[39], seat: 0 };
    window.tombala.set({ ...g, drawn, last });
  });
  await shoot(page, "tombala-mid");
});

// a word or a drawing for the others, who are people
for (const name of ["namecity", "drawguess"])
  test(`${name}: two at it @look`, async ({ browser }, info) => {
    test.slow();
    const page = await open(browser, info, name, name);
    await shoot(page, `${name}-empty`);
    await page.getByRole("button", { name: SIT }).first().click();
    await drawn(page);
    const at = `look-${name}-${info.project.name}`.slice(0, 30);
    const other = await enter(browser, info, at, name, "Bora");
    await other.getByRole("button", { name: SIT }).first().click(NET);
    await expect(page.getByRole("button", { name: START })).toBeVisible(NET);
    await shoot(page, `${name}-ready`);
    await page.getByRole("button", { name: START }).click();
    await expect.poll(() => stateOf(page, name)).toBeTruthy();
    await shoot(page, `${name}-dealt`);
  });

// what opens over a table, the same at each, one table having them all
test("the menus and the dialogs @look", async ({ browser }, info) => {
  test.slow();
  const page = await open(browser, info, "menus", "batak");
  const esc = () => page.keyboard.press("Escape");
  const menu = async (item) => {
    await page.getByRole("button", { name: MENU }).click();
    if (item) await page.getByRole("button", { name: item }).click();
  };
  await seated(page);
  await page.getByRole("button", { name: START }).click();
  await drawn(page);
  await playOn(page, "batak", "Batak", 400);
  // a game kept, for the lists of them, and one hand of it played
  await show(page, "batak", "hand");
  await still(page);

  await siteMenu(page).click();
  await shoot(page, "menu");
  await page.locator(".site-menu .here .rename").click();
  await shoot(page, "menu-name");
  await page.locator(".site-menu .find").fill("zzz");
  await shoot(page, "menu-none");
  await page.locator(".site-menu .stats").click();
  await shoot(page, "stats");
  await page.locator(".dialog button.close").click();
  await esc();

  await page.locator(".top-row .help-toggle").click();
  await shoot(page, "help");
  await esc();
  await menu();
  await shoot(page, "table-menu");
  await esc();
  await menu(SETTINGS);
  await shoot(page, "settings");
  await esc();
  await page.evaluate(() => {
    const saves = JSON.parse(localStorage.getItem("batak-save"));
    const at = Date.UTC(2026, 0, 5, 12);
    const kept = saves.map((s) => ({ ...s, at }));
    localStorage.setItem("batak-save", JSON.stringify(kept));
  });
  await menu(SAVED);
  await shoot(page, "saves");
  await page.locator(".saves button").first().click();
  await page.locator(".dialog textarea").fill("zzz");
  await expect(page.locator(".dialog button.armed")).toBeVisible();
  await page.screenshot();
  await expect.soft(page).toHaveScreenshot("saves-asked.png");
  await esc();
  await page.locator(".scores > summary").click();
  await shoot(page, "sheet");
});

test("the stats of a game played @look", async ({ browser }, info) => {
  const page = await open(browser, info, "stats", "fourinarow");
  await seated(page);
  await expect.poll(() => stateOf(page, "fourinarow")).toBeTruthy();
  await still(page);
  await playOn(page, "fourinarow", "FourInARow", 60);
  for (const at of ["mid", "end"]) {
    await show(page, "fourinarow", at);
    await still(page);
  }
  await siteMenu(page).click();
  await page.locator(".site-menu .stats").click();
  await shoot(page, "stats-played");
});

// asked of two players here
test("a ready check @look", async ({ browser }, info) => {
  const page = await open(browser, info, "check", "yacht");
  await page.getByRole("button", { name: SIT }).first().click();
  await drawn(page);
  const at = `look-check-${info.project.name}`;
  const other = await enter(browser, info, at, "yacht", "Bora");
  await other.getByRole("button", { name: SIT }).first().click(NET);
  await expect(page.locator(".tb-seat").nth(1)).toContainText("Bora", NET);
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: CHECK }).click();
  await shoot(page, "ready-check");
  await page.locator(".ready-plate button[aria-pressed]").click();
  await shoot(page, "ready-check-pressed");
});

test("the roll for who starts, and a game that crashed @look", async ({
  browser,
}, info) => {
  const page = await open(browser, info, "roll", "backgammon");
  await seated(page);
  await shoot(page, "roll");
  await page.getByRole("button", { name: /^(Roll|Zar at)/ }).click();
  await shoot(page, "rolled");
  await page.evaluate(() => window.backgammon.set({ last: { n: 1 } }));
  await expect(page.locator("#error-page")).toBeVisible();
  await shoot(page, "crashed");
});

// held over the board and not let go yet, and what shows under the pointer
test("a piece held, a place pointed at @look", async ({ browser }, info) => {
  test.slow();
  const held = async (name, game, from, mode) => {
    const page = await open(browser, info, `${name}-held`, game);
    if (mode) await pick(page, mode);
    await seated(page);
    await expect.poll(() => stateOf(page, game)).toBeTruthy();
    await still(page);
    await playOn(page, game, FOLDERS_HELD[name], 40);
    await show(page, game, "mid");
    await still(page);
    const { x, y, width, height } = await page
      .locator(from)
      .last()
      .boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await shoot(page, `${name}-pointed`);
    await page.mouse.down();
    await page.mouse.move(x + width, y - height, { steps: 5 });
    await drawn(page);
    await expect.soft(page).toHaveScreenshot(`${name}-held.png`);
    await page.context().close();
  };
  await held("backgammon", "backgammon", ".bg-checker.white");
  await held("dama", "backgammon", ".bg-checker.white", /^Dama$/);
  await held("fourinarow", "fourinarow", ".fr-col.open");
  await held("go", "go", ".go-point");
});
