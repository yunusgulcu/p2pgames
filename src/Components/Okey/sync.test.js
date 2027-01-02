import { afterEach, expect, test, vi } from "vitest";
import { AMERICANO, PRESETS } from "./rulesets";
import * as Y from "yjs";
import {
  handed,
  readState,
  replaceState,
  said,
  tile,
  unnamed,
  writeState,
} from "./sync";
import { tiles } from "./game";
import * as okey from "./okey";
import { seatBot, step } from "./bot";

afterEach(() => vi.unstubAllGlobals());

// a lobby as another page wrote it, its rules under a name of its own
const typed = { ...AMERICANO, id: "x1", name: "words of my own" };
const lobby = (setup, rules = null) =>
  new Map([
    ["lobby/seats", []],
    ["lobby/turn", { gameState: "start" }],
    ["lobby/drawPile", []],
    ["lobby/setup", setup],
    ["lobby/rules", rules],
  ]);

test("a room by a link reads its rules under the name they were given", () => {
  vi.stubGlobal("location", { pathname: "/k7qp" });
  expect(readState(lobby(typed)).setup).toBe(typed);
  expect(unnamed(typed)).toBe(typed);
});

test("a public table reads rules by a preset's own name or as Custom, and writes them so", () => {
  vi.stubGlobal("location", { pathname: "/okey" });
  const { setup, rules } = readState(lobby(typed, typed));
  expect(setup).toEqual({ ...typed, name: "Custom" });
  expect(rules.name).toBe("Custom");
  // a preset, changed or not, and under whatever name it came
  const changed = { ...AMERICANO, name: "more words", turnSeconds: 30 };
  expect(readState(lobby(changed)).setup).toEqual({
    ...changed,
    name: AMERICANO.name,
  });
  expect(readState(lobby(AMERICANO)).setup).toEqual(AMERICANO);
  // the same one each time it's read, and what a page writes
  expect(readState(lobby(typed)).setup).toBe(unnamed(typed));
  expect(unnamed(null)).toBeNull();
});

test("a tile is read by its id: its rank made from it, one that's no tile's refused", () => {
  const [red1] = tiles;
  expect(tile(red1)).toBe(red1);
  const fake = tiles.find((t) => t.rank === "👌");
  expect(tile(fake)).toBe(fake);
  expect(tile({ ...red1, rank: "<b>words</b>" })).toEqual(red1);
  expect(tile({ ...red1, rank: { a: 1 }, color: "url(x)", name: 5 })).toEqual(
    red1,
  );
  for (const id of [
    5,
    null,
    "merhaba",
    "red0-0",
    "red7",
    "red7-0 x",
    "pink7-0",
  ])
    expect(tile({ ...red1, id })).toBe(null);
  expect(tile(null)).toBe(null);
  expect(tile("red7-0")).toBe(null);
});

test("a game is read with its tiles checked, wherever they lie, and as it was where they're right", () => {
  const [a, b, c, d, e] = tiles;
  const bad = { id: "merhaba", rank: "words" };
  const game = (extra) =>
    new Map([
      ["lobby/seats", [{ id: 1 }]],
      [
        "lobby/turn",
        { okeyTile: a, finishTile: null, melds: [{ tiles: [b] }] },
      ],
      ["lobby/drawPile", [c]],
      ["lobby/hand-1", [d, null]],
      ["lobby/discard-1", [e]],
      ...extra,
    ]);
  const right = game([]);
  const s = readState(right);
  expect(s.okeyTile).toBe(a);
  expect(s.melds).toBe(right.get("lobby/turn").melds);
  expect(s.drawPile).toBe(right.get("lobby/drawPile"));
  expect(s.players[0].hand).toBe(right.get("lobby/hand-1"));
  expect(s.players[0].discardPile).toBe(right.get("lobby/discard-1"));

  const wrong = readState(
    game([
      [
        "lobby/turn",
        { okeyTile: bad, finishTile: bad, melds: [{ tiles: [b, bad] }] },
      ],
      ["lobby/drawPile", [bad, c, null]],
      ["lobby/hand-1", [bad, null, { ...d, rank: "words" }]],
      ["lobby/discard-1", "words"],
      ["lobby/inbox-1", [bad]],
    ]),
  );
  expect(wrong.okeyTile).toBe(null);
  expect(wrong.finishTile).toBe(null);
  expect(wrong.melds).toEqual([{ tiles: [b] }]);
  expect(wrong.drawPile).toEqual([c]);
  expect(wrong.players[0].hand).toEqual([null, null, d]);
  expect(wrong.players[0].discardPile).toEqual([]);
  expect(wrong.players[0].inbox).toEqual([]);
});

test("a public table's rounds go by the names their openings make, and rules with a setting of the wrong kind are the preset's", () => {
  vi.stubGlobal("location", { pathname: "/okey" });
  for (const preset of PRESETS) expect(unnamed(preset)).toEqual(preset);
  const rounds = AMERICANO.rounds.map((r) => ({ ...r, name: "words" }));
  expect(unnamed({ ...AMERICANO, id: "x1", rounds }).rounds).toEqual(
    AMERICANO.rounds,
  );
  for (const wrong of [
    { maxTakes: "words" },
    { catchPenalty: 1e9 },
    { partners: "words" },
    { rounds: "words" },
    { rounds: [{ name: "x", melds: [["kut", "words"]] }] },
    { rounds: [{ name: "x", opening: { points: "words", pairs: 5 } }] },
  ])
    expect(unnamed({ ...AMERICANO, ...wrong })).toBe(AMERICANO);
  expect(unnamed({ ...AMERICANO, id: "x1", seats: "words" })).toBe(PRESETS[0]);
});

test("a public table's line is one the game writes, of names picked or a bot's, or none", () => {
  const lines = [
    "",
    "Round 3: dealt again",
    "Wise Cat left",
    "Someone left",
    "🤖 Usta plays for Bilge Kedi",
    "Sly Fox called 🤖 Hemşo: +20",
    "Sly Fox finished round 2 ×4",
    "Sly Fox & 🤖 Abi win with -40",
    "Sly Fox & 🤖 Abi & Calm Owl win with 7",
    "🤖 Abi wins!",
    "Calm Owl changed the rules",
  ];
  const words = [
    "merhaba",
    "Wise Cat left merhaba",
    "merhaba left",
    "Wise Cat merhaba left",
    "Round merhaba: dealt again",
    5,
    { a: 1 },
  ];
  vi.stubGlobal("location", { pathname: "/okey" });
  for (const line of lines) expect(said(line)).toBe(line);
  for (const line of words) expect(said(line)).toBe("");
  expect(
    readState(new Map([...lobby(AMERICANO), ["lobby/message", "hi"]])).message,
  ).toBe("");
  vi.stubGlobal("location", { pathname: "/k7qp" });
  for (const line of words) expect(said(line)).toBe(line);
});

// Two pages, one cut off from the other: hers draws on her turn, the other's
// seats a bot for her, which plays her turn; then they hear each other again.
// Whichever page's writes come last (the higher id's), the table is the
// bot's, every tile in it once.
test.each([
  [1, 2],
  [2, 1],
])(
  "a seat handed to another page mid-round goes under a new deal, so what the page cut off wrote can't mix in (hers %i, the other's %i)",
  (hers, theirs) => {
    const page = (id) => {
      const doc = new Y.Doc();
      doc.clientID = id;
      return doc.getMap("okey");
    };
    const [a, b] = [page(hers), page(theirs)];
    const pass = (from, to) =>
      Y.applyUpdate(to.doc, Y.encodeStateAsUpdate(from.doc));
    let s = okey.initialState;
    for (const id of [1, 2, 3, 4])
      s = okey.sit(s, id, { id: `u${id}`, name: `P${id}` }, 22);
    // the starter's turn played, the next player's begun: hers, her page 11
    s = okey.startGame(s, undefined, AMERICANO);
    const starter = s.currentPlayer;
    while (s.currentPlayer === starter) s = step(s, starter, Infinity, 0);
    const me = s.currentPlayer;
    s.players = s.players.map((p) => (p.id === me ? { ...p, userKey: 11 } : p));
    replaceState(a, s);
    pass(a, b);
    const start = readState(a);
    const draw = (state) =>
      okey.drawTile(state, me, state.drawPile.at(-1), 29, Infinity);
    // her page, cut off, draws; the other seats a bot in her place, which
    // plays her turn
    writeState(a, start, draw(start));
    const gone = okey.markGone(readState(b), new Map([[22]]), 22, "u2", true);
    const seated = seatBot(gone, me, 22);
    expect(handed(readState(b), seated)).toBe(true);
    replaceState(b, seated);
    let turn = readState(b);
    while (turn.currentPlayer === me) turn = step(turn, me, Infinity, 0);
    writeState(b, readState(b), turn);
    const theirsNow = readState(b);
    pass(a, b);
    pass(b, a);
    expect(readState(a)).toEqual(theirsNow);
    expect(readState(b)).toEqual(theirsNow);
    const all = [
      ...theirsNow.drawPile,
      theirsNow.okeyTile,
      ...(theirsNow.melds ?? []).flatMap((m) => m.tiles),
      ...theirsNow.players.flatMap((p) => [
        ...p.hand.filter(Boolean),
        ...p.discardPile,
      ]),
    ].map((t) => t.id);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(okey.tileSet(AMERICANO).length);
    // a move, a seat that stays its page's, or its own player back in it
    // on a new page replaces nothing
    expect(handed(start, draw(start))).toBe(false);
    expect(handed(start, gone)).toBe(false);
    const she = okey.seat(start, me).user;
    expect(handed(gone, okey.sit(gone, me, she, 33))).toBe(false);
    expect(handed(seated, okey.sit(seated, me, she, 33))).toBe(false);
    expect(handed(gone, okey.sit(gone, me, { id: "u9", name: "P9" }, 33))).toBe(
      true,
    );
  },
);

test("at a public table a deal without what every page reads of one is the lobby, or none", () => {
  vi.stubGlobal("location", { pathname: "/okey" });
  const map = new Map([
    ["deal", "x1"],
    ["x1/seats", [{ id: 1 }]],
  ]);
  expect(readState(map)).toBeNull();
  map.set("x1/turn", { gameState: "play" });
  expect(readState(map)).toBeNull();
  map.set("x1/drawPile", []);
  expect(readState(map)).toMatchObject({ gameState: "play", drawPile: [] });
  map.set("x1/seats", { id: 1 });
  expect(readState(map)).toBeNull();
  // the lobby in its place, once there's one
  for (const [k, v] of lobby(AMERICANO)) map.set(k, v);
  expect(readState(map)).toMatchObject({ gameState: "start", deal: "lobby" });
  vi.unstubAllGlobals();
});
