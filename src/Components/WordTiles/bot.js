import { JOKER } from "./letters";
import { laid, middleOf, play, sizeOf, swap, whyNotSwap } from "./rules";
import { load } from "./words";

// A bot (Table's): every word its hand can lay is found, and it lays one
// worth about what the people it plays make a turn, give or take, so it's a
// match for whoever sits down; among bots alone, one worth most of its best.
// shortcut: it takes a joker only for COMMON letters, one a word, to stay
// quick
const COMMON = "aeinrstlkı";
const SHARE = 0.7;
// what a turn's worth till they've had a few, counted as this many of theirs
const USUAL = 15;
const FIRST = 3;

export function aim({ players, moves }, best) {
  const person = (s) => !!players[s] && !players[s].startsWith("bot-");
  if (!players.some((_, s) => person(s))) return best * SHARE;
  const theirs = moves.filter((m) => person(m.seat));
  const sum = theirs.reduce((all, m) => all + m.points, USUAL * FIRST);
  return (sum / (theirs.length + FIRST)) * (0.6 + Math.random() * 0.8);
}

// where the words that start with words[lo]'s first `depth` letters and `l`
// begin and end, within lo…hi: the list is sorted, so it needs no tree
function narrow(words, lo, hi, depth, l) {
  const first = (from, past) => {
    let [a, b] = [from, hi];
    while (a < b) {
      const mid = (a + b) >> 1;
      const c = words[mid][depth] ?? "";
      if (c < l || (past && c === l)) a = mid + 1;
      else b = mid;
    }
    return a;
  };
  const from = first(lo, false);
  return [from, first(from, true)];
}

// every way to lay a word: lists of { at, l, joker }
export function moves({ board, hands }, seat, { words, has }) {
  const found = [];
  const size = sizeOf(board);
  const middle = middleOf(board);
  const first = board.every((s) => s === null);
  for (const across of [true, false]) {
    const at = (line, k) => (across ? line * size + k : k * size + line);
    const tile = (line, k) =>
      line >= 0 && line < size && k >= 0 && k < size
        ? board[at(line, k)]
        : null;
    for (let line = 0; line < size; line++) {
      // the letters on either side of a square, across the line
      const beside = Array.from({ length: size }, (_, k) => {
        let [before, after] = ["", ""];
        for (let i = line - 1; tile(i, k); i--) before = tile(i, k)[0] + before;
        for (let i = line + 1; tile(i, k); i++) after += tile(i, k)[0];
        return before || after ? [before, after] : null;
      });
      const fits = (k, l) => !beside[k] || has(beside[k][0] + l + beside[k][1]);
      // a word goes through one of these
      const joins = Array.from({ length: size }, (_, k) =>
        first ? at(line, k) === middle : !!(tile(line, k) || beside[k]),
      );
      const step = (k, depth, lo, hi, hand, placed, joined) => {
        const there = tile(line, k);
        // the word itself is the first that starts with it
        if (
          !there &&
          joined &&
          depth > 1 &&
          placed.length &&
          words[lo].length === depth
        )
          found.push(placed);
        if (k >= size) return;
        const on = joined || joins[k];
        const go = (l, left, put) => {
          const [a, b] = narrow(words, lo, hi, depth, l);
          if (a < b) step(k + 1, depth + 1, a, b, left, put, on);
        };
        if (there) return go(there[0], hand, placed);
        // no word to join within reach
        if (!on && !joins.slice(k, k + hand.length + 1).some(Boolean)) return;
        for (const t of new Set(hand)) {
          const joker = t === JOKER;
          if (joker && placed.some((p) => p.joker)) continue;
          const left = hand.toSpliced(hand.indexOf(t), 1);
          for (const l of joker ? COMMON : t) {
            if (fits(k, l))
              go(l, left, [...placed, { at: at(line, k), l, joker }]);
          }
        }
      };
      for (let k = 0; k < size; k++) {
        if (!tile(line, k - 1))
          step(k, 0, 0, words.length, hands[seat], [], false);
      }
    }
  }
  return found;
}

async function turn(state, seat) {
  const dict = await load(state.mode);
  const ways = moves(state, seat, dict).map((placed) => ({
    placed,
    points: laid(state, placed).points,
  }));
  const hand = state.hands[seat];
  if (!ways.length) return swap(state, seat, whyNotSwap(state) ? [] : hand);
  const to = aim(state, Math.max(...ways.map((w) => w.points)));
  const off = (w) => Math.abs(w.points - to);
  const way = ways.reduce((a, b) => (off(b) < off(a) ? b : a));
  return play(state, seat, way.placed, dict.has);
}

export default { play: turn, wait: () => 1500 };
