import { startRelay } from "./relay";
import { expect, test } from "./test";
import {
  BOT,
  MENU,
  NET,
  START,
  drawn,
  enter,
  join,
  room,
  siteMenu,
} from "./seats";

// The public rooms (src/publicRooms.js): everyone who opens /yacht or /okey
// is at one table. Each test has a table of its own number, others running
// at the same time.
const yacht = (page) => page.evaluate(() => window.yacht?.get());
const okey = (page) => page.evaluate(() => window.okey?.get());
const plate = (page, s) => page.locator(".tb-seat").nth(s);
// as a tab closed: its page says it's going, which a closed context doesn't
const leave = (page) => page.goto("about:blank");
// a goodbye can be lost: the page is gone then once it's been silent for 30 s
const GONE = { timeout: 45000 };
test.beforeEach(() => test.setTimeout(90000));
const URL_AT = (code) => new RegExp(`/${code}$`);

test("whoever opens a game's name takes a bot's seat there, and a bot theirs once they're gone", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "yat-31", "Ayşe");
  await expect(ayse).toHaveURL(URL_AT("yacht-31"));
  await expect(plate(ayse, 0)).toContainText("Ayşe", NET);
  await plate(ayse, 1).getByRole("button", { name: BOT }).click();
  await drawn(ayse);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => yacht(ayse), NET).toBeTruthy();
  const { id } = await yacht(ayse);

  const bora = await join(browser, info, "yat-31", "Bora");
  await expect.poll(async () => (await yacht(bora))?.id, NET).toBe(id);
  // two in it still, the bot's column his
  const heads = (page) =>
    page.locator(".yt-sheet").first().locator(".tb-face").allInnerTexts();
  const two = async (page) => (await heads(page)).slice(0, 2).map((l) => l[0]);
  await expect.poll(() => two(ayse), NET).toEqual(["A", "B"]);
  expect((await yacht(ayse)).cards.filter(Boolean)).toHaveLength(2);
  // she can send him a reaction, but writes and says nothing
  await ayse.locator('[data-talk="own"]').click();
  await expect(ayse.locator(".talk .reactions button")).toHaveCount(6);
  // its line only finds an emote: what's written is never said
  await expect(ayse.locator(".talk input")).toHaveAttribute(
    "placeholder",
    /Emote ara|Find an emote/,
  );
  await ayse.locator(".talk input").fill("merhaba");
  await ayse.locator(".talk input").press("Enter");
  await expect(ayse.locator(".talk")).toBeVisible();
  await ayse.locator(".talk input").fill("kek");
  await expect(
    ayse.locator(".talk .emotes button img").first(),
  ).toHaveAttribute("alt", "KEKW");
  await expect(ayse.locator(".talk .mic")).toBeHidden();
  await ayse.keyboard.press("Escape");
  // again till he hears one: it goes to the pages there then, and his may
  // still be opening the channel it comes by
  await expect(async () => {
    await ayse.locator('[data-talk="own"]').click();
    await ayse.locator(".talk .reactions button").first().click();
    await expect(bora.locator(".said.reaction")).toHaveText("👍", {
      timeout: 1500,
    });
  }).toPass(NET);
  // nothing in ⋯ to end the game with, or free his seat, or draw
  await ayse.getByRole("button", { name: MENU }).click();
  const items = ayse.locator(".table-menu .menu button");
  await expect(items.first()).toBeVisible();
  for (const name of [
    /^(New Game|Yeni oyun)/i,
    /^(Free seat|Yeri boşalt)/i,
    /^(Draw on the table|Masaya çiz)/i,
    /^(Start a ready check|Hazır kontrolü)/i,
    /^(Saved games|Kayıtlı oyunlar)/i,
  ])
    await expect(items.filter({ hasText: name })).toHaveCount(0);
  await ayse.keyboard.press("Escape");

  // a bot plays on for him, till someone else comes
  await leave(bora);
  await expect.poll(async () => (await two(ayse))[1], GONE).not.toBe("B");
  const can = await join(browser, info, "yat-31", "Can");
  await expect.poll(() => two(ayse), NET).toEqual(["A", "C"]);
  await expect.poll(async () => (await yacht(can))?.id, NET).toBe(id);
  const now = await yacht(can);
  expect(now.cards.filter(Boolean)).toHaveLength(2);
});

test("a full public table says so, and where the next one is", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "okey-41", "Ayşe");
  await expect
    .poll(async () => (await okey(ayse))?.players[0]?.user?.name, NET)
    .toBe("Ayşe");
  await ayse.evaluate(async () => {
    const { AMERICANO } = await import("/src/Components/Okey/rulesets.js");
    const setup = { ...AMERICANO, seats: 2 };
    window.okey.set({ ...window.okey.get(), setup });
  });
  const bora = await join(browser, info, "okey-41", "Bora");
  await expect
    .poll(
      async () =>
        (await okey(ayse)).players.map((p) => p.user?.name).filter(Boolean),
      NET,
    )
    .toEqual(["Ayşe", "Bora"]);
  const can = await join(browser, info, "okey-41", "Can");
  await can
    .getByRole("button", { name: /^(Next table|Sıradaki masa)$/ })
    .click(NET);
  await expect(can).toHaveURL(URL_AT("okey-42"));
  await expect
    .poll(async () => (await okey(can))?.players[0]?.user?.name, NET)
    .toBe("Can");
  // and another game's in the menu leaves for its public table, Ayşe's as it
  // was
  await siteMenu(can).click();
  await can
    .locator(".site-menu .games")
    .getByRole("button", { name: "Mangala" })
    .click();
  await expect(can).toHaveURL(URL_AT("mangala"), NET);
  expect((await okey(bora)).players[0].user.name).toBe("Ayşe");
});

test("at a public Okey table whoever comes plays a bot's hand on", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "okey-51", "Ayşe");
  await expect
    .poll(async () => (await okey(ayse))?.players[0]?.user?.name, NET)
    .toBe("Ayşe");
  await ayse.evaluate(async () => {
    const okey = await import("/src/Components/Okey/okey.js");
    const { seatBot } = await import("/src/Components/Okey/bot.js");
    const { AMERICANO } = await import("/src/Components/Okey/rulesets.js");
    sessionStorage.setItem("botPace", "9999999");
    let s = window.okey.get();
    const { userKey } = s.players[0];
    for (const seat of [2, 3, 4]) s = seatBot(s, seat, userKey);
    window.okey.set(okey.startGame(s, undefined, AMERICANO));
  });
  await expect.poll(async () => (await okey(ayse)).gameState).toBe("play");
  const names = async (page) =>
    ((await okey(page))?.players ?? []).map((p) =>
      p.user?.bot ? "bot" : p.user?.name,
    );
  const bora = await join(browser, info, "okey-51", "Bora");
  await expect.poll(() => names(ayse), NET).toContain("Bora");
  await expect.poll(() => names(bora), NET).toContain("Bora");
  const { gameState, players } = await okey(bora);
  expect(gameState).toBe("play");
  const seat = players.findIndex((p) => p.user?.name === "Bora");
  const { hand } = players[seat];
  expect(hand.filter(Boolean).length).toBeGreaterThan(0);
  // gone, a bot has it, the hand as it was
  await leave(bora);
  await expect
    .poll(async () => (await okey(ayse)).players[seat].user?.bot, GONE)
    .toBeTruthy();
  expect((await okey(ayse)).players[seat].hand).toEqual(hand);
});

test("☰ leads to the public table of the room's game, and there to none", async ({
  browser,
}, info) => {
  const page = await enter(browser, info, room("open"), "tictactoe", "Ayşe");
  const anyone = page.locator(".site-menu .anyone a");
  await siteMenu(page).click();
  await expect(anyone).toHaveAttribute("href", "/tictactoe");
  await anyone.click();
  await expect(page).toHaveURL(URL_AT("tictactoe"));
  await expect(page.locator(".tb-plate").first()).toBeVisible(NET);
  await siteMenu(page).click();
  await expect(page.locator(".site-menu .here")).toBeVisible();
  await expect(anyone).toHaveCount(0);
});

test("each name's table plays its own way, or in its language", async ({
  browser,
}, info) => {
  for (const [code, game, mode] of [
    ["dama-61", "backgammon", "dama"],
    ["superxox-61", "tictactoe", "super"],
    ["kelime-61", "wordtiles", "tr"],
    ["wordtiles-61", "wordtiles", "en"],
  ]) {
    const page = await join(browser, info, code, "Ayşe");
    await expect(
      page.locator(".tb-plate").filter({ hasText: "Ayşe" }),
    ).toBeVisible(NET);
    await page.getByRole("button", { name: BOT }).first().click();
    const start = page.getByRole("button", { name: START });
    if (game === "wordtiles") await start.click();
    await expect
      .poll(() => page.evaluate((g) => window[g]?.get()?.mode, game), NET)
      .toBe(mode);
  }
});

test("at a public drawing table a stranger's guess shows only if it's a word there is, and a drawer gone is skipped", async ({
  browser,
}, info) => {
  const state = (page) => page.evaluate(() => window.drawguess?.get());
  const ayse = await join(browser, info, "cizbil-61", "Ayşe");
  await expect(plate(ayse, 0)).toContainText("Ayşe", NET);
  const bora = await join(browser, info, "cizbil-61", "Bora");
  await expect(plate(ayse, 1)).toContainText("Bora", NET);
  await ayse.getByRole("button", { name: START }).click();
  await ayse.locator(".dg-pick button").first().click();
  const guess = bora.locator(".dg-guess input");
  await guess.fill("qwxq");
  await guess.press("Enter");
  await expect(ayse.locator(".dg-said")).toContainText("…", NET);
  await expect(ayse.locator(".dg-said")).not.toContainText("qwxq");
  // back to picking, and she's gone: his turn, no bot in her seat
  await ayse.evaluate(() => {
    const game = window.drawguess.get();
    window.drawguess.set({ ...game, phase: "pick", word: null });
  });
  await expect.poll(async () => (await state(bora)).phase, NET).toBe("pick");
  await leave(ayse);
  await expect.poll(async () => (await state(bora)).turn, GONE).toBe(1);
  await expect(bora.locator(".dg-pick button")).toHaveCount(3);
  await expect(plate(bora, 0)).not.toContainText("Bot");
});

// a page with a relay's login, as the site's /api/turn gives it, keeping each
// connection it makes to look into
const relayed = (iceServers) => {
  const real = window.fetch;
  window.fetch = (url, ...more) =>
    url === "/api/turn"
      ? Promise.resolve(Response.json({ iceServers }))
      : real(url, ...more);
  window.peers = [];
  window.RTCPeerConnection = class extends RTCPeerConnection {
    constructor(...all) {
      super(...all);
      window.peers.push(this);
    }
  };
};
// what a page's connections go by, and each address it gave the other: the
// kinds of them all ("host" its own, "srflx" its router's, "relay")
const ways = (page) =>
  page.evaluate(async () => {
    const live = window.peers.filter((p) => p.connectionState === "connected");
    const by = await Promise.all(
      live.map(async (peer) => {
        const stats = [...(await peer.getStats()).values()];
        const pair = stats.find(
          (s) => s.type === "candidate-pair" && s.nominated,
        );
        return stats.find((s) => s.id === pair?.localCandidateId)
          ?.candidateType;
      }),
    );
    const given = window.peers.flatMap((p) =>
      [
        ...(p.localDescription?.sdp ?? "").matchAll(
          /^a=candidate.* typ (\w+)/gm,
        ),
      ].map(([, kind]) => kind),
    );
    return {
      live: live.length,
      by: [...new Set(by)],
      given: [...new Set(given)],
    };
  });

test("at a public table two meet and talk through the relay alone, a voice call for those who join it, whoever's in it a tap to mute @sizes", async ({
  browser,
}, info) => {
  // a table for each size
  const at = `yacht-${60 + ["phone", "small-phone"].indexOf(info.project.name)}`;
  const relay = await startRelay();
  const pages = [];
  for (const name of ["Ayşe", "Bora"])
    pages.push(await join(browser, info, at, name, relayed, relay));
  const [ayse, bora] = pages;
  await expect.poll(() => plate(ayse, 1).innerText(), NET).toContain("Bora");
  for (const page of pages)
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => {
        const sound = new AudioContext();
        const tone = sound.createOscillator();
        const out = sound.createMediaStreamDestination();
        tone.connect(out);
        tone.start();
        return out.stream;
      };
    });
  const press = async (page, name) => {
    if (!(await page.locator(".talk").count()))
      await page.locator('[data-talk="own"]').click();
    await page.locator(".talk .call").getByRole("button", { name }).click();
  };
  // still no voice messages
  await press(ayse, /^(Start a voice call|Sesli görüşme başlat)$/);
  await expect(ayse.locator(".talk .mic")).toHaveCount(0);
  const his = bora.locator("audio[data-call]");
  await expect(his).toHaveCount(0);
  await press(bora, /^(Join the voice call|Sesli görüşmeye katıl)$/);
  const heard = (page) =>
    page.evaluate(() => {
      const audio = document.querySelector("audio[data-call]");
      return !!audio?.srcObject && audio.currentTime > 0 && !audio.muted;
    });
  await expect.poll(() => heard(ayse), NET).toBe(true);
  await expect.poll(() => heard(bora), NET).toBe(true);
  // the table's connection and the call's: neither learns the other's address
  for (const page of pages)
    await expect
      .poll(() => ways(page), NET)
      .toEqual({ live: 2, by: ["relay"], given: ["relay"] });
  // her name's row in the list of who's here
  await bora.locator(".talk .to").click();
  const mute = bora.locator(".talk .whom .mute");
  await mute.click();
  await expect.poll(() => heard(bora)).toBe(false);
  expect(await heard(ayse)).toBe(true);
  await mute.click();
  await expect.poll(() => heard(bora)).toBe(true);
});
