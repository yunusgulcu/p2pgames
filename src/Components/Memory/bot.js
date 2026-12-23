import { sample } from "lodash-es";
import { turn, twinOf } from "./rules";

// A bot (Table's): it remembers the last few cards turned, as a person
// does, and takes a pair it knows; else it turns one it doesn't remember,
// then its twin if it does, else another.
const REMEMBERS = 8;

function play(state, seat) {
  const { taken, up, seen } = state;
  const left = taken.flatMap((s, i) => (s === null && i !== up ? [i] : []));
  const known = seen
    .filter((i) => taken[i] === null && i !== up)
    .slice(-REMEMBERS);
  const wanted =
    up === null
      ? known.find((i) => known.includes(twinOf(state, i)))
      : known.find((i) => i === twinOf(state, up));
  const fresh = left.filter((i) => !known.includes(i));
  return turn(state, seat, wanted ?? sample(fresh.length ? fresh : left));
}

// two that weren't a pair are looked at first (Board.jsx)
const wait = (state) => (state.last.kind === "miss" ? 2600 : 1100);

export default { play, wait };
