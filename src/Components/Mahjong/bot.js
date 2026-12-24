import { EAST, RED, away, kindOf } from "./hand";
import {
  canClaim,
  claim,
  dealNext,
  discard,
  kong,
  kongs,
  pass,
  win,
  windOf,
  worth,
} from "./rules";

// A bot (Table's): it throws the tile its hand gets no further from ready
// without, the loneliest of those, and claims one that brings it nearer,
// where its hand may still be worth the least there is to win with
const worthy = (state, seat, at) =>
  at >= RED || at === EAST + state.round || at === EAST + windOf(state, seat);

// how much a kind has going for it in a hand
function company(state, seat, kinds, k) {
  const near = (d) =>
    k < 27 &&
    Math.floor((k + d) / 9) === Math.floor(k / 9) &&
    kinds.includes(k + d);
  const like = kinds.filter((j) => j === k).length - 1;
  const pairs = like * (worthy(state, seat, k) ? 5 : 3);
  const beside = [-1, 1].filter(near).length * 2;
  const past = [-2, 2].filter(near).length;
  const middle = k < 27 ? 1 - Math.abs((k % 9) - 4) / 5 : 0;
  return pairs + beside + past + middle;
}

function throws(state, seat) {
  const hand = state.hands[seat];
  const kinds = hand.map(kindOf);
  const n = state.melds[seat].length;
  let best = null;
  for (const k of new Set(kinds)) {
    const rest = kinds.toSpliced(kinds.indexOf(k), 1);
    const far = away(rest, n) * 100 + company(state, seat, kinds, k);
    if (!best || far < best.far) best = { k, far };
  }
  return hand.find((t) => kindOf(t) === best.k);
}

export default {
  play(state, seat) {
    if (state.phase === "over") return dealNext(state);
    if (worth(state, seat)) return win(state, seat);
    const kinds = state.hands[seat].map(kindOf);
    const n = state.melds[seat].length;
    if (state.phase === "ask") {
      const now = away(kinds, n);
      const good = canClaim(state, seat).find((c) => {
        if (c.kind === "win") return true;
        const at = kindOf(state.asked.tile);
        const has =
          worthy(state, seat, at) ||
          state.melds[seat].some((m) => worthy(state, seat, m.at));
        if (state.least > 0 && !has) return false;
        const used = c.tiles.map(kindOf);
        const rest = [...kinds];
        for (const k of used) rest.splice(rest.indexOf(k), 1);
        return away(rest, n + 1) < now;
      });
      return good ? claim(state, seat, good) : pass(state, seat);
    }
    const four = kongs(state, seat)[0];
    if (four !== undefined) return kong(state, seat, four);
    return discard(state, seat, throws(state, seat));
  },
  wait: (state) =>
    state.phase === "over" ? 6000 : state.phase === "ask" ? 500 : 900,
};
