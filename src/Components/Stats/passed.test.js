import { assert, test } from "vitest";
import * as backgammon from "../Backgammon/rules";
import backgammonBot from "../Backgammon/bot";
import * as four from "../FourInARow/rules";
import fourBot from "../FourInARow/bot";
import * as gomoku from "../Gomoku/rules";
import gomokuBot from "../Gomoku/bot";
import * as tictactoe from "../TicTacToe/rules";
import tictactoeBot from "../TicTacToe/bot";
import { titlesOf } from "./history";
import { passedUp, rollCounts, rowCounts } from "./passed";

const ids = ["a", "b"];
// a game's states, a move at a time ("undo" takes the last back), and what
// was counted, as `${seat} ${what}`
const counted = (kind, move, undo, first, moves) => {
  const [found, memo] = [[], {}];
  let s = first;
  for (const m of moves) {
    const next = m === "undo" ? undo(s, 1 - s.turn) : move(s, s.turn, m);
    assert.isOk(next, `move ${m}`);
    rowCounts(kind, s, next, (seat, k) => found.push(`${seat} ${k}`), memo);
    s = next;
  }
  return found;
};
const ttt = (moves) =>
  counted(
    "tictactoe",
    tictactoe.mark,
    tictactoe.undo,
    tictactoe.newGame(null, ids),
    moves,
  );

test("tic-tac-toe: a win and a block passed up, once each", () => {
  // X 0 1, O 3 4: X has 2, O 5. X plays 8, letting both go; O wins
  assert.deepEqual(ttt([0, 3, 1, 4, 8, 5]), ["1 open", "0 missed"]);
  // taken, none of it
  assert.deepEqual(ttt([0, 3, 1, 2]), []);
});

test("one that no move would have stopped isn't a miss", () => {
  // X 0 2 8 has a fork (1 and 5), whatever O does
  const s = [0, 4, 8, 6, 2].reduce(
    (x, m) => tictactoe.mark(x, x.turn, m),
    tictactoe.newGame(null, ids),
  );
  for (const m of [1, 5]) {
    assert.isNull(passedUp("tictactoe", s, tictactoe.mark(s, 1, m)));
  }
});

test("a move taken back isn't counted, the one made instead is", () => {
  // O leaves X's 2 open, takes it back and stops it
  assert.deepEqual(ttt([0, 3, 1, 8, "undo", 2, 5]), []);
  assert.deepEqual(ttt([0, 3, 1, 2, "undo", 8, 2]), ["1 open"]);
});

test("four in a row and five in a row: the same", () => {
  const rack = (moves) =>
    counted("fourinarow", four.drop, four.undo, four.newGame(null, ids), moves);
  // black three up column 0: white lets it stand, black misses it
  assert.deepEqual(rack([0, 6, 0, 6, 0, 5, 3, 5]), ["1 open", "0 missed"]);
  const board = (moves) =>
    counted(
      "gomoku",
      gomoku.play,
      gomoku.undo,
      gomoku.newGame(null, ids),
      moves,
    );
  // black 0 to 3 along the edge, one way to five: white plays elsewhere
  assert.deepEqual(board([0, 200, 1, 202, 2, 204, 3, 206, 4]), ["1 open"]);
  assert.deepEqual(board([0, 200, 1, 202, 2, 204, 3, 4, 100]), []);
});

// white's turn with `dice`, then what they play (from, to), and black's roll
const turn = (white, black, dice, moves) => {
  const seat = (points) => {
    const s = Array(26).fill(0);
    for (const [n, c] of Object.entries(points)) s[n] = c;
    return s;
  };
  const before = {
    ...backgammon.newGame(null, ids),
    checkers: [seat(white), seat(black)],
    ...{ turn: 0, by: 1, dice: [], left: [], undo: [], opening: null },
  };
  const states = [before, backgammon.roll(before, 0, dice)];
  for (const [from, to] of moves) {
    states.push(backgammon.move(states.at(-1), 0, from, to));
  }
  const last = states.at(-1);
  if (!last.winner) states.push(backgammon.roll(last, 1, [2, 1]));
  const [found, memo] = [[], {}];
  states.forEach((s, i) => {
    assert.isOk(s, `state ${i}`);
    if (i) rollCounts(states[i - 1], s, (p, k) => found.push([p, k]), memo);
  });
  return found.map((x) => x.join(" "));
};

test("backgammon: a hit passed up, not one made", () => {
  // black's blot on white's 10
  const at = [{ 13: 2, 6: 2 }, { 15: 1, 6: 5 }, [3, 1]];
  assert.deepEqual(turn(...at, [[13, 10], [6, 5]]), []); // prettier-ignore
  assert.deepEqual(turn(...at, [[6, 3], [6, 5]]), ["0 spared"]); // prettier-ignore
});

test("backgammon: a checker that could have been borne off", () => {
  const at = [{ 6: 1, 4: 1, 2: 2, 0: 11 }, { 1: 15 }, [4, 2]];
  assert.deepEqual(turn(...at, [[4, 0], [2, 0]]), []); // prettier-ignore
  assert.deepEqual(turn(...at, [[6, 2], [4, 2]]), ["0 stayed"]); // prettier-ignore
});

test("whole games of bots are counted, each with titles of its own", async () => {
  const games = [
    ["tictactoe", tictactoe.newGame(null, ids, "super"), tictactoeBot],
    ["fourinarow", four.newGame(null, ids), fourBot],
    ["gomoku", gomoku.newGame(null, ids), gomokuBot],
    ["backgammon", backgammon.newGame(null, ids), backgammonBot],
  ];
  for (const [kind, first, bot] of games) {
    assert.isAtLeast(titlesOf(kind).length, 4);
    const [memo, add] = [{}, (seat) => assert.include([0, 1], seat)];
    for (let s = first; s.turn !== null && !s.winner;) {
      const next = await bot.play(s, s.turn);
      if (kind === "backgammon") rollCounts(s, next, add, memo);
      else rowCounts(kind, s, next, add, memo);
      s = next;
    }
  }
}, 30000);
