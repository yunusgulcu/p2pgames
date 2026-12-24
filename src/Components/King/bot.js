import { maxBy, minBy, sum } from "lodash-es";
import { rankOf, suitOf, takes } from "../Cards/cards";
import {
  PENALTIES,
  dealNext,
  isTrumps,
  leftOf,
  legal,
  name,
  pays,
  play,
} from "./rules";

// A bot (Table's). It names trumps with a strong suit, and else the penalty
// its hand looks safest for. In a penalty it plays under what's on the table
// and throws what could hurt; at trumps it takes a trick as cheaply as it can.
const inSuit = (hand, suit) => hand.filter((c) => suitOf(c) === suit);

// what a hand looks likely to lose by each penalty
function risk(hand, call) {
  const suits = [0, 1, 2, 3].map((s) => inSuit(hand, s));
  // a suit's high cards hurt less with low ones to play first
  const high = sum(
    suits.map((cards) => {
      const low = cards.filter((c) => rankOf(c) < 7).length;
      return Math.max(0, cards.filter((c) => rankOf(c) > 10).length - low / 2);
    }),
  );
  if (call === "rifki")
    return suits[1].some((c) => pays(call, c))
      ? 180 - 30 * suits[1].length
      : 15 * suits[1].filter((c) => rankOf(c) > 13).length;
  if (call === "hearts") return 30 * sum(suits[1].map((c) => rankOf(c) / 8));
  if (call === "queens") return 30 * high;
  if (call === "men") return 40 * high;
  if (call === "last") return 22 * high;
  return 50 * high;
}

function choose(state, seat) {
  const hand = state.hands[seat];
  const trumps = [0, 1, 2, 3].map((s) => ({
    call: s,
    worth:
      25 * inSuit(hand, s).length +
      sum(hand.map((c) => Math.max(0, rankOf(c) - 11) * 12)) -
      200,
  }));
  const penalties = PENALTIES.map((call) => ({
    call,
    worth: -risk(hand, call),
  }));
  const open = [...trumps, ...penalties].filter(({ call }) =>
    leftOf(state, seat, call),
  );
  return maxBy(open, "worth").call;
}

function card(state, seat) {
  const { trick, call } = state;
  const can = legal(state, seat);
  const trump = isTrumps(call) ? call : null;
  const wins = (c) => takes([...trick, { seat, card: c }], trump).seat === seat;
  const lowest = (cards) =>
    minBy(cards, (c) => rankOf(c) + (suitOf(c) === trump ? 20 : 0));
  if (trump !== null) {
    if (!trick.length) return maxBy(can, rankOf);
    const winning = can.filter(wins);
    return lowest(winning.length ? winning : can);
  }
  if (!trick.length) return lowest(can);
  const under = can.filter((c) => !wins(c));
  if (under.length)
    return maxBy(under, (c) => (pays(call, c) ? 100 : 0) + rankOf(c));
  // it takes the trick whatever it plays: with its highest, if it's last
  return trick.length === 3 && !can.some((c) => pays(call, c))
    ? maxBy(can, rankOf)
    : lowest(can);
}

export default {
  play: (state, seat) =>
    state.phase === "over"
      ? dealNext(state)
      : state.phase === "call"
        ? name(state, seat, choose(state, seat))
        : play(state, seat, card(state, seat)),
  wait: (state) =>
    state.phase === "over" ? 6000 : state.phase === "call" ? 1800 : 1000,
};
