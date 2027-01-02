import { expect, test } from "./test";
import { Buffer } from "node:buffer";
import {
  NET,
  NEXT,
  SIT,
  START,
  around,
  drawn,
  enter,
  room,
  setState,
  settings,
  stateOf,
} from "./seats";

// The puzzles everyone at the table solves at once (Table/does.js), and the
// games written or drawn together, two pages at each
const WORDS = ["Ali", "Ankara", "Aslan", "Armut", "Anahtar", "Almanya"];
const both = (browser, info, game) =>
  around(browser, info, game, { others: ["Bora"] });
// the jigsaw's pieces done sliding, as they do from under a name that's come:
// where one is till then isn't where it will be
const atRest = async (page) => {
  await drawn(page);
  await expect
    .poll(() =>
      page
        .locator(".jg-piece")
        .evaluateAll((all) => all.flatMap((el) => el.getAnimations()).length),
    )
    .toBe(0);
};

test("sudoku: a digit of each one's on both pages, the last solves it @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "sudoku");
  const { solved } = await stateOf(ayse, "sudoku");
  // all but three given
  const empty = [0, 40, 80];
  await setState(ayse, "sudoku", {
    given: solved.map((d, i) => (empty.includes(i) ? 0 : d)),
  });
  const square = (page, i) => page.locator(".sd-grid button").nth(i);
  const write = async (page, i, d = solved[i]) => {
    await square(page, i).click();
    await page
      .locator(".sd-pad button")
      .nth(d - 1)
      .click();
  };
  await expect(square(bora, 41)).toHaveText(`${solved[41]}`, NET);
  await write(ayse, 0);
  await expect(square(bora, 0)).toHaveText(`${solved[0]}`, NET);
  await write(bora, 40);
  await expect(square(ayse, 40)).toHaveText(`${solved[40]}`, NET);
  await write(ayse, 80);
  await expect
    .poll(async () => (await stateOf(bora, "sudoku")).did, NET)
    .toEqual([2, 1, 0, 0, 0, 0]);
  const { id } = await stateOf(ayse, "sudoku");
  await ayse.getByRole("button", { name: NEXT }).click();
  // what each has done goes on into the next one
  await ayse.getByRole("button", { name: START }).click();
  await expect
    .poll(async () => (await stateOf(bora, "sudoku"))?.id ?? id, NET)
    .not.toBe(id);
  expect((await stateOf(bora, "sudoku")).score).toEqual([2, 1, 0, 0, 0, 0]);
});

test("minesweeper: a flag seen by both, everything opened but the mines @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "minesweeper");
  const square = (page, i) => page.locator(".ms-square").nth(i);
  const { from } = await stateOf(ayse, "minesweeper");
  const all = await ayse.locator(".ms-square").count();
  // two mines in a corner away from the square it opened with
  const mines = from < all / 2 ? [all - 1, all - 2] : [0, 1];
  await setState(ayse, "minesweeper", { mines });
  await square(ayse, mines[0]).click({ button: "right" });
  await expect(square(bora, mines[0])).toHaveText("🚩", NET);
  // all the rest is open but what the numbers hide
  for (let n = 0; n < 4; n++) {
    if ((await stateOf(bora, "minesweeper")).turn === null) break;
    const shut = await bora
      .locator(".ms-square")
      .evaluateAll(
        (els, mines) =>
          els.findIndex(
            (el, i) => !mines.includes(i) && !el.classList.contains("open"),
          ),
        mines,
      );
    if (shut >= 0) await square(bora, shut).click();
  }
  await expect
    .poll(async () => (await stateOf(ayse, "minesweeper")).winners, NET)
    .toHaveLength(2);
});

test("word search: a word drawn over, another by its ends, ringed on both @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "wordsearch");
  const { grid, words } = await stateOf(ayse, "wordsearch");
  const side = Math.sqrt(grid.length);
  // where a word lies: its first square and its last
  const ends = (word) => {
    for (let i = 0; i < grid.length; i++)
      for (const [dx, dy] of [-1, 0, 1].flatMap((x) =>
        [-1, 0, 1].map((y) => [x, y]),
      )) {
        const at = [...word].map((_, k) => {
          const [x, y] = [(i % side) + dx * k, Math.floor(i / side) + dy * k];
          return x >= 0 && x < side && y >= 0 && y < side ? y * side + x : -1;
        });
        if ([...word].every((l, k) => grid[at[k]] === l))
          return [at[0], at.at(-1)];
      }
  };
  const letter = (page, i) => page.locator(".ws-letter").nth(i);
  const [a, b] = ends(words[0]);
  const middle = async (i) => {
    const r = await letter(ayse, i).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  await ayse.mouse.move(...(await middle(a)));
  await ayse.mouse.down();
  await ayse.mouse.move(...(await middle(b)), { steps: 5 });
  await ayse.mouse.up();
  await expect(bora.locator(".ws-words .found")).toHaveCount(1, NET);
  const [c, d] = ends(words[1]);
  await letter(bora, c).click();
  await letter(bora, d).click();
  await expect(ayse.locator(".ws-words .found")).toHaveCount(2, NET);
});

test("name, city, animal: written apart, seen together, one struck out by the other @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "namecity");
  const game = (page) => stateOf(page, "namecity");
  await setState(ayse, "namecity", { letter: "a" });
  await expect(bora.locator(".nc-letter")).toHaveText("A", NET);
  const write = async (page, words) => {
    for (const [k, word] of words.entries())
      await page.locator(".nc-form input").nth(k).fill(word);
    await page.locator(".nc-form button").click();
  };
  await write(ayse, WORDS);
  await write(bora, WORDS.with(0, "Ayla"));
  // the same word five for each, one's own ten
  const word = (page, s, k) =>
    page
      .locator(".nc-words tbody tr")
      .nth(k)
      .locator("td")
      .nth(s)
      .locator("button");
  await expect(word(ayse, 1, 0)).toContainText("10", NET);
  await expect(word(ayse, 1, 1)).toContainText("5");
  await word(ayse, 1, 0).click();
  await expect(word(bora, 1, 0)).toHaveClass("out", NET);
  await ayse.getByRole("button", { name: /^(Next round|Sonraki el)$/ }).click();
  await expect.poll(async () => (await game(bora)).round, NET).toBe(2);
  expect((await game(bora)).rows[0].points.slice(0, 2)).toEqual([45, 25]);
});

test("draw and guess: a word picked and drawn, a line seen as it goes, found @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "drawguess");
  const game = (page) => stateOf(page, "drawguess");
  await ayse.locator(".dg-pick button").first().click();
  const { word } = await game(ayse);
  const paper = await ayse.locator(".dg-paper svg").boundingBox();
  const at = (x, y) => [paper.x + paper.width * x, paper.y + paper.height * y];
  await ayse.mouse.move(...at(0.3, 0.4));
  await ayse.mouse.down();
  await ayse.mouse.move(...at(0.5, 0.6), { steps: 6 });
  // before it's let go
  await expect(bora.locator(".dg-paper svg path")).toHaveCount(1, NET);
  // a palm beside it draws nothing, nor ends the line as it's lifted
  await ayse.locator(".dg-paper svg").evaluate((svg) => {
    const { left, top } = svg.getBoundingClientRect();
    for (const type of ["pointerdown", "pointermove", "pointerup"])
      svg.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 99,
          bubbles: true,
          clientX: left + (type === "pointerdown" ? 2 : 9),
          clientY: top + 2,
        }),
      );
  });
  await ayse.mouse.move(...at(0.7, 0.4), { steps: 6 });
  await ayse.mouse.up();
  const line = bora.locator(".dg-paper svg path");
  await expect
    .poll(async () => {
      const box = await line.boundingBox();
      return box && Math.round((box.width / paper.width) * 10);
    }, NET)
    .toBe(4);
  await expect(line).toHaveCount(1);
  await expect(ayse.locator(".dg-word")).toBeVisible();
  // Bora isn't shown the word
  await expect(bora.locator(".dg-word")).toHaveClass(/hidden-word/);
  const guess = bora.locator(".dg-guess input");
  await guess.fill("zzz");
  await guess.press("Enter");
  await expect(ayse.locator(".dg-said")).toContainText("zzz", NET);
  await guess.fill(word);
  await guess.press("Enter");
  await expect.poll(async () => (await game(bora)).phase, NET).toBe("over");
  expect((await game(bora)).score.slice(0, 2)).toEqual([4, 10]);
});

test("jigsaw: a piece carried near its place stays there on both @sizes", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "jigsaw");
  const { strewn } = await stateOf(ayse, "jigsaw");
  // where a point of the scene, in pieces, is on the screen
  const drag = (page, p, to) =>
    page.evaluate(
      ([p, to]) => {
        const scene = document.querySelector(".jg-scene");
        const [x, y] = new DOMMatrix(
          getComputedStyle(
            document.querySelector(`#jg-${p}`).closest(".jg-piece"),
          ).transform,
        )
          .toString()
          .match(/-?[\d.e-]+/g)
          .slice(4)
          .map(Number);
        const m = scene.getScreenCTM();
        const at = (x, y) => {
          const q = new DOMPoint(x + 0.5, y + 0.5).matrixTransform(m);
          return [q.x, q.y];
        };
        return [at(x, y), at(...to)];
      },
      [p, to],
    );
  // the last piece strewn, over any other
  const p = strewn.length - 1;
  const wide = 6;
  await atRest(ayse);
  const [from, to] = await drag(ayse, p, [p % wide, Math.floor(p / wide)]);
  await ayse.mouse.move(...from);
  await ayse.mouse.down();
  await ayse.mouse.move(...to, { steps: 5 });
  await ayse.mouse.up();
  await expect(ayse.locator(".jg-piece.placed")).toHaveCount(1);
  await expect(bora.locator(".jg-piece.placed")).toHaveCount(1, NET);
});

test("jigsaw: a picture of one's own, shared once they've seen who with, and taken out @sizes", async ({
  browser,
}, info) => {
  const at = room("jigsaw");
  const page = await enter(browser, info, at, "jigsaw", "Ayşe");
  await page
    .locator(".tb-seat")
    .first()
    .getByRole("button", { name: SIT })
    .click();
  await drawn(page);
  // a big one, noise, which presses down the least
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [1600, 1200];
    const paper = canvas.getContext("2d");
    const dots = paper.createImageData(1600, 1200);
    dots.data.forEach(
      (_, i) => (dots.data[i] = i % 4 < 3 ? Math.random() * 255 : 255),
    );
    paper.putImageData(dots, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const own = () =>
    page.evaluate(
      () => document.querySelector(".jg-scene image")?.href.baseVal,
    );
  await settings(page);
  await page.locator('.prefs input[type="file"]').setInputFiles({
    name: "a.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(page.locator(".jg-own p")).toHaveText(
    /^(Everyone in the room will see it|Odadaki herkes görecek)/,
  );
  await page
    .getByRole("button", { name: /^(Share it with the room|Odayla paylaş)$/ })
    .click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: START }).click();
  await expect.poll(own).toMatch(/^data:image\/jpeg;base64,/);
  expect((await own()).length).toBeLessThan(120001);

  // whoever comes later is sent it, and again each time they come
  const bora = await enter(browser, info, at, "jigsaw", "Bora");
  const his = bora.locator(".jg-scene image").first();
  await expect(his).toHaveAttribute("href", /^data:image\/jpeg;base64,/, NET);
  await bora.reload();
  await expect(his).toHaveAttribute("href", /^data:image\/jpeg;base64,/, NET);
  // kept on her device, never on his: not in his copy of the room either
  const stored = (on) =>
    on.evaluate(() =>
      Object.entries(localStorage)
        .map(([key, all]) =>
          key === "last-room" ? key + atob(JSON.parse(all).state) : key + all,
        )
        .join(),
    );
  await expect.poll(() => stored(bora), NET).toContain("last-room");
  expect(await stored(bora)).not.toContain("data:image");
  expect(await stored(page)).toContain("data:image");
  // she reloads: it's there again, for her and for him
  await page.reload();
  await expect.poll(own, NET).toMatch(/^data:image/);
  // she's gone: he comes to a painting
  await page.goto("about:blank");
  await bora.reload();
  await expect(his).toHaveAttribute("href", /\.webp/, NET);
  await page.goto(`/${at}`);
  await expect(his).toHaveAttribute("href", /^data:image\/jpeg;base64,/, NET);

  // taken out: a painting for both, and off her device
  await setState(page, "jigsaw", { turn: null, winners: [0] });
  await settings(page);
  await page.getByRole("button", { name: /^(Take it out|Kaldır)$/ }).click();
  await expect(his).toHaveAttribute("href", /\.webp/, NET);
  expect(await stored(page)).not.toContain("data:image");
});

// where the other points, to within a few pixels of the middle of `place`
const pointedAt = async (page, place) => {
  const tip = await page.locator(".pz-pointer svg").boundingBox();
  const r = await place.boundingBox();
  return (
    tip && Math.hypot(tip.x - r.x - r.width / 2, tip.y - r.y - r.height / 2)
  );
};

test("minesweeper: where the other points and presses is seen, by mouse and by keys", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "minesweeper");
  const square = (page, i) => page.locator(".ms-square").nth(i);
  const seen = bora.locator(".pz-pointer");
  await square(ayse, 40).hover();
  await expect(seen).toHaveText("Ayşe", NET);
  await expect.poll(() => pointedAt(bora, square(bora, 40))).toBeLessThan(6);
  await expect(bora.locator(".pz-press")).toHaveCount(0);
  await expect(ayse.locator(".pz-pointer")).toHaveCount(0);
  // a flag, as the square could be a mine
  await ayse.mouse.down({ button: "right" });
  await expect(bora.locator(".pz-press")).toHaveCount(1);
  await ayse.mouse.up({ button: "right" });
  // off the board
  await ayse.mouse.move(2, 300);
  await expect(seen).toHaveCount(0);
  await ayse.keyboard.press("ArrowRight");
  await expect(seen).toHaveCount(1);
  await expect
    .poll(async () => pointedAt(bora, square(bora, await cursorOf(ayse))))
    .toBeLessThan(6);
});
const cursorOf = (page) =>
  page
    .locator(".ms-square")
    .evaluateAll((all) =>
      all.findIndex((el) => el.classList.contains("spot-on")),
    );

test("jigsaw: a piece pointed at is the same one on a page held upright", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "jigsaw");
  await ayse.setViewportSize({ width: 1348, height: 760 });
  await bora.setViewportSize({ width: 390, height: 660 });
  // each laid out for its size, the pieces beside the frame and over it
  for (const [page, box] of [
    [ayse, /^-2\.16 /],
    [bora, /^-0\.36 /],
  ])
    await expect(page.locator(".jg-scene")).toHaveAttribute("viewBox", box);
  await atRest(ayse);
  // the one on top, under no other's edge
  const piece = (page) => page.locator(".jg-piece").last();
  // near its corner, not in its middle alone
  const spotOn = (page) =>
    piece(page).evaluate((g) => {
      const { a, d, e, f } = g.getScreenCTM();
      return [e + a * 0.8, f + d * 0.3];
    });
  await ayse.mouse.move(...(await spotOn(ayse)));
  await expect(bora.locator(".pz-pointer")).toHaveCount(1, NET);
  await expect
    .poll(async () => {
      const [x, y] = await spotOn(bora);
      const tip = await bora.locator(".pz-pointer svg").boundingBox();
      return Math.hypot(tip.x - x, tip.y - y);
    })
    .toBeLessThan(4);
});

test("jigsaw: a piece lies anywhere on the bare felt, and within reach on a phone", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "jigsaw");
  await bora.setViewportSize({ width: 390, height: 660 });
  const { length } = (await stateOf(ayse, "jigsaw")).strewn;
  const piece = (page) =>
    page.locator(".jg-piece", { has: page.locator(`#jg-${length - 1}`) });
  // its middle on the screen, and whether that's it there to take
  const middle = (page) =>
    piece(page).evaluate((g) => {
      const { a, d, e, f } = g.getScreenCTM();
      const [x, y] = [e + a / 2, f + d / 2];
      return { x, y, there: g.contains(document.elementFromPoint(x, y)) };
    });
  const drag = async (x, y) => {
    await atRest(ayse);
    const from = await middle(ayse);
    await ayse.mouse.move(from.x, from.y);
    await ayse.mouse.down();
    await ayse.mouse.move(x, y, { steps: 5 });
    await ayse.mouse.up();
    await expect(ayse.locator(".jg-piece.held")).toHaveCount(0);
  };
  const { width, height } = ayse.viewportSize();
  // under the names, then beside what's said: well past the drawing
  for (const [x, y] of [
    [90, height - 90],
    [width - 90, height - 120],
  ]) {
    await drag(x, y);
    await expect
      .poll(async () => {
        const at = await middle(ayse);
        return at.there && Math.hypot(at.x - x, at.y - y);
      })
      .toBeLessThan(3);
    await expect
      .poll(async () => {
        const at = await middle(bora);
        return at.there && at.x > 0 && at.x < 390 && at.y > 0 && at.y < 660;
      }, NET)
      .toBe(true);
  }
  // let go on a name, it's beside it
  const name = await ayse.locator(".tb-seat").first().boundingBox();
  await drag(name.x + 60, name.y + name.height / 2);
  await expect
    .poll(async () => {
      const { x, y, there } = await middle(ayse);
      return there && (y > name.y + name.height || x > name.x + name.width);
    })
    .toBe(true);
});

test("jigsaw: a piece in another's hand is seen as it's carried, by mouse and by keys", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "jigsaw");
  const p = (await stateOf(ayse, "jigsaw")).strewn.length - 1;
  const placeOf = (page) =>
    page
      .locator(".jg-piece", { has: page.locator(`#jg-${p}`) })
      .evaluate((g) => {
        const { a, d, e, f } = g.getScreenCTM();
        return [e + a / 2, f + d / 2];
      });
  const apart = async () => {
    const [[a, b], [c, d]] = [await placeOf(ayse), await placeOf(bora)];
    return Math.hypot(a - c, b - d);
  };
  const carried = bora.locator(".jg-piece.carried");
  await atRest(ayse);
  const from = await placeOf(ayse);
  await ayse.mouse.move(...from);
  await ayse.mouse.down();
  for (const to of [
    [90, 700],
    [640, 420],
  ]) {
    await ayse.mouse.move(...to, { steps: 4 });
    await expect(carried).toHaveCount(1, NET);
    await expect.poll(apart).toBeLessThan(3);
    await expect
      .poll(async () => (await placeOf(bora))[0] - to[0])
      .toBeLessThan(3);
    // nothing's written till it's let go
    expect(
      await bora.evaluate(() => document.querySelectorAll(".placed").length),
    ).toBe(0);
  }
  await ayse.mouse.up();
  await expect(carried).toHaveCount(0);
  await expect.poll(apart).toBeLessThan(3);

  await ayse.mouse.move(2, 500);
  await ayse.keyboard.press("ArrowRight");
  await ayse.keyboard.press("Space");
  await ayse.keyboard.press("ArrowUp");
  await expect(ayse.locator(".jg-piece.held")).toHaveCount(1);
  await expect(carried).toHaveCount(1);
  await ayse.keyboard.press("Escape");
  await expect(carried).toHaveCount(0);
});

test("jigsaw: a thousand pieces, looked at closer by wheel and keys, and one put down there", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "jigsaw");
  const strewn = await ayse.evaluate(
    async () =>
      (await import("/src/Components/Jigsaw/rules.js")).newGame(
        null,
        ["a"],
        "1000",
      ).strewn,
  );
  await setState(ayse, "jigsaw", { mode: "1000", strewn });
  for (const page of [ayse, bora])
    await expect(page.locator(".jg-piece")).toHaveCount(1000, NET);
  const wide = (page) =>
    page
      .locator(".jg-piece")
      .last()
      .evaluate((g) => g.getScreenCTM().a);
  const [far, his] = [await wide(ayse), await wide(bora)];
  // the point under the mouse stays there
  const frame = await ayse.locator(".jg-frame").boundingBox();
  const at = [frame.x + frame.width / 2, frame.y + frame.height / 2].map(
    Math.round,
  );
  await ayse.mouse.move(...at);
  for (let i = 0; i < 6; i++) await ayse.mouse.wheel(0, -150);
  // all six drawn
  await expect.poll(() => wide(ayse)).toBeGreaterThan(far * 6);
  const near = await ayse.locator(".jg-frame").boundingBox();
  const along = (r) => (at[0] - r.x) / r.width;
  expect(along(near)).toBeCloseTo(along(frame), 3);
  // his page as it was
  expect(await wide(bora)).toBeCloseTo(his, 3);
  // the bare table dragged, it goes along
  await ayse.mouse.down();
  await ayse.mouse.move(at[0] + 90, at[1] + 40, { steps: 3 });
  await ayse.mouse.up();
  await expect
    .poll(async () => (await ayse.locator(".jg-frame").boundingBox()).x)
    .toBeCloseTo(near.x + 90, 0);
  await ayse.keyboard.press("0");
  await expect.poll(() => wide(ayse)).toBeCloseTo(far, 3);
  // by the keys: the piece under the cursor is the one come closer to
  await ayse.keyboard.press("ArrowRight");
  for (let i = 0; i < 5; i++) await ayse.keyboard.press("+");
  await expect.poll(() => wide(ayse)).toBeGreaterThan(far * 4);
  // all of it there, but for a tab where it lies along the table's edge
  const { a, d, e, f } = await ayse
    .locator(".jg-piece.spot-on")
    .evaluate((g) => {
      const { a, d, e, f } = g.getScreenCTM();
      return { a, d, e, f };
    });
  const { width, height } = ayse.viewportSize();
  expect(e).toBeGreaterThanOrEqual(0);
  expect(e + a).toBeLessThanOrEqual(width);
  expect(f).toBeGreaterThanOrEqual(0);
  expect(f + d).toBeLessThanOrEqual(height);
  await ayse.keyboard.press("0");
  await atRest(ayse);
  // the last strewn to its place: 999, the frame's last corner
  const from = await ayse
    .locator(".jg-piece")
    .last()
    .evaluate((g) => {
      const { a, d, e, f } = g.getScreenCTM();
      return [e + a / 2, f + d / 2];
    });
  await ayse.mouse.move(...from);
  await ayse.mouse.down();
  await ayse.mouse.move(
    frame.x + frame.width - far / 2 - far * 0.06,
    frame.y + frame.height - far / 2 - far * 0.06,
    { steps: 4 },
  );
  await ayse.mouse.up();
  await expect(bora.locator(".jg-piece.placed")).toHaveCount(1, NET);
});

test("jigsaw: a painting picked in Settings is everyone's", async ({
  browser,
}, info) => {
  const [ayse, bora] = await both(browser, info, "jigsaw");
  await setState(ayse, "jigsaw", { turn: null, winners: [0] });
  await settings(ayse);
  await ayse
    .getByRole("button", { name: /^(The Tower of Babel|Babil Kulesi),/ })
    .click();
  for (const page of [ayse, bora])
    await expect(page.locator(".jg-scene image").first()).toHaveAttribute(
      "href",
      /babel.*\.webp/,
      NET,
    );
});
