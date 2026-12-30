import { expect } from "@playwright/test";

// The table's seats in the e2e tests (Table, src/Components/Table): labels
// in English (desktop) or Turkish (phones)

export const SIT = /^(Sit|Otur)$/;
export const BOTH = /^(Play both sides|İki tarafı da oyna)$/;
export const MENU = /^(Table menu|Masa menüsü)$/;
export const FACING = /^(Face to face|Karşılıklı)$/;
export const NEXT = /^(Next game|Sonraki oyun)$/;
export const START = /^(Start|Başlat)$/;
export const SETTINGS = /^(Settings|Ayarlar)$/;
// whose presses start the next round (Settings.jsx): all, half or off
export const WAIT_ALL = /^(Next round waits for|Sonraki el kimi bekler)$/;
export const READY = /^(ready|hazır)$/;
// a turn's time (Settings, everyone's)
export const TURN_TIME = /^(Time a turn|Tur süresi)/;
export const HINTS = /^(Key hints|Tuş ipuçları)$/;
// a ready check after a break (⋯, hooks/useRoom.js): its item, its end, each
// player's Ready, a move tried meanwhile, and how it ends
export const CHECK = /^(Start a ready check|Hazır kontrolü başlat)$/;
export const END_CHECK = /^(End the ready check|Hazır kontrolünü bitir)$/;
export const BACK = /^(Ready|Hazırım)$/;
export const WAITING =
  /^(Waiting for everyone to be ready|Herkesin hazır olması bekleniyor)$/;
export const ALL_BACK = /^(Everyone's ready|Herkes hazır)$/;
export const CHECK_ENDED = /^(Ready check ended|Hazır kontrolü bitti)$/;
// on to the next round or game without the rest's press (⋯)
export const GO_ON = /^(Go on without waiting|Beklemeden devam et)$/;
export const SOUND = /^(Sound|Ses)$/;
export const LANGUAGE = /^(Language|Dil)$/;

// where your games are kept (YourGames.jsx), from there or the stats
export const KEPT = /^(Where your games are kept|Oyunların nerede duruyor)$/;

// a table's ⋯ → Settings (Settings.jsx, Okey's too), closed with Escape
export async function settings(page) {
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: SETTINGS }).click();
}

// why the menu can't take the room to another game, or mode, now
export const IN_PLAY =
  /^(A game is in play: finish it, or start a new one in ⋯|Oyun sürüyor: bitirin ya da ⋯ menüsünden yenisini başlatın)$/;
export const PLAYERS_ONLY =
  /^(Only the players can change the game|Oyunu yalnızca oynayanlar değiştirebilir)$/;
// the other's seat may come over the network after the page: slowly with
// the whole suite running at once
export const NET = { timeout: 30000 };

export const room = (game) =>
  `e2e-${game}-${Math.random().toString(36).slice(2, 10)}`;

// ☰ on the table's own row, once it's there: the page's corner holds one till
// then (SiteButtons.css), hidden as the row comes, and a click that found
// that one waits for it for good. A game that crashed has the corner's alone.
export const siteMenu = (page) =>
  page
    .locator(".top-row, #root:has(#error-page) .corner")
    .getByRole("button", { name: /^(Menu|Menü)$/ });

// and ? there, for the same reason
export const help = (page) =>
  page
    .locator(".top-row")
    .getByRole("button", { name: /^(How to play|Nasıl oynanır)$/ });

// a game in the site's menu (Menu.jsx), by its tile's name, picked: the
// room goes there, everyone in it, as its table allows
export async function pick(page, name) {
  await siteMenu(page).click();
  await page.locator(".site-menu .games").getByRole("button", { name }).click();
}

// each game's first way to play, as the menu names it
const FIRST = {
  tictactoe: /^(Tic-tac-toe Classic|XOX Klasik)$/,
  backgammon: /^(Backgammon|Tavla)$/,
  dots: /^(Dots and boxes|Kare kapmaca)$/,
  sos: /^SOS$/,
  memory: /^(Memory|Hafıza)$/,
  ludo: /^(Ludo|Kızma birader)$/,
  snakes: /^(Snakes and ladders|Yılan merdiven)$/,
  seabattle: /^(Sea battle|Amiral battı)$/,
  yacht: /^(Yacht|Yat)$/,
  chess: /^(Chess|Satranç)$/,
  go: /^Go$/,
  gomoku: /^(Five in a row|Beşi bir sırada)$/,
  fourinarow: /^(Four in a row|Dördü bir sırada)$/,
  batak: /^Batak$/,
  mangala: /^Mangala$/,
  tombala: /^Tombala$/,
  pisyedili: /^Pis yedili$/,
  dominoes: /^(Dominoes|Domino)$/,
  wordtiles: /^(Word tiles|Kelime taşları)$/,
  mahjong: /^Mahjong$/,
  king: /^King$/,
  poker: /^Poker$/,
  threecushion: /^(Three-cushion|Üç bant)$/,
  carrom: /^(Carrom|Karom)$/,
  pool: /^(Pool|Bilardo)$/,
  pisti: /^Pişti$/,
  twentyone: /^21 Blackjack$/,
  oldmaid: /^(Old Maid|Papaz kaçtı)$/,
  morris: /^(Nine men's morris|Dokuz taş)$/,
  wallrace: /^(Wall race|Duvar yarışı)$/,
  hangman: /^(Hangman|Adam asmaca)$/,
  namecity: /^(Name, city, animal|İsim şehir hayvan)$/,
  drawguess: /^(Draw and guess|Çiz ve bil)$/,
  sudoku: /^Sudoku$/,
  minesweeper: /^(Minesweeper|Mayın tarlası)$/,
  wordsearch: /^(Word search|Kelime avı)$/,
  jigsaw: /^(Jigsaw|Yapboz)$/,
};
const made = new Set();

// a page in `room`, named, watching, at `game`: the room's first page
// takes it there (a room plays Okey till then), not waiting to hear from
// others first (sessionStorage alone, root.jsx); the others find it there
// once it comes over the network
export async function enter(browser, info, room, game, name, init) {
  const { viewport, hasTouch, locale } = info.project.use;
  const context = await browser.newContext({ viewport, hasTouch, locale });
  // sitting down is the test's to do (hooks/useAutoSit.js), unless it's
  // about that (join)
  await context.addInitScript(() => sessionStorage.setItem("watch", "1"));
  // run in the page before its own scripts, every time it loads
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const first = !made.has(room);
  made.add(room);
  await player(page, name, first && room);
  await page.goto(`/${room}`);
  if (first && FIRST[game]) await pick(page, FIRST[game]);
  return page;
}

// The site closed, the room's state gone with its only page, and opened
// again on the same device, in a new room at `game` (Okey's needs no pick);
// its last game kept (Saves.jsx) played on from ⋯
export const SAVED = /^(Saved games|Kayıtlı oyunlar)$/;
export async function reopen(page, game, name) {
  // kept a second after the last move
  await page.waitForTimeout(1500);
  const context = page.context();
  await page.close();
  const at = room(game);
  made.add(at);
  const next = await context.newPage();
  await player(next, name, at);
  await next.goto(`/${at}`);
  if (FIRST[game]) await pick(next, FIRST[game]);
  await next.evaluate(() => sessionStorage.setItem("botPace", "100"));
  await next.getByRole("button", { name: MENU }).click();
  await next.getByRole("button", { name: SAVED }).click();
  await next.locator(".saves button").first().click();
  await next.locator(".dialog button.armed").click();
  await drawn(next);
  return next;
}

// a page in `room`, named, that sits down by itself, the room's first or not
export async function join(browser, info, room, name, init, arg) {
  const { viewport, hasTouch, locale } = info.project.use;
  const context = await browser.newContext({ viewport, hasTouch, locale });
  if (init) await context.addInitScript(init, arg);
  const page = await context.newPage();
  const first = !made.has(room);
  made.add(room);
  await player(page, name, first && room);
  await page.goto(`/${room}`);
  return page;
}

// A page's player before it loads, named `name`, as the site makes one
// (useStore.js) but under the name they'd have changed it to; a browser's
// one player, so a second tab is the same. `alone`, a room's first page
// there, not waiting to hear from others (root.jsx, which clears it): set
// once, a reload coming back without it.
export const player = (page, name, alone) =>
  page.addInitScript(
    ([name, alone]) => {
      if (!localStorage.getItem("user")) {
        const id = () => Math.random().toString(36).slice(2, 15);
        const currentUser = { id: id() + id(), name, color: "blue" };
        localStorage.setItem(
          "user",
          JSON.stringify({ state: { currentUser, named: true }, version: 0 }),
        );
      }
      if (alone && !sessionStorage.getItem("player")) {
        sessionStorage.setItem("alone", alone);
      }
      sessionStorage.setItem("player", "1");
    },
    [name, alone],
  );

// a page at `game` in `room`, named, its seat taken (0 or 1)
export async function sitDown(browser, info, room, game, name, seat, init) {
  const page = await enter(browser, info, room, game, name, init);
  const sit = page.locator(".tb-plate").getByRole("button", { name: SIT });
  // the board lists the far seat first, the first seat's for a page that
  // hasn't sat
  await sit.nth(seat ? 0 : 1).click();
  await drawn(page);
  return page;
}

export const BOT = /^(Add a bot|Bot ekle)$/;

// the page shows its game as it is: what a tap just did, before the next
// one is told by what's on it (any evaluate waits for it, test.js)
export const drawn = (page) => page.evaluate(() => {});

// a page in the first seat, a bot in the other, its moves 100 ms apart
export async function againstBot(browser, info, room, game) {
  const page = await sitDown(browser, info, room, game, "Ayşe", 0);
  await page.evaluate(() => sessionStorage.setItem("botPace", "100"));
  // the other seat's, once this one's taken
  const bot = page.getByRole("button", { name: BOT });
  await expect(bot).toHaveCount(1);
  await bot.click();
  return page;
}

// one page sitting in both seats, face to face or not
export async function bothSides(page, facing) {
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: BOTH }).click();
  if (!facing) return;
  await settings(page);
  await page.getByRole("checkbox", { name: FACING }).check();
  await page.keyboard.press("Escape");
}

// the most of `selector` animating at once as `page` reloads, looked at each
// frame from its first, till `there` has shown for a second
export async function movedOnReload(page, selector, there) {
  await page.addInitScript((selector) => {
    window.most = 0;
    const look = () => {
      const els = [...document.querySelectorAll(selector)];
      const now = els.filter((el) => el.getAnimations().length).length;
      window.most = Math.max(window.most, now);
      requestAnimationFrame(look);
    };
    look();
  }, selector);
  await page.reload();
  await there();
  await page.waitForTimeout(1000);
  return page.evaluate(() => window.most);
}

// seated in seat 1 at Okey, as a page joining a table sits down by itself
export const inSeat1 = (page, name = "Ayşe") =>
  expect
    .poll(
      () => page.evaluate(() => window.okey?.get()?.players[0].user?.name),
      NET,
    )
    .toBe(name);

// A game going at a table seated round it (Table/Round.jsx): Ayşe in the
// first seat, then the `others` by name, a page each, then `bots`, their
// moves 100 ms apart. Every page, Ayşe's first, once it has the game.
export async function around(browser, info, game, more = {}) {
  const { others = [], bots = 0 } = more;
  const at = room(game);
  const state = (page) => page.evaluate((g) => window[g]?.get(), game);
  const pages = [];
  for (const [s, name] of ["Ayşe", ...others].entries()) {
    const page = await enter(browser, info, at, game, name);
    await page
      .locator(".tb-seat")
      .nth(s)
      .getByRole("button", { name: SIT })
      .click(NET);
    await drawn(page);
    pages.push(page);
    await expect(pages[0].locator(".tb-seat").nth(s)).toContainText(name, NET);
  }
  const [ayse] = pages;
  await ayse.evaluate(() => sessionStorage.setItem("botPace", "100"));
  const add = ayse.getByRole("button", { name: BOT });
  for (let n = 0; n < bots; n++) {
    const left = await add.count();
    await add.first().click();
    await expect(add).toHaveCount(left - 1);
  }
  await ayse.getByRole("button", { name: START }).click();
  for (const page of pages)
    await expect.poll(async () => !!(await state(page)), NET).toBe(true);
  return pages;
}

// the state of `game` on `page`, and changed there
export const stateOf = (page, game) =>
  page.evaluate((g) => window[g].get(), game);
export const setState = (page, game, more) =>
  page.evaluate(
    ([g, more]) => {
      const now = window[g].get();
      const last = { ...now.last, n: now.last.n + 1, kind: "new" };
      window[g].set({ ...now, last, ...more });
    },
    [game, more],
  );

// The turn `key` about to be set in the page has `left` ms of its time, as
// one gone on with after a reload (hooks/useTurnTimer.js): the turn before's
// count, still ticking there, doesn't go over it
export const turnLeft = (page, key, left) =>
  page.evaluate(
    ([key, left]) => {
      const set = (window.setItem ??= Storage.prototype.setItem);
      Storage.prototype.setItem = function (name, value) {
        if (name !== "turn-time" || JSON.parse(value).key === key)
          set.call(this, name, value);
      };
      localStorage.setItem("turn-time", JSON.stringify({ key, left }));
    },
    [key, left],
  );
