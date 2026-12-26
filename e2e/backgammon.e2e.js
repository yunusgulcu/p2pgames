import { expect, test } from "./test";

// Two players at the backgammon board, each in a browser of their own:
// labels in English (desktop) or Turkish (phones). Positions and dice are
// set through the dev-only window.backgammon.
import {
  BOTH,
  FACING,
  IN_PLAY,
  MENU,
  NET,
  NEXT,
  PLAYERS_ONLY,
  SIT,
  TURN_TIME,
  againstBot,
  enter,
  movedOnReload,
  pick,
  room,
  settings,
  sitDown as sit,
  turnLeft,
} from "./seats";

const LEFT = /^(Home on the left|Ev solda)$/;
const WINS = /^(Ayşe wins!|Ayşe kazandı!)/;

const game = (page) => page.evaluate(() => window.backgammon?.get());

// a page in `room`, named, its seat taken (0 white, 1 black)
const sitDown = (browser, info, room, name, seat) =>
  sit(browser, info, room, "backgammon", name, seat);

async function twoPlayers(browser, info) {
  const at = room("bg");
  const white = await sitDown(browser, info, at, "Ayşe", 0);
  const black = await sitDown(browser, info, at, "Bora", 1);
  await expect.poll(() => game(white), NET).toBeTruthy();
  return { white, black };
}

// a position: white (seat 0) to play `dice`, each seat's checkers by point
async function setUp(page, white, black, dice) {
  await page.evaluate(
    ([white, black, dice]) => {
      const seat = (points) => {
        const s = Array(26).fill(0);
        for (const [n, c] of Object.entries(points)) s[n] = c;
        return s;
      };
      const g = window.backgammon.get();
      window.backgammon.set({
        ...g,
        checkers: [seat(white), seat(black)],
        turn: 0,
        by: 0,
        dice,
        left: dice,
        undo: [],
        opening: null,
        winner: null,
      });
    },
    [white, black, dice],
  );
}

const point = (page, n) => page.locator(`[data-pos="${n}"]`).first();

test("each player sees their own home bottom right @sizes", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  for (const [page, color] of [
    [white, "white"],
    [black, "black"],
  ]) {
    // right of the bar, below the middle
    const mid = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
    const bar = mid(await point(page, 25).boundingBox());
    const six = await point(page, 6).boundingBox();
    expect(mid(six).x).toBeGreaterThan(bar.x);
    expect(mid(six).y).toBeGreaterThan(bar.y);
    // the five checkers on that point are the page's own, once the board
    // has turned to the page's side as it sat down
    const there = () =>
      page.locator(`.bg-checker.${color}`).evaluateAll(
        (els, r) =>
          els.filter((el) => {
            const b = el.getBoundingClientRect();
            const x = b.x + b.width / 2;
            const y = b.y + b.height / 2;
            return (
              x > r.x && x < r.x + r.width && y > r.y && y < r.y + r.height
            );
          }).length,
        six,
      );
    await expect.poll(there).toBe(5);
  }
  // black plays with their home on the left: the board the other way
  // round, the tray on the left too, kept on a reload
  await settings(black);
  await black.getByRole("checkbox", { name: LEFT }).check();
  await black.keyboard.press("Escape");
  await black.reload();
  const mid = async (n) => {
    const b = await point(black, n).boundingBox();
    return b.x + b.width / 2;
  };
  await expect.poll(() => mid(6)).toBeLessThan(await mid(25));
  expect(await mid(0)).toBeLessThan(await mid(6));
  expect(await mid(13)).toBeGreaterThan(await mid(25));
});

test("a reload shows the board as it is: nothing slides or is tossed", async ({
  browser,
}, info) => {
  const { black } = await twoPlayers(browser, info);
  // as the room arrives and the board turns to black's side
  const most = await movedOnReload(
    black,
    ".bg-checker, .bg-die, .bg-die *",
    () => expect.poll(() => game(black), NET).toBeTruthy(),
  );
  expect(most).toBe(0);
});

test("3-2 also offers 5, played in one go, seen by the other", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  await setUp(white, { 13: 1, 6: 14 }, { 24: 15 }, [3, 2]);
  await point(white, 13).click();
  const marks = await white.locator(".bg-mark").allTextContents();
  expect(marks.sort()).toEqual(["2", "3", "5"]);
  await point(white, 8).click();
  await expect.poll(async () => (await game(black)).checkers[0][8]).toBe(1);
  expect((await game(black)).turn).toBe(1);
  // only the one who played takes it back, till the other rolls
  await expect(white.locator(".bg-undo")).toHaveCount(1);
  await expect(black.locator(".bg-undo")).toHaveCount(0);
  // the other sees the move: the checker that came, where it left, till
  // they roll; the one who played doesn't
  await expect(black.locator(".bg-checker.came")).toHaveCount(1);
  await expect(black.locator(".bg-was")).toHaveCount(1);
  await expect(white.locator(".bg-checker.came, .bg-was")).toHaveCount(0);
  await expect(black.locator(".bg-roll")).toBeVisible();
  await black.keyboard.press("Space");
  await expect(black.locator(".bg-checker.came, .bg-was")).toHaveCount(0);
});

// a timer can end a moment early (Firefox): the checker still goes all the
// way, not left on its stop till something else draws the board
test("a checker moved by two dice arrives though timers end early", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  await black.evaluate(() => {
    const real = window.setTimeout;
    window.setTimeout = (f, ms, ...rest) =>
      real(f, ms > 100 ? ms - 5 : ms, ...rest);
  });
  await setUp(white, { 13: 1, 1: 14 }, { 1: 15 }, [3, 2]);
  // a play of its own, for the move to be seen made from there
  await white.evaluate(() => {
    const g = window.backgammon.get();
    window.backgammon.set({ ...g, last: { n: g.last.n + 1, kind: "roll" } });
  });
  await expect.poll(async () => (await game(black)).left, NET).toEqual([3, 2]);
  await point(white, 13).click();
  await point(white, 8).click();
  await expect.poll(async () => (await game(black)).left, NET).toEqual([]);
  // white's 8 is black's 17: the checker in its middle
  const left = (el) => Number(el.style.getPropertyValue("--x"));
  const to = (await point(black, 17).evaluate(left)) + 0.04;
  await expect
    .poll(async () => {
      const all = await black
        .locator(".bg-checker.white")
        .evaluateAll((els) =>
          els.map((el) => Number(el.style.getPropertyValue("--x"))),
        );
      return all.some((x) => Math.abs(x - to) < 0.01);
    })
    .toBe(true);
});

test("bearing off the last checker: mars, 2-0 on both pages", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  await setUp(white, { 1: 1, 0: 14 }, { 19: 15 }, [1, 2]);
  await point(white, 1).click();
  await point(white, 0).click();
  // each page lists the other first, the points on each one's plate
  await expect(white.locator(".tb-points")).toHaveText(["0", "2"]);
  await expect(black.locator(".tb-points")).toHaveText(["2", "0"], NET);
  // no card: who won on the board, the next game's tap over it
  for (const page of [white, black]) {
    await expect(page.locator(".bg-status")).toContainText(WINS);
    await expect(page.locator(".bg-status .mars")).toHaveCount(1);
  }
  // no sheet here: the titles behind a trophy in the top row, till the next
  const trophy = black.getByRole("button", { name: /^(Titles|Unvanlar)$/ });
  await trophy.click();
  await expect(black.locator(".awards tbody tr").first()).toBeVisible();
  await black.keyboard.press("Escape");
  await black.getByRole("button", { name: NEXT }).click();
  await expect.poll(async () => (await game(white)).winner, NET).toBe(null);
  expect((await game(white)).score).toEqual([2, 0]);
  await expect(trophy).toHaveCount(0);
});

test("one device plays both sides, taking turns @sizes", async ({
  browser,
}, info) => {
  const page = await sitDown(browser, info, room("bg"), "Ayşe", 0);
  // the empty seat offers no Sit to someone seated: black's seat too is in
  // the menu, and the game starts on this page alone
  await expect(page.getByRole("button", { name: SIT })).toHaveCount(0);
  await page.getByRole("button", { name: MENU }).click();
  await page.getByRole("button", { name: BOTH }).click();
  await expect.poll(() => game(page), NET).toBeTruthy();
  await setUp(page, { 13: 1, 6: 14 }, { 13: 1, 6: 14 }, [3, 2]);
  // the two sit face to face: what's black's to read is turned to black,
  // white's isn't
  await settings(page);
  await page.getByRole("checkbox", { name: FACING }).check();
  await page.keyboard.press("Escape");
  await point(page, 13).click();
  await expect(page.locator(".bg-mark")).toHaveCount(3);
  await expect(page.locator(".bg-mark.over")).toHaveCount(0);
  await point(page, 8).click();
  // black to roll, here; white's move can still be taken back
  await expect(page.locator(".bg-undo")).toHaveCount(1);
  await page.evaluate(() => (window.backgammon.dice = [6, 5]));
  await page.locator(".bg-roll").click();
  // the board stays white's way round: black's 13 is white's 12, and
  // 6-5 takes it to black's 2, white's 23
  await point(page, 12).click();
  const marks = await page.locator(".bg-mark.over").allTextContents();
  expect(marks.sort()).toEqual(["11", "5", "6"]);
  await point(page, 23).click();
  const g = await game(page);
  expect(g.checkers[1][2]).toBe(1);
  expect(g.checkers[1][13]).toBe(0);
  expect(g.turn).toBe(0);
});

// Space throws the dice, as a tap on them does; once it's won, N deals
// the next game
test("keys: Space throws the dice, N deals the next game", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  await setUp(white, { 13: 1, 6: 14 }, { 13: 1, 6: 14 }, [3, 2]);
  await point(white, 13).click();
  await point(white, 8).click();
  await expect.poll(async () => (await game(black)).turn, NET).toBe(1);
  await expect(black.locator(".bg-roll")).toBeVisible();
  await black.keyboard.press("Space");
  await expect.poll(async () => (await game(white)).by, NET).toBe(1);
  await setUp(white, { 1: 1, 0: 14 }, { 19: 15 }, [1, 2]);
  await point(white, 1).click();
  await point(white, 0).click();
  await expect.poll(async () => (await game(black)).winner, NET).toBeTruthy();
  await black.keyboard.press("Space");
  expect((await game(black)).winner).toBeTruthy();
  await black.keyboard.press("n");
  await expect.poll(async () => (await game(white)).winner, NET).toBe(null);
});

// the roll for who starts (StartRoll.jsx), on for this test alone
test("players new to each other roll for who starts, a tie again", async ({
  browser,
}, info) => {
  const at = room("bg");
  const rolls = () => (sessionStorage.roll = "1");
  const pages = [];
  for (const name of ["Ayşe", "Bora"]) {
    const page = await enter(browser, info, at, "backgammon", name, rolls);
    const sits = page.locator(".tb-plate").getByRole("button", { name: SIT });
    await sits.last().click();
    pages.push(page);
  }
  const [white] = pages;
  const roll = (page) => page.locator(".roll-plate button");
  // both at once, neither waiting for the other's
  const throws = async (...dice) => {
    for (const page of pages) await expect(roll(page)).toBeVisible(NET);
    await Promise.all(
      pages.map((page, i) =>
        page.evaluate((n) => {
          const was = Math.random;
          Math.random = () => (n - 0.5) / 6;
          document.querySelector(".roll-plate button").click();
          Math.random = was;
        }, dice[i]),
      ),
    );
  };
  await throws(4, 4);
  for (const page of pages)
    await expect(page.locator(".roll-seat .tb-cube")).toHaveCount(2, NET);
  await throws(2, 5);
  // black's the higher: they start, playing both dice
  const first = white.locator(".roll-seat.up");
  await expect(first).toHaveText(/Bora/, NET);
  await expect(first.getByRole("img")).toHaveAccessibleName("4 5");
  await expect(first.locator(".tb-cube")).toHaveCount(2);
  for (const page of pages) {
    await expect.poll(() => game(page), NET).toBeTruthy();
    await expect(page.locator(".roll-plate")).toHaveCount(0);
  }
  const g = await game(white);
  expect([g.turn, g.opening, g.left]).toEqual([1, [2, 5], [2, 5]]);
});

test("whoever hasn't rolled for who starts in ten seconds is rolled for", async ({
  browser,
}, info) => {
  const at = room("bg");
  const rolls = () => (sessionStorage.roll = "1");
  const pages = [];
  for (const name of ["Ayşe", "Bora"]) {
    const page = await enter(browser, info, at, "backgammon", name, rolls);
    const sits = page.locator(".tb-plate").getByRole("button", { name: SIT });
    await sits.last().click();
    pages.push(page);
  }
  const [white, black] = pages;
  const roll = (page) => page.locator(".roll-plate button");
  await expect(roll(white)).toBeVisible(NET);
  await expect(roll(black)).toBeVisible(NET);
  // the page that deals has thrown, the other hasn't: a tie's thrown again
  // the same way
  await white.keyboard.press("Space");
  await expect(roll(white)).toHaveCount(0);
  await expect
    .poll(() => game(black), { timeout: 60_000, intervals: [500] })
    .toBeTruthy();
  const { opening } = await game(white);
  expect(opening[0]).not.toBe(opening[1]);
});

// on a phone a wider page takes the buttons on the right off the screen
test("a die thrown in from past the edge leaves the page as wide as it was", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("bg"), "backgammon", "Ayşe");
  const wide = () =>
    page.evaluate(() => {
      const die = document.createElement("div");
      die.className = "bg-die tb-cube";
      die.style.cssText = "--x: 0; --y: 5; translate: 100vw";
      document.querySelector(".bg-air").append(die);
      const { scrollWidth, clientWidth } = document.documentElement;
      return [
        die.getBoundingClientRect().right > clientWidth,
        scrollWidth - clientWidth,
      ];
    });
  await expect(page.locator(".bg-air")).toBeAttached();
  expect(await wide()).toEqual([true, 0]);
});

test("a bot rolls and plays its turns", async ({ browser }, info) => {
  const page = await againstBot(browser, info, room("bg"), "backgammon");
  // whoever the opening roll picks, it comes round to white
  await expect.poll(async () => (await game(page))?.turn, NET).toBe(0);
  // white plays its dice: the first way the rules allow, a step at a time
  await page.evaluate(async () => {
    const rules = await import("/src/Components/Backgammon/rules.js");
    let g = window.backgammon.get();
    if (!g.left.length) g = rules.roll(g, 0);
    while (g.turn === 0 && g.left.length) {
      const [step] = rules.plays(g)[0];
      g = rules.move(g, 0, step.from, step.to);
    }
    window.backgammon.set(g);
  });
  // the bot's roll, its checkers played, and white's turn again
  await expect
    .poll(async () => {
      const g = await game(page);
      return g.turn === 0 && g.by === 1;
    })
    .toBe(true);
});

test("checkers on the case's back: picked in the menu, a bot answers @sizes", async ({
  browser,
}, info) => {
  const page = await againstBot(browser, info, room("bg"), "backgammon");
  await expect.poll(async () => (await game(page))?.turn, NET).not.toBeNull();
  await pick(page, /^(Checkers|Amerikan daması)$/);
  // dealt again as checkers: black, the bot, starts, and it's white's turn
  await expect.poll(async () => (await game(page)).mode).toBe("checkers");
  await expect.poll(async () => (await game(page)).turn).toBe(0);
  const [from, to] = await page.evaluate(async () => {
    const rules = await import("/src/Components/Checkers/rules.js");
    const [p] = rules.plays(window.backgammon.get());
    return [p.from, p.hops[0].to];
  });
  await page.locator(`[data-at="${from}"]`).click();
  await page.locator(`[data-at="${to}"]`).click();
  await expect.poll(async () => (await game(page)).cells[to]?.seat).toBe(0);
  // a move made: another mode waits for the game, the menu says; the
  // bot's answer (its turn, its to take back till white moves), and
  // white's turn again
  await pick(page, /^Dama$/);
  await expect(page.getByText(IN_PLAY)).toBeVisible();
  expect((await game(page)).mode).toBe("checkers");
  await expect
    .poll(async () => {
      const g = await game(page);
      return g.turn === 0 && g.back?.seat === 1;
    })
    .toBe(true);
});

// the room plays one game, picked in the menu: by its players between
// games, anyone's while none of them is here (a player gone keeps the
// seat); everyone in the room goes, and the address stays the room's
test("the room's game, picked in the menu, goes for everyone", async ({
  browser,
}, info) => {
  const at = room("bg");
  const ayse = await sitDown(browser, info, at, "Ayşe", 0);
  const bora = await enter(browser, info, at, "backgammon", "Bora");
  // Ayşe at her seat, there, and Bora's page never showed Okey first
  const hers = bora.locator(".tb-plate", { hasText: "Ayşe" });
  await expect(hers).toBeVisible(NET);
  expect(await bora.evaluate(() => window.okey)).toBeUndefined();
  await expect(hers.locator(".away")).toHaveCount(0);
  // Bora, watching, can't take the room from her table
  await pick(bora, /^Go$/);
  await expect(bora.getByText(PLAYERS_ONLY)).toBeVisible();
  await expect(bora.locator(".bg-board")).toBeVisible();
  // she can, waiting for a second player: everyone's at Go, and back
  await pick(ayse, /^Go$/);
  for (const page of [ayse, bora]) {
    await expect(page.locator(".go-scene")).toBeVisible(NET);
    await expect(page).toHaveURL(new RegExp(`/${at}$`));
  }
  await pick(ayse, /^(Backgammon|Tavla)$/);
  await expect(bora.locator(".bg-board")).toBeVisible(NET);
  // she's gone, her seat kept: Bora takes the room to Go
  await ayse.close({ runBeforeUnload: true });
  await expect(hers.locator(".away")).toHaveCount(1, NET);
  await pick(bora, /^Go$/);
  await expect(bora.locator(".go-scene")).toBeVisible();
});

// a piece picked up is seen lifted by the other, till it's put back or
// moved, at backgammon and at checkers
test("a piece picked up is seen lifted by the other player", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  const lifted = black.locator(".bg-checker.picked");
  await setUp(white, { 13: 2, 8: 2, 6: 2 }, { 1: 2, 2: 2 }, [2, 1]);
  await expect.poll(async () => (await game(black)).dice, NET).toEqual([2, 1]);
  await expect(lifted).toHaveCount(0);
  await point(white, 8).click();
  await expect(lifted).toHaveCount(1, NET);
  await expect(lifted).toHaveClass(/white/);
  // put back: a second tap sooner would play it (TWICE_MS)
  await white.waitForTimeout(500);
  await point(white, 8).click();
  await expect(lifted).toHaveCount(0, NET);
  await point(white, 13).click();
  await expect(lifted).toHaveCount(1, NET);
  await point(white, 11).click();
  await expect.poll(async () => (await game(black)).left, NET).toEqual([1]);
  await expect(lifted).toHaveCount(0);

  // checkers: white's to move first on a board of their own
  await white.evaluate(async () => {
    const { newGame } = await import("/src/Components/Checkers/rules.js");
    const g = window.backgammon.get();
    window.backgammon.set({
      ...newGame(g, g.players, "checkers"),
      id: "held",
      turn: 0,
    });
  });
  await expect(black.locator(".ck-board")).toBeVisible(NET);
  await expect(lifted).toHaveCount(0);
  const from = await white.evaluate(async () => {
    const rules = await import("/src/Components/Checkers/rules.js");
    return rules.movable(window.backgammon.get())[0];
  });
  await white.locator(`[data-at="${from}"]`).click();
  await expect(lifted).toHaveCount(1, NET);
  await expect(lifted).toHaveClass(/white/);
});

// a cocked throw (cocked.js): a die on its edge on both pages, nothing to
// play till they're thrown again, the roll that counts
test("a cocked die is thrown again before anything's played", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  await setUp(white, { 13: 2, 6: 2 }, { 1: 2, 2: 2 }, []);
  await expect.poll(async () => (await game(black)).left, NET).toEqual([]);
  for (const page of [white, black]) {
    await page.evaluate(() => (sessionStorage.cocked = "1"));
  }
  await white.evaluate(() => (window.backgammon.dice = [3, 1]));
  await expect(white.locator(".bg-roll")).toBeVisible();
  await white.keyboard.press("Space");
  for (const page of [white, black]) {
    await expect(page.locator(".bg-die.leans")).toHaveCount(1, NET);
    await expect(page.locator(".bg-die")).toHaveCount(2);
    await expect(page.locator(".bg-checker.movable")).toHaveCount(0);
    await expect(page.locator(".bg-status")).toHaveText(
      /^(Cocked dice!|Kırık zar!)$/,
    );
  }
  for (const page of [white, black]) {
    await expect(page.locator(".bg-die.leans")).toHaveCount(0);
    const shown = page.locator(".bg-die");
    await expect(shown).toHaveCount(2);
    const n = await shown.evaluateAll((els) => els.map((e) => e.dataset.n));
    expect(n.sort()).toEqual(["1", "3"]);
  }
  await expect(white.locator(".bg-checker.movable")).toHaveCount(2);
});

// ⋯ has it only once the game's as good as lost, and only for the one
// losing it; they call it, and the other has won on both pages
test("it's a game: the one too far behind calls it in ⋯ @sizes", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  const call = (page) =>
    page.getByRole("button", {
      name: /^(It's a game: Ayşe wins|Sonuç belli: Ayşe kazanır)$/,
    });
  const menu = (page) => page.getByRole("button", { name: MENU }).click();
  await menu(black);
  await expect(call(black)).toHaveCount(0);
  await black.keyboard.press("Escape");
  await setUp(white, { 0: 12, 1: 3 }, { 0: 5, 5: 5, 6: 5 }, [2, 1]);
  await expect.poll(async () => (await game(black)).left, NET).toEqual([2, 1]);
  await menu(white);
  await expect(call(white)).toHaveCount(0);
  await white.keyboard.press("Escape");
  await menu(black);
  await call(black).click();
  expect((await game(black)).winner).toBeNull();
  await black
    .getByRole("button", { name: /^(Sure\? Tap again|Emin misin\?.*)$/ })
    .click();
  for (const page of [white, black]) {
    await expect(page.locator(".bg-status")).toHaveText(WINS, NET);
    expect((await game(page)).score).toEqual([1, 0]);
  }
});

test("two quick taps on a checker: the game moves it, hitting the blot", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  // black's blot on white's 11 (its own 14), a 2 away
  await setUp(white, { 13: 1, 6: 14 }, { 14: 1, 1: 14 }, [3, 2]);
  await expect.poll(async () => (await game(black)).left, NET).toEqual([3, 2]);
  await point(white, 13).dblclick();
  await expect
    .poll(async () => (await game(black)).checkers[1][25], NET)
    .toBe(1);
  const g = await game(white);
  expect(g.checkers[0][11]).toBe(1);
  expect(g.left).toEqual([3]);
});

test("dice with one way to play them wait for the tap", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  // a lone checker: 3 and 2, either first, end on 8
  await setUp(white, { 13: 1, 0: 14 }, { 1: 15 }, [3, 2]);
  await expect.poll(async () => (await game(black)).left, NET).toEqual([3, 2]);
  // nothing moves by itself, the dice long landed
  await white.waitForTimeout(2500);
  expect((await game(white)).checkers[0][13]).toBe(1);
  // it comes picked: a tap where it ends plays both
  await point(white, 8).click();
  await expect
    .poll(async () => (await game(black)).checkers[0][8], NET)
    .toBe(1);
  expect((await game(black)).turn).toBe(1);
});

// a turn's time (⋯ → Settings, everyone's) is the whole turn's: a checker
// moved starts none anew, and once it's out the rest of the roll plays itself
test("a turn out of time plays what's left of its roll, and the bell calls the other", async ({
  browser,
}, info) => {
  const { white, black } = await twoPlayers(browser, info);
  await settings(white);
  await white
    .locator("label", { hasText: TURN_TIME })
    .locator("select")
    .selectOption("30");
  await white.keyboard.press("Escape");
  await setUp(white, { 13: 2, 8: 2 }, { 13: 2, 8: 2 }, [2, 1]);
  await turnLeft(white, `${(await game(white)).id}.99`, 4000);
  await white.evaluate(() => {
    const g = window.backgammon.get();
    window.backgammon.set({ ...g, since: 99 });
  });
  await expect.poll(async () => (await game(black)).since, NET).toBe(99);
  const rung = await black.evaluate(() => window.turnBells ?? 0);
  // each page shows it running, by white's name
  await expect(black.locator(".tb-plate.turn .tb-time")).toBeVisible();
  await point(white, 13).click();
  await point(white, 11).click();
  await expect.poll(async () => (await game(white)).left).toEqual([1]);
  expect((await game(white)).since).toBe(99);
  await expect.poll(async () => (await game(black)).turn, NET).toBe(1);
  await expect
    .poll(() => black.evaluate(() => window.turnBells ?? 0))
    .toBe(rung + 1);
});
