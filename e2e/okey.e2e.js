import { expect, test } from "./test";
import {
  HINTS,
  LANGUAGE,
  READY,
  WAIT_ALL,
  settings,
  CHECK,
  BACK,
  WAITING,
  ALL_BACK,
  GO_ON,
  inSeat1,
  player,
  drawn,
  enter,
  help,
  reopen,
  room,
  siteMenu,
  SAVED,
  KEPT,
} from "./seats";

// Labels in English (desktop) or Turkish (phones)
const SIT = /^(Sit|Otur)$/;
const MENU = /^(Table menu|Masa menüsü)$/;
// ⋯ → Rules, and the lobby's Start
const RULES = /^(Rules|Kurallar)$/;
const START = /^(Start (Americano|Okey|101).*|(Americano|Okey|101).* başlat)$/;
const RESET = /^(Reset Game|Oyunu sıfırla)$/;
const CLOSE = /^(Close|Kapat)$/;
const PASTE = /Paste a save code|Kayıt kodunu yapıştır/;
const LOAD = /^(Load this game|Bu oyunu yükle)$/;
const NEXT = /^(Next Round|Sonraki el)$/;
const SHUFFLE = /^(Shuffle and play on|Karıştır, devam et)$/;
const END = /^(End the round|Eli bitir)$/;
const NEW_GAME = /^(New Game|Yeni oyun)$/;
const REDEAL = /^(Deal this round again|Bu eli yeniden dağıt)$/;
const UPDATE = /^(Update to the new version|Yeni sürüme geç)$/;
const SOUND = /^(Sound|Ses)$/;
const FREE = (name) => new RegExp(`^(Free seat|Yeri boşalt): ${name}$`);
const STAND = /^(Stand|Kalk)$/;
const LEAVE = /^(Leave the round|Elden çekil)$/;
const SIT_IN = /^(Sit down in this round|Bu ele otur)$/;
// the site's menu (Menu.jsx), from ☰ in the corner
const RENAME = /^(Change your name|Adını değiştir)$/;
const NAME = /^(Your name|Adın)$/;

// a helper from e2e/table.js, run in the page
const table = (page, name, ...args) =>
  page.evaluate(
    async ([name, args]) => (await import("/e2e/table.js"))[name](...args),
    [name, args],
  );
// none till the page knows the room's game (after a reload: root.jsx)
const state = (page) => page.evaluate(() => window.okey?.get());
const handIds = async (page) =>
  (await state(page)).players[0].hand.map((t) => t?.id ?? null);

const sitInSeat1 = (page) =>
  page
    .locator(".playerName", { hasText: /(Player|Oyuncu) 1(?!\d)/ })
    .getByRole("button", { name: SIT })
    .click();

// a page in another browser first reaching the room: over the network,
// about a second, longer under load
const NET = { timeout: 15000 };
// the game has reached a page in another browser: what it does before then
// is lost to the table's
const arrived = (page) =>
  expect
    .poll(() => page.evaluate(() => !!window.okey?.get()?.players[0].user), NET)
    .toBe(true);

// a fresh room each time: rooms with the same name sync, through the e2e
// signaling server (playwright.config.js) or the live one.
// A page asked for a name as it first loads (a reload keeps the login); it
// sits down by itself, a new room's first or joining a table, unless `sit: false` (it only watches). A browser is one player
// (useStore.js): another player is a browser context of its own.
async function sitDown(page, { name = "Ayşe", room, sit = true } = {}) {
  // the room's first page: not waiting to hear from others (root.jsx)
  const first = !room;
  room ??= `e2e-${Math.random().toString(36).slice(2, 10)}`;
  if (!sit)
    await page.addInitScript(() => sessionStorage.setItem("watch", "1"));
  await player(page, name, first && room);
  await page.goto(`/${room}/okey`);
  if (sit) await (first ? inSeat1(page, name) : sitInSeat1(page));
  return room;
}

// slots to a rack row, wide (game.js rowOf)
const ROW = 15;

// my rack's slot i
const slot = (page, i) =>
  page
    .locator(".rack:not(.mini)")
    .first()
    .locator(i < ROW ? ".top" : ".bottom")
    .locator(":scope > *")
    .nth(i % ROW);

// The held tile moved there. A browser repeats dragover while the mouse
// rests, and react-dnd takes one hover a frame, dropping those in between;
// Playwright sends none at rest, so a move once that frame has passed
// settles it.
async function holdAt(page, x, y) {
  await page.mouse.move(x, y, { steps: 8 });
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
  await page.mouse.move(x, y + 1);
}

// to: a locator, or a point ({ x, y })
async function drag(page, from, to) {
  const a = await from.boundingBox();
  const b = to.boundingBox
    ? await to.boundingBox()
    : { ...to, width: 0, height: 0 };
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  // put down on the page too: till then a press on it picks nothing up
  await drawn(page);
  await expect(page.locator(".slot.moving, .dragPreview")).toHaveCount(0);
}

// bare felt, at every size: just above my rack, a quarter along it, clear
// of Take and Call! at its left end and of its name tab
async function felt(page) {
  const r = await page.locator(".rack:not(.mini)").first().boundingBox();
  return { x: r.x + r.width / 4, y: r.y - 15 };
}

// ⋯ → Rules, and in the lobby a ruleset picked there by its id
async function openRules(page) {
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: RULES }).click();
}
async function pickRules(page, id) {
  await openRules(page);
  await page.locator(".ruleset").selectOption(id);
  await page.keyboard.press("Escape");
}
const ruleset = (page) => page.locator(".ruleset option:checked");

// a menu item that takes a second tap
async function confirm(page, item) {
  await page.getByRole("button", { name: MENU }).click();
  const button = page.getByRole("button", { name: item });
  // one of several (Pick): picked in the list beside its button first
  for (const list of await page.locator(".table-menu .pick select").all()) {
    for (const o of await list.locator("option").all()) {
      if (await button.count()) break;
      await list.selectOption(await o.getAttribute("value"));
    }
  }
  await button.click();
  await page.locator(".table-menu button.armed").click();
}

const stages = {
  lobby: async () => {},
  play: async (page) => {
    await table(page, "start", 4);
    await table(page, "toMyTurn");
    await table(page, "openKut");
  },
  menu: async (page) => {
    await stages.play(page);
    await page.getByRole("button", { name: MENU }).click();
  },
  // a ready check (⋯): Ready in place of the next step
  check: async (page) => {
    await stages.play(page);
    await page.getByRole("button", { name: MENU }).click();
    await page.getByRole("button", { name: CHECK }).click();
  },
  roundEnd: async (page) => {
    await table(page, "start", 4);
    await table(page, "playToEnd");
  },
  classic: async (page) => {
    await table(page, "start", 4, "classic");
    await table(page, "play", 5);
  },
  101: async (page) => {
    await table(page, "start", 4, "101");
    await table(page, "toMyTurn");
  },
  settings: async (page) => {
    await openRules(page);
    await page.locator(".ruleset").selectOption("americano");
  },
};

for (const [stage, setUp] of Object.entries(stages)) {
  test(`${stage}: everything fits @look`, async ({ page }) => {
    await sitDown(page);
    await setUp(page);
    // the score sheet opens over the table at round end on purpose
    const ignore = stage === "roundEnd" ? [".scores"] : [];
    expect(await table(page, "check", ignore)).toEqual({
      overlaps: [],
      offscreen: [],
    });
    await expect.soft(page).toHaveScreenshot(`${stage}.png`);
  });
}

// what someone who follows an invite sees first, every seat still free, and
// a table crowded with melds, which must stay clear of your name
test("before you sit, everything fits @sizes", async ({ page }) => {
  await sitDown(page, { sit: false });
  // once the table's sized itself (useTileSize's --t): measured the frame
  // it comes in, as a loaded CI machine can, it lies in a heap
  await expect
    .poll(() =>
      page.evaluate(() =>
        document.documentElement.style.getPropertyValue("--t"),
      ),
    )
    .not.toBe("");
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
});

// a phone on its side, short with the browser's bars (the shortest tables
// for their width): Take stays clear of the draw pile aside and its
// indicator, and the side column clear of your rack and discard pile,
// under an example of two groups of four and a claim on the discard, and
// at the round's end under a long last turn; and with every line it can
// show at once (two claims, your takes, a wrong call), shrunk to fit: the
// corner above it holds the scores (TopRow), so it can't rise. The worst
// case, its room still to win back (a message's own row)
for (const [width, height] of [
  [667, 300],
  [740, 300],
  [800, 290],
  [915, 330],
]) {
  test(`a short phone keeps the side column clear, ${width}×${height} @phone`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await sitDown(page);
    await table(page, "start", 4);
    await table(page, "toMyTurn", false);
    await expect(page.locator(".discardPile .take")).toBeVisible();
    expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
    // drawn from the pile: Deniz's discard is up for the others to claim
    await table(page, "toMyTurn");
    await page.evaluate(() =>
      window.okey.set({ ...window.okey.get(), round: 8 }),
    );
    await table(page, "claim", 2);
    await expect(page.locator(".round .claims")).toBeVisible();
    expect(await table(page, "sideClear")).toBeGreaterThanOrEqual(0);
    expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
    await table(page, "claim", 3);
    await page.evaluate(() => {
      const s = window.okey.get();
      const message = "Ayşegül called Muhammed: +101";
      window.okey.set({ ...s, takes: { 1: 1 }, message });
    });
    await expect(page.locator(".round small:visible")).toHaveCount(3);
    const side = page.locator(".side");
    expect(
      Number((await side.evaluate((e) => e.style.zoom)) || 1),
    ).toBeGreaterThan(0.75);
    expect(await table(page, "sideClear")).toBeGreaterThanOrEqual(0);
    expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
    await table(page, "playToEnd");
    await table(page, "longLastTurn");
    await expect(page.getByRole("button", { name: NEXT })).toBeVisible();
    // each step whole in the column, its words beside its number and tile
    const steps = await page.evaluate(() => {
      const side = document.querySelector(".side").getBoundingClientRect();
      return [...document.querySelectorAll(".moves li")]
        .filter((li) => li.getClientRects().length)
        .map((li) => {
          const boxes = [...li.children]
            .map((e) => e.getBoundingClientRect())
            .filter((r) => r.width);
          return (
            boxes.every(
              (r, i) =>
                r.right <= side.right + 1 &&
                !(r.left < boxes[i - 1]?.right - 1),
            ) && boxes.length >= 2
          );
        });
    });
    expect(steps.length).toBeGreaterThan(2);
    expect(steps).not.toContain(false);
    expect(await table(page, "sideClear")).toBeGreaterThanOrEqual(0);
    expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  });
}

test("a crowded table fits @sizes", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "crowd");
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  // a ready check's plate, over the melds on purpose: on the screen, and
  // clear of your rack
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: CHECK }).click();
  await plateClear(page);
});

// a ready check's plate, whole on the screen and above your rack, so the
// rack stays yours to arrange while it waits
async function plateClear(page) {
  const box = (s) => page.locator(s).first().boundingBox();
  const [plate, rack] = [await box(".ready-plate"), await box(".foot > .rack")];
  const { width, height } = page.viewportSize();
  expect(plate.x).toBeGreaterThanOrEqual(0);
  expect(plate.y).toBeGreaterThanOrEqual(0);
  expect(plate.x + plate.width).toBeLessThanOrEqual(width);
  expect(plate.y + plate.height).toBeLessThanOrEqual(Math.min(rack.y, height));
}

// the table full while another plays: their tea glass and badges stay in
// the row along the top, clear of the melds, and Call! for the latest
// discard is over the pile left of my rack
test("a crowded table keeps clear of what hangs under the others @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "crowd", 7);
  await table(page, "play", 2);
  await expect(page.locator(".head .glass:not(.idle)")).toBeVisible();
  await expect(page.locator(".head .catch")).toHaveCount(0);
  await expect(page.locator(".foot .catch")).toBeVisible();
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
});

// a tap on the tea glass pours a Perge, then rakı, then tea again, and the
// glass keeps its drink as the turn takes it to the next seat
test("a tap on the tea glass pours everyone the next drink", async ({
  page,
}) => {
  const room = await sitDown(page);
  await stages.play(page);
  const drink = (fill, at = ".foot > .playerName") =>
    expect(
      page.locator(`${at} .glass:not(.idle) [fill="url(#tea-glass-${fill})"]`),
    );
  const pour = () => page.locator(".glass:not(.idle)").click();
  await drink("tea").toBeVisible();
  for (const next of ["bottle", "raki", "tea", "bottle"]) {
    await pour();
    await drink(next).toBeVisible();
  }
  await table(page, "play", 1);
  await drink("bottle", ".head").toBeVisible();
  // the same drink on everyone's page
  const other = await secondPlayer(page, room);
  await expect(
    other.locator('.glass:not(.idle) [fill="url(#tea-glass-bottle)"]'),
  ).toBeVisible();
});

// a discard that fit a meld gives the others time to catch it: the next
// player's take waits meanwhile, a ghost in its slot, and Call! shows the
// tile it calls
test("a discard that fits waits the others' time to catch it, then comes", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  await page.evaluate(() =>
    window.okey.set({ ...window.okey.get(), discardFits: true }),
  );
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  await expect(page.locator(".foot .catch .tile")).toHaveCount(1);
  const free = (await handIds(page)).indexOf(null);
  await drag(page, page.locator('[data-pile="4"] .slot'), slot(page, free));
  await expect(slot(page, free)).toHaveClass(/ghost/);
  const { drawn, rules } = await state(page);
  expect(drawn).toBeFalsy();
  // once the ruleset's seconds to catch it are up
  const timeout = (rules.catchWaitSeconds + 3) * 1000;
  await expect
    .poll(async () => (await handIds(page))[free], { timeout })
    .toBe(top);
  await expect(slot(page, free)).not.toHaveClass(/ghost/);
});

// C calls the latest discard, as Call! does, the key shown on a computer
test("C calls the latest discard", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  await page.evaluate(() =>
    window.okey.set({ ...window.okey.get(), discardFits: true }),
  );
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  await expect(page.locator(".foot .catch")).toBeVisible();
  await expect(page.locator(".foot .catch kbd")).toBeVisible();
  await expect(page.locator(".foot .catch kbd")).toHaveText("C");
  // and doesn't press the button last tapped as well
  const dots = page.locator(".table-menu .dots");
  await dots.focus();
  await page.keyboard.press("c");
  await expect(page.locator(".foot .catch")).toHaveCount(0);
  expect((await state(page)).players[0].caught).toEqual([top]);
  await expect(page.locator(".table-menu .menu")).toHaveCount(0);
});

// A turn by keys (keys.js, the cursor in hooks/useCursor.js), as text is
// moved around: D draws and the cursor goes to the tile it brought; a
// number jumps to a tile showing it; Space carries it onto the meld it
// fits (Escape putting it back first, on the rack and there, the cursor
// going back), and takes back a tile added this turn, the meld no stop
// after, with nothing to do there; the row's start
// and Shift with a word's jump select a group, which L lays; two picked
// carried and put back, Escape clearing them after; three picked apart by
// X, put down side by side, sorted; one carried down a row;
// Enter throws the tile under the cursor; a click hides it
test("a turn is played by keys", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  // ⌥ and ⌘ on a Mac, Ctrl and Home off it
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  const [word, start] = mac ? ["Alt", "Meta+ArrowLeft"] : ["Control", "Home"];
  const cursor = page.locator(".rack .slot.cursor");
  const under = () => cursor.locator(".tile").getAttribute("data-tile-id");
  const count = async () => (await handIds(page)).filter(Boolean).length;
  const before = await handIds(page);
  await page.keyboard.press("d");
  await expect.poll(count).toBe(before.filter(Boolean).length + 1);
  const drawn = (await handIds(page)).find((id) => id && !before.includes(id));
  expect(await under()).toBe(drawn);
  // slot 0 an okey, 1 and 2 the tiles either side of the seri on the table
  const [, nine] = await table(page, "seriAndEnds");
  for (let i = 0; i < 4 && (await under()) !== nine; i++) {
    await page.keyboard.press("9");
  }
  expect(await under()).toBe(nine);
  // lifted and put back, then carried up to the seri, its ghost on the end
  // it fits, and put down there
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".tile.lifted")).toHaveCount(0);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  const meld = page.locator('[data-meld="0"]');
  await expect(meld).toHaveClass(/cursor/);
  await expect(meld.locator(".ghost")).toHaveCount(1);
  // Escape there: the cursor back where it was picked up, as the meld has
  // nothing to do with nothing carried
  await page.keyboard.press("Escape");
  await expect(meld).not.toHaveClass(/cursor/);
  expect(await under()).toBe(nine);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await state(page)).melds[0].tiles.at(-1).id)
    .toBe(nine);
  // taken back off, added this turn, and put down on the rack again
  await page.keyboard.press("Space");
  await expect(meld.locator(".tile.lifted")).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await handIds(page)).includes(nine))
    .toBe(true);
  expect((await state(page)).melds[0].tiles.at(-1).id).not.toBe(nine);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(meld).not.toHaveClass(/cursor/);
  await expect(cursor).toHaveCount(1);
  // red 3-4-5 at the start of the top row, the cursor on it: selected as
  // a group, and laid
  await table(page, "runFirst");
  const melds = (await state(page)).melds.length;
  await page.keyboard.press(start);
  expect(await under()).toBe("red3-1");
  await page.keyboard.press(`Shift+${word}+ArrowRight`);
  await expect(page.locator(".rack .tile.selected")).toHaveCount(3);
  await page.keyboard.press("l");
  await expect
    .poll(async () => (await state(page)).melds.length)
    .toBe(melds + 1);
  // two picked, carried down a row and put back; Escape again lets go
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page.locator(".rack .tile.selected")).toHaveCount(2);
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(2);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tile.lifted")).toHaveCount(0);
  await expect(page.locator(".rack .tile.selected")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.locator(".rack .tile.selected")).toHaveCount(0);
  // the top row's fourth tile, its first and its third picked by X, in
  // that order, kept as the cursor moves on; put down a row lower side by
  // side, sorted
  const picked = [];
  for (const keys of [
    [start, "ArrowRight", "ArrowRight", "ArrowRight"],
    [start],
    ["ArrowRight", "ArrowRight"],
  ]) {
    for (const key of keys) await page.keyboard.press(key);
    picked.push(await under());
    await page.keyboard.press("x");
  }
  // by number, then colour (game.js gatherOrder), not as picked
  const key = (id) => {
    const [, colour, n] = /^([a-z]+)(\d+)/.exec(id);
    return Number(n) * 10 + ["red", "black", "blue", "yellow"].indexOf(colour);
  };
  const sorted = [...picked].sort((a, b) => key(a) - key(b));
  expect(sorted).not.toEqual(picked);
  await page.keyboard.press(mac ? "Meta+ArrowRight" : "End");
  await expect(page.locator(".rack .tile.selected")).toHaveCount(3);
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(3);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect
    .poll(async () => {
      const hand = await handIds(page);
      const at = hand.indexOf(sorted[0]);
      return hand.slice(at, at + 3);
    })
    .toEqual(sorted);
  await page.keyboard.press("Escape");
  // a tile carried down a row lands where the cursor is
  await page.keyboard.press("ArrowUp");
  const carried = await under();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect(cursor.locator(".tile")).toHaveAttribute(
    "data-tile-id",
    carried,
  );
  // Enter throws it onto my pile
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await state(page)).players[0].discardPile.at(-1)?.id, {
      timeout: 10000,
    })
    .toBe(carried);
  // a click hides the cursor
  await page.mouse.click(5, 5);
  await expect(cursor).toHaveCount(0);
});

// a wrong call costs no points: it pops over the caller, and the caller's
// told the tile didn't fit
test("a wrong call pops over the caller @sizes", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  await page.evaluate(() =>
    window.okey.set({ ...window.okey.get(), discardFits: false }),
  );
  await page.locator(".foot .catch").click();
  await expect(page.locator(".flights .pop")).toHaveText(
    /^(Wrong call!|Yanlış işlek!)$/,
  );
  await expect(page.locator(".side .round")).not.toContainText(
    /wrongly|yanlış/,
  );
  await expect(page.locator("[role=status]")).toContainText(
    /didn't fit|işlemiyordu/,
  );
  expect((await state(page)).players[0].calls.wrong).toBe(1);
  expect((await state(page)).penalties).toEqual({});
});

// D draws from the middle pile, as dragging its top to the rack does; the
// keys' keycaps show on a computer, and the table menu hides them
test("D draws from the middle pile; the menu hides the keys' keycaps, off at first on a phone @sizes", async ({
  page,
}, info) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  const top = (await state(page)).drawPile.at(-1).id;
  const key = page.locator(".draw kbd");
  const hints = page.getByRole("checkbox", { name: HINTS });
  if (info.project.name === "desktop") {
    await expect(key).toBeVisible();
    await settings(page);
    await hints.uncheck();
    await expect(key).toBeHidden();
    await hints.check();
    await expect(key).toBeVisible();
    await page.keyboard.press("Escape");
  } else {
    // a touch screen, or one taken for it, turns them on in ⋯ → Settings
    await expect(key).toBeHidden();
    await settings(page);
    await hints.check();
    await expect(key).toBeVisible();
    await page.keyboard.press("Escape");
  }
  // and it flies there, as a tile drawn by someone else does
  const flights = () => page.evaluate(() => window.okeyFlights ?? 0);
  const before = await flights();
  await page.keyboard.press("d");
  await expect.poll(async () => (await handIds(page)).includes(top)).toBe(true);
  await expect.poll(flights).toBeGreaterThan(before);
  await expect(key).toHaveCount(0);
});

// Escape closes what opened last: ⋯, the stats before
// the site menu they opened from; Tab held shows the scores, as in many
// games
test("Escape closes what's open, the last first; Tab held shows the scores", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await page.getByRole("button", { name: MENU }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".table-menu .menu")).toHaveCount(0);
  const dots = page.locator(".table-menu .dots");
  await dots.focus();
  // from a button pressed too, not moving the focus
  const scores = page.locator(".scores");
  await page.keyboard.down("Tab");
  await expect(scores).toHaveAttribute("open", "");
  await page.keyboard.up("Tab");
  await expect(scores).not.toHaveAttribute("open");
  await expect(dots).toBeFocused();
  await siteMenu(page).click();
  await page
    .getByRole("button", { name: /^(Your stats|İstatistiklerin)$/ })
    .click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".dialog.stats")).toHaveCount(0);
  await expect(page.locator(".site-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".site-menu")).toHaveCount(0);
  // the key left of 1 opens it and closes it, whatever it prints
  await page.keyboard.press("Backquote");
  await expect(page.locator(".site-menu")).toBeVisible();
  // it opens under its button
  const menu = await page.locator(".site-menu").boundingBox();
  const button = await siteMenu(page).boundingBox();
  const under = menu.y - button.y - button.height;
  expect(under).toBeGreaterThan(0);
  expect(under).toBeLessThan(20);
  await page.keyboard.press("Backquote");
  await expect(page.locator(".site-menu")).toHaveCount(0);
});

// ? beside ⋯, as at every table, opens How to play for the game played
test("? beside the table menu opens how to play", async ({ page }) => {
  await sitDown(page);
  await stages[101](page);
  await help(page).click();
  await expect(page.locator(".how-to h2")).toHaveText("101");
});

// Take, for whom a drag is hard: on my turn it takes the previous discard
// as a drag to my rack does, waiting out the others' time to catch it,
// Cancel meanwhile
test("Take on my turn waits out the time to catch it, Cancel meanwhile @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  await page.evaluate(() => {
    const s = window.okey.get();
    const rules = { ...s.rules, catchWaitSeconds: 60 };
    window.okey.set({ ...s, discardFits: true, rules });
  });
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  const take = page.locator(".foot .take");
  await take.click();
  await expect(take).toHaveText(/^(Cancel|Vazgeç)T$/);
  await expect(page.locator(".rack .ghost")).toHaveCount(1);
  await take.click();
  await expect(take).toHaveText(/(Take|Al)T$/);
  await expect(page.locator(".rack .ghost")).toHaveCount(0);
  expect((await state(page)).drawn).toBeFalsy();
  await take.click();
  await expect(take).toHaveText(/^(Cancel|Vazgeç)T$/);
  // the wait over, it comes
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({ ...s, rules: { ...s.rules, catchWaitSeconds: 0 } });
  });
  await expect.poll(async () => (await handIds(page)).includes(top)).toBe(true);
  await expect(take).toHaveCount(0);
});

// out of turn it claims the discard on offer, a ghost on my rack (and its
// penalty tile's, blank), and Cancel takes the claim back; Space doesn't
// press it again, T does
test("Take claims the discard out of turn, Cancel takes it back @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard is up
  const take = page.locator(".foot .take");
  await take.click();
  await expect(take).toHaveText(/^(Cancel|Vazgeç)T$/);
  await expect(page.locator(".rack .ghost")).toHaveCount(2);
  await expect(page.locator(".rack .ghost .back")).toHaveCount(1);
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await page.keyboard.press("Space");
  expect((await state(page)).players[0].claim).toBeTruthy();
  await take.click();
  await expect(take).toHaveText(/(Take|Al)T$/);
  await expect(page.locator(".rack .ghost")).toHaveCount(0);
  expect((await state(page)).players[0].claim).toBeFalsy();
  await page.keyboard.press("t");
  await expect(take).toHaveText(/^(Cancel|Vazgeç)T$/);
  expect((await state(page)).players[0].claim).toBeTruthy();
  await page.keyboard.press("t");
  await expect(take).toHaveText(/(Take|Al)T$/);
  expect((await state(page)).players[0].claim).toBeFalsy();
});

// a ghost on my rack shares its tile with the pile it waits on: lifted by
// keys, only the ghost rises, a claim's and a waiting draw's alike
test("a ghost lifted by keys leaves the pile's tile lying", async ({
  page,
}) => {
  await sitDown(page);
  // Can, whose turn it is, never answers the claim first
  await page.evaluate(() => sessionStorage.setItem("botPace", "60000"));
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard is up
  await page.keyboard.press("t");
  await expect(page.locator(".rack .ghost")).toHaveCount(2);
  await page.keyboard.press("Space");
  await expect(page.locator(".rack .tile.lifted")).toHaveCount(1);
  await expect(page.locator(".discardPile .tile.lifted")).toHaveCount(0);
});

test("a waiting draw's ghost lifted by keys leaves the pile's tile lying", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  await page.evaluate(() => {
    const s = window.okey.get();
    const rules = { ...s.rules, catchWaitSeconds: 60 };
    window.okey.set({ ...s, discardFits: true, rules });
  });
  await page.keyboard.press("t");
  await expect(page.locator(".rack .ghost")).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect(page.locator(".rack .tile.lifted")).toHaveCount(1);
  await expect(page.locator(".discardPile .tile.lifted")).toHaveCount(0);
});

// the draw comes while its ghost is carried: it's my tile then, put down
// where the cursor is, and lifted again as any other
test("a ghost carried by keys as its draw comes goes on as my tile", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  await page.evaluate(() => {
    const s = window.okey.get();
    const rules = { ...s.rules, catchWaitSeconds: 60 };
    window.okey.set({ ...s, discardFits: true, rules });
  });
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  await page.keyboard.press("t");
  await expect(page.locator(".rack .ghost")).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect(page.locator(".rack .tile.lifted")).toHaveCount(1);
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({ ...s, rules: { ...s.rules, catchWaitSeconds: 0 } });
  });
  await expect.poll(async () => (await handIds(page)).includes(top)).toBe(true);
  const held = (await handIds(page)).filter(Boolean).length;
  for (const key of ["ArrowLeft", "ArrowRight"]) {
    const at = (await handIds(page)).indexOf(top);
    await page.keyboard.press(key);
    await page.keyboard.press("Space");
    await expect(page.locator(".tile.lifted")).toHaveCount(0);
    await expect(page.locator("[role=status]")).toHaveCount(0);
    await expect
      .poll(async () => (await handIds(page)).indexOf(top))
      .toBe(at + (key === "ArrowLeft" ? -1 : 1));
    expect((await handIds(page)).filter(Boolean)).toHaveLength(held);
    await page.keyboard.press("Space");
    await expect(page.locator(".rack .tile.lifted")).toHaveCount(1);
  }
});

// a discard taken the moment it lands stays on its pile, faded, till two
// seconds after it was thrown: the table sees what it was
test("a discard taken at once stays in view, faded, for a moment", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  // (nobody's time to catch it holds the take up)
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({ ...s, discardFits: false });
  });
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  await page.keyboard.press("t");
  await expect.poll(async () => (await handIds(page)).includes(top)).toBe(true);
  const left = page.locator(
    `[data-pile="4"] .slot.taken [data-tile-id="${top}"]`,
  );
  await expect(left).toHaveCount(1);
  await expect(left).toHaveCount(0);
  // long on the pile, it just goes
  await page.keyboard.press("t");
  await page.waitForTimeout(2200);
  await page.keyboard.press("t");
  await expect.poll(async () => (await handIds(page)).includes(top)).toBe(true);
  await expect(page.locator('[data-pile="4"] .slot.taken')).toHaveCount(0);
});

// T took the discard thrown to me: T again puts it back, as dragging it to
// its pile does
test("T again puts the discard it took back on its pile", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  await page.keyboard.press("t");
  await expect.poll(async () => (await handIds(page)).includes(top)).toBe(true);
  await page.keyboard.press("t");
  await expect
    .poll(async () => (await state(page)).players[3].discardPile.at(-1).id)
    .toBe(top);
  const s = await state(page);
  expect(s.drawn).toBeFalsy();
  expect(s.tookDiscard).toBeFalsy();
  expect(await handIds(page)).not.toContain(top);
});

// Escape takes back what waits: a claim, a draw waiting out the others'
// time, my own discard held for it; a tile carried by keys is put down first
test("Escape cancels a waiting claim, once a carried tile is down", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard is up
  await page.keyboard.press("t");
  await expect(page.locator(".rack .ghost")).toHaveCount(2);
  // carried, the ghost is put down, the claim still waiting
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  await expect(page.locator(".tile.lifted")).toHaveCount(0);
  expect((await state(page)).players[0].claim).toBeTruthy();
  await page.keyboard.press("Escape");
  await expect(page.locator(".rack .ghost")).toHaveCount(0);
  expect((await state(page)).players[0].claim).toBeFalsy();
});

test("Escape cancels a draw waiting out the others' time", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  await page.evaluate(() => {
    const s = window.okey.get();
    const rules = { ...s.rules, catchWaitSeconds: 60 };
    window.okey.set({ ...s, discardFits: true, rules });
  });
  await page.keyboard.press("t");
  await expect(page.locator(".rack .ghost")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".rack .ghost")).toHaveCount(0);
  expect((await state(page)).drawn).toBeFalsy();
});

test("Escape takes back my discard held for the others' time", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({
      ...s,
      offer: { ...s.offer, at: Date.now() },
      rules: { ...s.rules, claimWaitSeconds: 30 },
    });
  });
  const id = (await handIds(page))[5];
  const pile = page.locator('[data-pile="1"]');
  await drag(page, slot(page, 5).locator(".tile"), pile.locator(".slot"));
  await expect(pile.locator(`.ghost [data-tile-id="${id}"]`)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pile.locator(".ghost")).toHaveCount(0);
  await expect(slot(page, 5).locator(`[data-tile-id="${id}"]`)).toBeVisible();
});

// pressed past its time it isn't thrown under the finger, and the tap that
// takes it back neither picks it nor spreads the pile
test("a tap on my discard takes it back @sizes", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const id = (await handIds(page))[5];
  const pile = page.locator('[data-pile="1"]');
  await drag(page, slot(page, 5).locator(".tile"), pile.locator(".slot"));
  const ghost = pile.locator(`.ghost [data-tile-id="${id}"]`);
  await expect(ghost).toBeVisible();
  const { x, y, width, height } = await ghost.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1300);
  await expect(ghost).toBeVisible();
  await page.mouse.up();
  await expect(pile.locator(".ghost")).toHaveCount(0);
  const mine = slot(page, 5).locator(`[data-tile-id="${id}"]`);
  await expect(mine).toBeVisible();
  await expect(mine).not.toHaveClass(/selected/);
  await expect(pile.locator(".peek")).toHaveCount(0);
  await page.waitForTimeout(1200);
  expect(await handIds(page)).toContain(id);
});

// changed your mind: the waiting draw's ghost goes round the rack, and let
// go anywhere off it, nothing is drawn
test("a draw waiting the others' time is undone by dragging it off the rack", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  // time enough for all the drags below
  await page.evaluate(() => {
    const s = window.okey.get();
    const rules = { ...s.rules, catchWaitSeconds: 60 };
    window.okey.set({ ...s, discardFits: true, rules });
  });
  const ids = await handIds(page);
  const [a, b] = [ids.indexOf(null), ids.indexOf(null, ids.indexOf(null) + 1)];
  const pile = page.locator('[data-pile="4"] .slot');
  await drag(page, pile, slot(page, a));
  await drag(page, slot(page, a).locator(".tile"), slot(page, b));
  await expect(slot(page, b)).toHaveClass(/ghost/);
  await expect(slot(page, a)).not.toHaveClass(/ghost/);
  // on the felt, the middle pile, a meld, or back on its pile
  const offRack = [
    await felt(page),
    page.locator(".draw .stack"),
    page.locator(".meld").first(),
    pile,
  ];
  for (const to of offRack) {
    if (!(await slot(page, b).getAttribute("class")).includes("ghost")) {
      await drag(page, pile, slot(page, b));
    }
    await expect(slot(page, b)).toHaveClass(/ghost/);
    await drag(page, slot(page, b).locator(".tile"), to);
    await expect(slot(page, b)).not.toHaveClass(/ghost/);
    await expect(page.locator("[role=status]")).toHaveCount(0);
  }
  // with the wait over, a draw still held would come now
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({ ...s, rules: { ...s.rules, catchWaitSeconds: 0 } });
  });
  await page.waitForTimeout(500);
  expect((await state(page)).drawn).toBeFalsy();
  expect((await handIds(page))[b]).toBeNull();
});

// melds of every length (a run of 13 can't wrap): all shrink to show whole
test("melds of every length show whole, a run of 13 too", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "varied", 3);
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll(".meld")].every((e) => {
          const r = e.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        }),
      ),
    )
    .toBe(true);
});

// the mark on newly laid tiles is each tile's own edge: while its copy is
// still flying to the table, the place it lands on shows no mark
test("a new meld's mark shows only once its tiles have landed", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  const word = mac ? "Alt" : "Control";
  // the turn on the page, for D to draw
  await expect(page.locator(".draw kbd")).toHaveCount(1);
  await page.keyboard.press("d");
  // drawn, past the others' time to claim, before the hand's rearranged
  await expect.poll(async () => (await state(page)).drawn).toBeTruthy();
  // red 3-4-5 at the start of the top row
  await table(page, "runFirst");
  const under = page.locator('.rack .slot.cursor [data-tile-id="red3-1"]');
  for (let i = 0; i < 4 && !(await under.count()); i++) {
    await page.keyboard.press("3");
  }
  await expect(under).toHaveCount(1);
  await page.keyboard.press(`Shift+${word}+ArrowRight`);
  await expect(page.locator(".rack .tile.selected")).toHaveCount(3);
  await page.evaluate(() => {
    const seen = (window.seen = { flying: 0, early: 0 });
    const frame = () => {
      const air = [...document.querySelectorAll(".flights [data-tile-id]")];
      seen.flying += air.length;
      for (const el of air) {
        const id = el.getAttribute("data-tile-id");
        const to = document.querySelector(`.melds .new[data-tile-id="${id}"]`);
        if (to && getComputedStyle(to).visibility === "visible") seen.early++;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  await page.keyboard.press("l");
  await expect(page.locator(".melds .tile.new")).toHaveCount(3);
  await expect(page.locator(".flights [data-tile-id]")).toHaveCount(0);
  const seen = await page.evaluate(() => window.seen);
  expect(seen.flying).toBeGreaterThan(0);
  expect(seen.early).toBe(0);
});

// a ghost at a meld's end squeezes it to make room: no other meld moves at
// all, or the rows wrap anew and the meld leaves the pointer (1365, 1146
// and 1127 wide did)
test("a meld squeezed for a ghost moves no other meld", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "varied", 8);
  for (const width of [1365, 1146, 1127, 1500, 1280, 1024, 900]) {
    await page.setViewportSize({ width, height: 870 });
    await table(page, "settled");
    const moved = await page.evaluate(() => {
      const melds = [...document.querySelectorAll(".melds > .meld")];
      const rects = () => melds.map((m) => m.getBoundingClientRect());
      const before = rects();
      const out = [];
      melds.forEach((m, i) => {
        const n = m.querySelectorAll(".tile").length;
        const ghost = document.createElement("span");
        ghost.className = "ghost after";
        ghost.innerHTML = '<span class="tile"></span>';
        m.append(ghost);
        m.style.setProperty("--squeeze", n / (n + 1));
        m.style.setProperty("--after", 1);
        rects().forEach((r, j) => {
          const b = before[j];
          // the others exactly where they were, itself within its old box
          const d =
            j === i
              ? Math.max(b.left - r.left, r.right - b.right, b.top - r.top)
              : Math.max(Math.abs(r.left - b.left), Math.abs(r.top - b.top));
          if (d > (j === i ? 0.5 : 0)) out.push(`ghost on ${i}: meld ${j}`);
        });
        ghost.remove();
        m.style.removeProperty("--squeeze");
        m.style.removeProperty("--after");
      });
      return out;
    });
    expect(moved, `${width} wide`).toEqual([]);
  }
});

test("on a wide screen the melds wrap about four to a row, as on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await sitDown(page);
  await stages.play(page);
  await table(page, "crowd", 6);
  const tops = await page
    .locator(".meld")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
  // the set and three of the runs, and the other three
  expect(new Set(tops.map(Math.round)).size).toBe(2);
});

// three at the table: the seats and piles along the top, the hands on the
// rack at round end
test("three at the table fit, in play and once the round is over @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 3);
  await table(page, "toMyTurn");
  await table(page, "openKut");
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await table(page, "playToEnd");
  await expect(page.locator(".rack .hands [data-hand]")).toHaveCount(3);
  expect(await table(page, "check", [".scores"])).toEqual({
    overlaps: [],
    offscreen: [],
  });
});

// a fifth seat: four others and three piles along the top, five hands on
// the rack at round end
test("five at a table fit, in play and once the round is over @look", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 5, "americano", { seats: 5 });
  await table(page, "toMyTurn");
  await table(page, "openKut");
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await expect.soft(page).toHaveScreenshot("five-play.png");
  await table(page, "playToEnd");
  await expect(page.locator(".rack .hands [data-hand]")).toHaveCount(5);
  expect(await table(page, "check", [".scores"])).toEqual({
    overlaps: [],
    offscreen: [],
  });
  await expect.soft(page).toHaveScreenshot("five-round-end.png");
});

// eight, with four sets of tiles: a phone too can play it
test("eight at a table fit, in play and once the round is over @look", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 8, "americano", { seats: 8, tileSets: 4 });
  await table(page, "toMyTurn");
  await table(page, "openKut");
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await expect.soft(page).toHaveScreenshot("eight-play.png");
  await table(page, "playToEnd");
  await expect(page.locator(".rack .hands [data-hand]")).toHaveCount(8);
  // in two columns where the table's on its side
  const lefts = await page
    .locator(".rack .hands [data-hand]")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().left));
  const upright = await page.evaluate(
    () => matchMedia("(orientation: portrait) and (max-width: 1100px)").matches,
  );
  expect(new Set(lefts).size).toBe(upright ? 1 : 2);
  // the hands rise over the middle, clear of its first line of melds; over
  // more of them on purpose
  const [meld, over] = await Promise.all(
    [".meld", ".rack .hands"].map((q) => page.locator(q).boundingBox()),
  );
  expect(meld.y + meld.height).toBeLessThanOrEqual(over.y);
  expect(await table(page, "check", [".scores", ".meld"])).toEqual({
    overlaps: [],
    offscreen: [],
  });
  await expect.soft(page).toHaveScreenshot("eight-round-end.png");
});

// measured by the tiles' size, which changes after them as the window does
test("the hands at a round's end fit the tiles' new size", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 8, "americano", { seats: 8, tileSets: 4 });
  await table(page, "toMyTurn");
  await table(page, "playToEnd");
  await expect(page.locator(".rack .hands [data-hand]")).toHaveCount(8);
  await page.setViewportSize({ width: 1000, height: 700 });
  // the table settles at its size, a pixel at a time
  await page.waitForTimeout(500);
  const size = () =>
    page.evaluate(() => {
      const { style } = document.querySelector(".hands");
      return ["--hand-t", "--per"].map((k) => style.getPropertyValue(k));
    });
  const was = await size();
  await page.evaluate(() => dispatchEvent(new Event("resize")));
  expect(await size()).toEqual(was);
});

// eight who've all opened, one just now, at a table crowded with melds:
// every seat's badge stays in the row along the top, clear of the draw pile
// and the melds; on a phone the table's tiles give a little way, where the
// melds come out bigger for it (16.5px at the full 50)
test("eight opened at a crowded table fit, the melds kept readable @sizes", async ({
  page,
}, info) => {
  await sitDown(page);
  await table(page, "start", 8, "americano", { seats: 8, tileSets: 4 });
  await table(page, "toMyTurn");
  await table(page, "openKut");
  await page.evaluate(() => {
    const s = window.okey.get();
    const opened = Object.fromEntries(s.players.map((p) => [p.id, true]));
    const turnMoves = [{ by: 5, move: "opened", tiles: [] }];
    window.okey.set({ ...s, opened, turnMoves });
  });
  await table(page, "crowd", 12);
  await expect(page.locator(".seat .badges .badge")).toHaveCount(7);
  const width = (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((e) => e.getBoundingClientRect().width);
  if (info.project.name === "phone") {
    await expect.poll(() => width(".foot > .rack .tile")).toBeLessThan(50);
    expect(await width(".meld .tile")).toBeGreaterThan(20);
  }
  const { overlaps, offscreen } = await table(page, "check");
  // on a phone on its side a meld may touch Call! here, the side column
  // keeping its widest (side.css) and each line of melds centred: eight
  // needn't be perfect, our own choice
  const touches = (o) =>
    /phone/.test(info.project.name) && /^div\.meld .* × button\.catch /.test(o);
  expect({ overlaps: overlaps.filter((o) => !touches(o)), offscreen }).toEqual({
    overlaps: [],
    offscreen: [],
  });
});

// four played a round of rules with a fifth seat: someone arriving sees it
// to take, beside the score sheet and the menu
test("after a round of four, a fifth arriving has a seat, and it fits @sizes", async ({
  page,
}) => {
  const room = await sitDown(page);
  await table(page, "start", 4, "americano", { seats: 5 });
  await table(page, "playToEnd");
  const fifth = await secondPlayer(page, room);
  await expect(
    fifth.locator('.others [data-seat="5"]').getByRole("button", { name: SIT }),
  ).toBeVisible();
  expect(await table(fifth, "check", [".scores"])).toEqual({
    overlaps: [],
    offscreen: [],
  });
});

// classic: once the pile runs out, whoever's turn it is shuffles the
// discards into a new one, or ends the hand from the menu, to deal it again
test("classic: an empty pile is shuffled again, or the hand dealt again", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4, "classic");
  await table(page, "emptyPile");
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await page.getByRole("button", { name: SHUFFLE }).click();
  await expect(page.locator(".draw .count")).toHaveText("49");
  await expect(page.getByRole("button", { name: SHUFFLE })).toHaveCount(0);

  await table(page, "emptyPile");
  await confirm(page, END);
  await expect(page.locator(".rack .hands [data-hand]")).toHaveCount(4);
  await expect(page.getByRole("button", { name: NEXT })).toBeVisible();
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
});

// runs and sets alike, each past the last, line after line
test("melds lie as laid, a new one moving only the line it goes on", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const lay = (type, color, ranks) =>
    page.evaluate(
      async ([type, color, ranks]) => {
        const { tiles } = await import("/src/Components/Okey/okey.js");
        const s = window.okey.get();
        const all = ranks.map((r, i) => {
          const c = type === "kut" ? ["red", "blue", "black"][i] : color;
          const tile = tiles.find((t) => t.id === `${c}${r}-1`);
          return { ...tile, source: "table", hidden: false };
        });
        const melds = [...s.melds, { type, owner: 2, tiles: all }];
        window.okey.set({ ...s, melds });
      },
      [type, color, ranks],
    );
  // the melds by where they lie, down from the first line (the draw pile
  // goes aside as the table fills, and they rise)
  const places = async (n) => {
    await expect(page.locator(".meld")).toHaveCount(n);
    await table(page, "settled");
    const at = await page.evaluate(() =>
      [...document.querySelectorAll("[data-meld]")]
        .map((e) => [e.dataset.meld, e.getBoundingClientRect()])
        .map(([i, r]) => [Number(i), Math.round(r.top), Math.round(r.left)])
        .sort((a, b) => a[1] - b[1] || a[2] - b[2]),
    );
    return at.map(([i, top, left]) => [i, top - at[0][1], left]);
  };
  let was = [];
  for (let n = 1; n <= 8; n++) {
    if (n % 2)
      await lay("seri", n % 4 === 1 ? "red" : "blue", [n, n + 1, n + 2]);
    else await lay("kut", null, [n, n, n]);
    const is = await places(n);
    expect(is.map(([i]) => i)).toEqual(is.map((_, i) => i));
    // with room, the lines above stay where they are
    if (was.length) {
      const above = was.filter(([, top]) => top < was.at(-1)[1]);
      expect(is.slice(0, above.length)).toEqual(above);
    }
    was = is;
  }
  expect(new Set(was.map(([, top]) => top)).size).toBeGreaterThan(1);
});

// the twists: picked in the lobby, named on the table; a claimed tile's
// extra one comes from whoever threw it, given by a tap
test("twists: more colours and numbers, and a tile given out of pocket", async ({
  page,
}) => {
  await sitDown(page);
  await openRules(page);
  const row = (name) => page.locator(".settings label", { hasText: name });
  await row(/Out of pocket|Cebinden/)
    .locator("input")
    .check();
  await row(/More colours|Daha çok renk/)
    .locator("input")
    .fill("6");
  await row(/Higher numbers|Daha büyük sayılar/)
    .locator("input")
    .fill("16");
  await page.keyboard.press("Escape");
  await expect
    .poll(async () => (await state(page)).setup)
    .toMatchObject({ thrownPays: true, colours: 6, numbers: 16 });
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await table(page, "start", 4, "americano", {
    thrownPays: true,
    colours: 6,
    numbers: 16,
  });
  await expect(page.locator(".twist")).toHaveText(/ · .* · /);
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await table(page, "owe");
  const count = () => page.locator(".rack:not(.mini) .tile").count();
  const had = await count();
  await expect(
    page.getByText(/^(Tap a tile to give|Vereceğin taşa dokun): Can$/),
  ).toBeVisible();
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await page.locator(".rack:not(.mini) .tile").nth(2).click();
  await expect.poll(count).toBe(had - 1);
  await expect(page.locator(".claims")).toHaveCount(0);
});

// the turn timer (the ruleset's turnSeconds): the ring empties, stops with
// the player's page and goes on from there, and the turn then ends itself
test("a turn out of time plays itself, its time kept through a reload", async ({
  page,
}) => {
  const room = await sitDown(page);
  const other = await secondPlayer(page, room);
  const timer = { turnSeconds: 6, claimWaitSeconds: 1 };
  await table(page, "start", 4, "americano", timer);
  // Bora's page keeps the game while this one reloads, and this one's time
  // running: a page that hears from no one is offline
  await expect
    .poll(() => other.evaluate(() => window.okey.get().gameState), NET)
    .toBe("play");
  const bar = page.locator(".rack > .timer.drains");
  await expect(bar).toHaveCount(1);
  await expect(page.locator(".timer.stands")).toHaveCount(0);
  const left = () =>
    bar.evaluate((e) => 6 + parseFloat(e.style.getPropertyValue("--gone")));
  expect(await left()).toBeGreaterThan(5);
  await page.waitForTimeout(2500);
  await page.reload();
  await expect(page.locator(".rack > .timer.drains:not(.stands)")).toHaveCount(
    1,
    NET,
  );
  expect(await left()).toBeLessThan(5);
  const had = await state(page);
  await expect
    .poll(async () => (await state(page)).discards ?? 0, { timeout: 15000 })
    .toBeGreaterThan(had.discards ?? 0);
  expect((await state(page)).currentPlayer).not.toBe(1);
  // no timer, no draining
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({ ...s, rules: { ...s.rules, turnSeconds: 0 } });
  });
  await expect(page.locator(".timer.drains")).toHaveCount(0);
});

// the roll for who starts (StartRoll.jsx) comes between Start and the deal,
// on for this test alone
test("Start rolls for who starts, the bots by themselves", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.roll = "1";
    sessionStorage.botPace = "300";
  });
  await sitDown(page);
  for (const n of [1, 2]) {
    await page.getByRole("button", { name: BOT }).first().click();
    await expect
      .poll(async () => (await state(page)).players.filter((p) => p.user))
      .toHaveLength(n + 1);
  }
  await page.getByRole("button", { name: START }).click();
  const roll = page.locator(".roll-plate button");
  await expect(roll).toBeVisible();
  expect((await state(page)).gameState).toBe("start");
  // till it's settled, a tie thrown again
  await expect(async () => {
    if (await roll.count()) await roll.click({ timeout: 500 });
    // someone by name: "The highest starts" is Ayşe's to throw, a tie too
    await expect(page.locator(".roll-plate .ready-says")).toHaveText(
      /^(Ayşe|🤖 .+) (starts|başlıyor)$/,
      { timeout: 500 },
    );
  }).toPass();
  const name = await page.locator(".roll-seat.up > span").textContent();
  const order = await page.locator(".roll-seat > span").allTextContents();
  await expect
    .poll(async () => (await state(page)).gameState, NET)
    .toBe("play");
  const { players, first } = await state(page);
  expect(name).toContain(players[first].user.name);
  // everyone in the order they rolled, the highest in the first seat
  expect(first).toBe(0);
  expect(players.map((p) => p.user.name)).toEqual(order);
  await expect(page.locator(".roll-plate")).toHaveCount(0);
});

// the "Drag here" line shows only where it has room: on a phone it would
// shrink every meld each time you pick a tile
test("picking a tile keeps the melds' size @sizes", async ({ page }) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "crowd", 4);
  const fit = () =>
    page.locator(".melds").evaluate((el) => el.style.getPropertyValue("--fit"));
  const before = await fit();
  await slot(page, 3).locator(".tile").click();
  await expect(page.locator(".melds.droppable")).toBeVisible();
  expect(await fit()).toBe(before);
});

// a table with room has the draw pile in the middle, where the lobby has it:
// it rises only as the melds under it need the room, then goes aside
test("the draw pile makes way as the table fills", async ({ page }) => {
  await page.setViewportSize({ width: 1348, height: 870 });
  await sitDown(page);
  const inMiddle = page.locator(".center .draw");
  const top = async () => {
    await table(page, "settled");
    return (await inMiddle.boundingBox()).y;
  };
  const lobby = await top();
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  expect(Math.abs((await top()) - lobby)).toBeLessThan(5);
  await table(page, "openKut");
  await expect(page.locator(".meld")).toHaveCount(1);
  expect(Math.abs((await top()) - lobby)).toBeLessThan(5);
  await table(page, "crowd", 2);
  await expect(page.locator(".meld")).not.toHaveCount(1);
  expect(await top()).toBeLessThan(lobby - 20);
  await table(page, "crowd", 16);
  await expect(inMiddle).toHaveCount(0);
  await expect(page.locator(".middle > .left > .draw")).toHaveCount(1);
});

// on a big screen each line after the first moves it up, the melds never
// left crowded under it; tiles picked to lay don't move it
test("on a big screen each line of melds moves the draw pile up", async ({
  page,
}) => {
  await page.setViewportSize({ width: 2560, height: 1299 });
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  await table(page, "openKut");
  const lie = async () => {
    await table(page, "settled");
    return page.evaluate(() => {
      const box = (el) => el.getBoundingClientRect();
      const center = box(document.querySelector(".center"));
      const melds = [...document.querySelectorAll(".melds .meld")].map(box);
      return {
        over: box(document.querySelector(".center > .draw")).top - center.top,
        under: center.bottom - Math.max(...melds.map((m) => m.bottom)),
        lines: new Set(melds.map((m) => Math.round(m.top))).size,
      };
    });
  };
  let last = await lie();
  expect(last.lines).toBe(1);
  for (const [n, lines] of [
    [4, 2],
    [7, 3],
  ]) {
    await table(page, "crowd", n);
    await expect(page.locator(".meld")).not.toHaveCount(1);
    const now = await lie();
    expect(now.lines).toBe(lines);
    expect(now.over).toBeLessThan(last.over - 40);
    expect(now.under).toBeGreaterThan(80);
    last = now;
  }
  await slot(page, 3).locator(".tile").click();
  await expect(page.locator(".melds .hint")).toBeVisible();
  expect(Math.abs((await lie()).over - last.over)).toBeLessThan(2);
});

// a phone on its side too, clear of the free seats' buttons in the lobby,
// till the first meld takes its place
test("a phone's draw pile is in the middle till a meld needs the room @phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 667, height: 320 });
  await sitDown(page);
  const box = async () => {
    await table(page, "settled");
    return page.locator(".center .draw").boundingBox();
  };
  const lobby = await box();
  const bot = await page.locator(".others .badges button").nth(1).boundingBox();
  expect(lobby.y).toBeGreaterThanOrEqual(bot.y + bot.height);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  expect(Math.abs((await box()).y - lobby.y)).toBeLessThan(2);
  await table(page, "openKut");
  await expect(page.locator(".middle > .left > .draw")).toHaveCount(1);
});

test("picked tiles dragged onto the table before drawing ask for a draw", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn", false);
  for (const i of [0, 1, 2]) await slot(page, i).locator(".tile").click();
  await drag(page, slot(page, 1).locator(".tile"), page.locator(".melds"));
  await expect(page.locator("[role=status]")).toHaveText(
    /^(Draw a tile first|Önce taş çek)$/,
  );
  expect((await state(page)).melds).toEqual([]);
});

test("dragging picked tiles onto the table opens the hand @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  // the küt is dealt into my first three slots; the fourth tile is extra
  const extra = (await handIds(page))[3];
  for (const i of [0, 1, 2, 3]) await slot(page, i).locator(".tile").click();
  await expect(page.locator(".melds.droppable")).toBeVisible();
  await drag(page, slot(page, 1).locator(".tile"), page.locator(".melds"));
  await expect.poll(async () => (await state(page)).melds.length).toBe(1);
  expect((await state(page)).opened[1]).toBeTruthy();
  // the extra tile stays on the rack, no longer picked
  expect((await handIds(page))[3]).toBe(extra);
  await expect(page.locator(".rack .tile.selected")).toHaveCount(0);
});

test("an okey shows where it would go, and goes on the end it's dropped on", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const okey = await table(page, "okeyAndSeri");
  await table(page, "crowd", 2);
  // the seri's last tile is right of its middle; hovering it first waits
  // for the table to settle
  const last = page.locator('[data-meld="0"] .tile').last();
  await last.hover();
  await table(page, "settled");
  const b = await last.boundingBox();
  const next = page.locator('[data-meld="1"]');
  const was = await next.boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  await slot(page, 0).locator(".tile").hover();
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 8 });
  // a held mouse keeps hovering; Playwright's drag only does when it moves
  let dx = 0;
  await expect
    .poll(async () => {
      await page.mouse.move(x + (++dx % 4), y);
      return page.locator(".meld .ghost.after").count();
    })
    .toBe(1);
  // the ghost opens a slot in its own meld: the next one stays put, clear
  // of it
  const is = await next.boundingBox();
  expect(Math.abs(is.x - was.x) + Math.abs(is.y - was.y)).toBeLessThan(2);
  const g = await page.locator(".meld .ghost").boundingBox();
  expect(
    g.x + g.width <= is.x + 1 ||
      is.x + is.width <= g.x + 1 ||
      g.y + g.height <= is.y + 1 ||
      is.y + is.height <= g.y + 1,
  ).toBe(true);
  await page.mouse.up();
  await expect
    .poll(async () => (await state(page)).melds[0].tiles.at(-1).id)
    .toBe(okey);
  await expect(page.locator(".meld .ghost")).toHaveCount(0);
});

// by keys: an okey carried to a run shows on the end the arrows choose,
// the next arrow that way going on to the next meld
test("an okey carried by keys goes on the end the arrows choose", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const okey = await table(page, "okeyAndSeri");
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  await expect(page.locator('[data-meld="0"] .tile')).toHaveCount(3);
  await table(page, "settled");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press(mac ? "Meta+ArrowLeft" : "Home");
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  const ghost = (end) => page.locator(`[data-meld="0"] .ghost.${end}`);
  await expect(page.locator('[data-meld="0"] .ghost')).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(ghost("after")).toHaveCount(1);
  await page.keyboard.press("ArrowLeft");
  await expect(ghost("before")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(ghost("after")).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await state(page)).melds[0].tiles.at(-1).id)
    .toBe(okey);
});

// keys do what a drag does: before opening, from round 6, the tile a
// table okey stands for goes onto its meld and takes the okey back
test("a table okey is taken back by keys before opening", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const { real, wild } = await table(page, "okeyInSeri");
  await table(page, "settled");
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press(mac ? "Meta+ArrowLeft" : "Home");
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(1);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator('[data-meld="0"].cursor')).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await state(page)).melds[0].tiles.map((t) => t.id))
    .toContain(real);
  expect((await state(page)).players[0].hand.map((t) => t?.id)).toContain(wild);
  // where it goes back is marked, till it's there again
  const place = page.locator(".meld .tile.okey-place");
  await expect(place).toHaveAttribute("data-tile-id", real);
  // both flown to where they lie, hidden on the way
  const taken = page.locator(`.rack [data-tile-id="${wild}"]`);
  await expect(taken).toBeVisible();
  await expect(place).toBeVisible();
  await drag(page, taken, place);
  await expect
    .poll(async () => (await state(page)).melds[0].tiles.map((t) => t.id))
    .toContain(wild);
  await expect(place).toHaveCount(0);
});

// several tiles carried to a meld show where each would go, as one does:
// the tiles either side of a run, one past each of its ends
test("a pick carried to a meld shows every tile where it would go", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "toMyTurn", false);
  // the turn on the page, for D to draw
  await expect(page.locator(".draw kbd")).toHaveCount(1);
  await page.keyboard.press("d");
  // drawn, past the others' time to claim, before the hand's rearranged
  await expect.poll(async () => (await state(page)).drawn).toBeTruthy();
  const [low, high] = await table(page, "seriAndEnds");
  const under = (id) =>
    page.locator(`.rack .slot.cursor [data-tile-id="${id}"]`);
  for (const [id, key] of [
    [low, "5"],
    [high, "9"],
  ]) {
    for (let i = 0; i < 4 && !(await under(id).count()); i++) {
      await page.keyboard.press(key);
    }
    await expect(under(id)).toHaveCount(1);
    await page.keyboard.press("x");
  }
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(2);
  await page.keyboard.press("ArrowUp");
  const meld = page.locator('[data-meld="0"]');
  await expect(meld.locator(".ghost.before")).toHaveCount(1);
  await expect(meld.locator(".ghost.after")).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await state(page)).melds[0].tiles.map((x) => x.id))
    .toEqual(expect.arrayContaining([low, high]));
  await expect(meld.locator(".ghost")).toHaveCount(0);
});

// tiles carried by keys land side by side from the cursor on: the cursor
// stops where the last of them still fits its row, so the first arrow
// back moves them
test("a group carried by keys stops where it still fits the row", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  const [home, end] = mac
    ? ["Meta+ArrowLeft", "Meta+ArrowRight"]
    : ["Home", "End"];
  const at = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".rack:not(.mini) .slot")].findIndex((el) =>
        el.classList.contains("cursor"),
      ),
    );
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press(home);
  for (const key of ["x", "ArrowRight", "x", "ArrowRight", "x"]) {
    await page.keyboard.press(key);
  }
  await expect(page.locator(".rack .tile.selected")).toHaveCount(3);
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(3);
  // lifted with the cursor on the last of them: it goes to the first
  expect(await at()).toBe(0);
  await page.keyboard.press(end);
  expect(await at()).toBe(ROW - 3);
  await page.keyboard.press("ArrowRight");
  // on to the next row, not the slots they can't reach
  expect(await at()).toBe(ROW);
  await page.keyboard.press("ArrowLeft");
  expect(await at()).toBe(ROW - 3);
  await page.keyboard.press("ArrowLeft");
  expect(await at()).toBe(ROW - 4);
});

// by keys, as by a drag: two tiles of a line with a gap between them keep
// the gap where they're put down
test("tiles carried by keys keep the gap between them", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  // two tiles in the top row, a gap between them; the rest below
  await page.evaluate((ROW) => {
    const s = window.okey.get();
    const [a, b, ...rest] = s.players[0].hand.filter(Boolean);
    const hand = Array(2 * ROW).fill(null);
    hand[0] = a;
    hand[2] = b;
    rest.forEach((t, i) => (hand[ROW + i] = t));
    window.okey.set({
      ...s,
      players: s.players.map((p, i) => (i ? p : { ...p, hand })),
    });
  }, ROW);
  const [a, , b] = await handIds(page);
  await expect(slot(page, 2).locator(".tile")).toHaveCount(1);
  const mac = await page.evaluate(() => /Mac/.test(navigator.platform));
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press(mac ? "Meta+ArrowLeft" : "Home");
  for (const key of ["x", "ArrowRight", "x", "Space"]) {
    await page.keyboard.press(key);
  }
  await expect(page.locator(".tile.lifted")).toHaveCount(2);
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect
    .poll(async () => (await handIds(page)).slice(3, 6))
    .toEqual([a, null, b]);
});

test("picked tiles dropped on a meld go on it, and one comes back this turn", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const [low, high] = await table(page, "seriAndEnds");
  const meld = async () => (await state(page)).melds[0].tiles.map((t) => t.id);
  for (const i of [1, 2]) await slot(page, i).locator(".tile").click();
  await drag(
    page,
    slot(page, 2).locator(".tile"),
    page.locator('[data-meld="0"]'),
  );
  await expect.poll(meld).toHaveLength(5);
  expect([(await meld())[0], (await meld())[4]]).toEqual([low, high]);
  await expect(page.locator(".rack .tile.selected")).toHaveCount(0);
  // dragged back to the rack, into the slot it's dropped on, once it has
  // landed (a tile in flight can't be picked up)
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => !a.effect.target?.matches(".tile")),
  );
  await drag(
    page,
    page.locator(`.meld [data-tile-id="${high}"]`),
    slot(page, 2),
  );
  await expect.poll(async () => (await handIds(page))[2]).toBe(high);
  expect(await meld()).not.toContain(high);
  expect(await meld()).toContain(low);
});

// the opening back whole, off by a drag or by keys, the hand not open any
// more; laid again, it's open
test("a meld laid this turn comes back to the rack, and opens again", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const held = async () => (await handIds(page)).filter(Boolean).length;
  const before = await held();
  const landed = () =>
    page.waitForFunction(() =>
      document.getAnimations().every((a) => !a.effect.target?.matches(".tile")),
    );
  const opened = async () => !!(await state(page)).opened[1];
  await table(page, "openKut");
  await expect.poll(opened).toBe(true);
  await landed();
  const free = (await handIds(page)).lastIndexOf(null);
  await drag(page, page.locator(".meld .tile").nth(1), slot(page, free));
  await expect.poll(async () => (await state(page)).melds.length).toBe(0);
  expect(await held()).toBe(before);
  expect(await opened()).toBe(false);
  await landed();
  // by keys: from the rack up to the meld, lifted, down again
  await table(page, "openKut");
  await expect(page.locator(".meld .tile")).toHaveCount(3);
  await landed();
  await page.keyboard.press("ArrowRight");
  for (let i = 0; i < 4; i++) {
    if (await page.locator(".meld.cursor").count()) break;
    await page.keyboard.press("ArrowUp");
  }
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  await expect.poll(held).toBe(before);
  expect(await opened()).toBe(false);
});

test("a discard taken goes back on its pile with a drag @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn", false);
  const pile = page.locator('[data-pile="4"] .slot');
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  const gap = (await handIds(page)).indexOf(null);
  await drag(page, pile.locator(".tile"), slot(page, gap));
  await expect.poll(async () => (await handIds(page))[gap]).toBe(top);
  await drag(page, slot(page, gap).locator(".tile"), pile);
  await expect
    .poll(async () => (await state(page)).players[3].discardPile.at(-1).id)
    .toBe(top);
  expect((await state(page)).drawn).toBe(false);
  expect(await handIds(page)).not.toContain(top);
});

// what's ticked in the settings goes into the game it starts, without saving
// anything; in pairs it takes four
test("101 starts with what's ticked, and in pairs with four at the table", async ({
  page,
}) => {
  await sitDown(page);
  await openRules(page);
  await page.locator(".ruleset").selectOption("101");
  await page.getByLabel(/^(Four in two pairs|Eşli:)/).check();
  await page.getByLabel(/^(Opening with points takes more|Katlamalı:)/).check();
  await expect(ruleset(page)).toHaveText("101 *");
  await page.getByRole("button", { name: CLOSE }).click();
  // the button says so to everyone in the room
  await expect(page.locator(".start-game")).toHaveText(/101 \*/);
  const start101 = page.getByRole("button", { name: START });
  await start101.click();
  await expect(
    page.getByText(
      /^(Partners take four players|Eşli oyun dört kişiyle oynanır)$/,
    ),
  ).toBeVisible();
  await table(page, "seatBots", 4);
  await start101.click();
  await expect
    .poll(async () => (await state(page)).rules)
    .toMatchObject({
      id: "101",
      partners: true,
      raiseOpening: true,
    });
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  // your partner, across: a 🤝 on their avatar, so "just opened" under a
  // short name (Can) stays clear of the next pile
  const partner = await page.evaluate(async () => {
    const g = await import("/src/Components/Okey/game.js");
    const s = window.okey.get();
    const p = g.partner(s.players, 1).id;
    window.okey.set({
      ...s,
      opened: { ...s.opened, [p]: true },
      turnMoves: [{ by: p, move: "opened", tiles: [] }],
    });
    return p;
  });
  await expect(page.locator(".partnerMark")).toHaveCount(1);
  await expect(
    page.locator(`[data-seat="${partner}"] .avatar .partnerMark`),
  ).toHaveCount(1);
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
});

// four sets of tiles in the settings: the lobby's pile is all of them, and
// four of a tile isn't taken for a duplicate
test("four sets of tiles picked in the settings make a pile of 212", async ({
  page,
}) => {
  await sitDown(page);
  await openRules(page);
  await page.getByLabel(/^(Sets of 53 tiles|53'lük taş takımı)/).fill("4");
  await expect.poll(async () => (await state(page)).drawPile.length).toBe(212);
  // the error would toast as the pile changed: given time to show
  await page.waitForTimeout(1500);
  expect(
    await page
      .getByText(/Duplicate tile detected|Aynı taş birden fazla yerde/)
      .count(),
  ).toBe(0);
});

// a game played as a preset sets the next one up as that preset, unchanged
test("after a game of Americano, the next is set up as Americano", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "seatBots", 2);
  await pickRules(page, "americano");
  await page.getByRole("button", { name: START }).click();
  await expect.poll(async () => (await state(page)).gameState).toBe("play");
  await confirm(page, NEW_GAME);
  await openRules(page);
  await expect(ruleset(page)).toHaveText("Americano");
});

// mid-game, the ⋯ menu's settings change the rules played from then on, for
// the whole table, and say so; the table's own (seats, tiles, the rack) stay
// as dealt
test("the rules can be changed mid-game, for the whole table", async ({
  page,
}) => {
  const room = await sitDown(page);
  const other = await secondPlayer(page, room);
  await table(page, "start", 2);
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: RULES }).click();
  await expect(
    page.getByLabel(/^(Tiles dealt to each|Her oyuncuya dağıtılan)/),
  ).toHaveCount(0);
  const penalty = page.getByLabel(
    /^(Written for throwing a tile that fit|Yerdeki bir pere işleyen taşı atıp)/,
  );
  // the rules read a number as it's written: an emptied one isn't
  await penalty.fill("");
  await page.locator(".settings .start").click();
  await expect(
    page.getByText(/^(Fill in every number|Bütün sayıları doldur)$/),
  ).toBeVisible();
  await penalty.fill("50");
  await page.locator(".settings .start").click();
  await expect
    .poll(async () => (await state(other)).rules.catchPenalty, NET)
    .toBe(50);
  await expect(
    other.getByText(/^(Ayşe changed the rules|Ayşe kuralları değiştirdi)$/),
  ).toBeVisible();
});

// the settings: a game set up any way, started from them and kept on this
// device under a name, for the next night
test("a game set up in the settings starts that way, and is kept", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "seatBots", 2);
  await openRules(page);
  await page.locator(".ruleset").selectOption("americano");
  await page
    .getByLabel(/^(Tiles dealt to each|Her oyuncuya dağıtılan)/)
    .fill("12");
  // an emptied number isn't played as its default
  const finishing = page.getByLabel(
    /^(Written for whoever finishes|Bitirene yazılan)/,
  );
  await finishing.fill("");
  await page.locator(".settings .start").click();
  await expect(
    page.getByText(/^(Fill in every number|Bütün sayıları doldur)$/),
  ).toBeVisible();
  await expect.poll(async () => (await state(page)).gameState).toBe("start");
  await finishing.fill("-20");
  await page
    .getByRole("button", { name: /^(Remove the round|Bu eli sil)$/ })
    .first()
    .click();
  await page.getByLabel(/^(Name|Ad)$/).fill("Short Americano");
  await page.getByRole("button", { name: /^(Save|Kaydet)$/ }).click();
  await page.locator(".settings .start").click();
  await expect
    .poll(async () => (await state(page)).rules?.name)
    .toBe("Short Americano");
  const { rules } = await state(page);
  expect(rules).toMatchObject({ name: "Short Americano", handSize: 12 });
  // Americano's rounds, but the first
  expect(rules.rounds).toHaveLength(12);
  expect(rules.rounds[0]).toEqual({ name: "3'lü seri", melds: [["seri", 3]] });
  expect(
    await page.evaluate(() => JSON.parse(localStorage["okey-rulesets"])),
  ).toEqual([rules]);
  // the next game is set up the same, and nothing reads as changed
  await confirm(page, NEW_GAME);
  await openRules(page);
  await expect(ruleset(page)).toHaveText("Short Americano");
});

// right click flips your tile while the round is played; once it's over,
// every hand shows face up (the rules turn them) and stays that way
test("a tile flips during play, and shows once the round is over", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  const hidden = async () => (await state(page)).players[0].hand[0].hidden;
  const { id } = (await state(page)).players[0].hand[0];
  let tile = slot(page, 0).locator(".tile");
  const flip = () => tile.click({ button: "right" });
  await flip();
  await expect.poll(hidden).toBe(true);
  await expect(tile).toHaveClass(/\bback\b/);
  await table(page, "playToEnd");
  // once it's over, every hand is shown on the rack: mine too
  tile = page.locator(`.rack [data-hand="1"] [data-tile-id="${id}"]`);
  await expect(tile).not.toHaveClass(/\bback\b/);
  await flip();
  await page.waitForTimeout(300);
  expect(await hidden()).toBe(false);
  await expect(tile).not.toHaveClass(/\bback\b/);
});

// an easter egg: two quick taps on the felt knock on the table, and each
// player hears it from where it was, as they sit
test("a knock on the table is heard from where it was @sizes", async ({
  page,
  browser,
}, info) => {
  const room = await sitDown(page);
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Bora", sit: false });
  await arrived(guest);
  await guest
    .locator(".seat", { hasText: /(Player|Oyuncu) 2(?!\d)/ })
    .getByRole("button", { name: SIT })
    .click();
  await expect
    .poll(async () => (await state(page)).players[1].user?.name)
    .toBe("Bora");
  // bare felt: the bottom left of the table's middle
  const board = await page.locator(".board").boundingBox();
  const middle = await page.locator(".middle").boundingBox();
  const at = { x: middle.x + 10, y: middle.y + middle.height - 10 };
  if (info.project.name === "desktop") await page.mouse.dblclick(at.x, at.y);
  else {
    await page.touchscreen.tap(at.x, at.y);
    await page.touchscreen.tap(at.x, at.y);
  }
  const x = ((at.x - board.x) / board.width) * 2 - 1;
  const y = 1 - ((at.y - board.y) / board.height) * 2;
  const heard = (p) => p.evaluate(() => window.knocks ?? []);
  // Ayşe hears it on her left; Bora sits on her right, so that side of the
  // table is in front of him: the farther up her screen, the more to his right
  await expect.poll(() => heard(page)).toHaveLength(1);
  expect((await heard(page))[0]).toBeCloseTo(x);
  await expect.poll(() => heard(guest)).toHaveLength(1);
  expect((await heard(guest))[0]).toBeCloseTo(y);
  // and sees it: a ring on the felt where she tapped, gone in a moment
  const ring = await page.locator(".knock-mark").boundingBox();
  expect(ring.x + ring.width / 2).toBeCloseTo(at.x, 0);
  expect(ring.y + ring.height / 2).toBeCloseTo(at.y, 0);
  await expect(page.locator(".knock-mark")).toHaveCount(0);
  const seen = (p) => p.evaluate(() => window.knockSpots ?? []);
  expect((await seen(page))[0].y).toBeCloseTo(y);
  expect((await seen(guest))[0].x).toBeCloseTo(y);
  // a knock beside the ⋯ button picks no word off the table
  const dots = await page.locator(".dots").boundingBox();
  await page.mouse.dblclick(dots.x - 30, dots.y + dots.height / 2);
  expect(await page.evaluate(() => getSelection().toString())).toBe("");
});

// said at the table (Talk.jsx): a bubble at its sayer's seat on every page,
// what's for one player alone on theirs, and sent to no one else's
test("your name says something to everyone, another's to them alone @sizes", async ({
  page,
  browser,
}, info) => {
  const { viewport, hasTouch, locale } = info.project.use;
  const guest = async (name) => {
    const context = await browser.newContext({ viewport, hasTouch, locale });
    const p = await context.newPage();
    await sitDown(p, { room, name, sit: false });
    await arrived(p);
    return p;
  };
  const room = await sitDown(page);
  const [efe, lale] = await Promise.all([guest("Efe"), guest("Lale")]);
  await efe
    .locator(".seat", { hasText: /(Player|Oyuncu) 3(?!\d)/ })
    .getByRole("button", { name: SIT })
    .click();
  await expect
    .poll(async () => (await state(page)).players[2].user?.name)
    .toBe("Efe");
  await lale
    .locator(".seat", { hasText: /(Player|Oyuncu) 4(?!\d)/ })
    .getByRole("button", { name: SIT })
    .click();
  await expect
    .poll(async () => (await state(page)).players[3].user?.name)
    .toBe("Lale");
  // a round with the two in the seats they took, not bots
  const theirs = (await state(page)).players.slice(2, 4);
  await table(page, "start", 4);
  await page.evaluate((theirs) => {
    const s = window.okey.get();
    const players = s.players.map((p) => {
      const { user, userKey } = theirs.find((o) => o.id === p.id) ?? p;
      return { ...p, user, userKey };
    });
    window.okey.set({ ...s, players });
  }, theirs);
  await expect.poll(async () => (await state(efe)).gameState).toBe("play");

  const name = page.locator(".foot > .playerName .talks");
  const said = (p) => p.locator(".said");
  await name.click();
  await page.getByRole("button", { name: "👍" }).click();
  await expect(page.locator(".talk")).toHaveCount(0);
  for (const p of [page, efe, lale]) await expect(said(p)).toHaveText("👍");
  // by its seat on Efe's screen: across, under Ayşe's name
  const [bubble, seat] = await Promise.all(
    [".said", '.seat [data-says="1"]'].map((q) => efe.locator(q).boundingBox()),
  );
  expect(bubble.y).toBeGreaterThan(seat.y + seat.height);
  expect(
    Math.abs(bubble.x + bubble.width / 2 - seat.x - seat.width / 2),
  ).toBeLessThan(2);

  // Efe's name: to him alone
  await page
    .getByRole("button", { name: /^(Message Efe|Efe için mesaj yaz)$/ })
    .click();
  const whom = page.locator(".talk .to");
  const pick = (name) =>
    page
      .locator(".talk .whom")
      .getByRole("button", { name, exact: true })
      .click();
  await expect(whom).toHaveText("→ Efe");
  // or picked on the plate
  await whom.click();
  await pick("Lale");
  await expect(whom).toHaveText("→ Lale");
  await whom.click();
  await pick("Efe");
  await expect(whom).toHaveText("→ Efe");
  await page.locator(".talk input").fill("Çifte gidiyorum");
  await page.getByRole("button", { name: /^(Send|Gönder)$/ }).click();
  for (const p of [page, efe]) {
    await expect(said(p)).toHaveText("→ Efe Çifte gidiyorum");
  }
  // gone once it's been read, from the room too
  await expect(said(efe)).toHaveCount(0, NET);

  // Enter in the line throws no tile
  await name.click();
  await page.locator(".talk input").fill("Bravo");
  const hand = await handIds(page);
  await page.keyboard.press("Enter");
  await expect(said(lale)).toHaveText("Bravo");
  expect(await handIds(page)).toEqual(hand);
  // nothing said to Efe among all Lale's page has heard
  const his = await lale.evaluate(
    () => JSON.parse(sessionStorage.getItem("talk")).list,
  );
  expect(his.map((m) => m.text)).toEqual(["👍", "Bravo"]);
});

// an easter egg: a right click turns the fake okey upside down, and back
test("the fake okey turns on a right click, for good", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  const id = (await handIds(page)).find((x) => x?.includes("👌"));
  const fake = page.locator(`.rack [data-tile-id="${id}"]`);
  await fake.click({ button: "right" });
  await expect(fake).toHaveClass(/\bspun\b/);
  // turned, not flipped
  await expect(fake).not.toHaveClass(/\bback\b/);
  // it stays turned in the next game
  await confirm(page, NEW_GAME);
  await table(page, "start", 4);
  await expect(fake).toHaveClass(/\bspun\b/);
  await fake.click({ button: "right" });
  await expect(fake).not.toHaveClass(/\bspun\b/);
});

// by keys, F on it does what the right click does
test("F turns the fake okey under the cursor", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  const id = (await handIds(page)).find((x) => x?.includes("👌"));
  const fake = page.locator(`.rack [data-tile-id="${id}"]`);
  const under = page.locator(`.rack .slot.cursor [data-tile-id="${id}"]`);
  for (let i = 0; i < 40 && !(await under.count()); i++) {
    await page.keyboard.press("ArrowRight");
  }
  await expect(under).toHaveCount(1);
  await page.keyboard.press("f");
  await expect(fake).toHaveClass(/\bspun\b/);
  await expect(fake).not.toHaveClass(/\bback\b/);
  await page.keyboard.press("f");
  await expect(fake).not.toHaveClass(/\bspun\b/);
});

// phones: a tile held still flips when the finger lets go (or the phone
// cancels the touch); a finger that moves drags it instead, and nothing
// stays in the air
test("holding a tile still flips it, moving drags it @phone", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const id = (await handIds(page))[0];
  const touch = (type, dx = 0) =>
    page.evaluate(
      ([id, type, dx]) => {
        const el = document.querySelector(`.rack [data-tile-id="${id}"]`);
        const r = el.getBoundingClientRect();
        const t = new Touch({
          identifier: 1,
          target: el,
          clientX: r.left + r.width / 2 + dx,
          clientY: r.top + r.height / 2,
        });
        const on = type === "touchstart" || type === "touchmove" ? [t] : [];
        el.dispatchEvent(
          new TouchEvent(type, {
            touches: on,
            targetTouches: on,
            changedTouches: [t],
            bubbles: true,
            cancelable: true,
          }),
        );
      },
      [id, type, dx],
    );
  const hidden = async () => (await state(page)).players[0].hand[0].hidden;
  const armed = page.locator(`.rack [data-tile-id="${id}"].armed`);
  // held still (a finger shakes a little): it wiggles, then flips on letting go
  await touch("touchstart");
  await touch("touchmove", 3);
  await expect(armed).toHaveCount(1);
  expect(await hidden()).toBe(false);
  await touch("touchend", 3);
  await expect.poll(hidden).toBe(true);
  // and back, through a touch the phone cancels
  await touch("touchstart");
  await expect(armed).toHaveCount(1);
  await touch("touchcancel");
  await expect.poll(hidden).toBe(false);
  // held, then moved: a drag, no flip, whether the touch ends or is cancelled
  for (const end of ["touchend", "touchcancel"]) {
    await touch("touchstart");
    await expect(armed).toHaveCount(1);
    await touch("touchmove", 20);
    await touch(end, 20);
    expect(await hidden()).toBe(false);
    await expect(page.locator(".dragPreview")).toHaveCount(0);
  }
  await expect(page.locator(".rack .tile.armed")).toHaveCount(0);
});

test("the last tile is thrown to the middle to finish", async ({ page }) => {
  const room = await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  await table(page, "openKut");
  // everything else laid down: one tile left
  const last = await page.evaluate(() => {
    const s = window.okey.get();
    const hand = s.players[0].hand;
    const tile = hand.findLast(Boolean);
    window.okey.set({
      ...s,
      players: s.players.map((p) =>
        p.id === 1
          ? { ...p, hand: hand.map((t) => (t === tile ? t : null)) }
          : p,
      ),
    });
    return { id: tile.id, at: hand.indexOf(tile) };
  });
  const tile = slot(page, last.at).locator(".tile");
  await drag(page, tile, page.locator('[data-pile="1"] .slot'));
  await expect(
    page.getByText(/Throw your last tile|son taşını ortaya at/),
  ).toBeVisible();
  expect((await state(page)).gameState).toBe("play");

  await drag(page, tile, page.locator(".draw .stack"));
  await expect.poll(async () => (await state(page)).gameState).toBe("roundEnd");
  await expect(
    page.locator(`.draw .thrown[data-tile-id="${last.id}"]`),
  ).toBeVisible();
  // the table stays as it ended: my turn's moves listed, the draw from the
  // pile with the tile drawn, then opening and finishing, each marked on
  // the tiles it put there (the tile drawn was the one thrown to finish);
  // the hands left on the rack (mine is empty)
  await expect(page.locator(".moves li .move-made")).toHaveText([
    /^(Ayşe drew from the pile|Ayşe ortadan çekti)$/,
    /^(Ayşe opened|Ayşe açtı)$/,
    /^(Ayşe finished|Ayşe bitirdi)$/,
  ]);
  await expect(page.locator(".melds .tile.marked")).toHaveCount(3);
  await expect(page.locator(".draw .thrown")).toHaveAttribute("data-mark", "3");
  await expect(page.locator(".rack .hands [data-hand]")).toHaveCount(3);
  // applauded once; not by a page that comes to the round over
  expect(await page.evaluate(() => window.okeyApplause)).toEqual(["round"]);
  const other = await secondPlayer(page, room);
  await expect
    .poll(async () => (await state(other)).gameState, NET)
    .toBe("roundEnd");
  expect(await other.evaluate(() => window.okeyApplause)).toBeUndefined();
});

// a discard taken to finish: the round's end says whose
test("the round's end says whose discard was taken", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn", false);
  const last = await page.evaluate(async () => {
    const okey = await import("/src/Components/Okey/okey.js");
    let s = window.okey.get();
    // Deniz's, the seat before mine
    const thrown = s.players.find((p) => p.id === 4).discardPile.at(-1);
    s = okey.drawTile(s, 1, thrown, s.players[0].hand.indexOf(null));
    s = okey.openHand(s, 1, [["red7-0", "blue7-0", "black7-0"]]);
    // the last tile left another than the one taken (a taken discard
    // dragged goes back on its pile)
    const hand = s.players[0].hand;
    const tile = hand.findLast((t) => t && t.id !== thrown.id);
    window.okey.set({
      ...s,
      players: s.players.map((p) =>
        p.id === 1
          ? { ...p, hand: hand.map((t) => (t === tile ? t : null)) }
          : p,
      ),
    });
    return hand.indexOf(tile);
  });
  await drag(
    page,
    slot(page, last).locator(".tile"),
    page.locator(".draw .stack"),
  );
  await expect.poll(async () => (await state(page)).gameState).toBe("roundEnd");
  await expect(page.locator(".moves li .move-made").first()).toHaveText(
    /^(Ayşe took Deniz's discard|Ayşe yandan aldı: Deniz)$/,
  );
});

test("the last round finished ends the game: the long applause only", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  await table(page, "openKut");
  // a game of this one round, everything else laid down: one tile left
  const last = await page.evaluate(() => {
    const s = window.okey.get();
    const hand = s.players[0].hand;
    const tile = hand.findLast(Boolean);
    window.okey.set({
      ...s,
      rules: { ...s.rules, rounds: s.rules.rounds.slice(0, 1) },
      players: s.players.map((p) =>
        p.id === 1
          ? { ...p, hand: hand.map((t) => (t === tile ? t : null)) }
          : p,
      ),
    });
    return hand.indexOf(tile);
  });
  await drag(
    page,
    slot(page, last).locator(".tile"),
    page.locator(".draw .stack"),
  );
  await expect.poll(async () => (await state(page)).gameState).toBe("finish");
  expect(await page.evaluate(() => window.okeyApplause)).toEqual(["game"]);
  // the score sheet stays a tap away, clear of New Game; a title under each
  // name
  await expect(page.locator(".scores")).not.toHaveAttribute("open");
  await expect(page.locator(".scores thead .title")).toHaveCount(4);
});

// a full run of a colour lights up tile by tile with one chime on every page
// at the table, once: not again as the table changes, nor as a page comes
// back to it
test("a run of 1 to 13 lights up and chimes once, on every page", async ({
  page,
}) => {
  const room = await sitDown(page);
  const guest = await secondPlayer(page, room);
  await table(page, "start", 4);
  await expect
    .poll(async () => (await state(guest))?.gameState, NET)
    .toBe("play");
  for (const p of [page, guest]) {
    await p.evaluate(() => {
      window.lit = new Set();
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        if (this.closest?.("[data-meld]") && frames[1]?.filter) {
          window.lit.add(`${this.dataset.tileId} ${options.delay}`);
        }
        return animate.call(this, frames, options);
      };
    });
  }
  await table(page, "longRun", 13);
  const lit = (p) => p.evaluate(() => [window.chimes ?? 0, window.lit.size]);
  for (const p of [page, guest])
    await expect.poll(() => lit(p), NET).toEqual([1, 13]);
  // the table moves on
  await table(page, "toMyTurn");
  await page.waitForTimeout(2500);
  for (const p of [page, guest]) expect(await lit(p)).toEqual([1, 13]);
  await guest.reload();
  await expect(guest.locator(".meld .tile")).toHaveCount(13, NET);
  await guest.waitForTimeout(2500);
  expect(await guest.evaluate(() => window.chimes ?? 0)).toBe(0);
});

// a title for each at the game's end, where they stood out most (three
// tiles caught, nobody else catching any), and a tap on one opens them all:
// a tab with its row in it, everyone's numbers
test("a title tapped opens them all, everyone's numbers beside it", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  await table(page, "openKut");
  // two knocks and a drink poured, which count for a title too
  await page.keyboard.press("k");
  await page.keyboard.press("k");
  await page.locator(".glass:not(.idle)").click();
  const last = await page.evaluate(() => {
    const s = window.okey.get();
    const thrown = s.players.slice(1).flatMap((p) => p.discardPile);
    const hand = s.players[0].hand;
    const tile = hand.findLast(Boolean);
    window.okey.set({
      ...s,
      rules: { ...s.rules, rounds: s.rules.rounds.slice(0, 1) },
      players: s.players.map((p) =>
        p.id === 1
          ? {
              ...p,
              caught: thrown.slice(0, 3).map((t) => t.id),
              hand: hand.map((t) => (t === tile ? t : null)),
            }
          : p,
      ),
    });
    return hand.indexOf(tile);
  });
  await drag(
    page,
    slot(page, last).locator(".tile"),
    page.locator(".draw .stack"),
  );
  await expect.poll(async () => (await state(page)).gameState).toBe("finish");
  await page.locator(".scores > summary").click();
  const title = page.locator(".scores thead .title");
  await expect(title).toHaveCount(4);
  const hers = title.filter({ hasText: /^(Hawk-eye|Şahin Göz)$/ });
  await hers.click();
  const awards = page.locator(".dialog.awards");
  const row = awards.locator("tr.tapped");
  await expect(row).toContainText(/Hawk-eye|Şahin Göz/);
  await expect(row.locator("td")).toHaveText(["3", "0", "0", "0"]);
  await expect(row.locator("td.best")).toHaveText(["3"]);
  // the rest with it, those nobody has any of left out
  const done = (name) =>
    awards.getByRole("row", { name }).locator("td").first();
  await expect(done(/Knock Knock|Tıktıkçı/)).toHaveText("2");
  await expect(done(/The Tea Maker|Ocakçı/)).toHaveText("1");
  // it fits, nothing to scroll
  const dialog = await awards.evaluate((e) => [
    e.scrollHeight - e.clientHeight,
    e.scrollWidth - e.clientWidth,
  ]);
  expect(dialog).toEqual([0, 0]);
  // a tap anywhere else closes it
  await page.mouse.click(2, 2);
  await expect(awards).toHaveCount(0);
});

// the titles the same on every page: Bora's page was hidden (a phone
// locked) while Ayşe caught her three tiles, so his recording missed them;
// the pages' summaries put together give him her title too, and a page
// only watching sees it as well
test("a title won shows on every page, one that missed it too", async ({
  page,
}) => {
  const room = await sitDown(page);
  const bora = await secondPlayer(page, room);
  const guest = await secondPlayer(page, room);
  await table(page, "start", 4);
  const user = await bora.evaluate(
    () => JSON.parse(localStorage.getItem("user")).state.currentUser,
  );
  // Bora in seat 2, held there by Ayşe's page as the others are
  await page.evaluate((user) => {
    const s = window.okey.get();
    window.okey.set({
      ...s,
      players: s.players.map((p) => (p.id === 2 ? { ...p, user } : p)),
    });
  }, user);
  await table(page, "toMyTurn");
  await table(page, "openKut");
  await expect
    .poll(() => bora.evaluate(() => window.okey.get().opened?.[1]), NET)
    .toBeTruthy();
  await bora.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const last = await page.evaluate(() => {
    const s = window.okey.get();
    const thrown = s.players.slice(1).flatMap((p) => p.discardPile);
    const hand = s.players[0].hand;
    const tile = hand.findLast(Boolean);
    window.okey.set({
      ...s,
      rules: { ...s.rules, rounds: s.rules.rounds.slice(0, 1) },
      players: s.players.map((p) =>
        p.id === 1
          ? {
              ...p,
              caught: thrown.slice(0, 3).map((t) => t.id),
              hand: hand.map((t) => (t === tile ? t : null)),
            }
          : p,
      ),
    });
    return hand.indexOf(tile);
  });
  await drag(
    page,
    slot(page, last).locator(".tile"),
    page.locator(".draw .stack"),
  );
  for (const p of [page, bora, guest]) {
    await expect
      .poll(async () => (await state(p))?.gameState, NET)
      .toBe("finish");
    await p.locator(".scores > summary").click();
    await expect(p.locator(".scores thead .title").first()).toHaveText(
      /^(Hawk-eye|Şahin Göz)$/,
      NET,
    );
  }
  // and Bora's device keeps the game as the room counted it
  const caught = () =>
    bora.evaluate(
      () =>
        new Promise((done) => {
          indexedDB.open("stats").onsuccess = (e) => {
            const all = e.target.result
              .transaction("summaries")
              .objectStore("summaries")
              .getAll();
            all.onsuccess = () =>
              done(all.result[0]?.players.find((p) => p.seat === 1)?.caught);
          };
        }),
    );
  await expect.poll(caught, NET).toBe(3);
});

// the table's ⋯ menu and the score sheet close as everything that opens
// does: on a tap anywhere else, and on Escape
test("⋯ and the score sheet close on a tap outside and on Escape @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  const menu = page.locator(".table-menu .menu");
  const sheet = page.locator(".scores");
  for (const shut of [
    () => page.mouse.click(5, 5),
    () => page.keyboard.press("Escape"),
  ]) {
    await page.getByRole("button", { name: MENU }).click();
    await expect(menu).toBeVisible();
    await shut();
    await expect(menu).toHaveCount(0);
    await page.locator(".scores > summary").click();
    await expect(sheet).toHaveJSProperty("open", true);
    // its toggle event, which arms the closing, comes a frame after it opens
    await page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
    );
    await shut();
    await expect(sheet).toHaveJSProperty("open", false);
  }
});

test("picked tiles move together", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  const before = await handIds(page);
  for (const i of [3, 6, 9]) await slot(page, i).locator(".tile").click();
  // held by the middle one, dropped on 20: they land on 19, 20 and 21
  await drag(page, slot(page, 6).locator(".tile"), slot(page, 20));
  await expect
    .poll(async () => (await handIds(page)).slice(19, 22))
    .toEqual([before[3], before[6], before[9]]);
  // put down, they're picked no longer
  const picked = page.locator(".rack .tile.selected");
  await expect(picked).toHaveCount(0);
  // a pick not moved: a tap on the rack off the tiles drops it
  await slot(page, 19).locator(".tile").click();
  await expect(picked).toHaveCount(1);
  await slot(page, 25).click();
  await expect(picked).toHaveCount(0);
});

test("picked tiles from both rows each stay in their row", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  // the top row's last tile to the bottom row's first
  await page.evaluate((ROW) => {
    const s = window.okey.get();
    const hand = [...s.players[0].hand];
    [hand[ROW], hand[ROW - 1]] = [hand[ROW - 1], null];
    window.okey.set({
      ...s,
      players: s.players.map((p, i) => (i ? p : { ...p, hand })),
    });
  }, ROW);
  const before = await handIds(page);
  for (const i of [2, ROW]) await slot(page, i).locator(".tile").click();
  // held by the top one, 4 slots right: the bottom one comes 4 along too
  const from = await slot(page, 2).locator(".tile").boundingBox();
  const to = await slot(page, 6).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await holdAt(page, to.x + to.width / 2, to.y + to.height / 2);
  await expect(slot(page, 6)).toHaveClass(/over/);
  await expect(slot(page, ROW + 4)).toHaveClass(/over/);
  await page.mouse.up();
  await expect
    .poll(async () => {
      const ids = await handIds(page);
      return [ids[6], ids[ROW + 4]];
    })
    .toEqual([before[2], before[ROW]]);
});

test("Enter presses for the next round", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "playToEnd");
  await expect(page.locator(".next-go kbd")).toHaveText("↵");
  const { round } = await state(page);
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await state(page)).round).toBe(round + 1);
});

// the pick goes with the round: its end shows the hands unpicked
test("a pick is dropped when the round ends", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  await slot(page, 2).locator(".tile").click();
  await expect(page.locator(".rack .tile.selected")).toHaveCount(1);
  await table(page, "playToEnd");
  await expect(page.locator(".rack .hands [data-hand]")).toHaveCount(4);
  await expect(page.locator(".tile.selected")).toHaveCount(0);
});

// picked tiles held partly over where they were: every slot they'd land in
// is marked, theirs too
test("picked tiles held near where they were mark every slot they'd land in", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  for (const i of [2, 3, 4]) await slot(page, i).locator(".tile").click();
  const from = await slot(page, 3).locator(".tile").boundingBox();
  const to = await slot(page, 5).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await holdAt(page, to.x + to.width / 2, to.y + to.height / 2);
  // they'd land on 4, 5 and 6
  await expect(slot(page, 4)).toHaveClass(/moving over/);
  await expect(page.locator(".rack .slot.over")).toHaveCount(3);
  await page.mouse.up();
});

test("a tile held over the rack shows the others sliding aside", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  const before = await handIds(page);
  // slot 0's tile over slot 3: 1 2 3 would close up to its left
  const from = await slot(page, 0).locator(".tile").boundingBox();
  const to = await slot(page, 3).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await holdAt(page, to.x + to.width / 2, to.y + to.height / 2);
  await expect(slot(page, 3)).toHaveCSS("--dx", "-1");
  await expect(slot(page, 1)).toHaveCSS("--dx", "-1");
  await expect(slot(page, 4)).not.toHaveCSS("--dx", /./);
  await expect(slot(page, 0)).toHaveClass(/moving/);
  await page.mouse.up();
  await expect
    .poll(async () => (await handIds(page)).slice(0, 5))
    .toEqual([before[1], before[2], before[3], before[0], before[4]]);
  await expect(page.locator(".rack .slot.aside")).toHaveCount(0);
});

// the tile slid aside into a gap doesn't take the gap from the one held:
// held over its neighbour, then over the gap, it drops into the gap
test("a tile held over a gap drops into it, past the tile slid there", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  // a gap at slot 3: its tile to the bottom row
  await page.evaluate((ROW) => {
    const s = window.okey.get();
    const hand = [...s.players[0].hand];
    hand[hand.indexOf(null, ROW)] = hand[3];
    hand[3] = null;
    window.okey.set({
      ...s,
      players: s.players.map((p, i) => (i ? p : { ...p, hand })),
    });
  }, ROW);
  const before = await handIds(page);
  const held = before.findIndex((t, i) => i >= ROW && t);
  const at = async (i) => {
    const b = await slot(page, i).boundingBox();
    await holdAt(page, b.x + b.width / 2, b.y + b.height / 2);
  };
  const from = await slot(page, held).locator(".tile").boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await at(2); // slot 2's tile slides right, into the gap
  await expect(slot(page, 2)).toHaveCSS("--dx", "1");
  await at(3);
  await expect(page.locator(".rack .slot.aside")).toHaveCount(0);
  await page.mouse.up();
  await expect
    .poll(async () => (await handIds(page)).slice(2, 4))
    .toEqual([before[2], before[held]]);
});

test("a box drawn on the rack picks the tiles in it", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  const hand = await handIds(page);
  // from an empty slot in the bottom row, up and across to slot 2's middle
  const empty = hand.findIndex((t, i) => i >= ROW && !t);
  const a = await slot(page, empty).boundingBox();
  const b = await slot(page, 2).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await expect(page.locator(".lasso")).toBeVisible();
  await page.mouse.up();
  await expect(page.locator(".lasso")).toHaveCount(0);
  const picked = await page
    .locator(".rack .tile.selected")
    .evaluateAll((els) => els.map((el) => el.dataset.tileId));
  const lo = Math.min(empty % ROW, 2);
  const hi = Math.max(empty % ROW, 2);
  const inBox = hand.filter((t, i) => t && i % ROW >= lo && i % ROW <= hi);
  expect(picked.sort()).toEqual(inBox.sort());
});

test("a box drawn from the felt picks the tiles it reaches, a tap there drops them", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  const hand = await handIds(page);
  const b = await slot(page, 2).boundingBox();
  // bare felt straight above slot 2, clear of the tiles that lift once
  // picked: nothing there to press
  const x = b.x + b.width / 2;
  const rack = await page.locator(".rack").boundingBox();
  const y = await page.evaluate(
    ([x, top]) => {
      for (let y = top; y > 0; y--) {
        const el = document.elementFromPoint(x, y);
        if (!el.closest(".rack, .tile, button, details, .discardPile"))
          return y;
      }
    },
    [x, rack.y - b.height / 2],
  );
  await page.mouse.move(x, y);
  await page.mouse.down();
  // down and left to slot 0's middle
  const a = await slot(page, 0).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2, { steps: 8 });
  await expect(page.locator(".lasso")).toBeVisible();
  await page.mouse.up();
  await expect(page.locator(".lasso")).toHaveCount(0);
  const picked = await page
    .locator(".rack .tile.selected")
    .evaluateAll((els) => els.map((el) => el.dataset.tileId));
  // the top row's slots 0 to 2 lie under the box
  expect(picked.sort()).toEqual([hand[0], hand[1], hand[2]].sort());
  // a tap on the felt drops the pick
  await page.mouse.click(x, y);
  await expect(page.locator(".rack .tile.selected")).toHaveCount(0);
});

test("a finger draws a box from the middle of the table @phone", async ({
  page,
  context,
}) => {
  // real touches, which the browser can take over to scroll or zoom
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await sitDown(page);
  await table(page, "start", 4);
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  // from the melds band above the rack down to slot 0's middle
  const rack = await page.locator(".rack").boundingBox();
  const a = await slot(page, 0).boundingBox();
  const [x, y] = [rack.x + rack.width / 2, rack.y - a.height];
  const [toX, toY] = [a.x + a.width / 2, a.y + a.height / 2];
  await touch("touchStart", x, y);
  for (let i = 1; i <= 8; i++) {
    await touch("touchMove", x + ((toX - x) * i) / 8, y + ((toY - y) * i) / 8);
  }
  await expect(page.locator(".lasso")).toBeVisible();
  await touch("touchEnd");
  await expect(page.locator(".rack .tile.selected")).not.toHaveCount(0);
  // a tap there drops the pick
  await page.touchscreen.tap(x, y);
  await expect(page.locator(".rack .tile.selected")).toHaveCount(0);
});

test("on the pair round a tap spreads a discard pile out", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 40); // ten tiles on each pile
  const piles = page.locator("[data-pile]");
  await expect(piles).toHaveCount(4);
  // round 1: a tap on a pile does nothing
  await piles.first().locator(".slot").click();
  await expect(page.locator(".peek")).toHaveCount(0);
  // 4 çift: each pile spreads out, all of it on the screen, and a tap on
  // another closes the one before
  await page.evaluate(() =>
    window.okey.set({ ...window.okey.get(), round: 12 }),
  );
  const { width, height } = page.viewportSize();
  for (const pile of await piles.all()) {
    await pile.locator(".slot").click();
    await expect(page.locator(".peek")).toHaveCount(1);
    await expect(pile.locator(".peek .tile")).toHaveCount(10);
    const box = await pile.locator(".peek").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
  // a tap anywhere else puts it back
  await page.mouse.click(4, height / 2);
  await expect(page.locator(".peek")).toHaveCount(0);
  // Ctrl held on its own spreads them all, none over another; on its way to
  // an arrow, none
  await page.keyboard.down("Control");
  await expect(page.locator(".peek")).toHaveCount(4);
  const over = await page.evaluate(() => {
    const all = [...document.querySelectorAll(".peek")].map((e) =>
      e.getBoundingClientRect(),
    );
    return all.some((a, i) =>
      all
        .slice(i + 1)
        .some(
          (b) =>
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
        ),
    );
  });
  expect(over).toBe(false);
  await page.keyboard.up("Control");
  await expect(page.locator(".peek")).toHaveCount(0);
  // any round, once someone's opened with pairs (101's peekWithPairs)
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({
      ...s,
      round: 1,
      rules: { ...s.rules, peekWithPairs: true },
      openedWithPairs: { 2: true },
    });
  });
  await piles.first().locator(".slot").click();
  await expect(page.locator(".peek")).toHaveCount(1);
});

// asked for in the settings: a notification when your turn comes while
// you're on another tab or in another app, gone as the turn passes
test("your turn is notified while you're away from the page", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.notes = [];
    window.Notification = class {
      static permission = "granted";
      static requestPermission = async () => "granted";
      constructor(says) {
        window.notes.push(says);
      }
      close() {
        window.notes.pop();
      }
    };
  });
  const notes = () => page.evaluate(() => window.notes);
  await sitDown(page);
  await table(page, "start", 4);
  const lap = async () => {
    await table(page, "play", 1);
    await table(page, "toMyTurn", false);
  };
  await page.evaluate(() => (document.hasFocus = () => false));
  await lap();
  expect(await notes()).toEqual([]);
  await settings(page);
  await page.getByRole("checkbox", { name: "Desktop notifications" }).check();
  await page.keyboard.press("Escape");
  await lap();
  expect(await notes()).toEqual(["Your turn"]);
  await table(page, "play", 1);
  expect(await notes()).toEqual([]);
  // back at the page
  await page.evaluate(() => (document.hasFocus = () => true));
  await lap();
  expect(await notes()).toEqual([]);
});

test("the sound level is set in the settings and kept", async ({ page }) => {
  await sitDown(page);
  await settings(page);
  // dragged there, it's heard once, not at each step on its way
  const heard = await page.evaluate(async () => {
    const slider = document.querySelector(".dialog .volume input");
    const { start } = AudioBufferSourceNode.prototype;
    const { set } = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    );
    let n = 0;
    AudioBufferSourceNode.prototype.start = function (...args) {
      n++;
      return start.apply(this, args);
    };
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    for (const level of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]) {
      set.call(slider, level);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      await wait(30);
    }
    await wait(600);
    return n;
  });
  expect(heard).toBe(1);
  // one level for every game on this device (useStore.js)
  const kept = () => JSON.parse(localStorage.getItem("volume")).state.volume;
  expect(await page.evaluate(kept)).toBe(0.3);
  await page.keyboard.press("Escape");
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  await page.reload();
  await settings(page);
  await expect(page.getByLabel(SOUND)).toHaveValue("0.3");
});

// a language picked mid-round draws the table afresh in it (root.jsx):
// the hand as it was, and its tiles still taken, moved and thrown
test("a language picked mid-round keeps the hand playable", async ({
  page,
}, info) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn", false);
  const before = await handIds(page);
  const tr = info.project.use.locale === "tr-TR";
  await settings(page);
  await page
    .getByRole("combobox", { name: LANGUAGE })
    .selectOption(tr ? "en" : "tr");
  await expect(
    page.getByRole("button", { name: tr ? "Table menu" : "Masa menüsü" }),
  ).toBeVisible();
  expect(await handIds(page)).toEqual(before);
  // the left discard taken, moved along the rack, then thrown
  const top = (await state(page)).players[3].discardPile.at(-1).id;
  const [a, b] = [
    before.indexOf(null),
    before.indexOf(null, before.indexOf(null) + 1),
  ];
  await drag(page, page.locator('[data-pile="4"] .slot .tile'), slot(page, a));
  await expect.poll(async () => (await handIds(page))[a]).toBe(top);
  await drag(page, slot(page, a).locator(".tile"), slot(page, b));
  await expect.poll(async () => (await handIds(page))[b]).toBe(top);
  await drag(
    page,
    slot(page, b).locator(".tile"),
    page.locator('[data-pile="1"] .slot'),
  );
  await expect
    .poll(async () => (await state(page)).players[0].discardPile.at(-1)?.id)
    .toBe(top);
  expect(errors).toEqual([]);
});

// a second player, in the same browser: tabs sync over BroadcastChannel,
// and this one keeps the game while the first reloads, once it has it.
// build: a newer one it runs
async function secondPlayer(page, room, build) {
  const other = await (await page.context().browser().newContext()).newPage();
  if (build) {
    await other.addInitScript((b) => sessionStorage.setItem("build", b), build);
  }
  await sitDown(other, { name: "Bora", room, sit: false });
  await expect
    .poll(() => other.evaluate(() => !!window.okey?.get()), NET)
    .toBe(true);
  return other;
}

// a browser that's never played: in a room at once under a name picked for
// it (useStore.js), ☰ and ✎ dotted till it's changed, then for good
test("a new browser plays at once under a picked name, dotted till it's changed", async ({
  browser,
}) => {
  const page = await (await browser.newContext({ locale: "en-GB" })).newPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/[0-9a-z]{4}$/);
  const menu = siteMenu(page);
  await expect(menu).toHaveClass(/nudge/);
  await menu.click();
  const me = page.locator(".site-menu .here .me");
  await expect(me).toContainText(/[A-Z][a-z]+ [A-Z][a-z]+/);
  const rename = page.getByRole("button", { name: RENAME });
  await expect(rename).toHaveClass(/nudge/);
  await rename.click();
  const field = page.getByRole("textbox", { name: NAME });
  await field.fill("Ece");
  await field.press("Enter");
  await expect(me).toContainText("Ece");
  await expect(page.locator(".nudge")).toHaveCount(0);
  await page.reload();
  await expect(menu).toBeVisible();
  await expect(page.locator(".nudge")).toHaveCount(0);
});

test("a reload keeps you yourself and in your seat", async ({ page }) => {
  const room = await sitDown(page);
  const other = await secondPlayer(page, room);
  await table(page, "start", 2);
  // the game reaches Bora's page, which keeps it while this one reloads
  await expect
    .poll(() => other.evaluate(() => window.okey.get().gameState))
    .toBe("play");
  await page.reload();
  // the game back from Bora's page, and Ayşe in her seat in it
  await expect
    .poll(async () => {
      const s = await state(page);
      return [s?.gameState, s?.players[0].user?.name];
    }, NET)
    .toEqual(["play", "Ayşe"]);
  await expect(page.locator(".rack:not(.mini) .tile")).toHaveCount(15);
});

// a new tab in this browser is the same player, under the name given once;
// a name changed in the menu, with ✎ beside it, shows on your seat for
// everyone, and in your other tabs
test("your name is remembered, and changed in the menu", async ({ page }) => {
  const room = await sitDown(page);
  const tab = await page.context().newPage();
  await tab.goto(`/${room}/okey`);
  await expect(tab.getByRole("button", { name: SIT })).toHaveCount(0);
  await expect(tab.locator(".foot > .playerName")).toHaveText("Ayşe");
  await siteMenu(tab).click();
  const mine = (p) => p.locator(".site-menu .here .me");
  await expect(mine(tab)).toContainText("Ayşe");
  await siteMenu(page).click();
  const field = page.getByRole("textbox", { name: NAME });
  await page.getByRole("button", { name: RENAME }).click();
  await field.fill("Ayşe K");
  await field.press("Enter");
  await expect(tab.locator(".foot > .playerName")).toHaveText("Ayşe K");
  await expect(mine(tab)).toContainText("Ayşe K");
  expect(
    await tab.evaluate(() => JSON.parse(localStorage.user).state.currentUser),
  ).toMatchObject({ name: "Ayşe K" });
  // emptied, it keeps the name it had; and Esc leaves it as it was, the
  // menu open
  await page.getByRole("button", { name: RENAME }).click();
  await field.fill("");
  await field.blur();
  await expect(mine(page)).toContainText("Ayşe K");
  await mine(page).click();
  await field.fill("Ayşe X");
  await field.press("Escape");
  await expect(mine(page)).toContainText("Ayşe K");
  await expect(page.locator(".site-menu")).toHaveCount(1);
});

// the menu's games, every way to play each, found by name: one picked
// takes the room there and closes the menu, as Esc does. On a short
// screen the coffee and the credits make way
test("the menu finds a game by name and goes to it", async ({ page }) => {
  const room = await sitDown(page);
  await siteMenu(page).click();
  const games = page.locator(".site-menu .games button");
  await expect(games).toHaveCount(41);
  await expect(page.locator(".site-menu .games .active")).toHaveAccessibleName(
    "Okey",
  );
  // every name within its button, on a narrow phone too
  for (const width of [360, 1348]) {
    await page.setViewportSize({ width, height: 870 });
    const out = await games.evaluateAll((els) =>
      els.flatMap((el) => {
        const [box, words] = [el, document.createRange()];
        words.selectNodeContents(el);
        const [a, b] = [box, words].map((x) => x.getBoundingClientRect());
        return b.left < a.left || b.right > a.right ? [el.textContent] : [];
      }),
    );
    expect(out).toEqual([]);
  }
  const footer = page.locator(".site-menu footer");
  await expect(footer).toBeVisible();
  await page.setViewportSize({ width: 1348, height: 250 });
  await expect(footer).toBeHidden();
  await page.setViewportSize({ width: 1348, height: 870 });
  await expect(footer).toBeVisible();
  // found by a kind of it too, its rules picked in the lobby
  await page.getByRole("searchbox").fill("101");
  await expect(games).toHaveCount(1);
  await expect(games).toHaveAccessibleName("Okey");
  await games.click();
  await expect(page.locator(".start-game")).toHaveText(/Americano/);
  await siteMenu(page).click();
  await page.getByRole("searchbox").fill("BACK");
  await expect(games).toHaveText(["Backgammon"]);
  await games.click();
  await expect(page.locator(".bg-board")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/${room}$`));
  await expect(page.locator(".site-menu")).toHaveCount(0);
  await siteMenu(page).click();
  await page.getByRole("searchbox").fill("no such game");
  await expect(games).toHaveCount(0);
  await expect(page.locator(".site-menu .none")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".site-menu")).toHaveCount(0);
});

// alone in a room taken to Okey, a reload comes back to the rules its lobby
// had
test("a reload alone in the lobby keeps its rules", async ({ page }) => {
  await sitDown(page);
  for (const name of [/^Go$/, /^Okey$/]) {
    await siteMenu(page).click();
    await page
      .locator(".site-menu .games")
      .getByRole("button", { name })
      .click();
  }
  await pickRules(page, "101");
  await expect(page.locator(".start-game")).toHaveText(/101/);
  await page.reload();
  await expect(page.locator(".start-game")).toHaveText(/101/);
});

// the room's game is its players' to change, not someone watching
test("someone watching can't take the room to another game", async ({
  page,
}) => {
  const room = await sitDown(page);
  const other = await secondPlayer(page, room);
  // Ayşe's seat there
  await expect
    .poll(
      () =>
        other.evaluate(() =>
          window.okey.get().players.some((p) => p.user?.name === "Ayşe"),
        ),
      NET,
    )
    .toBe(true);
  await siteMenu(other).click();
  await other
    .locator(".site-menu .games")
    .getByRole("button", { name: /^Go$/ })
    .click();
  await expect(
    other.getByText(
      /^(Only the players can change the game|Oyunu yalnızca oynayanlar değiştirebilir)$/,
    ),
  ).toBeVisible();
  await expect(other.locator(".board")).toBeVisible();
});

test("a page leaving the table keeps it till it's gone", async ({ page }) => {
  const room = await sitDown(page);
  // two others, so this page still sees someone once it drops itself
  await secondPlayer(page, room);
  await secondPlayer(page, room);
  await table(page, "start", 2);
  // y-webrtc drops this page's own presence as it unloads (a reload for a
  // new version): its seat was marked away and taken back, over and over
  await page.evaluate(() => window.dispatchEvent(new Event("beforeunload")));
  await page.waitForTimeout(500);
  await expect(page.locator(".board")).toBeVisible();
  const [mine] = (await state(page)).players;
  expect([mine.user?.name, mine.away]).toEqual(["Ayşe", undefined]);
});

test("the table comes up without a ResizeObserver loop", async ({
  playwright,
  baseURL,
}) => {
  // Playwright hides scrollbars; Windows' take room, as these do
  const browser = await playwright.chromium.launch({
    ignoreDefaultArgs: ["--hide-scrollbars"],
  });
  const page = await browser.newPage({ baseURL });
  await page.addInitScript(() => {
    window.errors = [];
    addEventListener("error", (e) => window.errors.push(e.message));
    document.addEventListener("DOMContentLoaded", () =>
      document.head.insertAdjacentHTML(
        "beforeend",
        "<style>::-webkit-scrollbar { width: 17px; height: 17px }</style>",
      ),
    );
  });
  await sitDown(page);
  await table(page, "start", 4);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.errors)).toEqual([]);
  await browser.close();
});

test("a newer version on the site is offered", async ({ page }) => {
  await page.route("**/version.json", (route) =>
    route.fulfill({ json: { build: Date.now() + 60_000 } }),
  );
  await sitDown(page);
  // a dot on the menu, and in it the reload
  const menu = page.getByRole("button", { name: MENU });
  await expect(menu).toHaveClass(/news/);
  await menu.click();
  await expect(page.getByRole("button", { name: UPDATE })).toBeVisible();
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: UPDATE }).click();
  await reloaded;
});

test("a newer version at the table is picked up between hands", async ({
  page,
}) => {
  const room = await sitDown(page);
  await table(page, "start", 2);
  // Bora comes in on a newer build
  await secondPlayer(page, room, Date.now() + 60_000);
  await expect(page.getByRole("button", { name: MENU })).toHaveClass(/news/);
  // not in the middle of a hand
  await page.evaluate(() => (window.stayed = true));
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.stayed)).toBe(true);
  const reloaded = page.waitForEvent("load");
  await table(page, "playToEnd");
  await reloaded;
  // back in the seat, and once is enough
  await expect
    .poll(async () => (await state(page))?.players[0].user?.name)
    .toBe("Ayşe");
  await page.evaluate(() => (window.stayed = true));
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.stayed)).toBe(true);
});

test("another player's move flies across the table", async ({ page }) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 1); // my discard
  const flights = () => page.evaluate(() => window.okeyFlights ?? 0);
  const before = await flights();
  await table(page, "play", 1); // Bora draws and discards
  await expect.poll(flights).toBeGreaterThan(before);
});

// a tile is whatever another page wrote: it's read by its id alone, its
// rank made from that, and one whose id is no tile's is left out
test("a tile a changed page writes shows the rank its id has, and one that's no tile isn't shown", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Efe", sit: false });
  await arrived(guest);
  await table(page, "start", 4);
  await table(page, "play", 1); // my discard
  const MARKUP = '<img src="x" onerror="window.drawn = 1">';
  const real = await page.evaluate((rank) => {
    const s = window.okey.get();
    const [mine] = s.players[0].discardPile;
    const players = s.players.map((p, i) =>
      i === 0
        ? { ...p, discardPile: [{ ...mine, rank }] }
        : i === 1
          ? // a rank that's no text at all, and ids that are no tile's
            {
              ...p,
              discardPile: [
                { ...p.hand.find(Boolean), rank: { words: "merhaba" } },
                { id: 5, rank },
                { id: "merhaba", rank: 7 },
                null,
              ],
            }
          : p,
    );
    window.okey.set({ ...s, players });
    return mine.rank;
  }, MARKUP);
  for (const p of [page, guest]) {
    await expect
      .poll(async () => (await state(p)).players[1].discardPile.length, NET)
      .toBe(1);
    const s = await state(p);
    expect(s.players[0].discardPile[0].rank).toBe(real);
    expect(typeof s.players[1].discardPile[0].rank).not.toBe("object");
    await expect(p.locator(".rack").first()).toBeVisible();
    await expect(p.getByText(/merhaba|onerror/)).toHaveCount(0);
  }
  // and the third seat takes mine, the tile flying there face up
  const flights = (p) => p.evaluate(() => window.okeyFlights ?? 0);
  const before = [await flights(page), await flights(guest)];
  await page.evaluate(() => {
    const s = window.okey.get();
    const [tile] = s.players[0].discardPile;
    const players = s.players.map((p, i) =>
      i === 0
        ? { ...p, discardPile: [] }
        : i === 2
          ? { ...p, hand: [...p.hand, tile] }
          : p,
    );
    window.okey.set({ ...s, players });
  });
  for (const [i, p] of [page, guest].entries()) {
    await expect.poll(() => flights(p), NET).toBeGreaterThan(before[i]);
    await expect(p.locator(".flights > *")).toHaveCount(0);
    expect(await p.evaluate(() => window.drawn)).toBeUndefined();
    await expect(p.locator('img[src="x"]')).toHaveCount(0);
  }
});

test("tiles taken out of turn fly into their slots on my rack", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora
  await table(page, "claim", 1); // Bora's discard
  const extra = (await state(page)).drawPile.at(-2).id; // under Can's draw
  // Can draws and discards: Bora's discard and the extra tile come to me,
  // each slot hidden while its tile flies there
  const hidden = await page.evaluate(async (id) => {
    (await import("/e2e/table.js")).play(1);
    const tile = () => document.querySelector(`.rack [data-tile-id="${id}"]`);
    while (!tile()) await new Promise(requestAnimationFrame);
    return tile().style.visibility;
  }, extra);
  expect(hidden).toBe("hidden");
});

// Americano: a claim waits as a ghost the rack makes room for, as for any
// tile, its penalty tile a blank ghost beside it; won, both land where
// their ghosts were
test("a claim's ghost is made room for, and its tiles land where shown", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard on offer
  const offered = (await state(page)).players[1].discardPile.at(-1).id;
  const free = (await handIds(page)).indexOf(null);
  await drag(page, page.locator('[data-pile="2"] .slot'), slot(page, free));
  await expect(slot(page, free)).toHaveClass(/ghost/);
  const blank = page.locator(".rack .ghost .tile.back");
  await expect(blank).toHaveCount(1);
  // a tile of mine dropped on the ghost: it moves aside, still in sight
  const mine = (await handIds(page)).findIndex(Boolean);
  const moved = (await handIds(page))[mine];
  await drag(page, slot(page, mine).locator(".tile"), slot(page, free));
  await expect.poll(async () => (await handIds(page))[free]).toBe(moved);
  const claimed = async () => (await state(page)).players[0].claim.slot;
  let at = await claimed();
  expect(at).not.toBe(free);
  await expect(
    slot(page, at).locator(`[data-tile-id="${offered}"]`),
  ).toHaveCount(1);
  await expect(slot(page, at)).toHaveClass(/ghost/);
  // a tap picks it, as any tile; dragged with the tile picked beside it,
  // it goes along
  await slot(page, at).locator(".tile").click();
  await expect(slot(page, at).locator(".tile")).toHaveClass(/selected/);
  await slot(page, free).locator(".tile").click();
  await drag(page, slot(page, free).locator(".tile"), slot(page, 20));
  await expect.poll(async () => (await handIds(page))[20]).toBe(moved);
  await expect.poll(claimed).not.toBe(at);
  at = await claimed();
  await expect(
    slot(page, at).locator(`[data-tile-id="${offered}"]`),
  ).toHaveCount(1);
  // where the penalty tile will land, beside it (the slots in rack order)
  const penalty = await page
    .locator(".rack:not(.mini) .slot")
    .evaluateAll((els) => els.findIndex((el) => el.querySelector(".back")));
  const was = await handIds(page);
  // the next player discards: the claim's won, onto my rack
  await table(page, "play", 1);
  await expect.poll(async () => (await handIds(page))[at]).toBe(offered);
  const now = await handIds(page);
  expect(was[penalty]).toBeNull();
  expect(now[penalty]).not.toBeNull();
  await expect(page.locator(".rack .ghost")).toHaveCount(0);
});

// Americano: a claim's penalty tile, a blank ghost, stays in sight while
// a tile is held, and moves as any tile; won, its tile lands where it is
test("a claim's blank stays while a tile is held, and moves as any", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard on offer
  const offered = (await state(page)).players[1].discardPile.at(-1).id;
  const free = (await handIds(page)).indexOf(null);
  await drag(page, page.locator('[data-pile="2"] .slot'), slot(page, free));
  const blank = page.locator('.rack:not(.mini) [data-tile-id="penalty"]');
  await expect(blank).toHaveCount(1);
  // a tile of mine held over the rack, not let go
  const ids = await handIds(page);
  const a = await slot(page, ids.findIndex(Boolean))
    .locator(".tile")
    .boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const b = await slot(page, ids.lastIndexOf(null)).boundingBox();
  await holdAt(page, b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.locator(".rack.holding")).toHaveCount(1);
  await expect(blank).toBeVisible();
  await page.mouse.up();
  // the blank dragged to a free slot away from its claim stays there
  const claim = async () => (await state(page)).players[0].claim;
  const { slot: at, penalty } = await claim();
  const to = (await handIds(page)).findIndex(
    (t, i) => !t && i !== penalty && Math.abs(i - at) > 1,
  );
  await drag(page, blank, slot(page, to));
  await expect.poll(async () => (await claim()).penalty).toBe(to);
  await expect(slot(page, to).locator('[data-tile-id="penalty"]')).toHaveCount(
    1,
  );
  // the next player discards: the claim's won, each tile where its ghost was
  await table(page, "play", 1);
  await expect.poll(async () => (await handIds(page))[at]).toBe(offered);
  expect((await handIds(page))[to]).not.toBeNull();
  await expect(blank).toHaveCount(0);
});

// carried by keys, a claimed tile someone before me takes is put down: the
// cursor's on my tiles again, and the next one lifts
test("a claimed tile taken while it's lifted by keys leaves the cursor working", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard on offer
  await page.keyboard.press("t");
  await expect(page.locator(".rack .ghost .tile")).toHaveCount(2);
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await table(page, "takeOffer");
  await expect(page.locator(".rack .ghost")).toHaveCount(0);
  await expect(page.locator(".rack.holding")).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".rack .slot.cursor .tile")).toHaveCount(1);
  await page.keyboard.press("Space");
  await expect(page.locator(".rack .tile.lifted")).toHaveCount(1);
});

test("a claimed tile won while it's lifted by keys is carried on", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2);
  const offered = (await state(page)).players[1].discardPile.at(-1).id;
  await page.keyboard.press("t");
  await expect(page.locator(".rack .ghost .tile")).toHaveCount(2);
  await page.keyboard.press("Space");
  await expect(page.locator(".tile.lifted")).toHaveCount(1);
  await table(page, "play", 1);
  await expect(page.locator(".rack .ghost")).toHaveCount(0);
  await expect(page.locator(".rack .tile.lifted")).toHaveAttribute(
    "data-tile-id",
    offered,
  );
});

// a claim into the rack's last free slot: its ghost, and no blank, as its
// penalty tile has nowhere to wait
test("a claim into the last free slot waits with no blank", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard on offer
  // every gap on my rack filled from the pile but the last
  await page.evaluate(() => {
    const s = window.okey.get();
    const drawPile = [...s.drawPile];
    const [me, ...rest] = s.players;
    const last = me.hand.lastIndexOf(null);
    const hand = me.hand.map(
      (t, i) =>
        t ||
        (i === last
          ? null
          : { ...drawPile.pop(), source: "hand-1", hidden: false }),
    );
    window.okey.set({ ...s, drawPile, players: [{ ...me, hand }, ...rest] });
  });
  const free = (await handIds(page)).indexOf(null);
  await drag(page, page.locator('[data-pile="2"] .slot'), slot(page, free));
  await expect(slot(page, free)).toHaveClass(/ghost/);
  await expect(page.locator('[data-tile-id="penalty"]')).toHaveCount(0);
  expect((await state(page)).players[0].claim.penalty).toBe(-1);
});

// Americano: a claim on the discard, dragged off the rack, is withdrawn
test("a claim's ghost dragged off the rack withdraws it @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard on offer
  const free = (await handIds(page)).indexOf(null);
  const claim = () =>
    drag(page, page.locator('[data-pile="2"] .slot'), slot(page, free));
  await claim();
  await expect(slot(page, free)).toHaveClass(/ghost/);
  await drag(page, slot(page, free).locator(".tile"), await felt(page));
  await expect(slot(page, free)).not.toHaveClass(/ghost/);
  expect((await state(page)).players[0].claim).toBeNull();
  await expect(page.locator("[role=status]")).toHaveCount(0);
  // and its penalty tile's blank, dragged off, too
  await claim();
  const blank = page.locator('.rack:not(.mini) [data-tile-id="penalty"]');
  await expect(blank).toHaveCount(1);
  await drag(page, blank, await felt(page));
  await expect(page.locator(".rack:not(.mini) .ghost")).toHaveCount(0);
  expect((await state(page)).players[0].claim).toBeNull();
});

// a claim ends with the discard it was made on: its ghost, still in the
// hand when the turn passes, asks for nothing once it's let go
test("a claim's ghost let go after the turn has passed claims no new discard", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora: Bora's discard on offer
  const ids = await handIds(page);
  const free = ids.indexOf(null);
  await drag(page, page.locator('[data-pile="2"] .slot'), slot(page, free));
  await expect(slot(page, free)).toHaveClass(/ghost/);
  // the ghost picked up, and held while Can draws and discards
  const from = await slot(page, free).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y - 40, { steps: 4 });
  await table(page, "play", 1);
  await expect.poll(async () => (await state(page)).currentPlayer).toBe(4);
  // let go on the rack
  const to = await slot(page, ids.lastIndexOf(null)).boundingBox();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  await page.waitForTimeout(300);
  // the claim it won is spent; none on Can's discard, the one up now
  const s = await state(page);
  expect(s.players[0].claim?.id).not.toBe(`${s.round}.${s.discards}`);
  await expect(page.locator(".rack:not(.mini) .ghost")).toHaveCount(0);
});

// Americano's out-of-turn takes: yours this round, beside the round's name;
// the others' aren't shown
test("your takes out of turn are counted beside the round", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "play", 2); // me, then Bora
  await table(page, "claim", 1); // Bora's discard
  await table(page, "play", 1); // Can discards: it's mine
  await table(page, "claim", 2); // Can's discard
  await table(page, "play", 1); // Deniz discards: it's Bora's
  await expect(page.locator(".round .takes")).toHaveText(
    /^(taken|yandan) 1\/3$/,
  );
  await expect(page.locator(".round .takes")).toHaveCount(1);
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
});

test("a tile thrown can be taken back for a second, and as long as it's dragged", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const id = (await handIds(page))[5];
  const pile = page.locator('[data-pile="1"]');
  const ghost = pile.locator(`.ghost [data-tile-id="${id}"]`);
  const throwIt = () =>
    drag(page, slot(page, 5).locator(".tile"), pile.locator(".slot"));
  const mid = async (l) => {
    const b = await l.boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  await throwIt();
  await expect(ghost).toBeVisible();
  expect((await state(page)).currentPlayer).toBe(1);
  // picked up in time, it's held past the second, and lands back
  const [from, to] = [await mid(ghost), await mid(slot(page, 5))];
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 4 });
  await page.waitForTimeout(1300);
  expect((await state(page)).currentPlayer).toBe(1);
  await page.mouse.up();
  await expect(slot(page, 5).locator(`[data-tile-id="${id}"]`)).toBeVisible();
  await expect(pile.locator(".ghost")).toHaveCount(0);
  await page.waitForTimeout(1300);
  expect((await state(page)).currentPlayer).toBe(1);
  // left there, it's thrown
  await throwIt();
  await expect
    .poll(async () => (await state(page)).players[0].discardPile.at(-1)?.id)
    .toBe(id);
  expect((await state(page)).currentPlayer).toBe(2);
});

test("a discard during the others' wait is held, then thrown", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  // Deniz's discard is on offer from now, for 30 s: time for the drag on a
  // busy machine (the wait is cut short below)
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({
      ...s,
      offer: { ...s.offer, at: Date.now() },
      rules: { ...s.rules, claimWaitSeconds: 30 },
    });
  });
  const id = (await handIds(page))[5];
  const pile = page.locator('[data-pile="1"]');
  await drag(page, slot(page, 5).locator(".tile"), pile.locator(".slot"));
  // a ghost on my pile, gone from my rack, no "give the others" message
  await expect(pile.locator(`.ghost [data-tile-id="${id}"]`)).toBeVisible();
  await expect(slot(page, 5).locator(".tile")).toHaveCount(0);
  await expect(page.getByText(/Give the others|Diğerlerine/)).toHaveCount(0);
  // Bora takes Deniz's discard meanwhile, and the wait is nearly up: half a
  // second left, then mine is thrown
  await table(page, "claim", 2);
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({ ...s, offer: { ...s.offer, at: Date.now() - 29500 } });
  });
  await expect
    .poll(async () => (await state(page)).players[0].discardPile.at(-1)?.id)
    .toBe(id);
  const s = await state(page);
  expect(s.players[1].inbox).toHaveLength(2);
  expect(s.currentPlayer).toBe(2);
  await expect(pile.locator(".ghost")).toHaveCount(0);
});

test("between rounds a seat can be freed and taken", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  await table(page, "start", 3);
  await table(page, "playToEnd");

  // someone new opens the room and sits in the free seat
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Ece", sit: false });
  await arrived(guest);
  // once the game reaches the new tab, seat 4 is the only one free
  const free = guest.getByRole("button", { name: SIT });
  await expect(free).toHaveCount(1);
  await free.click();

  await confirm(page, FREE("Can"));
  await page.getByRole("button", { name: NEXT }).click();
  // freed from the menu, Can's seat is out of the deal; its score stays
  await expect
    .poll(async () => (await state(page)).players.map((p) => p.user?.name))
    .toEqual(["Ayşe", "Bora", "Ece"]);
  const { scores } = await state(page);
  const total = (id) => scores[id].reduce((a, b) => a + (b ?? 0), 0);
  expect(scores[3]).toHaveLength(1);
  // Ece starts level with the worst total still playing
  expect(total(4)).toBe(Math.max(total(1), total(2)));
});

// The room waits for everyone (⋯ → Settings): the next round deals once
// every player in it has pressed Next Round, a bot never waited for; a
// player who comes in later learns the room's switch, and keeps it.
test("the next round waits for every player, never a bot, once the room says so", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  await settings(page);
  await page.getByRole("combobox", { name: WAIT_ALL }).selectOption("all");
  await page.keyboard.press("Escape");
  await table(page, "start", 3);
  await table(page, "playToEnd");
  // Ece comes in and sits in the free seat; her device learns the switch
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Ece", sit: false });
  await arrived(guest);
  await guest.getByRole("button", { name: SIT }).click();
  await expect
    .poll(async () => (await state(page)).players.map((p) => p.user?.name))
    .toEqual(["Ayşe", "Bora", "Can", "Ece"]);
  const kept = () => JSON.parse(localStorage.getItem("wait-all")).state.wait;
  await expect.poll(() => guest.evaluate(kept)).toBe("all");
  // Bora and Can bots, never waited for
  await page.evaluate(() => {
    const s = window.okey.get();
    window.okey.set({
      ...s,
      players: s.players.map((p) =>
        p.id === 2 || p.id === 3 ? { ...p, user: { ...p.user, bot: true } } : p,
      ),
    });
  });
  const { round } = await state(page);
  // Ayşe's press: ready by her name on Ece's table, no deal yet
  await page.getByRole("button", { name: NEXT }).click();
  await expect(page.getByRole("button", { name: NEXT })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(guest.locator(".badge", { hasText: READY })).toHaveCount(1, NET);
  // under each one's press, how many have pressed; under Ayşe's, that it
  // waits for the others
  await expect(page.locator(".next-says")).toHaveText(
    /^(Waiting for the others|Diğerleri bekleniyor) 1\/2$/,
  );
  await expect(guest.locator(".next-says")).toHaveText("1/2");
  await page.waitForTimeout(500);
  expect((await state(page)).gameState).toBe("roundEnd");
  // Ece's: dealt, by one page, with her in it
  await guest.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await state(page)).round, NET).toBe(round + 1);
  expect((await state(page)).gameState).toBe("play");
  // Ayşe can't press the next time (a phone gone flat): Ece goes on
  // without her, from ⋯
  await table(page, "playToEnd");
  await guest.getByRole("button", { name: NEXT }).click();
  await expect(guest.getByRole("button", { name: NEXT })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await confirm(guest, GO_ON);
  await expect.poll(async () => (await state(page)).round, NET).toBe(round + 2);
  // ⋯ → New Game mid-game: at once, as ever
  await confirm(page, NEW_GAME);
  await expect.poll(async () => (await state(page)).gameState).toBe("start");
});

// A ready check after a break (⋯): no move is made, a player's or a bot's,
// till every player has pressed Ready; then play goes on, the bot's too.
test("a ready check holds every move, a bot's too, till each player is back", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  // Ece sits down, and two bots, played by Ayşe's page a second into
  // their turn
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Ece", sit: false });
  await arrived(guest);
  await guest.getByRole("button", { name: SIT }).first().click();
  await page.evaluate(() => sessionStorage.setItem("botPace", "1000"));
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: BOT }).first().click();
  }
  await page.getByRole("button", { name: START }).first().click();
  await expect
    .poll(async () => (await state(guest))?.gameState, NET)
    .toBe("play");
  expect((await state(page)).currentPlayer).toBe(1);
  // Ayşe's check, told to Ece
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: CHECK }).click();
  await expect(
    guest.getByText(/^Ayşe (started a ready check|hazır kontrolü başlattı)$/),
  ).toBeVisible(NET);
  // her discard waits, once the deal's tiles have landed
  await page.waitForFunction(() => !document.querySelector(".flights > *"));
  // her rack stays hers meanwhile: the plate clear of it, which says whom
  // it waits for, and a tile moved along it lands
  await plateClear(page);
  await expect(page.locator(".ready-waiting")).toHaveText("Ece");
  await expect(guest.locator(".ready-waiting")).toHaveText("Ayşe", NET);
  // and what it wants of her, with how many have pressed
  await expect(page.locator(".ready-says")).toHaveText(
    /^(Press when you're ready|Hazır olunca bas)$/,
  );
  await expect(page.locator(".ready-count")).toHaveText("0/2");
  const ids = await handIds(page);
  const [from, to] = [ids.findIndex(Boolean), ids.indexOf(null)];
  await drag(page, slot(page, from).locator(".tile"), slot(page, to));
  await expect.poll(async () => (await handIds(page))[to]).toBe(ids[from]);
  const { discards } = await state(page);
  await drag(
    page,
    page.locator(".rack:not(.mini) [data-tile-id]").first(),
    page.locator('[data-pile="1"] .slot'),
  );
  await expect(page.getByText(WAITING)).toBeVisible();
  expect((await state(page)).discards ?? 0).toBe(discards ?? 0);
  // the bot's turn comes (her move and Ece's, made for them) and it waits
  await table(page, "play", 2);
  await page.waitForTimeout(2500);
  expect((await state(page)).currentPlayer).toBe(3);
  // each Ready, Ayşe's by her name on Ece's table; then the bot plays on
  const back = (p) => p.getByRole("button", { name: BACK });
  await back(page).click();
  await expect(back(page)).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ready-says")).toHaveText(
    /^(Waiting for the others|Diğerleri bekleniyor)$/,
  );
  await expect(guest.locator(".ready-seat.is-ready")).toHaveText("✓Ayşe", NET);
  await expect(guest.locator(".ready-count")).toHaveText("1/2");
  await expect(guest.locator(".badge", { hasText: READY })).toHaveCount(1, NET);
  // Ece's by R, its keycap on Ready
  await expect(back(guest).locator("kbd")).toHaveText("R");
  await guest.keyboard.press("r");
  for (const p of [page, guest]) {
    await expect(p.getByText(ALL_BACK)).toBeVisible(NET);
    await expect(back(p)).toHaveCount(0);
  }
  // its draw, or its whole turn: a turn it opens in outlasts any wait here
  await expect
    .poll(
      async () => {
        const s = await state(page);
        return s.drawn || s.currentPlayer !== 3;
      },
      { timeout: 10000 },
    )
    .toBe(true);
});

test("mid-round, the round is dealt again once the seats are right", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const { round } = await state(page);
  await confirm(page, REDEAL);
  await expect.poll(async () => (await state(page)).gameState).toBe("roundEnd");
  // an empty table between rounds
  expect(await table(page, "check", [".scores"])).toEqual({
    overlaps: [],
    offscreen: [],
  });
  await confirm(page, FREE("Can"));
  await page.getByRole("button", { name: NEXT }).click();
  await expect
    .poll(async () => (await state(page)).players.map((p) => p.user?.name))
    .toEqual(["Ayşe", "Bora", "Deniz"]);
  expect((await state(page)).round).toBe(round);
});

test("mid-round a seat is freed, its hand waiting, then closed and the round plays on", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const { round, deal } = await state(page);
  const { hand } = (await state(page)).players[1];
  await confirm(page, FREE("Bora"));
  await expect.poll(async () => (await state(page)).players[1].user).toBeNull();
  expect((await state(page)).players[1].hand).toEqual(hand);
  await expect(
    page.locator('[data-seat="2"]').getByRole("button", { name: BOT }),
  ).toBeVisible();
  await confirm(page, /^(Close seat|Yeri kapat)(: .* 2)?$/);
  await expect
    .poll(async () => (await state(page)).players.map((p) => p.user?.name))
    .toEqual(["Ayşe", "Can", "Deniz"]);
  const s = await state(page);
  expect([s.gameState, s.round, s.currentPlayer]).toEqual(["play", round, 1]);
  expect(s.deal).not.toBe(deal);
  await expect(page.locator('[data-seat="2"]')).toHaveCount(0);
  // my discard goes to Can, next round the table now
  await table(page, "play", 1);
  expect((await state(page)).currentPlayer).toBe(3);
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
});

test("mid-round someone sits down from the menu, dealt from the middle pile", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  await table(page, "start", 3);
  const { drawPile, currentPlayer } = await state(page);
  // Deniz comes in mid-round: watching, the empty seat not at the table
  const deniz = await (await browser.newContext()).newPage();
  await player(deniz, "Deniz");
  await deniz.goto(`/${room}/okey`);
  await arrived(deniz);
  await expect(deniz.locator('[data-seat="4"]')).toHaveCount(0);
  expect((await state(page)).players).toHaveLength(3);
  // and sits down from the ⋯ menu: seat 4, dealt in, the turn as it was
  await confirm(deniz, SIT_IN);
  await expect
    .poll(async () => (await state(page)).players[3]?.user?.name, NET)
    .toBe("Deniz");
  const s = await state(page);
  expect(s.players[3].hand.filter(Boolean)).toHaveLength(14);
  expect(s.drawPile).toHaveLength(drawPile.length - 14);
  expect(s.currentPlayer).toBe(currentPlayer);
  await expect(deniz.locator(".rack:not(.mini) [data-tile-id]")).toHaveCount(
    14,
  );
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
});

test("mid-round, standing leaves my hand; leaving takes it out", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const hand = await handIds(page);
  // stood up from (one tap), my seat keeps its hand for whoever sits down: me again
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: STAND }).click();
  await expect.poll(async () => (await state(page)).players[0].user).toBeNull();
  await page.getByRole("button", { name: SIT }).click();
  await expect
    .poll(async () => (await state(page)).players[0].user?.name)
    .toBe("Ayşe");
  expect(await handIds(page)).toEqual(hand);
  // leaving: out of the round, the turn passing on
  await confirm(page, LEAVE);
  await expect
    .poll(async () => (await state(page)).players.map((p) => p.user?.name))
    .toEqual(["Bora", "Can", "Deniz"]);
  expect((await state(page)).currentPlayer).toBe(2);
});

test("someone joining sits down by themselves, in the first free seat", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  const other = await (await browser.newContext()).newPage();
  await sitDown(other, { room, name: "Bora", sit: false });
  // not one who only watches
  await other.waitForTimeout(1500);
  expect((await state(page)).players[1].user).toBeNull();
  const bora = await (await browser.newContext()).newPage();
  await player(bora, "Bora");
  await bora.goto(`/${room}/okey`);
  await expect
    .poll(async () => (await state(page)).players[1].user?.name, NET)
    .toBe("Bora");
});

const BOT = /^(Add a bot|Bot ekle)$/;

test("bots fill the table and play their turns @sizes", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("botPace", "0"));
  await sitDown(page);
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: BOT }).first().click();
  }
  await expect
    .poll(async () => (await state(page)).players.filter((p) => p.user?.bot))
    .toHaveLength(3);
  expect(await table(page, "check")).toEqual({ overlaps: [], offscreen: [] });
  // a lap at Classic's pace: the lobby's Americano waits out a claim
  // after every discard
  await pickRules(page, "classic");
  await page.getByRole("button", { name: START }).click();
  // my turn first: once I've thrown, the three bots play round to me
  await table(page, "play", 1);
  await expect
    .poll(async () => (await state(page)).currentPlayer, { timeout: 30000 })
    .toBe(1);
  // a turn ends with a discard: mine and each bot's (one may take another's)
  expect((await state(page)).discards).toBe(4);
});

// the browser asked to keep this site's storage (Firefox asks the player):
// not as a game is played and recorded, only once the player asks to keep
// something, here every game's recording (store.js)
test("keeping the site's storage is asked for only when the player keeps something", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.persistAsked = 0;
    if (navigator.storage)
      navigator.storage.persist = async () => !!++window.persistAsked;
  });
  await sitDown(page);
  await page.getByRole("button", { name: BOT }).first().click();
  await page.getByRole("button", { name: START }).click();
  // the game recorded on this device: its steps kept
  const steps = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          const req = indexedDB.open("stats");
          req.onupgradeneeded = () => req.transaction.abort();
          req.onerror = () => resolve(0);
          req.onsuccess = () => {
            const n = req.result
              .transaction("steps")
              .objectStore("steps")
              .count();
            n.onsuccess = () => resolve(n.result);
          };
        }),
    );
  await expect.poll(steps).toBeGreaterThan(0);
  const asked = () => page.evaluate(() => window.persistAsked);
  expect(await asked()).toBe(0);
  await siteMenu(page).click();
  await page
    .getByRole("button", { name: /^(Your stats|İstatistiklerin)$/ })
    .click();
  await page.getByRole("button", { name: KEPT }).click();
  await page
    .getByRole("checkbox", {
      name: /^(Keep every game's recording|Her oyunun kaydı dursun)/,
    })
    .check();
  await expect.poll(asked).toBe(1);
});

// a bot gives the table two seconds after a discard before it claims it or
// starts its own turn, and no more than that
test("a bot waits two seconds before it answers a discard", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await page.evaluate(() => {
    const s = window.okey.get();
    const players = s.players.map((p) =>
      p.id > 1 ? { ...p, user: { ...p.user, bot: true } } : p,
    );
    window.okey.set({ ...s, players });
  });
  // (once this page plays them: markGone)
  await expect
    .poll(async () => {
      const [me, ...bots] = (await state(page)).players;
      return bots.every((p) => p.userKey === me.userKey);
    })
    .toBe(true);
  await table(page, "play", 1); // my turn played: Bora's, a bot
  const drew = await page.evaluate(
    () =>
      new Promise((done) => {
        const from = performance.now();
        const timer = setInterval(() => {
          if (!window.okey.get().drawn) return;
          clearInterval(timer);
          done(performance.now() - from);
        }, 20);
      }),
  );
  expect(drew).toBeGreaterThan(1800);
  expect(drew).toBeLessThan(3000);
});

// along the top a seat's parts each have room of their own: the tea glass,
// the name, the badges (the longest, with someone watching), the piles
// beside it and their counts
test("a seat's glass, name and badges cover none of each other, nor a pile @sizes", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  await table(page, "play", 5);
  const sizes = [
    [1348, 870],
    [1024, 768],
    [820, 1180],
    [844, 390],
    [667, 320],
    [390, 660],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const who of [2, 3, 4]) {
      await page.evaluate((who) => {
        const s = window.okey.get();
        const opened = { ...s.opened, [who]: true };
        const turnMoves = [{ by: who, move: "opened", tiles: [] }];
        window.okey.set({ ...s, currentPlayer: who, opened, turnMoves });
      }, who);
      const seat = page.locator(`.seat[data-seat="${who}"]`);
      await expect(seat.locator(".badge.just")).toBeVisible();
      await expect(seat.locator(".glass:not(.idle)")).toBeVisible();
      // the glass slides over from the seat before (moves.js)
      await page.waitForFunction(
        (who) =>
          !document
            .querySelector(`.seat[data-seat="${who}"] .glass`)
            .getAnimations().length,
        who,
      );
      const hits = await page.evaluate((who) => {
        const seat = document.querySelector(`.seat[data-seat="${who}"]`);
        // someone watching this hand (useWatch's, over awareness)
        document.querySelector(".badge:is(.eyes, .stand)")?.remove();
        const eye = seat.querySelector(".badge.just").cloneNode();
        // (or playing it for its player, okey.handOver's mark)
        eye.className = who === 2 ? "badge away stand" : "badge eyes";
        eye.textContent = who === 2 ? "⇄ Abdurrahman" : "👁 Abdurrahman";
        seat.querySelector(".badges").append(eye);
        const box = (el) => el.getBoundingClientRect();
        const parts = {
          glass: [seat.querySelector(".glass")],
          name: [seat.querySelector(".name")],
          avatar: [seat.querySelector(".avatar")],
          badge: [...seat.querySelectorAll(".badge")],
          pile: [...document.querySelectorAll(".others .discardPile .slot")],
          count: [...document.querySelectorAll(".others .discardPile .count")],
          middle: [
            ...document.querySelectorAll(".draw :is(.tile, .count), .meld"),
          ],
        };
        const pairs = [
          ["glass", "name"],
          ["glass", "badge"],
          ["glass", "pile"],
          ["glass", "count"],
          ["badge", "pile"],
          ["badge", "count"],
          ["badge", "name"],
          ["badge", "middle"],
        ];
        const out = [];
        for (const [a, b] of pairs) {
          for (const x of parts[a].map(box)) {
            for (const y of parts[b].map(box)) {
              const w = Math.min(x.right, y.right) - Math.max(x.left, y.left);
              const h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
              if (w > 1 && h > 1) out.push(`${a} on ${b}: ${w | 0}x${h | 0}`);
            }
          }
        }
        if (!document.querySelector(".others .count")) out.push("no count");
        return out;
      }, who);
      // each line of badges under the name's middle
      const off = await seat.evaluate((el) => {
        const mid = (r) => (r.left + r.right) / 2;
        const name = mid(
          el.querySelector(".playerName").getBoundingClientRect(),
        );
        return [...el.querySelectorAll(".badge")].map((b) =>
          Math.abs(mid(b.getBoundingClientRect()) - name),
        );
      });
      expect(
        Math.max(...off),
        `seat ${who} at ${width}x${height}`,
      ).toBeLessThan(2);
      expect(hits, `seat ${who} at ${width}x${height}`).toEqual([]);
    }
  }
});

// ⋯ → Open a seat, mid-game: a fifth place, a bot's or anyone's to take
// from the menu and be dealt in; closed again
// once it's empty
test("a seat opened during a game takes a bot, and closes once it's free", async ({
  page,
}) => {
  await sitDown(page);
  await stages.play(page);
  const OPEN = /^(Open a seat|Yer aç)$/;
  const CLOSE = /^(Close seat|Yeri kapat): /;
  await confirm(page, OPEN);
  await expect.poll(async () => (await state(page)).rules.seats).toBe(5);
  await confirm(page, /^(Add a bot|Bot ekle): /);
  await expect(page.locator(".others .seat")).toHaveCount(4);
  // taken: nothing to close
  await page.getByRole("button", { name: MENU }).click();
  await expect(page.getByRole("button", { name: CLOSE })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await confirm(page, /^(Free seat|Yeri boşalt): 🤖/);
  await expect.poll(async () => (await state(page)).players[4].user).toBeNull();
  await confirm(page, CLOSE);
  await expect.poll(async () => (await state(page)).rules.seats).toBe(4);
  expect((await state(page)).players).toHaveLength(4);
  // a seat in the middle, once it's free: gone, and nobody else moves
  await confirm(page, /^(Free seat|Yeri boşalt): Can$/);
  await confirm(page, /^(Close seat|Yeri kapat): .* 3$/);
  await expect.poll(async () => (await state(page)).rules.closed).toEqual([3]);
  await expect(page.locator(".others .seat")).toHaveCount(2);
  await page.getByRole("button", { name: MENU }).click();
  await expect(
    page.getByRole("button", { name: /^(Add a bot|Bot ekle): / }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: CLOSE })).toHaveCount(0);
  expect((await state(page)).players.map((p) => p.id)).toEqual([1, 2, 4]);
  await page.keyboard.press("Escape");
  // opened again, it's the same seat back
  await confirm(page, OPEN);
  await page.getByRole("button", { name: MENU }).click();
  await expect(
    page.getByRole("button", { name: /^(Add a bot|Bot ekle): .* 3$/ }),
  ).toHaveCount(1);
});

test("a bot plays for someone gone, and makes way when they're back", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  await page.addInitScript(() => sessionStorage.setItem("botPace", "0"));
  const room = await sitDown(page);
  // someone watching, so this page still sees someone once Bora's gone
  const watcher = await (await browser.newContext()).newPage();
  await sitDown(watcher, { room, name: "Can", sit: false });
  const other = await (await browser.newContext()).newPage();
  await sitDown(other, { room, name: "Bora", sit: false });
  await arrived(other);
  await other
    .locator(".seat", { hasText: /(Player|Oyuncu) 2(?!\d)/ })
    .getByRole("button", { name: SIT })
    .click();
  await expect
    .poll(async () => (await state(page)).players[1].user?.name)
    .toBe("Bora");
  // a lap at Classic's pace: the lobby's Americano waits out a claim
  // after every discard
  await pickRules(page, "classic");
  await page.getByRole("button", { name: START }).click();
  await expect.poll(async () => (await state(page)).gameState).toBe("play");
  const bora = (await state(page)).players[1].user.id;
  // Bora closes the page: their seat waits, and a bot takes it over
  const back = other.context();
  await other.close({ runBeforeUnload: true });
  await expect.poll(async () => (await state(page)).players[1].away).toBe(bora);
  // marked away, under their name: not an empty seat
  await expect(
    page.locator(".playerName", { hasText: "Bora" }).locator(".badge.away"),
  ).toHaveText(/^(away|yok)$/);
  await page
    .locator(".playerName", { hasText: "Bora" })
    .getByRole("button", { name: BOT })
    .click();
  await table(page, "play", 1);
  await expect
    .poll(async () => (await state(page)).currentPlayer, { timeout: 20000 })
    .toBe(1);
  expect((await state(page)).discards).toBe(2);
  // Bora's back (the same login): the bot makes way, the hand theirs again
  const hand = (await state(page)).players[1].hand;
  const again = await back.newPage();
  await again.goto(`/${room}/okey`);
  await expect
    .poll(async () => (await state(page)).players[1].user?.name, NET)
    .toBe("Bora");
  expect((await state(page)).players[1].hand).toEqual(hand);
});

// someone with no seat, while a player's here: their ⋯ changes their own
// device and nothing of the game's
test("watching, ⋯ changes only this device", async ({ page, browser }) => {
  const room = await sitDown(page);
  await table(page, "start", 4);
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Ece", sit: false });
  await arrived(guest);
  await guest.getByRole("button", { name: MENU }).click();
  const items = guest.locator(".table-menu .menu button");
  await expect(items.filter({ hasText: /^(Settings|Ayarlar)$/ })).toHaveCount(
    1,
  );
  for (const gone of [RESET, NEW_GAME, SAVED, /^(Free seat|Yeri boşalt)/]) {
    await expect(items.filter({ hasText: gone })).toHaveCount(0);
  }
  // its Settings: the device's, not everyone's
  await items.filter({ hasText: /^(Settings|Ayarlar)$/ }).click();
  await expect(guest.getByRole("combobox", { name: WAIT_ALL })).toHaveCount(0);
  await expect(guest.locator(".dialog .volume")).toHaveCount(1);
  // the player's own is whole
  await page.getByRole("button", { name: MENU }).click();
  await expect(
    page.locator(".table-menu .menu button").filter({ hasText: RESET }),
  ).toHaveCount(1);
  // nor by a key: ⇧R starts no ready check
  await guest.keyboard.press("Escape");
  await guest.keyboard.press("Shift+R");
  await guest.waitForTimeout(500);
  await expect(page.locator(".ready-plate")).toHaveCount(0);
  await expect(guest.locator(".dots kbd")).toHaveCount(0);
  // the player gone, the table's hers to free
  await page.close({ runBeforeUnload: true });
  await guest.getByRole("button", { name: MENU }).click();
  await expect(items.filter({ hasText: RESET })).toHaveCount(1, NET);
});

// a player lets someone watching their hand play it while they're away
// (⋯): the seat stays under their name, marked with who plays, and is
// theirs again at a tap, or once the stand-in gives it back
test("a watcher plays a hand for its player, who takes it back", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  await table(page, "start", 4);
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Ece", sit: false });
  await arrived(guest);
  const item = (p, name) =>
    p.locator(".table-menu .menu button").filter({ hasText: name });
  const LET = /^(Let Ece play|Ece oynasın)$/;
  await guest.getByRole("button", { name: MENU }).click();
  await item(guest, /^(Ask to watch|İzleme isteği gönder): Ayşe$/).click();
  // only someone let watch is offered the seat
  await page.getByRole("button", { name: MENU }).click();
  await expect(item(page, LET)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^(Accept|Kabul et)$/ }).click(NET);
  await expect(guest.locator(".badge.eyes")).toHaveText("👁 Ece", NET);
  const mine = async (p) => (await state(p)).players[0];
  await confirm(page, LET);
  await expect.poll(async () => (await mine(guest)).user.name, NET).toBe("Ece");
  // her name on the seat, and who plays; her hand still hers to see
  for (const p of [page, guest]) {
    await expect(p.locator(".foot .playerName .name")).toHaveText("Ayşe");
    await expect(p.locator(".foot .badge.away")).toHaveText("⇄ Ece");
    await expect(
      p.locator(".rack:not(.mini) [data-tile-id]").first(),
    ).toBeVisible();
  }
  // the stand-in plays it; she can't
  await table(guest, "toMyTurn", false);
  await page.keyboard.press("d");
  await page.waitForTimeout(400);
  expect((await state(guest)).drawn).toBeFalsy();
  await guest.keyboard.press("d");
  await expect.poll(async () => (await state(page)).drawn, NET).toBeTruthy();
  // the tile drawn shows on her rack as on theirs
  const drawn = (await handIds(guest)).filter(Boolean);
  expect(drawn).toHaveLength(15);
  await expect(page.locator(".rack:not(.mini) [data-tile-id]")).toHaveCount(
    15,
    NET,
  );
  // back at a tap, mid-turn
  await page.getByRole("button", { name: MENU }).click();
  await item(page, /^(I'm back|Geldim)$/).click();
  await expect
    .poll(async () => {
      const p = await mine(guest);
      return [p.user.name, p.away ?? null];
    }, NET)
    .toEqual(["Ayşe", null]);
  await expect(page.locator(".foot .badge.away")).toHaveCount(0);
  // handed over again, and given back: she sits down by herself
  await confirm(page, LET);
  await expect
    .poll(async () => (await mine(guest)).user?.name, NET)
    .toBe("Ece");
  await guest.getByRole("button", { name: MENU }).click();
  await item(guest, /^(Give the seat back|Yeri geri ver)$/).click();
  await expect
    .poll(async () => (await mine(page)).user?.name, NET)
    .toBe("Ayşe");
});

// someone with no seat asks to watch a player's hand (⋯); let, they see
// the table from that seat, the rack face up, and can touch none of it;
// an eye by the player's name says so to everyone, and the player ends it
test("a hand is watched by its player's leave, and touched by no one else @look", async ({
  page,
  browser,
}, info) => {
  const room = await sitDown(page);
  await table(page, "start", 4);
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Ece", sit: false });
  await arrived(guest);
  const rack = guest.locator(".rack:not(.mini) [data-tile-id]");
  await expect(rack).toHaveCount(0);
  const item = (p, name) =>
    p.locator(".table-menu .menu button").filter({ hasText: name });
  await guest.getByRole("button", { name: MENU }).click();
  // her rack says where to ask, till she's asked
  const where = guest.locator(".rack > .ask");
  await expect(where).toBeVisible();
  await item(guest, /^(Ask to watch|İzleme isteği gönder): Ayşe$/).click();
  await expect(where).toHaveCount(0);
  // nothing shown till she's said yes
  await expect(
    page.getByText(/^Ece (wants to watch your hand|elini izlemek istiyor)$/),
  ).toBeVisible(NET);
  await expect(rack).toHaveCount(0);
  await page.getByRole("button", { name: /^(Accept|Kabul et)$/ }).click();
  // her rack, tile for tile, face up
  const ids = (await handIds(page)).filter(Boolean);
  await expect(rack).toHaveCount(ids.length, NET);
  expect(
    await rack.evaluateAll((els) => els.map((el) => el.dataset.tileId).sort()),
  ).toEqual([...ids].sort());
  await expect(guest.locator(".rack:not(.mini) .tile.back")).toHaveCount(0);
  for (const p of [page, guest]) {
    await expect(p.locator(".badge.eyes")).toHaveText("👁 Ece", NET);
  }
  // the tile she holds, over the same slot of her rack
  const hers = page.locator(".rack:not(.mini) .slot");
  const middle = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const from = middle(await hers.nth(1).boundingBox());
  const to = middle(await hers.nth(4).boundingBox());
  const holds = guest.locator(
    ".dragPreview [data-tile-id], .dragPreview .tile",
  );
  if (!info.project.use.hasTouch) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await expect(holds).toHaveCount(1, NET);
    const { x } = middle(
      await guest.locator(".rack:not(.mini) .slot").nth(4).boundingBox(),
    );
    await expect
      .poll(async () => Math.abs(middle(await holds.boundingBox()).x - x))
      .toBeLessThan(2);
    // back where it was
    await page.mouse.move(from.x, from.y, { steps: 6 });
    await page.mouse.up();
    await expect(holds).toHaveCount(0);
  }
  // the table as the watcher has it: fits, and fits
  await expect(guest.getByText(/^(Asked|İstek gönderildi): Ayşe$/)).toHaveCount(
    0,
    {
      timeout: 8000,
    },
  );
  expect(await table(guest, "check")).toEqual({ overlaps: [], offscreen: [] });
  await expect.soft(guest).toHaveScreenshot("watching.png");
  // a drag, a tap and a key on it change nothing
  const hand = await handIds(page);
  const before = await state(page);
  const free = hand.indexOf(null);
  await drag(
    guest,
    rack.first(),
    guest.locator(".rack:not(.mini) .slot").nth(free),
  );
  await rack.nth(1).click();
  await guest.keyboard.press("d");
  await guest.waitForTimeout(500);
  expect(await handIds(page)).toEqual(hand);
  await expect(guest.locator(".tile.selected")).toHaveCount(0);
  const after = await state(page);
  expect([after.drawn, after.drawPile.length, after.currentPlayer]).toEqual([
    before.drawn,
    before.drawPile.length,
    before.currentPlayer,
  ]);
  // her move shows on the watcher's rack
  await table(page, "toMyTurn");
  const now = (await handIds(page)).filter(Boolean);
  await expect(rack).toHaveCount(now.length, NET);
  // she ends it: the rack's hers alone again
  await page.getByRole("button", { name: MENU }).click();
  await item(page, /^(No more watching for|Artık izlemesin): Ece$/).click();
  await expect(rack).toHaveCount(0, NET);
  await expect(page.locator(".badge.eyes")).toHaveCount(0);
});

// a page that loses its room (lastRoom.js, Reconnect.jsx)
const PLATE = ".reconnecting";
test("back in a room no one answers in, the table as it was, gone on with by a tap", async ({
  page,
}) => {
  test.slow();
  const room = await sitDown(page);
  const other = await secondPlayer(page, room);
  await table(page, "start", 4);
  const hand = (await handIds(page)).filter(Boolean);
  // kept once a few seconds
  await expect
    .poll(() => page.evaluate(() => !!localStorage.getItem("last-room")), {
      timeout: 15_000,
    })
    .toBe(true);
  await other.context().close();
  await page.reload();
  await expect(page.locator(PLATE)).toBeVisible({ timeout: 20_000 });
  const tiles = page.locator(".rack:not(.mini) .slot .tile");
  await expect(tiles).toHaveCount(hand.length);
  // looked at only: no key and no tap plays on it
  await page.keyboard.press("d");
  await expect(tiles).toHaveCount(hand.length);
  await page
    .getByRole("button", { name: /^(Play on without them|Onlarsız devam et)$/ })
    .click({ timeout: 20_000 });
  await expect(page.locator(PLATE)).toHaveCount(0);
  expect((await handIds(page)).filter(Boolean).sort()).toEqual(hand.sort());
});

test("two who lost their room at once find it again in each other", async ({
  page,
}) => {
  test.slow();
  const room = await sitDown(page);
  const other = await secondPlayer(page, room);
  await table(page, "start", 4);
  const { deal } = await state(page);
  for (const p of [page, other]) {
    await expect
      .poll(() => p.evaluate(() => !!localStorage.getItem("last-room")), {
        timeout: 15_000,
      })
      .toBe(true);
  }
  await page.waitForTimeout(4000);
  const url = page.url();
  await Promise.all([page.goto("about:blank"), other.goto("about:blank")]);
  await Promise.all([page.goto(url), other.goto(url)]);
  for (const p of [page, other]) {
    await expect
      .poll(async () => (await state(p).catch(() => null))?.deal, {
        timeout: 30_000,
      })
      .toBe(deal);
    await expect(p.locator(PLATE)).toHaveCount(0, { timeout: 30_000 });
  }
});

test("no network says so over the table, till it's back", async ({
  page,
  context,
}) => {
  const room = await sitDown(page);
  await secondPlayer(page, room);
  await table(page, "start", 4);
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await expect(page.locator(PLATE)).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator(PLATE)).toHaveCount(0, NET);
});

// hints (Hint.jsx), a minute 20 ms long here: when they're due is
// hintTime.test.js's
test("a hint shows after a while for a move never made, goes for good once it's made or closed, and none show once they're off", async ({
  page,
}) => {
  await page.addInitScript(() => sessionStorage.setItem("hints", "20"));
  await sitDown(page);
  const hints = (state) =>
    page.evaluate(async (state) => {
      const { useHints } = await import("/src/hooks/useStore.js");
      if (state) useHints.setState(state);
      return useHints.getState();
    }, state);
  // all but these made here already
  const never = (...ids) =>
    hints({
      done: [
        ...["several", "turn", "unthrow", "pile", "knock"],
        ...["talk", "alone", "voice", "said"],
      ].filter((id) => !ids.includes(id)),
      played: {},
      rest: 0,
    });
  await never("several");
  await table(page, "start", 4);
  const hint = page.locator(".table-hint");
  await expect(hint).toContainText(/box round tiles|kutu çiz/);
  // two tiles picked together: its move
  const tile = (k) => page.locator(".rack:not(.mini) .tile").nth(k);
  await tile(0).click();
  await expect(hint).toBeVisible();
  await tile(1).click();
  await expect(hint).toHaveCount(0);
  expect((await hints()).done).toContain("several");
  // closed: gone for good
  await never("turn");
  await expect(hint).toContainText(/turn it over|çevirmek/);
  await hint.getByRole("button").click();
  await expect(hint).toHaveCount(0);
  expect((await hints()).done).toContain("turn");
  // a pile's only where the rules let one be looked through: Americano's
  // round of pairs
  await never("pile");
  await table(page, "play", 5);
  await page.waitForTimeout(1000);
  await expect(hint).toHaveCount(0);
  await page.evaluate(() => {
    const s = window.okey.get();
    const pairs = (r) => r.melds?.some(([type]) => type === "pair");
    window.okey.set({ ...s, round: s.rules.rounds.findIndex(pairs) + 1 });
  });
  await expect(hint).toContainText(/pile of discards|Atılan/);
  // off: none, and what's been made is kept
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: /^(Settings|Ayarlar)$/ }).click();
  await page.getByLabel(/^(Hints|İpuçları)$/).setChecked(false);
  await page.keyboard.press("Escape");
  await expect(hint).toHaveCount(0);
  expect((await hints()).done).toHaveLength(8);
});

// drawing (Drawing.jsx): ⋯ turns the table to paper, a line lands on the
// same thing on every screen, a right click rubs it out, the next deal too
test("a ring drawn round a meld rings it for everyone, and moves no tile", async ({
  page,
}) => {
  const room = await sitDown(page);
  const other = await secondPlayer(page, room);
  await table(page, "start", 4);
  await table(page, "crowd", 4);
  await expect(other.locator(".meld")).toHaveCount(4, NET);
  const menu = async (name) => {
    await page.getByRole("button", { name: MENU }).click();
    await page
      .locator(".table-menu .menu")
      .getByRole("button", { name })
      .click();
  };
  await menu(/^(Draw on the table|Masaya çiz)$/);
  await expect(page.locator(".draw-bar")).toBeVisible();
  const before = await handIds(page);
  const b = await page.locator('[data-meld="2"]').boundingBox();
  // over its tiles, corner to corner; and over your own: nothing
  await page.mouse.move(b.x + 4, b.y + 4);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width - 4, b.y + b.height - 4, { steps: 9 });
  await page.mouse.up();
  await slot(page, 0).hover({ force: true });
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
  for (const p of [page, other]) {
    await expect(p.locator(".drawing > g")).toHaveCount(1, NET);
    const [line, meld] = await p.evaluate(() =>
      [".drawing > g path:last-child", '[data-meld="2"]'].map((q) => {
        const r = document.querySelector(q).getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      }),
    );
    expect(Math.hypot(line[0] - meld[0], line[1] - meld[1])).toBeLessThan(6);
  }
  expect(await handIds(page)).toEqual(before);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, {
    button: "right",
  });
  await expect(other.locator(".drawing > g")).toHaveCount(0, NET);
  // a tap is a dot; the next deal wipes it
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await expect(other.locator(".drawing > g")).toHaveCount(1, NET);
  await page.keyboard.press("Escape");
  await expect(page.locator(".draw-bar")).toHaveCount(0);
  await table(page, "start", 4);
  await expect(page.locator(".drawing > g")).toHaveCount(0);
});

// several players asked, each by a tap on their seat; once they've said
// yes, a tap goes from one's hand to the other's
test("watching goes from one player to another by a tap on their seat @sizes", async ({
  page,
  browser,
}) => {
  const room = await sitDown(page);
  const bora = await (await browser.newContext()).newPage();
  await player(bora, "Bora");
  await bora.goto(`/${room}/okey`);
  await expect
    .poll(async () => (await state(page)).players[1].user?.name, NET)
    .toBe("Bora");
  const guest = await (await browser.newContext()).newPage();
  await sitDown(guest, { room, name: "Ece", sit: false });
  await arrived(guest);
  const mine = guest.locator(".foot > .playerName .name");
  const accept = { name: /^(Accept|Kabul et)$/ };
  // the empty seats' 🤖 is the players', not a watcher's
  const bot = { name: /^(Add a bot|Bot ekle)$/ };
  await expect(page.getByRole("button", bot)).toHaveCount(2);
  await expect(guest.getByRole("button", bot)).toHaveCount(0);
  // Bora, by his seat
  await guest
    .getByRole("button", {
      name: /^(Ask to watch|İzleme isteği gönder): Bora$/,
    })
    .click();
  await bora.getByRole("button", accept).click();
  await expect(mine).toHaveText("Bora", NET);
  // Ayşe, now a seat round the table
  await guest
    .getByRole("button", {
      name: /^(Ask to watch|İzleme isteği gönder): Ayşe$/,
    })
    .click();
  await expect(mine).toHaveText("Bora");
  await page.getByRole("button", accept).click();
  await expect(mine).toHaveText("Ayşe", NET);
  await expect(page.locator(".badge.eyes")).toHaveText("👁 Ece", NET);
  // and back, one tap, nobody asked again
  await guest.getByRole("button", { name: /^(Watch|İzle): Bora$/ }).click();
  await expect(mine).toHaveText("Bora", NET);
  await expect(bora.getByRole("button", accept)).toHaveCount(0);
  await expect(bora.locator(".foot .badge.eyes")).toHaveText("👁 Ece", NET);
});

test("a bot plays on when the page that added it closes", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const fast = () => sessionStorage.setItem("botPace", "0");
  await page.addInitScript(fast);
  const room = await sitDown(page);
  // Bora joins and sits; Can only watches
  const can = await (await browser.newContext()).newPage();
  await can.addInitScript(fast);
  await sitDown(can, { room, name: "Can", sit: false });
  const bora = await (await browser.newContext()).newPage();
  await bora.addInitScript(fast);
  await player(bora, "Bora");
  await bora.goto(`/${room}/okey`);
  await expect
    .poll(async () => (await state(page)).players[1].user?.name, NET)
    .toBe("Bora");
  await page
    .locator(".playerName", { hasText: /(Player|Oyuncu) 3(?!\d)/ })
    .getByRole("button", { name: BOT })
    .click();
  // a lap at Classic's pace: the lobby's Americano waits out a claim
  // after every discard
  await pickRules(page, "classic");
  await page.getByRole("button", { name: START }).click();
  // a lap: Ayşe, Bora, and the bot this page plays
  await table(page, "play", 1);
  await expect.poll(async () => (await state(bora)).currentPlayer).toBe(2);
  await table(bora, "play", 1);
  await expect.poll(async () => (await state(bora)).currentPlayer).toBe(1);
  // Ayşe's page closes: her seat waits, a bot takes it, and her bot is
  // played on by a page still here
  await page.close({ runBeforeUnload: true });
  await expect
    .poll(async () => (await state(bora)).players[0].away)
    .toBeTruthy();
  // her seat keeps her name, marked away
  await bora
    .locator(".playerName", { hasText: "Ayşe" })
    .getByRole("button", { name: BOT })
    .click();
  await expect.poll(async () => (await state(bora)).currentPlayer).toBe(2);
  await table(bora, "play", 1);
  await expect
    .poll(async () => (await state(bora)).currentPlayer, { timeout: 20000 })
    .toBe(2);
  // the first lap's three, Ayşe's bot, then Bora and both bots
  expect((await state(bora)).discards).toBe(7);
});

test("this device keeps the last two games", async ({ page }) => {
  await sitDown(page);
  const kept = () =>
    page.evaluate(() =>
      JSON.parse(localStorage.getItem("okey-save") ?? "[]").map((s) => s.game),
    );
  const games = [];
  for (let i = 0; i < 3; i++) {
    if (i) await confirm(page, NEW_GAME);
    await table(page, "start", 4);
    games.unshift((await state(page)).gameId);
    // autosave waits a second: probed often, as the default backoff
    // (100, 250, 500, then 1000 ms) found it up to a second late
    await expect.poll(kept, { intervals: [100] }).toEqual(games.slice(0, 2));
  }
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: SAVED }).click();
  await expect(page.locator(".saves > li")).toHaveCount(2);
});

test("a game against bots goes on after the site's closed, the bots in their seats", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("okey"), "okey", "Ayşe");
  await page.evaluate(() => sessionStorage.setItem("botPace", "60000"));
  await sitInSeat1(page);
  const seatBot = page.getByRole("button", { name: BOT });
  await seatBot.first().click();
  await expect
    .poll(async () => (await state(page)).players.filter((p) => p.user).length)
    .toBe(2);
  await page.getByRole("button", { name: START }).click();
  await expect.poll(async () => (await state(page)).gameState).toBe("play");
  const seats = async (p) =>
    (await state(p)).players.map((x) => [x.id, x.user?.name, x.hand.length]);
  const before = await seats(page);
  const hand = await handIds(page);

  const back = await reopen(page, "okey", "Ayşe");
  await expect.poll(() => seats(back)).toEqual(before);
  expect(await handIds(back)).toEqual(hand);
  // the turn goes round the bot, played by this page now
  await table(back, "play", 1);
  await expect
    .poll(async () => {
      const { currentPlayer, discards } = await state(back);
      return currentPlayer === 1 && discards >= 2;
    }, NET)
    .toBe(true);
});

test("a save code brings the game back, and can't be read", async ({
  page,
}) => {
  await sitDown(page);
  await table(page, "start", 4);
  await table(page, "toMyTurn");
  const before = await handIds(page);

  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: SAVED }).click();
  const link = page.locator(".dialog a[download]");
  await expect(link).toHaveAttribute("href", /,.{100}/);
  const code = decodeURIComponent(
    (await link.getAttribute("href")).split(",")[1],
  );
  expect(code).toMatch(/^[A-Za-z0-9+/=]+$/);
  await page.getByRole("button", { name: CLOSE }).click();

  await confirm(page, RESET);
  await expect.poll(async () => (await state(page)).gameState).toBe("start");
  await inSeat1(page); // sat down again by itself
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: SAVED }).click();
  await page.getByPlaceholder(PASTE).fill(code);
  await page.getByRole("button", { name: LOAD }).click();
  await page.locator(".dialog button.armed").click();
  await expect.poll(() => handIds(page)).toEqual(before);
});

// Two browsers whose connection fails the moment it's made (a network or
// an extension that blocks them) try again ever later, not a hundred times
// a second (patches/y-webrtc), and nothing throws
test("a connection that keeps failing is tried again ever later", async ({
  page,
  browser,
}, info) => {
  const fails = () => {
    window.made = 0;
    const Real = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Real {
      constructor(...args) {
        super(...args);
        window.made++;
      }
      setLocalDescription() {
        return Promise.reject(new Error("blocked"));
      }
    };
  };
  const { viewport, hasTouch, locale } = info.project.use;
  const context = await browser.newContext({ viewport, hasTouch, locale });
  const other = await context.newPage();
  const errors = [];
  for (const p of [page, other]) {
    await p.addInitScript(fails);
    p.on("pageerror", (e) => errors.push(e.message));
  }
  const room = await sitDown(page);
  await sitDown(other, { room, name: "Bora", sit: false });
  const made = (p) => p.evaluate(() => window.made);
  await expect.poll(() => made(page), NET).toBeGreaterThan(1);
  await page.waitForTimeout(5000);
  for (const p of [page, other]) expect(await made(p)).toBeLessThan(12);
  expect(errors).toEqual([]);
});

// Two pages that call each other in the same moment (both back in a room at
// once: a reload together, the signaling server found again) hear each
// other: one call gives way to the other, whole (patches/y-webrtc). Each
// keeping its own, both were connected and deaf to each other for good.
test("two pages that call each other in the same moment hear each other", async ({
  page,
  browser,
}, info) => {
  // what a page asks the signaling server to pass on, its call first, held
  // back till both are there
  const held = () => {
    const { send } = WebSocket.prototype;
    const waiting = [];
    WebSocket.prototype.send = function (data) {
      if (window.calls || !String(data).includes('"publish"'))
        return send.call(this, data);
      waiting.push(() => send.call(this, data));
    };
    window.asked = () => waiting.length;
    window.call = () => {
      window.calls = true;
      waiting.splice(0).forEach((go) => go());
    };
  };
  const { viewport, hasTouch, locale } = info.project.use;
  const context = await browser.newContext({ viewport, hasTouch, locale });
  const other = await context.newPage();
  for (const p of [page, other]) await p.addInitScript(held);
  const room = await sitDown(page);
  await sitDown(other, { room, name: "Bora", sit: false });
  for (const p of [page, other]) {
    await expect.poll(() => p.evaluate(() => window.asked()), NET).toBe(1);
  }
  await Promise.all([page, other].map((p) => p.evaluate(() => window.call())));
  await arrived(other);
  for (const p of [page, other]) {
    await expect
      .poll(() => p.evaluate(() => Object.values(window.room.presence())), NET)
      .toHaveLength(2);
  }
});

// A browser with WebRTC turned off (Firefox's about:config), following a
// link into a room someone's in: at the table at once, as there's no one
// to wait to hear from, saying it can't play with others, till tapped, and
// reaching for no one, so nothing throws (Sentry P2PGAMES-7).
test("a browser without WebRTC says so, and throws nothing", async ({
  page,
  browser,
}, info) => {
  const { viewport, hasTouch, locale } = info.project.use;
  const other = await browser.newContext({ viewport, hasTouch, locale });
  const room = await sitDown(await other.newPage(), { name: "Bora" });
  await page.addInitScript(() => {
    delete window.RTCPeerConnection;
    delete window.webkitRTCPeerConnection;
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await sitDown(page, { room, sit: false });
  // well inside the 6 s a page with WebRTC waits at most (root.jsx)
  await expect(page.locator(".board")).toBeVisible({ timeout: 3000 });
  const notice = page.getByText(
    /^(This browser has WebRTC turned off|Bu tarayıcıda WebRTC kapalı)/,
  );
  await expect(notice).toBeVisible();
  await page.waitForTimeout(2000);
  await notice.click();
  await expect(notice).toBeHidden();
  expect(errors).toEqual([]);
});
