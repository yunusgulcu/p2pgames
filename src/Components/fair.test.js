import { afterEach, expect, test, vi } from "vitest";
import hand from "./Mahjong/hand.js?raw";
import chess from "./Chess/rules.js?raw";
import { after as cards } from "./PisYedili/rules";
import { next as walls } from "./WallRace/rules";
import { newGame as jigsaw } from "./Jigsaw/rules";
import { newGame as minesweeper } from "./Minesweeper/rules";
import { newGame as sudoku } from "./Sudoku/rules";
import { newGame as wordsearch } from "./WordSearch/rules";
import { nameFor } from "./botName";
import * as bot from "./Okey/bot";
import * as okey from "./Okey/okey";
import { PRESETS } from "./Okey/rulesets";
import { readState, writeState } from "./Okey/sync";
import { checked, fair, told } from "./fair";

afterEach(() => vi.unstubAllGlobals());

const copy = (v) => JSON.parse(JSON.stringify(v));
const same = (state, game) => {
  const sent = copy(state);
  vi.stubGlobal("location", { pathname: "/yacht" });
  expect(fair(new Map([["game", sent]]), game).get("game")).toBe(sent);
  expect(checked(sent, "game", game)).toEqual(sent);
  expect(checked(sent, "game", game)).toBe(sent);
};

const RULES = import.meta.glob("./*/rules.js");
const BOTS = import.meta.glob("./*/bot.js");
// (whose bots think long)
const SLOW = { ThreeCushion: 4, Mangala: 15, Chess: 10 };
const playing = (s) => s.turn !== null && s.phase !== "over";
const NOT = ["Okey", "Hangman", "WordTiles", "Checkers"];
const games = Object.keys(BOTS)
  .map((path) => path.split("/")[1])
  .filter((name) => !NOT.includes(name));

test.each(games)(
  "what %s's own pages write is read as it is",
  async (name) => {
    const { newGame } = await RULES[`./${name}/rules.js`]();
    const { default: bot } = await BOTS[`./${name}/bot.js`]();
    for (const n of [2, 4]) {
      let s;
      try {
        s = newGame(null, ["a", "b", "c", "d"].slice(0, n), undefined);
      } catch {
        continue; // not a game for so many
      }
      same(s, name.toLowerCase());
      for (let i = 0; i < (SLOW[name] ?? 150) && playing(s); i++) {
        const next = await bot.play(s, s.turn);
        if (!next || typeof next !== "object") break;
        same((s = next), name.toLowerCase());
      }
    }
  },
  60_000,
);

test("what Okey's own pages write is read as it is", () => {
  vi.stubGlobal("location", { pathname: "/okey" });
  for (const preset of PRESETS) {
    const map = new Map();
    map.doc = { transact: (f) => f() };
    const users = okey.initialState.players.map((p) =>
      p.id <= 4
        ? { ...p, user: { id: `u${p.id}`, name: "P" }, userKey: 2126852624 }
        : p,
    );
    let s = { ...okey.initialState, players: users };
    const write = (next) => {
      if (!next || typeof next !== "object") return;
      writeState(map, readState(map), next);
      s = next;
      const raw = copy([...map]);
      const sent = new Map(raw);
      expect(readState(fair(sent, "okey"))).toEqual(readState(new Map(raw)));
      for (const [key] of raw) {
        const at = key.split("/").at(-1);
        if (!/^(rules|setup|message)$/.test(at))
          expect(fair(sent, "okey").get(key) ?? null).toBe(sent.get(key));
      }
    };
    write(okey.startGame(s, undefined, preset));
    let now = Date.now() - 1e8;
    for (let i = 0; i < 40 && s.gameState === "play"; i++) {
      now += 60_000;
      write(bot.step(s, s.currentPlayer, now));
      for (const p of s.players) {
        if (s.gameState !== "play") break;
        write(
          p.inbox?.length
            ? okey.collectInbox(s, p.id)
            : bot.claim(s, p.id) || bot.catchTile(s, p.id),
        );
      }
    }
  }
});

test("a puzzle dealt is read as it is", () => {
  same(sudoku(null, ["a"], "hard"), "sudoku");
  same(minesweeper(null, ["a"], "big"), "minesweeper");
  same(jigsaw(null, ["a"], "1000", 9), "jigsaw");
  same(wordsearch(null, ["a"], "tr"), "wordsearch");
});

test("whose page a seat is, a joker, a card picked and what a round opens with are read as they are", () => {
  const seat = { id: "a", name: "b", runner: 4078291034, userKey: 2126852624 };
  expect(checked(seat, "seat", "batak")).toBe(seat);
  const bag = ["a", "?", "★", "İ", "c?"];
  expect(checked(bag, "bag", "wordtiles")).toBe(bag);
  const pick = { user: "4fthpe6xnagn4nbmxp7yq", no: 3 };
  expect(checked(pick, "pick", "tombala")).toBe(pick);
  const round = {
    melds: [
      ["kut", 3],
      ["seri", 4],
      ["pair", 2],
    ],
  };
  expect(checked(round, "rounds", "okey")).toBe(round);
  const post = [{ id: "a", ids: ["a", "x7"] }];
  expect(checked(post, "players", "stats")).toBe(post);
});

test("a hand of Mahjong and a draw at Chess are told in the games' own words", () => {
  const said = (source, re) => [...source.matchAll(re)].map(([, s]) => s);
  const hands = said(hand, /"([A-Z][^"]+)"/g);
  expect(hands.length).toBeGreaterThan(20);
  for (const s of hands) expect(checked(s, "what", "mahjong")).toBe(s);
  const draws = said(chess, /"([^"]+: a draw)"/g);
  expect(draws).toHaveLength(4);
  for (const s of "pnbrqk") expect(checked(s, "taken", "chess")).toBe(s);
  for (const s of draws) expect(checked(s, "draw", "chess")).toBe(s);
});

test("words written where a game has none are none, and a number no game comes to is cut", () => {
  const wrote = {
    id: "k3j2",
    mode: "words of mine",
    kind: "new",
    phase: "call me",
    draw: "words of mine",
    score: ["words", 3, 5551234567, 0.123456, 6.5, NaN],
    rows: [{ points: "words", what: [["words", 2]] }],
    last: { n: 1, kind: "words" },
    tried: ["a", "words"],
    cards: ["🍎", "words"],
  };
  expect(checked(wrote, "game", "chess")).toEqual({
    id: "k3j2",
    mode: null,
    kind: "new",
    phase: null,
    draw: null,
    score: [null, 3, 1e5, 0, 6.5, 0],
    rows: [{ points: null, what: [[null, 2]] }],
    last: { n: 1, kind: null },
    tried: ["a", null],
    cards: ["🍎", null],
  });
  for (const mode of ["8", "0.101.pairs.x10", "151p", "0.1", "super", "1000"])
    expect(checked(mode, "mode", "batak")).toBe(mode);
  for (const mode of ["555.123.4567", "12345", "8 words", "call.me"])
    expect(checked(mode, "mode", "batak")).toBe(null);
});

test("lists inside each other further than any game goes are none, however deep", () => {
  const nested = (deep) => {
    let value = 7;
    for (let i = 0; i < deep; i++) value = i % 2 ? [value] : { rows: value };
    return value;
  };
  // 6 KB as Yjs sends it, and a stack run out by reading it
  expect(() => checked(nested(5000), "game", "yacht")).not.toThrow();
  const flat = (v) =>
    v && typeof v === "object" ? flat(Object.values(v)[0]) : v;
  expect(flat(checked(nested(5000), "game", "yacht"))).toBe(null);
  expect(flat(checked(nested(12), "game", "yacht"))).toBe(7);
});

test("a game without what every table reads of one is none, and so is what's done at a puzzle", () => {
  vi.stubGlobal("location", { pathname: "/sudoku" });
  const read = (key, value) => fair(new Map([[key, value]]), "sudoku").get(key);
  const game = { players: ["a", null], last: { n: 1, kind: "new" } };
  expect(read("game", game)).toBe(game);
  for (const wrong of [5, "words", {}, [], { ...game, players: 5 }])
    expect(read("game", wrong)).toBe(undefined);
  expect(read("game", { ...game, last: null })).toBe(undefined);
  const did = { id: "g", list: [{ n: 1, at: 3 }] };
  expect(read("does-0", did)).toBe(did);
  for (const list of [5, [null], [{ n: "words" }], undefined])
    expect(read("does-0", { id: "g", list })).toBe(undefined);
});

test("what's drawn one by one is no more than a game has", () => {
  const checkers = [[-1, 1e5, 15]];
  expect(checked({ checkers }, "game", "backgammon")).toEqual({
    checkers: [[0, 30, 15]],
  });
  expect(checked({ hand: [1e5, 9] }, "game", "morris").hand).toEqual([500, 9]);
  expect(checked({ deals: 1e5 }, "game", "batak").deals).toBe(100);
  const pick = { user: "u1", k: 1e5, at: 1 };
  expect(checked(pick, "pick", "tombala").k).toBe(100);
});

test("the turn goes round a table with nobody at it once, and stays", () => {
  const nobody = { players: [null, null, null], pawns: [null, null, null] };
  const at = { ...nobody, left: [5, 5, 5], walls: [], turn: 1, last: { n: 1 } };
  expect(cards(at, 1, 1)).toBe(1);
  expect(cards({ players: [null, null, "a"] }, 1, -1)).toBe(2);
  expect(cards({ players: ["a", "b", "c"] }, 1, -1)).toBe(0);
  expect(walls(at)).toBe(1);
  expect(walls({ ...at, pawns: [null, null, [1, 1]] })).toBe(2);
});

test("only a public table's map is read so, whatever key it's under", () => {
  const map = new Map([
    ["mode", "words"],
    ["does-1", { id: "g", list: [{ n: 1, at: 3, v: "words" }] }],
    ["x1/turn", { gameState: "words", round: 2 }],
  ]);
  vi.stubGlobal("location", { pathname: "/k7qp" });
  expect(fair(map, "sudoku")).toBe(map);
  vi.stubGlobal("location", { pathname: "/sudoku" });
  const read = fair(map, "sudoku");
  expect(fair(map, "sudoku")).toBe(read);
  expect(read.get("mode")).toBe(undefined);
  expect(read.get("does-1").list).toEqual([{ n: 1, at: 3, v: null }]);
  expect(read.get("does-1")).toBe(read.get("does-1"));
  expect(read.get("x1/turn")).toEqual({ gameState: null, round: 2 });
  read.set("mode", "easy");
  expect(map.get("mode")).toBe("easy");
  expect(read.has("mode")).toBe(true);
});

test("a public table's titles name its players as picked for them, and count in numbers", () => {
  const posted = [
    { id: "a", name: "words", seat: 0, result: "won", took: 3, turnMs: 4e6 },
    { id: "b", name: "🤖 words", bot: true, seat: 1, result: "x", took: "y" },
    null,
  ];
  vi.stubGlobal("location", { pathname: "/k7qp" });
  expect(told(posted)).toBe(posted);
  vi.stubGlobal("location", { pathname: "/okey" });
  const [a, b, ...rest] = told(posted);
  expect(a).toEqual({ ...posted[0], name: nameFor("a") });
  expect(b.name).not.toMatch(/words/);
  expect([b.result, b.took]).toEqual([null, null]);
  expect(rest).toEqual([]);
  expect(told("words")).toEqual([]);
});
