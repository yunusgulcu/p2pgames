import { maxBy } from "lodash-es";
import { TILES, dealNext, draw, fits, pips, play } from "./rules";

// A bot (Table's): the tile and end leaving the numbers it holds most of to
// match, the heavy ones and doubles gone first; with none it draws.
function act(state, seat) {
  if (state.phase === "over") return dealNext(state);
  const hand = state.hands[seat];
  const moves = hand.flatMap((tile) =>
    fits(state, tile).map((end) => ({ tile, end })),
  );
  if (!moves.length) return draw(state, seat);
  const { tile, end } = maxBy(moves, ({ tile, end }) => {
    const { ends } = play(state, seat, tile, end);
    const rest = hand.filter((x) => x !== tile);
    const kept = rest.filter((x) => ends.some((n) => TILES[x].includes(n)));
    const [a, b] = TILES[tile];
    return kept.length * 3 + pips(tile) / 2 + (a === b ? 3 : 0);
  });
  return play(state, seat, tile, end);
}

export default {
  play: act, // the next round once the last one's been read
  wait: (state) => (state.phase === "over" ? 5000 : 1200),
};
