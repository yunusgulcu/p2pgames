import { maxBy, shuffle } from "lodash-es";
import {
  SHIPS,
  SIDE,
  anyFleet,
  fire,
  laying,
  place,
  squaresOf,
  sunkOf,
} from "./rules";

// A bot (Table's): it shoots where the most ways the ships left could lie
// cross, those through a ship hit and not sunk yet counting far more. It
// knows only what's been said: the shots, and the ships sunk.
const ALL = Array.from({ length: SIDE * SIDE }, (_, at) => at);

function aim(state, seat) {
  const other = 1 - seat;
  const shots = state.shots[other];
  const sunk = sunkOf(state, other);
  const wrecks = new Set(
    sunk.flatMap((i) => squaresOf(state.fleets[other][i], SHIPS[i])),
  );
  const weight = ALL.map(() => 0);
  SHIPS.forEach((length, i) => {
    if (sunk.includes(i)) return;
    for (const at of ALL)
      for (const down of [false, true]) {
        const way = squaresOf({ at, down }, length);
        if (!way || way.some((s) => shots[s] === "miss" || wrecks.has(s)))
          continue;
        const hits = way.filter((s) => shots[s] === "hit").length;
        for (const s of way) weight[s] += 50 ** hits;
      }
  });
  const open = shuffle(ALL.filter((at) => shots[at] === null));
  return maxBy(open, (at) => weight[at]);
}

export default {
  play: (state, seat) =>
    laying(state)
      ? place(state, seat, anyFleet())
      : fire(state, seat, aim(state, seat)),
  wait: (state) => (state.last.kind === "shot" ? 1500 : 700),
};
