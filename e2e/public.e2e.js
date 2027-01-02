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
// who a page's player is at a public table: the name picked for them, not
// the one they typed (publicRooms.js)
const alias = (page) =>
  page.evaluate(async () => {
    const { useAuthStore } = await import("/src/hooks/useStore.js");
    return useAuthStore.getState().currentUser.name;
  });

test("whoever opens a game's name takes a bot's seat there, and a bot theirs once they're gone", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "yat-31", "Ayşe");
  await expect(ayse).toHaveURL(URL_AT("yacht-31"));
  // under a name picked for her, her own kept for the rooms by a link, and
  // not hers to change here
  const a = await alias(ayse);
  expect(a).not.toBe("Ayşe");
  await expect(plate(ayse, 0)).toContainText(a, NET);
  await expect(plate(ayse, 0)).not.toContainText("Ayşe");
  expect(
    await ayse.evaluate(
      () => JSON.parse(localStorage.getItem("user")).state.currentUser.name,
    ),
  ).toBe("Ayşe");
  await siteMenu(ayse).click();
  await expect(ayse.locator(".site-menu .here .me")).toContainText(a);
  await expect(ayse.locator(".site-menu .here .rename")).toHaveCount(0);
  await ayse.keyboard.press("Escape");
  await plate(ayse, 1).getByRole("button", { name: BOT }).click();
  await drawn(ayse);
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => yacht(ayse), NET).toBeTruthy();
  const { id } = await yacht(ayse);

  const bora = await join(browser, info, "yat-31", "Bora");
  const b = await alias(bora);
  await expect.poll(async () => (await yacht(bora))?.id, NET).toBe(id);
  // two in it still, the bot's column his
  const heads = (page) =>
    page.locator(".yt-sheet").first().locator(".tb-face").allInnerTexts();
  const two = async (page) => (await heads(page)).slice(0, 2).map((l) => l[0]);
  await expect.poll(() => two(ayse), NET).toEqual([a[0], b[0]]);
  await expect.poll(() => two(bora), NET).toEqual([a[0], b[0]]);
  await expect(bora.getByText("Ayşe")).toHaveCount(0);
  expect((await yacht(ayse)).cards.filter(Boolean)).toHaveLength(2);
  // she can send him a reaction, but writes and says nothing, and there's
  // no voice call
  await ayse.locator('[data-talk="own"]').click();
  await expect(ayse.locator(".talk .reactions button")).toHaveCount(6);
  await expect(ayse.locator(".talk .call")).toHaveCount(0);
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
  await expect(ayse.locator(".talk .mic")).toHaveCount(0);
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
  await expect.poll(async () => (await two(ayse))[1], GONE).not.toBe(b[0]);
  const can = await join(browser, info, "yat-31", "Can");
  const c = await alias(can);
  await expect.poll(() => two(ayse), NET).toEqual([a[0], c[0]]);
  await expect.poll(async () => (await yacht(can))?.id, NET).toBe(id);
  const now = await yacht(can);
  expect(now.cards.filter(Boolean)).toHaveLength(2);
});

test("a full public table says so, and where the next one is", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "okey-41", "Ayşe");
  const a = await alias(ayse);
  await expect
    .poll(async () => (await okey(ayse))?.players[0]?.user?.name, NET)
    .toBe(a);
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
    .toEqual([a, await alias(bora)]);
  const can = await join(browser, info, "okey-41", "Can");
  await can
    .getByRole("button", { name: /^(Next table|Sıradaki masa)$/ })
    .click(NET);
  await expect(can).toHaveURL(URL_AT("okey-42"));
  await expect
    .poll(async () => (await okey(can))?.players[0]?.user?.name, NET)
    .toBe(await alias(can));
  // and another game's in the menu leaves for its public table, Ayşe's as it
  // was
  await siteMenu(can).click();
  await can
    .locator(".site-menu .games")
    .getByRole("button", { name: "Mangala" })
    .click();
  await expect(can).toHaveURL(URL_AT("mangala"), NET);
  expect((await okey(bora)).players[0].user.name).toBe(a);
});

test("at a public Okey table whoever comes plays a bot's hand on", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "okey-51", "Ayşe");
  await expect
    .poll(async () => (await okey(ayse))?.players[0]?.user?.name, NET)
    .toBe(await alias(ayse));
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
  const b = await alias(bora);
  await expect.poll(() => names(ayse), NET).toContain(b);
  await expect.poll(() => names(bora), NET).toContain(b);
  const { gameState, players, deal } = await okey(bora);
  expect(gameState).toBe("play");
  const seat = players.findIndex((p) => p.user?.name === b);
  const { hand } = players[seat];
  expect(hand.filter(Boolean).length).toBeGreaterThan(0);
  // gone, a bot has it, the hand as it was, the table under a new deal:
  // what his page writes from then on, only cut off, is no part of it
  // (sync.js's handed)
  await leave(bora);
  await expect
    .poll(async () => (await okey(ayse)).players[seat].user?.bot, GONE)
    .toBeTruthy();
  expect((await okey(ayse)).players[seat].hand).toEqual(hand);
  expect((await okey(ayse)).deal).not.toBe(deal);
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
      page.locator(".tb-plate").filter({ hasText: await alias(page) }),
    ).toBeVisible(NET);
    await page.getByRole("button", { name: BOT }).first().click();
    const start = page.getByRole("button", { name: START });
    if (game === "wordtiles") await start.click();
    await expect
      .poll(() => page.evaluate((g) => window[g]?.get()?.mode, game), NET)
      .toBe(mode);
  }
});

// a room by a link: a code as the site makes them
const PRIVATE = /\/[\w-]{4}$/;
const playing = (page) =>
  page.evaluate(async () => {
    const { usePlaying } = await import("/src/Components/HowToPlay.jsx");
    return usePlaying.getState().mode;
  });

test("a game played in its players' own words or lines has no public table: its name opens a new private room at it, each their own", async ({
  browser,
}, info) => {
  const urls = [];
  for (const [code, name, mode] of [
    ["cizbil", /Draw and guess|Çiz ve bil/, "tr"],
    ["drawandguess-61", /Draw and guess|Çiz ve bil/, "en"],
    ["isimsehir-2", /Name, city, animal|İsim şehir hayvan/, "tr"],
    ["NameCity", /Name, city, animal|İsim şehir hayvan/, "en"],
    // the same name again: another room
    ["cizbil", /Draw and guess|Çiz ve bil/, "tr"],
  ]) {
    const page = await join(browser, info, code, "Ayşe");
    await expect(page).toHaveURL(PRIVATE);
    urls.push(page.url());
    // a room by a link, as any: her own name, words to say, and no way to a
    // public table of it
    await expect(
      page.locator(".tb-plate").filter({ hasText: "Ayşe" }),
    ).toBeVisible(NET);
    await expect.poll(() => playing(page), NET).toBe(mode);
    await page.locator('[data-talk="own"]').click();
    await expect(page.locator(".talk input")).toHaveAttribute(
      "placeholder",
      /Say something|Bir şey söyle/,
    );
    await page.keyboard.press("Escape");
    await siteMenu(page).click();
    await expect(page.locator(".site-menu .games .active")).toContainText(name);
    await expect(page.locator(".site-menu .here .rename")).toHaveCount(1);
    await expect(page.locator(".site-menu .anyone")).toHaveCount(0);
    await page.context().close();
  }
  expect(new Set(urls).size).toBe(urls.length);

  // picked in a public table's ☰, it's a room of one's own too
  const page = await join(browser, info, "yacht-72", "Ayşe");
  await siteMenu(page).click();
  await page
    .locator(".site-menu .games")
    .getByRole("button", { name: /^(Name, city, animal|İsim şehir hayvan)/ })
    .click();
  await expect(page).toHaveURL(PRIVATE, NET);
  await expect(
    page.locator(".tb-plate").filter({ hasText: "Ayşe" }),
  ).toBeVisible(NET);
});

test("at a public Hangman table the word is one the word list has, and one that isn't, written in by another page, is given back", async ({
  browser,
}, info) => {
  const state = (page) => page.evaluate(() => window.hangman?.get());
  const set = (page, more) =>
    page.evaluate((more) => {
      const g = window.hangman.get();
      const last = { n: g.last.n + 1, kind: "word" };
      window.hangman.set({ ...g, last, ...more });
    }, more);
  const ayse = await join(browser, info, "hangman-71", "Ayşe");
  await expect(
    ayse.locator(".tb-plate").filter({ hasText: await alias(ayse) }),
  ).toBeVisible(NET);
  const bora = await join(browser, info, "hangman-71", "Bora");
  // two sat down: the game's there
  for (const page of [ayse, bora])
    await expect
      .poll(async () => (await state(page))?.players.every(Boolean), NET)
      .toBe(true);
  await set(ayse, { thinks: 0, turn: 0, word: null, tried: [], winner: null });
  // letters that are no word aren't one to think of
  const think = ayse.locator(".hm-think input");
  await think.fill("qwxq");
  // again till it's told: the word list may still be on its way
  await expect(async () => {
    await ayse.locator(".hm-think button").click();
    await expect(
      ayse.getByText(/QWXQ (isn't in the word list|kelime listesinde yok)/),
    ).toBeVisible({ timeout: 1000 });
  }).toPass(NET);
  expect((await state(ayse)).word).toBeNull();
  await think.fill("tea");
  await ayse.locator(".hm-think button").click();
  const key = (l) =>
    bora.locator(".hm-keys button").filter({ hasText: new RegExp(`^${l}$`) });
  await expect(key("T")).toBeEnabled(NET);
  await key("T").click();
  await expect(bora.locator(".hm-letter")).toHaveText(["T"]);

  // her page changed to write her own in: his gives it back, hers to think
  // of again, and shows none of it
  const { n } = (await state(bora)).last;
  await set(ayse, { word: "qwxq", tried: ["q", "w", "x"], turn: 1 });
  await expect
    .poll(async () => {
      const { word, turn, last } = await state(bora);
      return { word, turn, more: last.n > n + 1 };
    }, NET)
    .toEqual({ word: null, turn: 0, more: true });
  await expect(bora.locator(".hm-letter")).toHaveCount(0);
  await expect(think).toBeVisible();
  // nor as a game already over, its word for all to see
  await set(ayse, { word: "seniseviyorum", turn: null, winner: { seat: 0 } });
  await expect.poll(async () => (await state(bora)).turn, NET).toBeNull();
  await drawn(bora);
  await expect(bora.locator(".hm-letter")).toHaveCount(0);
  await expect(bora.getByText(/seniseviyorum/i)).toHaveCount(0);
});

test("at a public Word tiles table a row of letters the word list hasn't, written in by another page, shows as blanks", async ({
  browser,
}, info) => {
  const state = (page) => page.evaluate(() => window.wordtiles?.get());
  const ayse = await join(browser, info, "wordtiles-71", "Ayşe");
  await expect(
    ayse.locator(".tb-plate").filter({ hasText: await alias(ayse) }),
  ).toBeVisible(NET);
  await ayse.getByRole("button", { name: BOT }).first().click();
  await ayse.getByRole("button", { name: START }).click();
  await expect.poll(() => state(ayse), NET).toBeTruthy();
  // her page changed to write on the board: a word there is over the
  // middle, and one of her own in a corner, said to have been played
  await ayse.evaluate(() => {
    const g = window.wordtiles.get();
    const board = [...g.board];
    const middle = (board.length - 1) / 2;
    [..."cat"].forEach((l, i) => (board[middle - 1 + i] = l));
    [..."xyzq"].forEach((l, i) => (board[i] = l));
    const moves = [...g.moves, { seat: 0, points: 5, words: ["xyzq"] }];
    const last = { ...g.last, n: g.last.n + 1 };
    window.wordtiles.set({ ...g, board, moves, last });
  });
  const bora = await join(browser, info, "wordtiles-71", "Bora");
  await expect.poll(async () => (await state(bora))?.board[0], NET).toBe("x");
  for (const page of [bora, ayse]) {
    await drawn(page);
    const faces = page.locator(".wt-board .wt-tile b");
    await expect
      .poll(async () => (await faces.allInnerTexts()).sort().join(""), NET)
      .toBe("ACT★★★★");
    await expect(page.getByText("XYZQ")).toHaveCount(0);
  }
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

test("at a public table two meet through the relay alone, with no voice call, and nothing of its own another page sends is taken @sizes", async ({
  browser,
}, info) => {
  // a table for each size
  const at = `yacht-${60 + ["phone", "small-phone"].indexOf(info.project.name)}`;
  const relay = await startRelay();
  const pages = [];
  for (const name of ["Ayşe", "Bora"])
    pages.push(await join(browser, info, at, name, relayed, relay));
  const [ayse, bora] = pages;
  const a = await alias(ayse);
  await expect
    .poll(() => plate(ayse, 1).innerText(), NET)
    .toContain(await alias(bora));
  // no call to start, no voice message to hold for
  for (const page of pages) {
    await page.locator('[data-talk="own"]').click();
    await expect(page.locator(".talk .reactions button")).toHaveCount(6);
    await expect(page.locator(".talk .call")).toHaveCount(0);
    await expect(page.locator(".talk .mic")).toHaveCount(0);
    await page.keyboard.press("Escape");
  }
  // the table's connection, the only one: neither learns the other's address
  for (const page of pages)
    await expect
      .poll(() => ways(page), NET)
      .toEqual({ live: 1, by: ["relay"], given: ["relay"] });

  // her page changed to send what it likes down the line: words, a voice
  // message, a call's offer, and a reaction under a name she typed. Again
  // till he hears the reaction: his may still be opening the channel
  const his = await bora.evaluate(() => window.room.me());
  await expect(async () => {
    await ayse.evaluate(async (to) => {
      const { straight } = await import("/src/Components/Talk.jsx");
      const { useAuthStore } = await import("/src/hooks/useStore.js");
      const user = useAuthStore.getState().currentUser.id;
      const say = (what) =>
        straight.send({ by: 0, user, from: { name: "merhaba" }, ...what });
      say({ text: "merhaba" });
      say({ clip: { type: "audio/mp4", secs: 2, data: "AAAA" } });
      const pc = new RTCPeerConnection();
      pc.addTransceiver("audio");
      await pc.setLocalDescription();
      const { type, sdp } = pc.localDescription;
      straight.send({
        call: { from: window.room.me(), to, sdp: { type, sdp } },
      });
      say({ text: "👍" });
    }, his);
    await expect(bora.locator(".said.reaction").first()).toHaveText("👍", {
      timeout: 1500,
    });
  }).toPass(NET);
  const heard = await bora.evaluate(
    () => JSON.parse(sessionStorage.getItem("talk")).list,
  );
  expect(heard.length).toBeGreaterThan(0);
  for (const { text, clip, from } of heard)
    expect({ text, clip, name: from.name }).toEqual({ text: "👍", name: a });
  await expect(bora.getByText("merhaba")).toHaveCount(0);
  // no line made for a call, and nothing to hear one by
  expect(await bora.evaluate(() => window.peers.length)).toBe(1);
  await expect(bora.locator("audio[data-call]")).toHaveCount(0);
});

test("at a public table a reaction is the player's whose page sent it, whoever it says it's from, and a mute holds", async ({
  browser,
}, info) => {
  const pages = [];
  for (const name of ["Ayşe", "Bora", "Can"])
    pages.push(await join(browser, info, "yacht-75", name));
  const [ayse, bora, can] = pages;
  for (const page of pages)
    await expect
      .poll(
        async () =>
          Object.keys(await page.evaluate(() => window.room.peers())).length,
        NET,
      )
      .toBe(2);
  const me = (page) =>
    page.evaluate(async () => {
      const { useAuthStore } = await import("/src/hooks/useStore.js");
      return useAuthStore.getState().currentUser;
    });
  const [a, c] = [await me(ayse), await me(can)];
  // Can's page, changed to say it's Ayşe's, and from her seat
  const pose = (text) =>
    can.evaluate(
      async ([user, text]) => {
        const { straight } = await import("/src/Components/Talk.jsx");
        straight.send({ by: 0, user, from: { name: "merhaba" }, text });
      },
      [a.id, text],
    );
  const heard = (page) =>
    page.evaluate(() =>
      (JSON.parse(sessionStorage.getItem("talk"))?.list ?? []).map((m) => [
        m.text,
        m.user,
        m.from.name,
      ]),
    );
  for (const page of [bora, ayse])
    await expect(async () => {
      await pose("👍");
      expect((await heard(page)).length).toBeGreaterThan(0);
    }).toPass(NET);
  for (const page of [bora, ayse])
    for (const said of await heard(page))
      expect(said).toEqual(["👍", c.id, c.name]);
  // muted, he can't be heard as anyone
  await bora.evaluate(async (id) => {
    const { useMuted } = await import("/src/hooks/useStore.js");
    useMuted.getState().toggle(id);
  }, c.id);
  const before = (await heard(bora)).length;
  const hers = (await heard(ayse)).length;
  await pose("😂");
  await expect.poll(async () => (await heard(ayse)).length).toBe(hers + 1);
  await bora.waitForTimeout(300);
  expect(await heard(bora)).toHaveLength(before);
});

test("at a public Okey table a name its page wrote in is never shown", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "okey-71", "Ayşe");
  const a = await alias(ayse);
  await expect
    .poll(async () => (await okey(ayse))?.players[0]?.user?.name, NET)
    .toBe(a);
  // her page changed to put words where her name goes
  await ayse.evaluate(() => {
    const s = window.okey.get();
    const players = s.players.map((p) =>
      p.user ? { ...p, user: { ...p.user, name: "merhaba dünya" } } : p,
    );
    window.okey.set({ ...s, players });
  });
  const bora = await join(browser, info, "okey-71", "Bora");
  await expect
    .poll(
      async () =>
        (await okey(bora))?.players.map((p) => p.user?.name).filter(Boolean),
      NET,
    )
    .toEqual([a, await alias(bora)]);
  await expect(
    bora.locator(".name").filter({ hasText: a }).first(),
  ).toBeVisible();
  for (const page of [ayse, bora])
    await expect(page.getByText(/merhaba|Ayşe/)).toHaveCount(0);

  // nor a name for the rules: none to type there, and one written in reads
  // as no one's
  await ayse.evaluate(async () => {
    const { AMERICANO } = await import("/src/Components/Okey/rulesets.js");
    // the rounds' names and the table's line too
    const rounds = AMERICANO.rounds.map((r) => ({ ...r, name: "merhaba el" }));
    const setup = { ...AMERICANO, id: "x1", name: "merhaba kurallar", rounds };
    window.okey.set({ ...window.okey.get(), setup, message: "merhaba masa" });
  });
  for (const page of [bora, ayse]) {
    await expect(page.locator(".start-game")).toHaveText(
      /^(Start Custom|Özel başlat)$/,
      NET,
    );
    await page.getByRole("button", { name: MENU }).click();
    await page.getByRole("button", { name: /^(Rules|Kurallar)$/ }).click();
    await expect(page.locator(".ruleset option:checked")).toHaveText(
      /^(Custom|Özel)$/,
    );
    await expect(page.locator(".settings .start")).toBeVisible();
    await expect(page.locator(".settings p.inline")).toHaveCount(0);
    await expect(page.getByText(/merhaba/)).toHaveCount(0);
    await page.keyboard.press("Escape");
  }
});

// a page changed to put words where its game has numbers, names or none
test("at a public table what another page writes into the game is read as its game's own", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "mahjong-71", "Ayşe");
  const bora = await join(browser, info, "mahjong-71", "Bora");
  for (const page of [ayse, bora])
    await expect(page.locator(".tb-plate").first()).toBeVisible(NET);
  await ayse.evaluate(async () => {
    const { newGame } = await import("/src/Components/Mahjong/rules.js");
    const s = { ...newGame(null, ["a", "b", "c", "d"]), id: "k3j2" };
    window.mahjong.set({
      ...s,
      score: ["merhaba", 5551234567, 3, 4],
      rows: [
        {
          dealer: 0,
          points: ["merhaba", 5551234567, 0, 0],
          by: 0,
          from: null,
          faan: 3,
          what: [["merhaba", 3]],
        },
      ],
    });
  });
  for (const page of [ayse, bora]) {
    await expect
      .poll(() => page.evaluate(() => window.mahjong.get().score[2]), NET)
      .toBe(3);
    await expect(
      page.locator(".tb-table, .table, #root").first(),
    ).toBeVisible();
    await expect(page.getByText(/merhaba|5551234567/)).toHaveCount(0);
  }
});

test("a room grown past what one message holds, 256 KB, is there for whoever joins, and each hears the other", async ({
  browser,
}, info) => {
  const said = (page, k) => page.evaluate((k) => window.yacht?.map.get(k), k);
  const says = (page, k) => page.evaluate((k) => window.yacht.map.set(k, 1), k);
  const ayse = await join(browser, info, "yacht-77", "Ayşe");
  await expect.poll(() => said(ayse, "seat-0"), NET).toBeTruthy();
  await ayse.evaluate(() => {
    for (let i = 0; i < 50; i++)
      window.yacht.map.set(`x${i}`, "ç".repeat(10000));
  });
  await says(ayse, "hers");
  const bora = await join(browser, info, "yacht-77", "Bora");
  await expect.poll(() => said(bora, "hers"), NET).toBe(1);
  // and one write as long
  await bora.evaluate(() => window.yacht.map.set("x", "ç".repeat(500_000)));
  await says(bora, "his");
  await expect.poll(() => said(ayse, "his"), NET).toBe(1);
  // (a string where no game writes one is read as none, publicRooms.js)
  const long = await ayse.evaluate(() => window.yacht.map.toJSON().x?.length);
  expect(long).toBe(500_000);
});

test("a public table whose game crashes is kept for two tries, then started afresh for everyone", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "yacht-76", "Ayşe");
  const bora = await join(browser, info, "yacht-76", "Bora");
  const has = (page, key) =>
    page.evaluate((k) => window.yacht?.map.get(k) !== undefined, key);
  for (const page of [ayse, bora])
    await expect.poll(() => has(page, "seat-1"), NET).toBe(true);
  // one that passes for a game, till it's drawn
  await ayse.evaluate(() =>
    window.yacht.map.set("game", {
      id: "k3j2",
      players: ["a", "b", null, null, null, null],
      last: { n: 1 },
      turn: 0,
    }),
  );
  const plate = (page) => page.locator("#error-page");
  const again = (page) =>
    page.getByRole("button", { name: /^(Try again|Tekrar|Yeniden dene)$/ });
  const says = (page) => plate(page).locator("p");
  const last = /^(It keeps going wrong|Hep bozuluyor)/;
  for (const page of [ayse, bora]) await expect(plate(page)).toBeVisible(NET);
  await expect(says(bora)).not.toHaveText(last);
  await again(bora).click();
  await drawn(bora);
  await expect(says(bora)).not.toHaveText(last);
  // a reload is a try too
  await bora.reload();
  await expect(says(bora)).toHaveText(last, NET);
  expect(await has(bora, "game")).toBe(true);
  await again(bora).click();
  await expect(plate(bora)).toHaveCount(0);
  await expect.poll(() => has(ayse, "game"), NET).toBe(false);
  // whoever's still at the crash has the new one with a try
  await again(ayse).click();
  await expect(plate(ayse)).toHaveCount(0);
  for (const page of [ayse, bora])
    await expect
      .poll(
        async () => [await has(page, "seat-0"), await has(page, "seat-1")],
        NET,
      )
      .toEqual([true, true]);
  await bora.getByRole("button", { name: START }).click();
  await expect.poll(() => has(ayse, "game"), NET).toBe(true);
  await expect(plate(ayse)).toHaveCount(0);
});

test("at a public table a game or a deal written in without what one has leaves the table standing, and playable", async ({
  browser,
}, info) => {
  const crashed = (page) =>
    page.getByRole("button", { name: /^(Try again|Tekrar dene)$/ });
  const ayse = await join(browser, info, "sudoku-73", "Ayşe");
  const bora = await join(browser, info, "sudoku-73", "Bora");
  const sudoku = (page) => page.evaluate(() => window.sudoku?.map.get("game"));
  await expect(
    bora.locator(".tb-table, .tb-lobby, .tb-plate").first(),
  ).toBeVisible(NET);
  for (const [key, value] of [
    ["game", 5],
    ["game", {}],
    ["does-0", { list: 5 }],
    ["seat-3", 5],
  ])
    await ayse.evaluate(([k, v]) => window.sudoku.map.set(k, v), [key, value]);
  await ayse.evaluate(() => window.sudoku.map.set("said", 1));
  await expect
    .poll(() => bora.evaluate(() => window.sudoku.map.get("said")), NET)
    .toBe(1);
  await drawn(bora);
  for (const page of [ayse, bora]) await expect(crashed(page)).toHaveCount(0);
  await bora.getByRole("button", { name: START }).click();
  await expect
    .poll(async () => !!(await sudoku(ayse))?.players, NET)
    .toBe(true);

  const ece = await join(browser, info, "okey-73", "Ece");
  const can = await join(browser, info, "okey-73", "Can");
  await expect
    .poll(async () => (await okey(can))?.players.length, NET)
    .toBeTruthy();
  await ece.evaluate(() => {
    const { map } = window.okey;
    map.set("x1/seats", [{ id: 1 }]);
    map.set("deal", "x1");
  });
  await expect
    .poll(() => can.evaluate(() => window.okey.map.get("deal")), NET)
    .toBe("x1");
  await drawn(can);
  for (const page of [ece, can]) await expect(crashed(page)).toHaveCount(0);
  await expect.poll(async () => (await okey(can))?.deal).toBe("lobby");
});

test("a public table's game takes no place among this device's saves", async ({
  browser,
}, info) => {
  const kept = [{ room: "k7qp", at: 1, game: "g1", code: "x" }];
  const page = await join(
    browser,
    info,
    "yacht-74",
    "Ayşe",
    (saves) => localStorage.setItem("yacht-save", JSON.stringify(saves)),
    kept,
  );
  await plate(page, 1).getByRole("button", { name: BOT }).click();
  await drawn(page);
  await page.getByRole("button", { name: START }).click();
  await expect.poll(() => yacht(page), NET).toBeTruthy();
  await page.evaluate(() => {
    const g = window.yacht.get();
    window.yacht.set({
      ...g,
      last: { ...g.last, n: g.last.n + 1, kind: "roll" },
    });
  });
  // kept a second after the last change, where it's kept
  await page.waitForTimeout(1500);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("yacht-save"))),
  ).toEqual(kept);
});

test("at a public table a roll of nobody, written in by another page, is none, and the table goes on", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "chess-72", "Ayşe");
  const bora = await join(browser, info, "chess-72", "Bora");
  const chess = (page) => page.evaluate(() => window.chess?.get());
  await expect.poll(async () => (await chess(bora))?.turn, NET).toBe(0);
  await ayse.evaluate(() => {
    const { map } = window.chess;
    const who = [0, 1].map((i) => map.get(`seat-${i}`).id).join();
    map.set("roll", { id: 1, who, seats: [] });
  });
  // worked out for ever, neither page would answer
  for (const page of [bora, ayse])
    await expect
      .poll(() => page.evaluate(() => window.chess.map.has("roll")), NET)
      .toBe(true);
  await expect.poll(async () => (await chess(bora)).turn).toBe(0);
});

test("at a public word search the words are the list's, and what's laid between them isn't shown", async ({
  browser,
}, info) => {
  const ayse = await join(browser, info, "wordsearch-71", "Ayşe");
  const bora = await join(browser, info, "wordsearch-71", "Bora");
  for (const page of [ayse, bora])
    await expect(page.locator(".tb-plate").first()).toBeVisible(NET);
  await ayse.evaluate(async () => {
    const { newGame } = await import("/src/Components/WordSearch/rules.js");
    const ids = window.wordsearch.get()?.players ?? [window.room.me()];
    const game = { ...newGame(null, ids, "en"), id: "k3j2" };
    const grid = game.grid.map((l, i) => (i < 11 ? "merhabaisim"[i] : l));
    const words = [...game.words.slice(0, 9), "merhabalar"];
    window.wordsearch.set({ ...game, grid, words });
  });
  for (const page of [ayse, bora]) {
    await expect(page.locator(".ws-words li").first()).toBeVisible(NET);
    await expect(page.locator(".ws-words")).not.toContainText(/merhabalar/i);
    const row = await page.locator(".ws-grid").innerText();
    expect(row.replace(/\s/g, "").toLowerCase()).not.toMatch(/^merhabaisim/);
  }
});
