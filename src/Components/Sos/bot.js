import { sample } from "lodash-es";
import { makes, write } from "./rules";

// A bot (Table's): the letter that makes the most, then the one that lets
// the other make the fewest, at random between those as good
const LETTERS = ["S", "O"];
const all = (cells) =>
  cells.flatMap((c, at) => (c ? [] : LETTERS.map((letter) => [at, letter])));

function play(state, seat) {
  const { cells } = state;
  const worth = ([at, letter]) => {
    const now = cells.with(at, letter);
    const mine = makes(cells, at, letter).length;
    const next = all(now).map(([i, l]) => makes(now, i, l).length);
    const best = Math.max(0, ...next);
    // having made one, it's its own turn again
    return mine ? 10 * mine + best : -best;
  };
  const moves = all(cells).map((m) => [m, worth(m)]);
  const top = Math.max(...moves.map(([, v]) => v));
  const [[at, letter]] = sample(moves.filter(([, v]) => v === top));
  return write(state, seat, at, letter);
}

export default { play };
