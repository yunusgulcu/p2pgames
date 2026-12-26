import { afterEach, expect, test, vi } from "vitest";
import { AMERICANO, PRESETS } from "./rulesets";
import { readState, said, tile, unnamed } from "./sync";
import { tiles } from "./game";

afterEach(() => vi.unstubAllGlobals());

// a lobby as another page wrote it, its rules under a name of its own
const typed = { ...AMERICANO, id: "x1", name: "words of my own" };
const lobby = (setup, rules = null) =>
  new Map([
    ["lobby/seats", []],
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
    readState(
      new Map([
        ["lobby/seats", []],
        ["lobby/message", "hi"],
      ]),
    ).message,
  ).toBe("");
  vi.stubGlobal("location", { pathname: "/k7qp" });
  for (const line of words) expect(said(line)).toBe(line);
});
