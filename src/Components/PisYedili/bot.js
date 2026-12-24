import { maxBy } from "lodash-es";
import {
  ACE,
  JACK,
  dealNext,
  draw,
  legal,
  play,
  rankOf,
  suitOf,
} from "./rules";

// A bot (Table's): of the cards it can play, the one leaving it the most to
// follow with, the dear ones gone first; a 7 against someone nearly out; a J
// only with nothing else, naming the suit it holds most of. With nothing, it
// draws, then plays that or passes. Once the deck's nearly out, an ace too
// only with nothing else, as each sends the cards played back into the hands,
// and any of a suit: two bots with the same cards back each time would go on
// for ever.
const most = (hand) =>
  maxBy([0, 1, 2, 3], (s) => hand.filter((c) => suitOf(c) === s).length);

function act(state, seat) {
  if (state.phase === "over") return dealNext(state);
  const hand = state.hands[seat];
  const { players, hands } = state;
  const near = players.some((id, s) => id && s !== seat && hands[s].length < 4);
  const spare = state.deck.length > 2 * players.length;
  const value = (card) => {
    const rest = hand.filter((c) => c !== card);
    const rank = rankOf(card);
    const follows = rest.filter((c) => suitOf(c) === suitOf(card)).length;
    if (rank === JACK) return near ? 0 : -10;
    if (rank === ACE) return follows && spare ? 8 + follows : -5;
    const dear = spare ? Math.min(rank, 10) / 10 : Math.random();
    return follows + (rank === 7 && near ? 12 : 0) + dear;
  };
  const card = maxBy(legal(state, seat), value);
  if (card === undefined) return draw(state, seat);
  const rest = hand.filter((c) => c !== card && rankOf(c) !== JACK);
  return rankOf(card) === JACK
    ? play(state, seat, card, most(rest))
    : play(state, seat, card);
}

export default {
  play: act, // the next round once the last one's been read
  wait: (state) => (state.phase === "over" ? 5000 : 1200),
};
