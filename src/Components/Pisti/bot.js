import { countBy, maxBy } from "lodash-es";
import { JACK, rankOf } from "../Cards/cards";
import { dealNext, play, sideOf, worth } from "./rules";

// A bot (Table's): it takes the pile when it can, with a jack only one worth
// it; else it lays the card the others are least likely to match, going by
// those already seen, and gives away as little as it can
function act(state, seat) {
  if (state.phase === "over") return dealNext(state);
  const { pile, won, hidden, under } = state;
  const hand = state.hands[seat];
  const top = pile.at(-1);
  // the three face down are known to the side that took them alone
  const unseen =
    under && !sideOf(state, seat).includes(under.seat) ? under.cards : [];
  const taken = won.flatMap((w) => w ?? []).filter((c) => !unseen.includes(c));
  const seen = countBy([...taken, ...pile.slice(hidden), ...hand], rankOf);
  const points = pile.slice(hidden).reduce((n, c) => n + worth(c), 0);
  const value = (card) => {
    const rank = rankOf(card);
    if (top !== undefined && rank === rankOf(top)) return 100;
    if (rank === JACK)
      return top !== undefined && (pile.length > 3 || points > 1) ? 50 : -50;
    // on an empty table, a number that's nearly out can't make a pişti
    return 3 * seen[rank] - 4 * worth(card);
  };
  return play(state, seat, maxBy(hand, value));
}

export default {
  play: act,
  wait: (state) => (state.phase === "over" ? 6000 : 1200),
};
