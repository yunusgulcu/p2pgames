import { assert, test } from "vitest";
import * as rules from "./rules";
import bot from "./bot";

const IDS = ["a", "b"];
// a square by its name, e4
const sq = (s) => (8 - s[1]) * 8 + s.charCodeAt(0) - 97;
// a game from a position written in FEN
function from(fen) {
  const [rows, turn, castle, passed] = fen.split(" ");
  let id = 0;
  const cells = rows.split("/").flatMap((row) =>
    [...row].flatMap((ch) => {
      if (/\d/.test(ch)) return Array(Number(ch)).fill(null);
      const kind = ch.toLowerCase();
      return [{ id: id++, seat: ch === kind ? 1 : 0, kind }];
    }),
  );
  const rook = { K: 63, Q: 56, k: 7, q: 0 };
  return {
    ...rules.newGame(null, IDS),
    cells,
    turn: turn === "w" ? 0 : 1,
    castle: [...castle].flatMap((c) => rook[c] ?? []),
    passed: passed && passed !== "-" ? sq(passed) : null,
  };
}
const play = (s, line) =>
  line.split(" ").reduce((x, m) => {
    const next = rules.hop(x, x.turn, sq(m), sq(m.slice(2)), m[4]);
    assert.isOk(next, m);
    return next;
  }, s);

// every line of play so many moves long, counted
function lines(pos, depth) {
  if (!depth) return 1;
  let n = 0;
  for (const m of rules.moves(pos)) {
    const as = rules.promotes(pos, m.from, m.to) ? rules.BECOMES : ["q"];
    for (const x of as) n += lines(rules.after(pos, m, x), depth - 1);
  }
  return n;
}

// https://www.chessprogramming.org/Perft_Results: castling, taking in
// passing, promotions, pins and checks, each position's counts
test("every move there is, and no other: the known counts", () => {
  for (const [fen, ...counts] of [
    ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -", 20, 400, 8902],
    [
      "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -",
      ...[48, 2039, 97862],
    ],
    ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -", 14, 191, 2812, 43238],
    [
      "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -",
      ...[6, 264, 9467],
    ],
    [
      "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -",
      ...[44, 1486, 62379],
    ],
  ]) {
    counts.forEach((n, i) => assert.equal(lines(from(fen), i + 1), n, fen));
  }
}, 60000);

test("mate wins the game and a point, the pieces taken kept", () => {
  const s = play(
    rules.newGame(null, IDS),
    "e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7",
  );
  assert.deepEqual(s.winner, { seat: 0 });
  assert.deepEqual(s.score, [1, 0]);
  assert.isNull(s.turn);
  assert.deepEqual(s.taken, [[], ["p"]]);
});

test("draws: stalemate, too little left, three times, fifty moves", () => {
  const stuck = play(from("7k/5Q2/8/8/8/8/8/K7 w - -"), "f7f1 h8g7 f1f5");
  assert.isFalse(stuck.draw);
  assert.match(play(from("7k/8/8/6Q1/8/8/8/K7 w - -"), "g5g6").draw, /^Stale/);
  assert.match(
    play(from("k7/8/8/8/8/8/1p6/K7 w - -"), "a1b2").draw,
    /^Too few/,
  );
  const knights = "g1f3 g8f6 f3g1 f6g8";
  const twice = play(rules.newGame(null, IDS), knights);
  assert.isFalse(twice.draw);
  assert.match(play(twice, knights).draw, /^The same/);
  const long = { ...from("k7/7r/8/8/8/8/R7/K7 w - -"), quiet: 99 };
  assert.match(play(long, "a2b2").draw, /^50 moves/);
});

test("a pawn becomes what's picked, and a move is taken back whole", () => {
  const s = from("8/P6k/8/8/8/8/8/K7 w - -");
  assert.isTrue(rules.promotes(s, sq("a7"), sq("a8")));
  const n = play(s, "a7a8n");
  assert.equal(n.cells[sq("a8")].kind, "n");
  assert.isUndefined(rules.hop(s, 0, sq("a7"), sq("a8"), "k"));
  const rook = play(s, "a7a8r");
  const back = rules.undo(rook, 0);
  assert.equal(back.cells[sq("a7")].kind, "p");
  assert.equal(back.turn, 0);
  assert.isUndefined(rules.undo(rook, 1));
});

test("a king in check is why, and nothing else is said", () => {
  const pinned = from("4r2k/8/8/8/8/8/4N3/4K3 w - -");
  assert.match(rules.whyNot(pinned, sq("e2")), /^That would leave/);
  const check = from("4r2k/8/8/8/8/8/3N4/4K3 w - -");
  assert.match(rules.whyNot(check, sq("d2"), sq("b3")), /^Your king/);
  assert.isUndefined(rules.whyNot(check, sq("d2"), sq("a8")));
});

test("the bot mates in one, takes what's free, and plays to an end", () => {
  const mate = from("6k1/5ppp/8/8/8/8/8/K3R3 w - -");
  assert.deepEqual(bot.play(mate, 0).winner, { seat: 0 });
  const free = from("k7/8/8/3q4/8/8/8/K2R4 w - -");
  assert.equal(bot.play(free, 0).last.took, true);
  // a king and a queen against a king
  let won = from("7k/8/5K2/8/8/8/8/Q7 w - -");
  for (let i = 0; i < 12 && won.turn !== null; i++)
    won = bot.play(won, won.turn, 200);
  assert.deepEqual(won.winner, { seat: 0 });
  let s = rules.newGame(null, IDS);
  for (let i = 0; i < 40 && s.turn !== null; i++) s = bot.play(s, s.turn, 5);
  assert.isAbove(s.last.n, 10);
}, 30000);

test("a move planned ahead goes as the piece does, whatever's in its way now", () => {
  const goes = (fen, on) =>
    rules
      .plans(from(fen), sq(on))
      .map((i) => String.fromCharCode(97 + (i % 8)) + (8 - Math.floor(i / 8)))
      .sort();
  const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq";
  assert.deepEqual(goes(start, "e2"), ["d3", "e3", "e4", "f3"]);
  assert.deepEqual(goes(start, "a7"), ["a5", "a6", "b6"]);
  assert.equal(goes(start, "a1").length, 14);
  // castling, while it still might
  assert.include(goes(start, "e1"), "g1");
  const moved = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w kq";
  assert.notInclude(goes(moved, "e1"), "g1");
});
