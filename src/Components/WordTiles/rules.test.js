import { readFileSync } from "node:fs";
import { assert, test } from "vitest";
import { JOKER, allTiles, alphabet, shown, typed } from "./letters";
import {
  bonusOf,
  checked,
  closeSeat,
  joinSeat,
  laid,
  newGame,
  play,
  swap,
  whyNot,
} from "./rules";
import { dictionary } from "./words";
import { aim, moves } from "./bot";

// two players' board, unless a test says otherwise
const SIZE = 13;
const MIDDLE = 84;

const read = (l) =>
  readFileSync(`src/Components/WordTiles/assets/${l}.txt`, "utf8").split("\n");
const lists = { en: read("en"), tr: read("tr") };
const en = dictionary([lists.en]);
const tr = dictionary([lists.tr]);
const mixed = dictionary([lists.en, lists.tr]);

const game = (hands, more) => ({
  ...newGame(null, ["a", "b"], "en"),
  hands,
  ...more,
});
// `word` from `at`, `step` apart, a capital a joker
const put = (word, at, step = 1) =>
  [...word].map((c, k) => ({
    at: at + k * step,
    l: c.toLowerCase(),
    joker: c !== c.toLowerCase(),
  }));
const count = (state) =>
  state.bag.length +
  state.board.filter(Boolean).length +
  state.hands.flatMap((h) => h ?? []).length;

test("the lists are sorted, for the bot's search, and in the letters there are tiles for", () => {
  for (const mode of ["en", "tr"]) {
    const words = lists[mode];
    assert.deepEqual(words, [...new Set(words)].sort());
    const own = new Set(alphabet(mode));
    assert.isTrue(words.every((w) => [...w].every((c) => own.has(c))));
    assert.isTrue(words.every((w) => w.length > 1 && w.length <= SIZE));
  }
  assert.isTrue(tr.has("kalem") && tr.has("ışık") && !tr.has("kitabım"));
  assert.isTrue(en.has("words") && !en.has("kalem"));
});

test("mixed takes both languages' words, an English i with a dot or without", () => {
  for (const w of ["kalem", "window", "wındow", "ışık"])
    assert.isTrue(!!mixed.has(w), w);
  // the dot counts in a Turkish word
  assert.isFalse(!!mixed.has("kalın".replace("ı", "i")));
});

test("each board is the same from every side", () => {
  for (const size of [13, 15]) {
    const bonus = bonusOf(Array(size * size).fill(null));
    assert.equal(bonus.length, size * size);
    for (let i = 0; i < bonus.length; i++) {
      const [row, col] = [Math.floor(i / size), i % size];
      assert.equal(bonus[i], bonus[col * size + row]);
      assert.equal(bonus[i], bonus[bonus.length - 1 - i]);
    }
  }
});

test("four players or more have the bigger board, and more tiles to draw", () => {
  const three = newGame(null, ["a", "b", null, "c"], "tr");
  assert.equal(three.board.length, SIZE * SIZE);
  const g = newGame(null, ["a", "b", "c", null, "d", "e"], "en");
  assert.equal(g.board.length, 15 * 15);
  assert.equal(count(g), allTiles("en", true).length);
  assert.isAbove(count(g) / 5, 20);
  // over its own middle, and down it by its own rows
  const s = { ...g, turn: 0, hands: g.hands.with(0, [..."catsxyz"]) };
  assert.match(whyNot(s, put("cat", MIDDLE), en.has), /middle/);
  const next = play(s, 0, put("cat", 112 - 15, 15), en.has);
  assert.deepEqual(next.moves[0].words, ["cat"]);
  assert.equal(next.turn, 1);
  // past an empty seat, and round to the first
  assert.equal(swap({ ...next, turn: 2 }, 2, []).turn, 4);
  assert.equal(swap({ ...next, turn: 5 }, 5, []).turn, 0);
});

test("a deal leaves an empty seat out, and the one rolled for starts", () => {
  const g = newGame(null, ["a", null, "c", null], "mixed", { starter: 2 });
  assert.deepEqual(
    g.hands.map((h) => h?.length),
    [7, undefined, 7, undefined],
  );
  assert.equal(g.turn, 2);
  assert.equal(count(g), allTiles("mixed").length);
  assert.equal(swap(g, 2, []).turn, 0);
});

test("the first word goes over the middle, in one line, with no gap", () => {
  const g = game([[..."catsxyz"], [..."catsxyz"]]);
  const why = (placed) => whyNot(g, placed, en.has);
  assert.match(why(put("cat", 0)), /middle/);
  assert.match(why(put("c", MIDDLE)), /two letters/);
  assert.match(why([...put("c", MIDDLE), ...put("a", MIDDLE + 2)]), /gap/);
  assert.match(
    why([...put("c", MIDDLE), ...put("a", MIDDLE + SIZE + 1)]),
    /line/,
  );
  assert.equal(why(put("xyz", MIDDLE)), "XYZ isn't in the word list");
  assert.isUndefined(why(put("cat", MIDDLE - 1)));
  // not over the edge of a row
  assert.match(why(put("cat", SIZE - 1)), /line/);
  // a lone tile away from the words
  const on = play(g, 0, put("cat", MIDDLE - 1), en.has);
  assert.match(whyNot(on, put("s", 0), en.has), /Join it/);
});

test("a word scores its letters and squares, the hand filled from the bag", () => {
  const g = game([[..."catsxyz"], [..."dogsxyz"]]);
  const next = play(g, 0, put("cats", MIDDLE - 1), en.has);
  // c 3 on 2L, a 2 on the middle's 2W, t 2 on 2L, s 1
  assert.deepEqual(next.score, [26, 0]);
  assert.deepEqual(next.last.put, [83, 84, 85, 86]);
  assert.equal(next.turn, 1);
  assert.equal(next.hands[0].length, 7);
  assert.equal(count(next), count(g));
  // down to the s, a word of its own; over a tile that's there, never
  const above = MIDDLE + 2 - SIZE * 3;
  const down = play(next, 1, put("dog", above, SIZE), en.has);
  assert.deepEqual(down.moves[1].words, ["dogs"]);
  assert.isUndefined(play(next, 1, put("dogs", above, SIZE), en.has));
  // a square's bonus counts for the tile laid on it alone
  const s = game([[..."catsxyz"], [..."dogsxyz"]], {
    board: g.board.with(MIDDLE, "a").with(MIDDLE + 1, "t"),
  });
  assert.deepEqual(laid(s, put("c", MIDDLE - 1)).words, ["cat"]);
  assert.equal(laid(s, put("c", MIDDLE - 1)).points, 3 * 2 + 2 + 2);
  assert.match(whyNot(s, put("cat", 0), en.has), /Join/);
});

test("a joker is worth nothing; all seven tiles, fifty more", () => {
  const g = game([[..."ca", JOKER], [..."dog"]]);
  const next = play(g, 0, put("caT", MIDDLE - 1), en.has);
  assert.equal(next.score[0], (3 * 2 + 2) * 2);
  assert.equal(next.board[MIDDLE + 1], "t?");
  // one it hasn't got
  assert.isUndefined(play(g, 0, put("cat", MIDDLE - 1), en.has));
  const seven = game([[..."readers"], []]);
  const plain = laid(seven, put("reader", MIDDLE)).points;
  assert.isAbove(laid(seven, put("readers", MIDDLE)).points, plain + 50);
});

test("tiles swapped are others from the bag, while it has seven", () => {
  const g = game([[..."catsxyz"], [..."dogsxyz"]]);
  const next = swap(g, 0, ["x", "y"]);
  assert.equal(next.hands[0].length, 7);
  assert.equal(count(next), count(g));
  assert.equal(next.turn, 1);
  assert.isUndefined(swap({ ...g, bag: [..."abcdef"] }, 0, ["x"]));
  assert.isUndefined(swap(g, 0, ["q"]));
});

test("out of tiles with the bag empty ends it, the others' tiles counted", () => {
  const g = game([[..."cat"], [..."qe"]], { bag: [], score: [0, 5] });
  const over = play(g, 0, put("cat", MIDDLE - 1), en.has);
  assert.equal(over.turn, null);
  assert.deepEqual(over.ends, [10, -10]);
  assert.deepEqual(over.winner, { seat: 0 });
  assert.deepEqual(over.hands[0], []);
});

test("two turns each with no word end it, a tie shared", () => {
  let g = game([[..."cat"], [..."cat"]]);
  for (const seat of [0, 1, 0]) g = swap(g, seat, []);
  assert.equal(g.turn, 1);
  g = swap(g, 1, []);
  assert.equal(g.turn, null);
  assert.deepEqual(g.winners, [0, 1]);
  assert.equal(g.winner, null);
});

test("a key types its letter, or the one a keyboard hasn't", () => {
  assert.deepEqual(typed("s", "tr"), ["s", "ş"]);
  assert.deepEqual(typed("I", "en"), ["i"]);
  assert.deepEqual(typed("ı", "en"), ["i"]);
  assert.deepEqual(typed("İ", "tr"), ["i", "ı"]);
  assert.deepEqual(typed("5", "tr"), []);
  assert.deepEqual(typed("Enter", "tr"), []);
  assert.equal(shown("ışik", "tr"), "IŞİK");
  assert.equal(shown("win", "en"), "WIN");
});

test("Turkish takes Vikisözlük's words, not their endings or wrong spellings", () => {
  const yes = "ev tüp için silahlı kazanma kısaca gelmek";
  const no = "evler evde kitabı masalar dinazor profosyonel";
  assert.deepEqual(
    yes.split(" ").filter((w) => !tr.has(w)),
    [],
  );
  assert.deepEqual(no.split(" ").filter(tr.has), []);
});

test("a bot aims at what the people it plays make a turn, among bots at most of its best", () => {
  const mean = (state) => {
    let sum = 0;
    for (let i = 0; i < 2000; i++) sum += aim(state, 100);
    return sum / 2000;
  };
  const players = ["a", "bot-1"];
  assert.approximately(mean({ players, moves: [] }), 15, 1);
  const turns = [
    { seat: 1, points: 90 },
    { seat: 0, points: 35 },
  ];
  const later = Array(27).fill(turns).flat();
  assert.approximately(mean({ players, moves: later }), 33, 2);
  assert.equal(mean({ players: ["bot-0", "bot-1"], moves: later }), 70);
});

test("the bot plays whole games, each word it finds one that counts", () => {
  for (const [mode, dict, players] of [
    ["en", en, "abc"],
    ["tr", tr, "abcdef"],
    ["mixed", mixed, "abc"],
  ]) {
    let g = newGame(null, [...players], mode);
    const all = count(g);
    let turns = 0;
    while (g.turn !== null && turns++ < 200) {
      const ways = moves(g, g.turn, dict);
      for (const placed of ways.slice(0, 50))
        assert.isUndefined(whyNot(g, placed, dict.has));
      g = ways.length
        ? play(g, g.turn, ways[ways.length >> 1], dict.has)
        : swap(g, g.turn, []);
      assert.isOk(g);
      assert.equal(count(g), all);
      // every row on the board a word: a public table takes it as it is
      assert.deepEqual(checked(g, dict.has), g);
    }
    assert.equal(g.turn, null);
  }
});

test("a seat closed puts its tiles back in the bag", () => {
  const g = newGame(null, ["a", "b", "c"], "en");
  const left = closeSeat({ ...g, turn: 2 }, 2);
  assert.deepEqual([left.turn, left.hands[2]], [0, null]);
  assert.equal(count(left), count(g));
  assert.lengthOf(left.bag, g.bag.length + 7);
});

test("one who joins is dealt a hand, level with whoever's last", () => {
  const g = { ...newGame(null, ["a", null, "b"], "en"), score: [40, 0, 25] };
  const next = joinSeat(g, 1, "c");
  assert.deepEqual([next.score[1], next.level], [25, { 1: 25 }]);
  assert.lengthOf(next.hands[1], 7);
  assert.equal(count(next), count(g));
  assert.isUndefined(joinSeat({ ...g, bag: g.bag.slice(0, 6) }, 1, "c"));
});

test("a public table takes no row of letters the word list hasn't, nor a word a move only says it made", () => {
  let g = game([[..."catsxyz"], [..."dogsxyz"]]);
  g = play(g, 0, put("cat", MIDDLE - 1), en.has);
  assert.deepEqual(checked(g, en.has), g);
  // written in by another page: letters in a row, a tile that's none, and a
  // word in what's been played
  const board = [...g.board];
  [..."xyz"].forEach((l, i) => (board[i] = l));
  board[SIZE * 3] = "words of my own";
  const moves = [...g.moves, { seat: 1, points: 9, words: ["xyz", "cat", 7] }];
  const seen = checked({ ...g, board, moves }, en.has);
  assert.deepEqual(seen.board.slice(0, 3), [JOKER, JOKER, JOKER]);
  assert.equal(seen.board[SIZE * 3], JOKER);
  // the word that is one stays
  assert.deepEqual(
    seen.board.slice(MIDDLE - 1, MIDDLE + 2),
    g.board.slice(MIDDLE - 1, MIDDLE + 2),
  );
  assert.deepEqual(seen.moves.at(-1).words, [JOKER, "cat", JOKER]);
  assert.deepEqual(seen.moves[0], g.moves[0]);
  // a letter beside a word, making one that isn't: both rows
  const beside = [...g.board];
  beside[MIDDLE + 2] = "q";
  const off = checked({ ...g, board: beside }, en.has);
  assert.deepEqual(
    off.board.slice(MIDDLE - 1, MIDDLE + 3),
    Array(4).fill(JOKER),
  );
});
