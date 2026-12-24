import { sampleSize } from "lodash-es";
import { deck52 } from "../Cards/cards";
import { valueOf } from "./hands";
import { call, dealNext, fold, potOf, raise, raiseOf, toCall } from "./rules";

// A bot (Table's): how often its cards win, dealt out this many times against
// hands it can't see, over what it costs to stay; it bluffs now and then, and
// bets a good hand by the pot
const TRIES = 160;

function chance(state, seat) {
  const own = state.hands[seat];
  const others = state.hands.filter(
    (h, s) => h && s !== seat && !state.folded[s],
  ).length;
  const seen = [...own, ...state.board];
  const rest = deck52().filter((c) => !seen.includes(c));
  const open = 5 - state.board.length;
  let wins = 0;
  for (let i = 0; i < TRIES; i++) {
    const cards = sampleSize(rest, open + others * 2);
    const board = [...state.board, ...cards.slice(0, open)];
    const mine = valueOf([...own, ...board]);
    let level = 1;
    for (let o = 0; o < others; o++) {
      const at = open + o * 2;
      const theirs = valueOf([...cards.slice(at, at + 2), ...board]);
      if (theirs > mine) {
        level = 0;
        break;
      }
      if (theirs === mine) level++;
    }
    if (level) wins += 1 / level;
  }
  return { win: wins / TRIES, fair: 1 / (others + 1) };
}

function act(state, seat) {
  if (state.phase === "over") return dealNext(state);
  const due = Math.min(toCall(state, seat), state.score[seat]);
  const pot = potOf(state);
  const { win, fair } = chance(state, seat);
  const range = raiseOf(state, seat);
  const luck = Math.random();
  const strong = win > fair * 1.5 || win > 0.7;
  if (range && ((strong && luck < 0.7) || (!due && luck < 0.07))) {
    const size = (strong ? 0.5 + win / 2 : 0.5) * (pot + due);
    const to = Math.max(...state.bets) + Math.round(size / 5) * 5;
    // all in only with a hand for it
    const most = win > 0.75 ? range[1] : Math.max(range[0], range[1] / 2);
    const bet = Math.floor(Math.min(Math.max(to, range[0]), most));
    if (win > 0.6 || bet < range[1] / 2) return raise(state, seat, bet);
  }
  if (!due) return call(state, seat);
  // what it wins for what it pays, a little loose while it's cheap
  const odds = due / (pot + due);
  const cheap = due <= state.blinds[1] && win > fair * 0.7;
  return win > odds + 0.03 || cheap ? call(state, seat) : fold(state, seat);
}

export default {
  play: act,
  wait: (state) => (state.phase === "over" ? 5500 : 1300),
};
