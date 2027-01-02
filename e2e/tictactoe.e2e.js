import { readFileSync } from "node:fs";
import { expect, test } from "./test";
import {
  NET,
  BOT,
  MENU,
  IN_PLAY,
  NEXT,
  SIT,
  againstBot,
  pick,
  enter,
  bothSides,
  movedOnReload,
  room,
  settings,
  sitDown,
  HINTS,
  WAIT_ALL,
  LANGUAGE,
  CHECK,
  END_CHECK,
  BACK,
  WAITING,
  ALL_BACK,
  CHECK_ENDED,
  GO_ON,
  player,
  siteMenu,
  SAVED,
  KEPT,
} from "./seats";

// Tic-tac-toe at the table: two browsers, or one device playing both
// sides. Its state through the dev-only window.tictactoe.
const WINS = (name) => new RegExp(`^${name} (wins!|kazandı!)$`);
const game = (page) => page.evaluate(() => window.tictactoe?.get());
const cell = (page, i) => page.locator(`[data-cell="${i}"]`);
const SUPER = /^(Tic-tac-toe Super|XOX Süper)$/;
const CLASSIC = /^(Tic-tac-toe Classic|XOX Klasik)$/;
const NEW_GAME = /^(New Game|Yeni oyun)$/;
const UPDATE = /^(Update to the new version|Yeni sürüme geç)$/;
// a picture of one dot
const DOT = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const FEEDBACK = /^(Send feedback|Geri bildirim gönder)$/;

async function twoPlayers(browser, info) {
  const at = room("ttt");
  const x = await sitDown(browser, info, at, "tictactoe", "Ayşe", 0);
  const o = await sitDown(browser, info, at, "tictactoe", "Bora", 1);
  await expect.poll(() => game(x), NET).toBeTruthy();
  await expect.poll(() => game(o), NET).toBeTruthy();
  return { x, o };
}

// a match (match.js), picked before it starts, over once one's sure of it
test("best of three: fixed once it starts, won at two, the next from nothing", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  const match = (page) => page.getByRole("combobox", { name: /^(Match|Maç)$/ });
  await settings(x);
  await match(x).selectOption("3");
  await x.keyboard.press("Escape");
  const score = (page, i) => page.locator(".tb-points").nth(i);
  await expect(score(o, 0)).toHaveText("0/2", NET);
  // X takes the first row, O's marks in the second
  const win = async (first, second) => {
    for (const [page, i] of [
      [first, 0],
      [second, 3],
      [first, 1],
      [second, 4],
      [first, 2],
    ]) {
      await expect
        .poll(async () => (await game(page)).turn, NET)
        .not.toBe(null);
      const n = (await game(page)).cells.filter((c) => c !== null).length;
      await cell(page, i).click();
      for (const p of [first, second]) {
        await expect
          .poll(
            async () => (await game(p)).cells.filter((c) => c !== null).length,
            NET,
          )
          .toBe(n + 1);
      }
    }
  };
  await win(x, o);
  await settings(x);
  await expect(match(x)).toBeDisabled();
  await x.keyboard.press("Escape");
  await x.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await game(o)).winner ?? null, NET).toBe(null);
  // O starts the second and takes it: one each, still on
  await win(o, x);
  expect((await game(x)).score).toEqual([1, 1]);
  await x.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await game(o)).winner ?? null, NET).toBe(null);
  await win(x, o);
  for (const page of [x, o]) {
    await expect(page.locator(".tt-margin p")).toHaveText(
      /^(Ayşe wins the match!|Maçı Ayşe kazandı!)$/,
      NET,
    );
    await expect(score(page, 0)).toHaveText(page === x ? "1/2" : "2/2");
  }
  await x.getByRole("button", { name: /^(New match|Yeni maç)$/ }).click();
  await expect.poll(async () => (await game(o)).score, NET).toEqual([0, 0]);
  await expect(score(o, 0)).toHaveText("0/2");
});

test("X wins in a row: both pages, the score, then O starts @sizes", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  // marks in turn, each seen on the other page; one out of turn does nothing
  for (const [page, i] of [
    [x, 0],
    [o, 3],
    [x, 1],
    [o, 4],
  ]) {
    await cell(page, i).click();
    const other = page === x ? o : x;
    await expect(other.locator(".tt-ink")).toHaveCount(
      (await game(page)).cells.filter((c) => c !== null).length,
      NET,
    );
  }
  await cell(o, 8).click();
  expect((await game(o)).cells[8]).toBe(null);
  await cell(x, 2).click();
  for (const page of [x, o]) {
    await expect(page.locator(".tt-margin p")).toHaveText(WINS("Ayşe"), NET);
    await expect(page.locator(".tt-strike")).toHaveCount(1);
  }
  // both pages clap, once
  for (const page of [x, o]) {
    await expect.poll(() => page.evaluate(() => window.tableApplause)).toBe(1);
  }
  // each page lists the other first, the points on each one's plate
  await expect(x.locator(".tb-points")).toHaveText(["0", "1"]);
  await expect(o.locator(".tb-points")).toHaveText(["1", "0"], NET);
  // a tap on the sheet: the next game, O to start
  await o.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await game(x)).turn, NET).toBe(1);
  await expect(x.locator(".tt-ink")).toHaveCount(0);
});

// a language picked (⋯ → Settings) draws the page afresh in it, mid-game:
// still in the room and in the seat, the game going on; kept on the device
test("a language picked redraws the page mid-game, and is kept", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  await cell(x, 0).click();
  await expect(o.locator(".tt-ink")).toHaveCount(1, NET);
  const tr = info.project.use.locale === "tr-TR";
  await settings(x);
  await x
    .getByRole("combobox", { name: LANGUAGE })
    .selectOption(tr ? "en" : "tr");
  const menu = x.getByRole("button", {
    name: tr ? "Table menu" : "Masa menüsü",
    exact: true,
  });
  await expect(menu).toBeVisible();
  await expect(x.locator(".tt-ink")).toHaveCount(1);
  // the game carries on between the two
  await cell(o, 4).click();
  await expect(x.locator(".tt-ink")).toHaveCount(2, NET);
  await cell(x, 1).click();
  await expect(o.locator(".tt-ink")).toHaveCount(3, NET);
  await x.reload();
  await expect(menu).toBeVisible(NET);
});

// The room waits for everyone (⋯ → Settings, picked by one player for
// all): the next game deals once both have tapped for it, each tap shown
// by its player's name; ⋯ → New Game still deals at once. Half: of two,
// one tap.
test("the next game waits for both players, once the room says so", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  await settings(x);
  await x.getByRole("combobox", { name: WAIT_ALL }).selectOption("all");
  await x.keyboard.press("Escape");
  // Bora hears of it, and his device keeps it
  await expect(
    o.getByText(
      /^Ayşe: (next round waits for everyone|sonraki el herkesi bekler)$/,
    ),
  ).toBeVisible(NET);
  const kept = () => JSON.parse(localStorage.getItem("wait-all")).state.wait;
  expect(await o.evaluate(kept)).toBe("all");
  // X wins along the top row
  for (const [page, i] of [
    [x, 0],
    [o, 3],
    [x, 1],
    [o, 4],
    [x, 2],
  ]) {
    const seat = page === x ? 0 : 1;
    await expect.poll(async () => (await game(page)).turn, NET).toBe(seat);
    await cell(page, i).click();
  }
  await expect.poll(async () => (await game(o)).winner?.seat, NET).toBe(0);
  // Bora's tap: ready, on both pages, and no new game yet
  const next = (page) => page.getByRole("button", { name: NEXT });
  // the tap's sign on the board, with how many have pressed
  const sign = (page) => page.locator(".tb-next");
  await expect(sign(o)).toHaveText(/^(Next game|Sonraki oyun)N 0\/2$/);
  await next(o).click();
  await expect(next(o)).toHaveAttribute("aria-pressed", "true");
  for (const page of [x, o]) {
    await expect(page.locator(".tb-plate .ready")).toHaveCount(1, NET);
  }
  // Bora's says it waits for Ayşe, hers that one of two has pressed
  await expect(sign(o)).toHaveText(
    /^✓ (Next game|Sonraki oyun)N(Waiting for the others|Diğerleri bekleniyor) 1\/2$/,
  );
  await expect(sign(x)).toHaveText(/^(Next game|Sonraki oyun)N 1\/2$/, NET);
  await x.waitForTimeout(500);
  expect((await game(x)).winner?.seat).toBe(0);
  // Ayşe's: the next game, O to start
  await next(x).click();
  await expect.poll(async () => (await game(o)).turn, NET).toBe(1);
  await expect(o.locator(".tb-plate .ready")).toHaveCount(0);
  // ⋯ → New Game deals at once, as ever
  const { id } = await game(x);
  await x.getByRole("button", { name: MENU }).click();
  await x.getByRole("button", { name: NEW_GAME }).click();
  await x.locator(".table-menu button.armed").click();
  await expect.poll(async () => (await game(x)).id).not.toBe(id);
  // half the players: of two, one tap deals the next game
  await settings(x);
  await x.getByRole("combobox", { name: WAIT_ALL }).selectOption("half");
  await x.keyboard.press("Escape");
  await expect(
    o.getByText(
      /^Ayşe: (next round waits for half the players|sonraki el oyuncuların yarısını bekler)$/,
    ),
  ).toBeVisible(NET);
  // whoever starts wins along the top row
  const first = (await game(x)).turn;
  const [starter, other] = first === 0 ? [x, o] : [o, x];
  for (const [page, i] of [
    [starter, 0],
    [other, 3],
    [starter, 1],
    [other, 4],
    [starter, 2],
  ]) {
    const seat = page === starter ? first : 1 - first;
    await expect.poll(async () => (await game(page)).turn, NET).toBe(seat);
    await cell(page, i).click();
  }
  await expect.poll(async () => (await game(o)).winner?.seat, NET).toBe(first);
  const won = (await game(x)).id;
  await next(o).click();
  await expect.poll(async () => (await game(x)).id, NET).not.toBe(won);
  // and Ayşe's device brings it to the next room it opens, for good
  await x.goto(`/${room("ttt")}`);
  await settings(x);
  await expect(x.getByRole("combobox", { name: WAIT_ALL })).toHaveValue("half");
});

// A device brings the last switch it saw to each room it's in: the room takes
// it, and nobody's told someone's just switched it.
test("a switch from before a player came isn't said as they join", async ({
  browser,
}, info) => {
  const at = room("ttt");
  const x = await sitDown(browser, info, at, "tictactoe", "Ayşe", 0);
  // every word said on the table since
  await x.evaluate(() => {
    window.said = [];
    new MutationObserver(() =>
      window.said.push(document.body.innerText),
    ).observe(document.body, { childList: true, subtree: true });
  });
  const o = await enter(browser, info, at, "tictactoe", "Bora", () => {
    if (localStorage.getItem("wait-all")) return;
    const state = { wait: "all", at: 1000, by: { id: "c", name: "Can" } };
    localStorage.setItem("wait-all", JSON.stringify({ state, version: 0 }));
  });
  const kept = () => JSON.parse(localStorage.getItem("wait-all"))?.state.by;
  await expect.poll(() => x.evaluate(kept), NET).toMatchObject({ name: "Can" });
  await settings(x);
  await expect(x.getByRole("combobox", { name: WAIT_ALL })).toHaveValue("all");
  const said = await x.evaluate(() => window.said.join("\n"));
  expect(said).not.toMatch(/next round waits for everyone|herkesi bekler/);
  await expect(o.getByText(/^Can: /)).toHaveCount(0);
});

// A ready check after a break (⋯, either player's): no mark till both have
// pressed Ready, each press by its player's name, and both are told when
// they're back; ended in ⋯ instead, play goes on too.
test("a ready check holds the game till both players are back", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  await x.getByRole("button", { name: MENU }).click();
  await x.getByRole("button", { name: CHECK }).click();
  await expect(
    o.getByText(/^Ayşe (started a ready check|hazır kontrolü başlattı)$/),
  ).toBeVisible(NET);
  // the bell rings for Bora, not for who started it
  expect(await o.evaluate(() => window.bells)).toBe(1);
  expect(await x.evaluate(() => window.bells)).toBeUndefined();
  // X's mark waits (in a corner: Ready is over the middle)
  const { last } = await game(x);
  await cell(x, 0).click();
  await expect(x.getByText(WAITING)).toBeVisible();
  expect((await game(x)).last.n).toBe(last.n);
  // Ayşe's Ready, by her name on Bora's table
  const back = (page) => page.getByRole("button", { name: BACK });
  await back(x).click();
  await expect(back(x)).toHaveAttribute("aria-pressed", "true");
  await expect(o.locator(".tb-plate .ready")).toHaveCount(1, NET);
  // Bora's: both told, and X's mark goes down
  await back(o).click();
  for (const page of [x, o]) {
    await expect(page.getByText(ALL_BACK)).toBeVisible(NET);
    await expect(page.locator(".ready-plate")).toHaveCount(0);
  }
  await cell(x, 0).click();
  await expect.poll(async () => (await game(o)).turn, NET).toBe(1);
  // Bora's check, by ⇧R (R alone, pressed by accident, starts none), ended
  // by Ayşe: play on
  await expect(o.locator(".table-menu > .dots kbd")).toHaveCount(0);
  await o.keyboard.press("r");
  await o.waitForTimeout(500);
  await expect(o.locator(".ready-plate")).toHaveCount(0);
  await o.keyboard.press("Shift+R");
  await expect(x.locator(".ready-plate")).toHaveCount(1, NET);
  await x.getByRole("button", { name: MENU }).click();
  await x.getByRole("button", { name: END_CHECK }).click();
  await expect(o.getByText(CHECK_ENDED)).toBeVisible(NET);
  await expect(o.locator(".ready-plate")).toHaveCount(0);
  await cell(o, 4).click();
  await expect.poll(async () => (await game(x)).turn, NET).toBe(0);
  // and by ⇧R, its keycap on the plate's End
  await o.keyboard.press("Shift+R");
  await expect(x.locator(".ready-end kbd")).toHaveText("⇧R", NET);
  await x.keyboard.press("Shift+R");
  await expect(o.locator(".ready-plate")).toHaveCount(0, NET);
});

// A player who can't press for the next game (a phone gone flat): the other
// goes on without them, from ⋯.
test("the next game goes on without a player who can't press, from ⋯", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  await settings(x);
  await x.getByRole("combobox", { name: WAIT_ALL }).selectOption("all");
  await x.keyboard.press("Escape");
  for (const [page, i] of [
    [x, 0],
    [o, 3],
    [x, 1],
    [o, 4],
    [x, 2],
  ]) {
    const seat = page === x ? 0 : 1;
    await expect.poll(async () => (await game(page)).turn, NET).toBe(seat);
    await cell(page, i).click();
  }
  await expect.poll(async () => (await game(o)).winner?.seat, NET).toBe(0);
  const { id } = await game(o);
  // Bora's press waits for Ayşe's, which won't come
  await o.getByRole("button", { name: NEXT }).click();
  await expect(o.getByRole("button", { name: NEXT })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await o.getByRole("button", { name: MENU }).click();
  await o.getByRole("button", { name: GO_ON }).click();
  await o.locator(".table-menu button.armed").click();
  await expect.poll(async () => (await game(x)).id, NET).not.toBe(id);
});

// alone in the room, a reload comes back to the game it was at, and its
// way of playing: not to Okey
test("a reload alone in the room comes back to Super tic-tac-toe", async ({
  browser,
}, info) => {
  const page = await sitDown(
    browser,
    info,
    room("ttt"),
    "tictactoe",
    "Ayşe",
    0,
  );
  await pick(page, SUPER);
  await expect(page.locator(".site-menu")).toHaveCount(0);
  await page.reload();
  await siteMenu(page).click();
  await expect(page.locator(".site-menu .games .active")).toHaveCount(1);
  await expect(page.locator(".site-menu .games .active")).toHaveAccessibleName(
    SUPER,
  );
});

// an easter egg at every table (knock.js), as at Okey's
test("a knock on the felt is heard across the board; on the paper, none", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  // a spot of bare felt, beside the paper or the plates
  const felt = await x.evaluate(() => {
    for (let i = 1; i < 40; i++) {
      for (let j = 1; j < 40; j++) {
        const at = { x: (i * innerWidth) / 40, y: (j * innerHeight) / 40 };
        const el = document.elementFromPoint(at.x, at.y);
        if (el?.hasAttribute("data-felt")) return at;
      }
    }
  });
  await x.mouse.dblclick(felt.x, felt.y);
  const table = await x.locator(".tb-fit").boundingBox();
  const right = ((felt.x - table.x) / table.width) * 2 - 1;
  const heard = (p) => p.evaluate(() => window.knocks ?? []);
  // Ayşe hears it where she knocked; Bora, across, on his other side
  await expect.poll(() => heard(x)).toHaveLength(1);
  expect((await heard(x))[0]).toBeCloseTo(right);
  await expect.poll(() => heard(o), NET).toHaveLength(1);
  expect((await heard(o))[0]).toBeCloseTo(-right);
  // and each sees it there: a ring on the felt where it was tapped, across
  // the table for Bora
  const seen = (p) => p.evaluate(() => window.knockSpots ?? []);
  const up = 1 - ((felt.y - table.y) / table.height) * 2;
  expect((await seen(x))[0].x).toBeCloseTo(right);
  expect((await seen(x))[0].y).toBeCloseTo(up);
  expect((await seen(o))[0].x).toBeCloseTo(-right);
  expect((await seen(o))[0].y).toBeCloseTo(-up);
  // two taps on a square mark it, and knock nowhere
  await cell(x, 4).dblclick();
  await expect.poll(async () => (await game(o)).cells[4], NET).toBe(0);
  await x.waitForTimeout(500);
  expect(await heard(x)).toHaveLength(1);
  expect(await heard(o)).toHaveLength(1);
  // K knocks too, somewhere on the felt
  await x.keyboard.press("k");
  await expect.poll(() => heard(o), NET).toHaveLength(2);
});

test("what's said chimes for who hears it, once for several close together", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  for (const page of [x, o])
    await page.evaluate(() => {
      window.chimes = 0;
      const { start } = AudioBufferSourceNode.prototype;
      AudioBufferSourceNode.prototype.start = function (...args) {
        // the chime by its length (chime.mp3)
        if (Math.abs(this.buffer.duration - 0.75) < 0.06) window.chimes++;
        return start.apply(this, args);
      };
    });
  const say = async (text) => {
    await x.locator('[data-talk="own"]').click();
    await x.locator(".talk input").fill(text);
    await x.keyboard.press("Enter");
    await expect(o.locator(".said")).toHaveText(text, NET);
  };
  const chimes = (page) => page.evaluate(() => window.chimes);
  await say("Selam");
  await expect.poll(() => chimes(o)).toBe(1);
  await say("Hazır mısın?");
  expect(await chimes(o)).toBe(1);
  await x.waitForTimeout(2000);
  await say("Başla");
  await expect.poll(() => chimes(o)).toBe(2);
  expect(await chimes(x)).toBe(0);
});

test("said from the 💬 button, or M, it shows at your seat on both pages, then goes", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  await x.locator('[data-talk="own"]').click();
  await x.locator(".talk input").fill("Bir daha?");
  await x.keyboard.press("Enter");
  await expect(o.locator(".said")).toHaveText("Bir daha?", NET);
  await expect(o.locator(".said")).toHaveCount(0, NET);
  // the plate takes the keys, the table's among them, till Escape
  await o.keyboard.press("m");
  await o.keyboard.type("km");
  await expect(o.locator(".talk input")).toHaveValue("km");
  expect(await o.evaluate(() => window.knocks ?? [])).toEqual([]);
  await o.keyboard.press("Escape");
  await expect(o.locator(".talk")).toHaveCount(0);
});

test("an emote picked is said at once, or put in the line being written", async ({
  browser,
}, info) => {
  const at = room("ttt");
  const x = await sitDown(browser, info, at, "tictactoe", "Ayşe", 0);
  const o = await sitDown(browser, info, at, "tictactoe", "Bora", 1);
  await expect(x.locator('[data-talk="other"]')).toHaveCount(1, NET);
  const picks = x.locator(".talk .emotes button");
  await x.locator('[data-talk="own"]').click();
  await x
    .locator(".talk")
    .getByRole("button", { name: /^(Emotes|Emote'lar)$/ })
    .click();
  // a few rows drawn, more as they're scrolled to
  await expect(picks).toHaveCount(24);
  await x.locator(".talk .emotes").evaluate((el) => (el.scrollTop = 1e4));
  await expect(picks).toHaveCount(48);
  await x.locator(".talk .emotes").evaluate((el) => (el.scrollTop = 0));
  // half the last row, for there to be more to see
  const strip = await x.locator(".talk .emotes").boundingBox();
  const one = await picks.first().boundingBox();
  const next = await picks.nth(6).boundingBox();
  const rows = strip.height / (next.y - one.y);
  expect(rows % 1).toBeGreaterThan(0.3);
  expect(rows % 1).toBeLessThan(0.7);
  await picks.first().click();
  await expect(o.locator(".said.reaction img")).toHaveAttribute(
    "alt",
    "KEKW",
    NET,
  );
  // the last word finds one, where the reactions were, and it takes that
  // word's place
  await x.locator('[data-talk="own"]').click();
  const line = x.locator(".talk input");
  // Tab completes it, the next one with each, back with Shift
  await line.fill("Kaybettim kek");
  const first = await picks.first().locator("img").getAttribute("alt");
  const second = await picks.nth(1).locator("img").getAttribute("alt");
  await line.press("Tab");
  await expect(line).toHaveValue(`Kaybettim ${first} `);
  await line.press("Tab");
  await expect(line).toHaveValue(`Kaybettim ${second} `);
  await expect(x.locator(".talk .emotes .at img")).toHaveAttribute(
    "alt",
    second,
  );
  await line.press("Shift+Tab");
  await expect(line).toHaveValue(`Kaybettim ${first} `);
  await line.fill("Kaybettim peeposhy");
  await expect(picks).toHaveCount(1);
  await picks.click();
  await expect(x.locator(".talk input")).toHaveValue("Kaybettim peepoShy ");
  await x.keyboard.press("Enter");
  const said = o.locator(".said", { hasText: "Kaybettim" });
  await expect(said.locator("img")).toHaveAttribute("alt", "peepoShy", NET);
  await expect(said).not.toHaveClass(/reaction/);
});

test("someone only watching talks too, in from the screen's edge, and has nothing said to a player alone", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  const at = new URL(x.url()).pathname.slice(1);
  const can = await enter(browser, info, at, "tictactoe", "Can");
  await can.locator('[data-talk="own"]').click(NET);
  await can.locator(".talk input").fill("İyi oyunlar");
  await can.keyboard.press("Enter");
  const said = x.locator(".said");
  await expect(said).toHaveText("Can İyi oyunlar", NET);
  expect((await said.boundingBox()).x).toBeLessThan(20);
  // Bora's name, with no one else playing: to him, not to Can
  await x.locator('[data-talk="other"]').click();
  await x.locator(".talk input").fill("Yeneceğim");
  await x.keyboard.press("Enter");
  await expect(o.locator(".said", { hasText: "Yeneceğim" })).toHaveCount(
    1,
    NET,
  );
  await x.locator('[data-talk="own"]').click();
  await x.locator(".talk input").fill("Hoş geldin");
  await x.keyboard.press("Enter");
  await expect(can.locator(".said", { hasText: "Hoş geldin" })).toHaveCount(
    1,
    NET,
  );
  const his = await can.evaluate(
    () => JSON.parse(sessionStorage.getItem("talk")).list,
  );
  expect(his.map((m) => m.text)).toEqual(["İyi oyunlar", "Hoş geldin"]);
});

test("a voice message, held to record, is heard first, sent or thrown away; whoever comes later has none of what was said @sizes", async ({
  browser,
}, info) => {
  test.slow();
  const { x, o } = await twoPlayers(browser, info);
  // a tone for a microphone
  await x.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const sound = new AudioContext();
      const tone = sound.createOscillator();
      const out = sound.createMediaStreamDestination();
      tone.connect(out);
      tone.start();
      return out.stream;
    };
  });
  const plate = x.locator(".talk");
  const mic = plate.locator(".mic");
  const listen = /^(Listen|Dinle) 0:0/;
  const hold = async (ms) => {
    await mic.hover();
    await x.mouse.down();
    await expect(plate.locator(".recording")).toHaveCount(1);
    await x.waitForTimeout(ms);
    await x.mouse.up();
  };
  await x.locator('[data-talk="own"]').click();
  await hold(1200);
  await expect(plate.getByRole("button", { name: listen })).toHaveCount(1);
  await plate.getByRole("button", { name: /^(Discard|Sil)$/ }).click();
  await expect(plate.locator("input")).toBeVisible();
  // a tap records nothing
  await hold(0);
  await expect(plate.locator("input")).toHaveAttribute(
    "placeholder",
    /^(Hold it while you talk|Konuşurken basılı tut)$/,
  );
  await hold(1200);
  await plate.getByRole("button", { name: listen }).click();
  await expect(
    plate.getByRole("button", { name: /^(Stop|Durdur) 0:0/ }),
  ).toHaveCount(1);
  await expect(plate.getByRole("button", { name: listen })).toHaveCount(1);
  await plate.getByRole("button", { name: /^(Send|Gönder)$/ }).click();
  await expect(plate).toHaveCount(0);

  // heard on his page, from the bubble, which waits for its end
  const bubble = o.locator(".said");
  await bubble.getByRole("button", { name: listen }).click({ timeout: 10000 });
  await expect(
    bubble.getByRole("button", { name: /^(Stop|Durdur) 0:0/ }),
  ).toHaveCount(1);
  await expect(bubble.getByRole("button", { name: listen })).toHaveCount(1);
  // kept in his plate through a reload
  await o.reload();
  // 💬 is back once he has his seat back
  await o.locator('[data-talk="own"]').click(NET);
  const said = (p) => p.locator(".talk-list li");
  await expect(said(o)).toHaveCount(1, NET);
  await expect(said(o).getByRole("button", { name: listen })).toHaveCount(1);
  // neither needs its hint any more
  const done = (p) =>
    p.evaluate(() => JSON.parse(localStorage.getItem("hints")).state.done);
  expect(await done(x)).toContain("voice");
  expect(await done(o)).toContain("said");

  // Can comes now: nothing of it reaches him, till something new is said
  const at = new URL(x.url()).pathname.slice(1);
  const can = await enter(browser, info, at, "tictactoe", "Can");
  await expect.poll(() => game(can), NET).toBeTruthy();
  // his page hears from when his table's up
  const name = o.locator('[data-talk="own"]');
  await expect(async () => {
    if (!(await o.locator(".talk").count())) await name.click();
    await o.locator(".talk input").fill("Hoş geldin");
    await o.keyboard.press("Enter");
    await expect(can.locator(".said")).toHaveText("Hoş geldin", {
      timeout: 1000,
    });
  }).toPass(NET);
  const his = await can.evaluate(
    () => JSON.parse(sessionStorage.getItem("talk")).list,
  );
  expect(new Set(his.map((m) => m.text))).toEqual(new Set(["Hoş geldin"]));
});

test("a voice call is heard by those who join it alone, silent on asking, and over as the page is left @sizes", async ({
  browser,
}, info) => {
  test.slow();
  const { x, o } = await twoPlayers(browser, info);
  // a tone for each microphone, and whether it's still on
  const tone = () => {
    navigator.mediaDevices.getUserMedia = async () => {
      const sound = new AudioContext();
      const from = sound.createOscillator();
      const out = sound.createMediaStreamDestination();
      from.connect(out);
      from.start();
      return (window.microphone = out.stream);
    };
  };
  await x.evaluate(tone);
  await o.evaluate(tone);
  const call = (page) => page.locator(".talk .call");
  const press = async (page, name) => {
    if (!(await page.locator(".talk").count()))
      await page.locator('[data-talk="own"]').click();
    await call(page).getByRole("button", { name }).click();
  };
  // how loud the other is on this page, 0 with no line to them
  const loud = (page) =>
    page.evaluate(async () => {
      const audio = document.querySelector("audio[data-call]");
      if (!audio?.srcObject || audio.muted) return 0;
      const sound = (window.ears ??= new AudioContext());
      const ear = sound.createAnalyser();
      sound.createMediaStreamSource(audio.srcObject).connect(ear);
      await new Promise((done) => setTimeout(done, 300));
      const heard = new Float32Array(ear.fftSize);
      ear.getFloatTimeDomainData(heard);
      return Math.max(...heard.map(Math.abs));
    });
  const sign = (page) => page.locator('[data-talk="own"] .talk-mark');

  await press(x, /^(Start a voice call|Sesli görüşme başlat)$/);
  await expect(sign(x)).toHaveAttribute("data-call", "on");
  // he's told, and in nothing till he joins
  await expect(sign(o)).toHaveAttribute("data-call", "there", NET);
  await expect(o.locator("audio[data-call]")).toHaveCount(0);
  await press(o, /^(Join the voice call|Sesli görüşmeye katıl)$/);
  await expect.poll(() => loud(x), NET).toBeGreaterThan(0.05);
  await expect.poll(() => loud(o), NET).toBeGreaterThan(0.05);

  await press(x, /^(Mute yourself|Mikrofonunu kapat)$/);
  await expect(sign(x)).toHaveAttribute("data-call", "silent");
  await expect.poll(() => loud(o), NET).toBeLessThan(0.01);
  await press(x, /^(Unmute yourself|Mikrofonunu aç)$/);
  await expect.poll(() => loud(o), NET).toBeGreaterThan(0.05);

  // left: the microphone's let go of, and the line's gone on both
  await press(x, /^(Leave the call|Görüşmeden çık)$/);
  expect(
    await x.evaluate(() => window.microphone.getTracks()[0].readyState),
  ).toBe("ended");
  await expect(o.locator("audio[data-call]")).toHaveCount(0, NET);
  await expect(sign(x)).toHaveAttribute("data-call", "there");
  // a reload doesn't bring him back into it
  await o.reload();
  await expect(sign(o)).toBeVisible(NET);
  await expect(sign(x)).not.toHaveAttribute("data-call", /./, NET);
  await expect(sign(o)).not.toHaveAttribute("data-call", /./);
});

test("a voice message is as loud as the device's Sound, changed as it plays too", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("ttt"), "tictactoe", "Ayşe");
  // the loudest it gets at full, at a fifth, and turned off half way
  const [full, low, off] = await page.evaluate(async () => {
    const { play, record } = await import("/src/Components/voice.js");
    const { speaker } = await import("/src/Components/knock.js");
    const { useVolume } = await import("/src/hooks/useStore.js");
    const out = speaker();
    await out.resume();
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    // a tone for a microphone, what's sent to the speakers heard on its way
    navigator.mediaDevices.getUserMedia = async () => {
      const tone = out.createOscillator();
      const mic = out.createMediaStreamDestination();
      tone.connect(mic);
      tone.start();
      return mic.stream;
    };
    const ear = out.createAnalyser();
    const { connect } = AudioNode.prototype;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === out.destination) connect.call(this, ear);
      return connect.call(this, to, ...rest);
    };
    const loudest = async () => {
      const wave = new Float32Array(ear.fftSize);
      let most = 0;
      for (let i = 0; i < 12; i++) {
        await wait(25);
        ear.getFloatTimeDomainData(wave);
        most = Math.max(most, ...wave.map(Math.abs));
      }
      return most;
    };
    const recording = await record();
    await wait(2000);
    const clip = await recording.stop();
    const at = async (volume) => {
      useVolume.setState({ volume });
      const stop = play(clip, () => {});
      await wait(400);
      return [await loudest(), stop];
    };
    const [full, stop] = await at(1);
    stop();
    const [low, stopLow] = await at(0.2);
    useVolume.setState({ volume: 0 });
    await wait(100);
    const off = await loudest();
    stopLow();
    return [full, low, off];
  });
  expect(full).toBeGreaterThan(0.3);
  expect(low / full).toBeCloseTo(0.2, 1);
  expect(off).toBeLessThan(0.01);
});

test("a reload shows the sheet as it is: no ink being drawn", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  await cell(x, 4).click();
  await expect.poll(async () => (await game(o)).turn, NET).toBe(1);
  await cell(o, 0).click();
  // his move has reached Ayşe: the reload gets it back from her
  await expect.poll(async () => (await game(x)).cells[0], NET).toBe(1);
  const most = await movedOnReload(o, ".tt-sheet, .tt-ink path", () =>
    expect(o.locator(".tt-ink")).toHaveCount(2, NET),
  );
  expect(most).toBe(0);
});

test("one device, face to face: a word to each, O's Undo turned to O", async ({
  browser,
}, info) => {
  const page = await sitDown(
    browser,
    info,
    room("ttt"),
    "tictactoe",
    "Ayşe",
    0,
  );
  await bothSides(page, true);
  await expect.poll(() => game(page), NET).toBeTruthy();
  await cell(page, 4).click();
  // X's mark: X's to take back, at X's side, upright
  await expect(page.locator(".tb-undo")).toHaveCount(1);
  await expect(page.locator(".tb-undo.over")).toHaveCount(0);
  await cell(page, 0).click();
  await expect(page.locator(".tb-undo.over")).toHaveCount(1);
  await page.locator(".tb-undo").click();
  expect((await game(page)).cells[0]).toBe(null);
  for (const i of [0, 8, 3, 2, 6]) await cell(page, i).click();
  // a copy of it in each margin, the far one turned
  await expect(page.locator(".tt-margin p")).toHaveText([WINS("O"), WINS("O")]);
  await expect(page.locator(".tt-margin.over")).toHaveCount(1);
  await expect(page.locator(".tb-plate.turn")).toHaveCount(1);
});

// a computer's keys: ⌘Z or Ctrl+Z takes back (with ⇧, redo, it doesn't),
// N deals the next game once one's over; their keycaps, in ⋯, which Escape
// closes
test("keys: ⌘Z takes back, N deals the next game, Escape closes ⋯", async ({
  browser,
}, info) => {
  const page = await sitDown(
    browser,
    info,
    room("ttt"),
    "tictactoe",
    "Ayşe",
    0,
  );
  await bothSides(page);
  await expect.poll(() => game(page), NET).toBeTruthy();
  await cell(page, 4).click();
  const key = page.locator(".tb-undo kbd");
  await expect(key).toBeVisible();
  await settings(page);
  await page.getByRole("checkbox", { name: HINTS }).uncheck();
  await page.keyboard.press("Escape");
  await expect(page.locator(".dialog")).toHaveCount(0);
  await expect(key).toBeHidden();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  expect((await game(page)).cells[4]).toBe(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(async () => (await game(page)).cells[4]).toBe(null);
  const { id } = await game(page);
  await page.keyboard.press("n");
  for (const i of [0, 3, 1, 4, 2]) await cell(page, i).click();
  await expect.poll(async () => (await game(page)).winner).toBeTruthy();
  expect((await game(page)).id).toBe(id);
  await page.keyboard.press("n");
  await expect.poll(async () => (await game(page)).id).not.toBe(id);
});

test("Super, picked in the menu: sent to a board, a board taken @sizes", async ({
  browser,
}, info) => {
  const page = await sitDown(
    browser,
    info,
    room("ttt"),
    "tictactoe",
    "Ayşe",
    0,
  );
  await bothSides(page, false);
  await expect.poll(() => game(page), NET).toBeTruthy();
  await pick(page, SUPER);
  // dealt again, nobody having marked: X still starts
  await expect.poll(async () => (await game(page)).cells.length).toBe(81);
  expect((await game(page)).turn).toBe(0);
  const at = (board, square) => cell(page, board * 9 + square).click();
  await at(0, 4);
  // sent to board 4: a mark elsewhere is refused
  await expect(page.locator(".tt-lit")).toHaveCount(1);
  await at(1, 0);
  expect((await game(page)).cells[9]).toBe(null);
  // X takes board 0 with its middle row
  for (const [b, s] of [
    [4, 0],
    [0, 3],
    [3, 0],
    [0, 5],
  ])
    await at(b, s);
  expect((await game(page)).boards[0]).toBe(0);
  await expect(page.locator(".tt-ink.big")).toHaveCount(1);
  // a game in play: another mode waits for it, the menu says
  await pick(page, CLASSIC);
  await expect(page.getByText(IN_PLAY)).toBeVisible();
  expect((await game(page)).cells).toHaveLength(81);
});

test("Super picked before the other sits: both sheets Super", async ({
  browser,
}, info) => {
  const at = room("ttt");
  const x = await sitDown(browser, info, at, "tictactoe", "Ayşe", 0);
  await pick(x, SUPER);
  const o = await sitDown(browser, info, at, "tictactoe", "Bora", 1);
  for (const page of [x, o]) {
    await expect
      .poll(async () => (await game(page))?.cells.length, NET)
      .toBe(81);
    // the small boards' pencil lines, four each
    await expect(page.locator(".tt-grid .fine")).toHaveCount(36);
  }
  await o.reload();
  await expect(o.locator(".tt-grid .fine")).toHaveCount(36, NET);
});

test("a bot answers each mark, played on when its page goes, its seat anyone's", async ({
  browser,
}, info) => {
  const at = room("ttt");
  const page = await againstBot(browser, info, at, "tictactoe");
  // a bot's name, its letter not Ayşe's (botName.js)
  await expect(page.locator(".tb-plate .name").first()).toHaveText(
    /^🤖 (?!A)\p{L}+$/u,
  );
  const marks = async (p = page) =>
    (await game(p))?.cells.filter((c) => c !== null).length;
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  await cell(page, 4).click();
  await expect.poll(() => marks()).toBe(2);
  expect((await game(page)).turn).toBe(0);
  // Bora comes to watch (the game kept while Ayşe's page reloads); the
  // page that seated the bot gone, one still here plays it
  const bora = await enter(browser, info, at, "tictactoe", "Bora");
  await expect.poll(() => marks(bora), NET).toBe(2);
  await page.reload();
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  const free = (await game(page)).cells.findIndex((c) => c === null);
  await cell(page, free).click();
  await expect.poll(() => marks(), NET).toBe(4);
  // Bora takes the bot's seat, the game theirs to play on
  await bora.getByRole("button", { name: SIT }).click();
  await expect(page.locator(".tb-plate .name").first()).toHaveText("Bora", NET);
  expect(await marks()).toBe(4);
});

test("two bots play each other for whoever's watching", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("ttt"), "tictactoe", "Can");
  await page.evaluate(() => sessionStorage.setItem("botPace", "50"));
  const bots = page.getByRole("button", { name: BOT });
  await bots.first().click();
  await expect(bots).toHaveCount(1);
  await bots.click();
  // each a bot, with the Sit that takes it over, their letters neither
  // Can's nor each other's
  const BOT_NAME = /^🤖 (?!C)\p{L}+$/u;
  await expect(page.locator(".tb-plate .name")).toHaveText([
    BOT_NAME,
    BOT_NAME,
  ]);
  const [one, two] = await page.locator(".tb-plate .name").allTextContents();
  expect([...one][2]).not.toBe([...two][2]);
  await expect(
    page.locator(".tb-plate").getByRole("button", { name: SIT }),
  ).toHaveCount(2);

  // dealt and played to the end; the next game theirs to start
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(null);
  // a win named by its side
  await expect(page.locator(".tt-margin p")).toHaveText(
    /^([XO] (wins!|kazandı!)|Draw|Berabere)$/,
  );
  const sheet = (await game(page)).sheet;
  await page.getByRole("button", { name: NEXT }).click();
  await expect
    .poll(async () => (await game(page)).sheet)
    .toBeGreaterThan(sheet);
});

test("a game kept on this device comes back to the table", async ({
  browser,
}, info) => {
  const page = await sitDown(
    browser,
    info,
    room("ttt"),
    "tictactoe",
    "Ayşe",
    0,
  );
  await bothSides(page);
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  await cell(page, 4).click();
  await cell(page, 0).click();
  const before = await game(page);
  // kept a second after the last mark: probed often
  const kept = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("tictactoe-save") ?? "[]").map(
        (s) => s.game,
      ),
    );
  await expect.poll(kept, { intervals: [100] }).toEqual([before.id]);

  // a new game in its place, nobody's played in yet: not kept over it
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: NEW_GAME }).click();
  await page.locator(".table-menu button.armed").click();
  await expect.poll(async () => (await game(page)).id).not.toBe(before.id);
  await expect(page.locator(".tt-ink")).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(await kept()).toEqual([before.id]);

  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: SAVED }).click();
  await expect(page.locator(".saves > li")).toHaveCount(1);
  await page.locator(".saves button").click();
  await page.locator(".dialog button.armed").click();
  await expect.poll(async () => (await game(page)).id).toBe(before.id);
  expect((await game(page)).cells).toEqual(before.cells);
  await expect(page.locator(".tt-ink")).toHaveCount(2);
});

// your stats, from the site's menu (☰): a line's value, by its label (the
// first: overall, above each game's own)
const STATS = /^(Your stats|İstatistiklerin)$/;
async function stats(page) {
  await siteMenu(page).click();
  await page.getByRole("button", { name: STATS }).click();
  return (label) =>
    page
      .locator(".dialog.stats dl > div")
      .filter({ has: page.locator("dt", { hasText: label }) })
      .first()
      .locator("dd");
}

test("the stats count a game once, and one lost while its page was closed", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  for (const [page, i] of [
    [x, 0],
    [o, 3],
    [x, 1],
    [o, 4],
  ]) {
    await cell(page, i).click();
    const other = page === x ? o : x;
    await expect
      .poll(async () => (await game(other)).cells[i], NET)
      .not.toBe(null);
  }
  // O's page closed, X wins
  const away = o.context();
  await o.close();
  await cell(x, 2).click();
  await expect(x.locator(".tt-margin p")).toHaveText(WINS("Ayşe"));
  let stat = await stats(x);
  await expect(stat(/^(Won|Kazanılan)$/)).toHaveText("1");
  await expect(stat(/^(Lost|Kaybedilen)$/)).toHaveText("0");
  // the score reset after the game's end: a step after its packed ones,
  // worked out with them (the summary written again, ending later), the
  // game still the one, still won
  const ended = async (page) =>
    page.evaluate(
      (id) =>
        new Promise((resolve) => {
          const req = indexedDB.open("stats");
          // not there yet: left for the page to make (made here, it would
          // be bare, the page's own open finding no stores to make)
          req.onupgradeneeded = () => req.transaction.abort();
          req.onerror = () => resolve(null);
          req.onsuccess = () => {
            const kept = req.result
              .transaction("summaries")
              .objectStore("summaries")
              .get(id);
            kept.onsuccess = () => resolve(kept.result?.end ?? null);
          };
        }),
      (await game(page)).id,
    );
  const won = await ended(x);
  expect(won).toBeTruthy();
  // Escape closes the stats, then the menu they opened from
  await x.keyboard.press("Escape");
  await x.keyboard.press("Escape");
  await x.evaluate(() =>
    window.tictactoe.set({ ...window.tictactoe.get(), score: [0, 0] }),
  );
  await expect.poll(() => ended(x)).toBeGreaterThan(won);
  stat = await stats(x);
  await expect(stat(/^(Games|Oyun)$/)).toHaveText("1");
  await expect(stat(/^(Won|Kazanılan)$/)).toHaveText("1");
  // O back at the table: the game it lost while away, counted
  const back = await away.newPage();
  await back.goto(x.url());
  await expect.poll(async () => (await game(back))?.winner, NET).toBeTruthy();
  stat = await stats(back);
  await expect(stat(/^(Lost|Kaybedilen)$/)).toHaveText("1");
  await expect(stat(/^(Most played with|En çok birlikte oynanan)$/)).toHaveText(
    "Ayşe (1)",
  );
  // the game seen again on a reload (the game kept by O's page): still one
  await x.reload();
  await expect.poll(async () => (await game(x))?.winner, NET).toBeTruthy();
  stat = await stats(x);
  await expect(stat(/^(Games|Oyun)$/)).toHaveText("1");
  // the next game started, O's first mark made: a game in play, which
  // Export leaves out (its marks no one's to read in the file), and every
  // step it takes deflated, as save codes are
  await x.keyboard.press("Escape");
  await x.keyboard.press("Escape");
  await x.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await game(back))?.turn, NET).toBe(1);
  await back.keyboard.press("Escape");
  await back.keyboard.press("Escape");
  await cell(back, 4).click();
  await expect.poll(async () => (await game(x)).cells[4], NET).toBe(1);
  await stats(back);
  // O's record taken to another browser as a file, and brought in there
  // twice: the game once
  await back.getByRole("button", { name: KEPT }).click();
  const saved = back.waitForEvent("download");
  await back.getByRole("button", { name: /^(Export|Dışa aktar)$/ }).click();
  const file = await (await saved).path();
  const data = JSON.parse(readFileSync(file, "utf8"));
  expect(data.games.map((g) => g.id)).not.toContain((await game(back)).id);
  expect(data.games.every((g) => g.over)).toBe(true);
  // the game's steps packed into one once it's over
  expect(data.games.every((g) => typeof g.packed === "string")).toBe(true);
  expect(data.steps).toEqual([]);
  expect(JSON.stringify(data)).not.toContain("cells");
  const there = await enter(
    browser,
    info,
    new URL(x.url()).pathname.slice(1),
    "tictactoe",
    "Can",
  );
  await stats(there);
  await there.keyboard.press("Escape");
  await there.keyboard.press("Escape");
  // begun there too and never seen finished: the finished one takes its place
  await there.evaluate(
    ({ id, kind, me }) =>
      new Promise((resolve) => {
        indexedDB.open("stats").onsuccess = (e) => {
          const tx = e.target.result.transaction("games", "readwrite");
          tx.objectStore("games").put({ id, kind, me, over: false, at: 1 });
          tx.oncomplete = resolve;
        };
      }),
    data.games[0],
  );
  stat = await stats(there);
  await there.getByRole("button", { name: KEPT }).click();
  const input = there.locator('.dialog.where input[type="file"]');
  await input.setInputFiles(file);
  await expect(
    there.getByText(/^(Games added: 1|Eklenen oyun: 1)$/),
  ).toBeVisible();
  await input.setInputFiles(file);
  await expect(
    there.getByText(/^(Games added: 0|Eklenen oyun: 0)$/),
  ).toBeVisible();
  // back to the stats, the game in them
  await there.keyboard.press("Escape");
  await expect(there.locator(".dialog.where")).toHaveCount(0);
  await expect(stat(/^(Lost|Kaybedilen)$/)).toHaveText("1");
  await expect(stat(/^(Games|Oyun)$/)).toHaveText("1");
});

// O's page hidden (a phone locked) while X marks: what it sees on waking
// is kept as a gap, the whole game afresh, not as a move it saw made
test("a page that was hidden keeps what it missed as a gap", async ({
  browser,
}, info) => {
  const { x, o } = await twoPlayers(browser, info);
  const hidden = (page, value) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", {
        value,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, value);
  // whether each step O's page kept of the game in play starts it afresh
  const afresh = async () =>
    o.evaluate(
      (id) =>
        new Promise((resolve) => {
          const req = indexedDB.open("stats");
          // not there yet: left for the page to make (made here, it would
          // be bare, the page's own open finding no stores to make)
          req.onupgradeneeded = () => req.transaction.abort();
          req.onerror = () => resolve(null);
          req.onsuccess = () => {
            const all = req.result
              .transaction("steps")
              .objectStore("steps")
              .getAll();
            all.onsuccess = () =>
              resolve(
                all.result
                  .filter((s) => s.game === id)
                  .map((s) => s.from === null),
              );
          };
        }),
      (await game(o)).id,
    );
  await expect.poll(afresh, NET).toEqual([true]);
  await hidden(o, true);
  await cell(x, 0).click();
  await expect.poll(async () => (await game(o)).cells[0], NET).toBe(0);
  await hidden(o, false);
  await cell(o, 4).click();
  await expect.poll(afresh, NET).toEqual([true, true, false]);
});

// a browser that keeps this site from storing anything: reading IndexedDB
// throws in some, opening it in others (Chrome, site data blocked); the
// game plays to its end all the same, and the stats say why there are none
for (const [how, refuse] of [
  [
    "reading it throws",
    () =>
      Object.defineProperty(window, "indexedDB", {
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      }),
  ],
  [
    "opening it throws",
    () => {
      IDBFactory.prototype.open = () => {
        throw new DOMException("denied", "SecurityError");
      };
    },
  ],
]) {
  test(`storage refused (${how}): the game plays on, the stats say why there are none`, async ({
    browser,
  }, info) => {
    const { viewport, hasTouch, locale } = info.project.use;
    const context = await browser.newContext({ viewport, hasTouch, locale });
    await context.addInitScript(refuse);
    const page = await context.newPage();
    const at = room("ttt");
    await player(page, "Ayşe", at);
    await page.goto(`/${at}`);
    await pick(page, CLASSIC);
    await expect(page.locator(".tb-plate", { hasText: "Ayşe" })).toBeVisible();
    await bothSides(page, false);
    await expect.poll(() => game(page), NET).toBeTruthy();
    for (const i of [0, 3, 1, 4, 2]) await cell(page, i).click();
    await expect(page.locator(".tt-margin p")).toHaveText(WINS("X"));
    await stats(page);
    await expect(
      page.getByText(
        /^(This browser isn't keeping data for this site|Bu tarayıcı bu site için veri saklamıyor)/,
      ),
    ).toBeVisible();
    // nothing to take to a file either, said as plainly
    await page.getByRole("button", { name: KEPT }).click();
    await page.getByRole("button", { name: /^(Export|Dışa aktar)$/ }).click();
    await expect(
      page.getByRole("status").getByText(/isn't keeping|veri saklamıyor/),
    ).toBeVisible();
  });
}

// Okey's too (okey.e2e.js), whose reload between hands is the same code
test("⋯ offers a newer version of the site, and a way to send feedback", async ({
  browser,
}, info) => {
  const { x } = await twoPlayers(browser, info);
  await x.route("**/version.json", (route) =>
    route.fulfill({ json: { build: Date.now() + 60_000 } }),
  );
  // asked again as you come back to the tab
  await x.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const menu = x.getByRole("button", { name: MENU });
  await expect(menu).toHaveClass(/news/);
  await menu.click();
  // what's written stays till the site has it
  const sent = [];
  await x.route("**/api/feedback", (route) => {
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: sent.length === 1 ? 429 : 204 });
  });
  await x.getByRole("button", { name: FEEDBACK }).click();
  const form = x.locator(".feedback");
  const send = form.getByRole("button", { name: /^(Send|Gönder)$/ });
  await expect(send).toBeDisabled();
  await form.locator("textarea").fill("A darker table");
  await form
    .locator("input")
    .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: DOT });
  await expect(form.locator("img")).toBeVisible();
  await send.click();
  await expect.poll(() => sent.length).toBe(1);
  await expect(send).toBeEnabled();
  await x.keyboard.press("Escape");
  await expect(form).toBeHidden();
  await menu.click();
  await x.getByRole("button", { name: FEEDBACK }).click();
  await expect(form.locator("textarea")).toHaveValue("A darker table");
  await send.click();
  await expect(form).toBeHidden();
  expect(sent[1]).toMatchObject({
    words: "A darker table",
    who: expect.any(String),
    pictures: [expect.stringMatching(/^data:image\/jpeg;base64,/)],
    about: { room: expect.any(String), save: expect.any(String) },
  });
  await menu.click();
  const reloaded = x.waitForEvent("load");
  await x.getByRole("button", { name: UPDATE }).click();
  await reloaded;
});

// the arrows move over the board, from its middle, and Space marks there
// (Table/Spot.jsx)
test("played by keys: the arrows, and Space", async ({ browser }, info) => {
  const { x, o } = await twoPlayers(browser, info);
  await expect.poll(async () => (await game(x))?.turn, NET).toBe(0);
  await x.keyboard.press("ArrowLeft");
  await expect(cell(x, 4)).toHaveClass(/spot-on/);
  await x.keyboard.press("ArrowLeft");
  await x.keyboard.press("ArrowUp");
  await expect(cell(x, 0)).toHaveClass(/spot-on/);
  await x.keyboard.press("Space");
  await expect.poll(async () => (await game(o)).cells[0], NET).toBe(0);
});
