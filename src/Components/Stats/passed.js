import { BAR, OFF, plays } from "../Backgammon/rules";
import { drop } from "../FourInARow/rules";
import { play } from "../Gomoku/rules";
import { mark } from "../TicTacToe/rules";

// What a player could have done with their turn and didn't, where that's
// clear: at the games of so many in a row a win, or a stop to the other's;
// at Backgammon a hit or a checker borne off. Not at Checkers, where a
// capture has to be made, nor Go.

// each game's move, by the square, column or point it's made at
const MOVES = { tictactoe: mark, fourinarow: drop, gomoku: play };
// whether some move of `seat`'s, on `view`, leaves the game as `fits` says
const some = (move, view, seat, fits) => {
  const s = { ...view, turn: seat, winner: null, score: [0, 0] };
  return (s.cells ?? s.stones).some((_, at) => {
    const next = move(s, seat, at);
    return !!next && fits(next);
  });
};
const canWin = (move, view, seat) => some(move, view, seat, (s) => s.winner);

// A move from `was` to `now`: "missed", a win there was; "open", the other
// let win next though some other move would have stopped every way to
export function passedUp(kind, was, now) {
  const move = MOVES[kind];
  const seat = was.turn;
  if (now.winner) return null;
  if (canWin(move, was, seat)) return "missed";
  if (now.turn === null || !canWin(move, now, 1 - seat)) return null;
  const stops = (s) => !canWin(move, s, 1 - seat);
  return some(move, was, seat, stops) ? "open" : null;
}

// counted once it's no longer its maker's to take back: at the next move,
// or the game's end
export function rowCounts(kind, prev, view, add, memo) {
  if (view.last.n === prev.last.n) return;
  const count = () => {
    const [was, now] = memo.move ?? [];
    const k = was && passedUp(kind, was, now);
    if (k) add(was.turn, k);
    memo.move = null;
  };
  if (view.last.kind === "undo") {
    memo.move = null;
    return;
  }
  count();
  if (prev.turn === null) return;
  memo.move = [prev, view];
  if (view.turn === null) count();
}

const hits = (steps) => steps.filter((s) => s.hit).length;
const offs = (steps) => steps.filter((s) => s.to === OFF).length;

// A Backgammon turn over, from its roll to the next one or the game's end:
// "spared", a hit it could have made, "stayed", a checker it could have
// borne off; neither where it did the other instead
export function rollCounts(prev, view, add, memo) {
  const count = (end) => {
    const was = memo.roll;
    memo.roll = null;
    // not one whose end wasn't seen
    if (!was || (end.turn === was.turn && !end.winner)) return;
    const [seat, other] = [was.turn, 1 - was.turn];
    const more = (s, pos) => end.checkers[s][pos] - was.checkers[s][pos];
    const [hit, off] = [more(other, BAR), more(seat, OFF)];
    const all = plays(was);
    if (!hit && !off && all.some(hits)) add(seat, "spared");
    if (!hit && Math.max(0, ...all.map(offs)) > off) add(seat, "stayed");
  };
  if (view.rolled !== prev.rolled) {
    count(prev);
    // (a roll with nothing to play passes the turn at once)
    if (view.last.kind === "roll" && view.turn === view.by) memo.roll = view;
  }
  // (not one called off, "It's a game")
  if (view.winner && view.last.kind === "move") count(view);
}
