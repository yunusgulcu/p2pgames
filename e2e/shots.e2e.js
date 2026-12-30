import { expect, test } from "./test";
import {
  NET,
  SOUND,
  againstBot,
  room,
  setState,
  settings,
  sitDown,
  stateOf,
} from "./seats";

// The games shot across a table (Table/Shot.jsx): Pool, Three-cushion and
// Carrom, aimed and let go by a drag, or by the keys
const lying = ({ balls, discs }) => balls ?? discs;
const shots = (page, game) => page.evaluate((g) => window[g].get()?.last, game);

// the strength drawn along its bar and let go
async function shoot(page, much = 0.7) {
  const bar = page.locator(".sh-power");
  await bar.waitFor();
  const { x, y, width, height } = await bar.boundingBox();
  const wide = width > height;
  const at = (k) =>
    wide ? [x + width * k, y + height / 2] : [x + width / 2, y + height * k];
  await page.mouse.move(...at(0.04));
  await page.mouse.down();
  await page.mouse.move(...at(much / 2));
  await page.mouse.move(...at(much));
  await page.mouse.up();
}

for (const [game, title] of [
  ["pool", "pool"],
  ["threecushion", "three-cushion"],
  ["carrom", "carrom"],
])
  test(`${title}: a shot rolls the same on both pages, and the other plays after it @sizes`, async ({
    browser,
  }, info) => {
    test.slow();
    const at = room(game);
    const ayse = await sitDown(browser, info, at, game, "Ayşe", 0);
    const bora = await sitDown(browser, info, at, game, "Bora", 1);
    await expect
      .poll(async () => (await shots(bora, game))?.kind, NET)
      .toBe("new");
    await expect
      .poll(async () => (await shots(ayse, game))?.kind, NET)
      .toBe("new");
    const { turn } = await stateOf(ayse, game);
    const [first, second] = turn === 0 ? [ayse, bora] : [bora, ayse];
    await shoot(first);
    await expect
      .poll(async () => (await shots(second, game)).kind, NET)
      .toBe("shot");
    // it's drawn rolling, and then lies as the state has it on both
    const { ms } = await shots(second, game);
    expect(ms).toBeGreaterThan(100);
    await second.waitForTimeout(ms + 300);
    const [a, b] = [await stateOf(first, game), await stateOf(second, game)];
    expect(lying(a)).toEqual(lying(b));
    const drawnAt = (page) =>
      page
        .locator(".sh-disc")
        .evaluateAll((all) => all.map((d) => d.getAttribute("transform")));
    expect(await drawnAt(first)).toEqual(await drawnAt(second));
    expect(await drawnAt(first)).toHaveLength(lying(a).filter(Boolean).length);
    // whoever's turn it is now has the bar, the other none
    const [now, then] = a.turn === 0 ? [ayse, bora] : [bora, ayse];
    await expect(now.locator(".sh-power")).toBeVisible();
    await expect(then.locator(".sh-power")).toHaveCount(0);
  });

test("three-cushion: hit off its middle by W A S D, shot with Space, a bot answers", async ({
  browser,
}, info) => {
  test.slow();
  const game = "threecushion";
  const page = await againstBot(browser, info, room(game), game);
  await expect
    .poll(async () => (await shots(page, game))?.kind, NET)
    .toBe("new");
  await setState(page, game, { turn: 0 });
  await page.keyboard.press("d");
  await page.keyboard.press("d");
  await page.keyboard.press("w");
  await page.keyboard.press("Space");
  await expect.poll(async () => (await shots(page, game)).kind).toBe("shot");
  const { spin, n } = await shots(page, game);
  expect(spin[0]).toBeCloseTo(0.1);
  expect(spin[1]).toBeCloseTo(0.05);
  if ((await stateOf(page, game)).turn !== 1) return;
  await expect
    .poll(async () => (await shots(page, game)).n, NET)
    .toBeGreaterThan(n);
});

// what's lined up shows on the other's page as it is, the striker still in
// hand too, and stays aimed where it was as the striker's moved
test("carrom: the other sees it lined up, and moving the striker keeps the aim", async ({
  browser,
}, info) => {
  test.slow();
  const game = "carrom";
  const at = room(game);
  const ayse = await sitDown(browser, info, at, game, "Ayşe", 0);
  const bora = await sitDown(browser, info, at, game, "Bora", 1);
  for (const page of [ayse, bora])
    await expect
      .poll(async () => (await shots(page, game))?.kind, NET)
      .toBe("new");
  const { turn } = await stateOf(ayse, game);
  const [first, second] = turn === 0 ? [ayse, bora] : [bora, ayse];
  const line = (page) =>
    page.locator(".sh-sight path").first().getAttribute("d");
  const striker = (page) =>
    page.locator(".sh-disc").first().getAttribute("transform");
  await expect(second.locator(".sh-sight")).toHaveCount(0);
  await first.keyboard.press("ArrowRight");
  await first.keyboard.press(".");
  await expect(second.locator(".sh-sight")).toHaveCount(1, NET);
  await expect.poll(() => line(second)).toBe(await line(first));

  // the piece it meets, before and after
  const met = async () => {
    const box = await first.locator(".sh-sight circle").boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const before = await met();
  await first.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await shots(first, game)).kind).toBe("place");
  const after = await met();
  expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(
    12,
  );
  await expect.poll(() => line(second)).toBe(await line(first));

  // dragged, and not let go yet
  const from = await first.locator(".sh-disc").first().boundingBox();
  const [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
  const { n } = await shots(first, game);
  await first.mouse.move(x, y);
  await first.mouse.down();
  await first.mouse.move(x + 20, y);
  await first.mouse.move(x + 40, y);
  await expect.poll(() => striker(second)).toBe(await striker(first));
  expect((await shots(second, game)).n).toBe(n);
  await expect.poll(() => line(second)).toBe(await line(first));
  await first.mouse.up();
  await expect.poll(async () => (await shots(second, game)).n).toBe(n + 1);
  await expect.poll(() => line(second)).toBe(await line(first));

  await first.keyboard.press("Space");
  await expect
    .poll(async () => (await shots(second, game)).kind, NET)
    .toBe("shot");
  await expect(second.locator(".sh-sight")).toHaveCount(0);
});

// the last ball on its way in still: the table claps once all's stopped, and
// once, for a game (the 8 potted) as for a board (Carrom's last piece)
for (const [game, title, down, state] of [
  [
    "pool",
    "pool: a game won",
    0,
    {
      kinds: ["solid", "stripe"],
      broken: true,
      hand: false,
      balls: Object.assign(Array(16).fill(null), {
        0: { x: 1.9, y: 0.64, r: 0.0286, m: 1 },
        8: { x: 2.25, y: 0.29, r: 0.0286, m: 1 },
      }),
    },
  ],
  [
    "carrom",
    "carrom: a board won",
    3,
    {
      white: 0,
      queen: { by: 0, covered: true },
      discs: Object.assign(Array(20).fill(null), {
        0: { x: 0.37, y: 0.6225, r: 0.0206, m: 15 },
        1: { x: 0.0724, y: 0.1088, r: 0.0159, m: 5.5 },
        10: { x: 0.6, y: 0.3, r: 0.0159, m: 5.5 },
      }),
    },
  ],
])
  test(`${title} is clapped once it's seen won`, async ({ browser }, info) => {
    const page = await againstBot(browser, info, room(game), game);
    await expect
      .poll(async () => (await shots(page, game))?.kind, NET)
      .toBe("new");
    await setState(page, game, { turn: 0, ...state });
    await expect(page.locator(".sh-disc")).toHaveCount(
      lying(state).filter(Boolean).length,
    );
    const heard = page.evaluate(
      (game) =>
        new Promise((done) => {
          let from = 0;
          // as it's written: a timer comes late on a busy machine
          window[game].map.observe(() => {
            if (window[game].map.get("game").last.kind === "shot")
              from ||= Date.now();
          });
          const timer = setInterval(() => {
            const { last } = window[game].get();
            if (!window.tableApplause && !window.tableRounds) return;
            clearInterval(timer);
            done({ after: Date.now() - from, ms: last.ms });
          }, 10);
        }),
      game,
    );
    for (let i = 0; i < down; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    const { after, ms } = await heard;
    expect(ms).toBeGreaterThan(500);
    expect(after).toBeGreaterThan(ms - 100);
    await page.waitForTimeout(300);
    expect(
      await page.evaluate(() => [
        window.tableApplause ?? 0,
        window.tableRounds ?? [],
      ]),
    ).toEqual(game === "pool" ? [1, []] : [0, ["clap"]]);
  });

// a house rule, off till it's switched on between games: once yours are in,
// the one pocket the 8 may go in is lit, over the table's middle from theirs
test("pool: the 8 across from the last ball, switched on in Settings", async ({
  browser,
}, info) => {
  const game = "pool";
  const page = await againstBot(browser, info, room(game), game);
  await expect
    .poll(async () => (await shots(page, game))?.kind, NET)
    .toBe("new");
  const rule = page.getByLabel(
    /^(The 8 goes in across from your last ball|8, son topun karşısındaki deliğe girer)$/,
  );
  await settings(page);
  await expect(rule).not.toBeChecked();
  await rule.check();
  await expect
    .poll(async () => (await stateOf(page, game)).mode)
    .toBe("across");
  await page.keyboard.press("Escape");
  await setState(page, game, {
    turn: 0,
    kinds: ["solid", "stripe"],
    broken: true,
    into: { solid: 0 },
    balls: Object.assign(Array(16).fill(null), {
      0: { x: 1.4, y: 0.6, r: 0.0286, m: 1 },
      8: { x: 2, y: 0.5, r: 0.0286, m: 1 },
      9: { x: 0.6, y: 0.9, r: 0.0286, m: 1 },
    }),
  });
  await expect(page.locator(".pl-ring").nth(5)).toHaveClass(/lit/);
  await expect(page.locator(".pl-ring.lit")).toHaveCount(1);
});

// a table that hears two things of its game (the shot and a foul) tries the
// new level by the one that has a sound for it
test("a new sound level is tried out with no error", async ({
  browser,
}, info) => {
  const page = await sitDown(browser, info, room("pool"), "pool", "Ayşe", 0);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await settings(page);
  await page.getByLabel(SOUND).fill("0.3");
  await page.waitForTimeout(500); // the slider at rest (useSample.js)
  expect(errors).toEqual([]);
});
