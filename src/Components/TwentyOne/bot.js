import {
  LEAST,
  bet,
  betNext,
  canDouble,
  canSplit,
  countOf,
  double,
  hit,
  split,
  stand,
} from "./rules";

// A bot (Table's): a twentieth or so of its chips a round, then about what
// basic strategy does, by its count and the dealer's card up
function act(state, seat) {
  const chips = state.score[seat];
  if (state.phase === "over") return betNext(state);
  if (state.phase === "bet") {
    const some = Math.round((chips * (0.03 + Math.random() * 0.06)) / 10) * 10;
    return bet(state, seat, Math.min(chips, Math.max(LEAST, some)));
  }
  const { cards } = state.hands[seat][state.at];
  const { total, soft } = countOf(cards);
  const up = countOf([state.dealer[0]]).total;
  const weak = up >= 2 && up <= 6;
  if (canSplit(state, seat)) {
    const one = countOf([cards[0]]).total;
    if (one === 11 || one === 8 || (weak && one !== 10 && one !== 5))
      return split(state, seat);
  }
  if (
    canDouble(state, seat) &&
    !soft &&
    (total === 11 || total === 10) &&
    up < 10
  )
    return double(state, seat);
  const enough = soft ? 18 : weak ? (up < 4 && total === 12 ? 13 : 12) : 17;
  return total < enough ? hit(state, seat) : stand(state, seat);
}

export default {
  play: act,
  wait: (state) =>
    state.phase === "over" ? 5000 : state.phase === "bet" ? 700 : 1100,
};
