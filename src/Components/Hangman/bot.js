import { countBy, maxBy, sample } from "lodash-es";
import { COMMON } from "../commonWords";
import { guess, lettersOf, think, wrong } from "./rules";

// A bot (Table's): it thinks of a word everyone knows, and guesses the letter
// most of the words it knows that could be this one have, or once none of
// them is, the language's commonest
const OFTEN = {
  tr: "aeirlnkmtısudyüboşzpcçhgvğföj",
  en: "etaoinshrdlucmfywgpbvkxqjz",
};

export function fits({ word, tried }, other, missed) {
  return (
    other.length === word.length &&
    [...word].every((l, i) =>
      tried.includes(l) ? other[i] === l : !tried.includes(other[i]),
    ) &&
    !missed.includes(other)
  );
}

function play(state, seat) {
  const words = COMMON[state.mode] ?? COMMON.tr;
  if (!state.word) return think(state, seat, sample(words));
  const missed = wrong(state);
  const could = words.filter((w) => fits(state, w, missed));
  const in_ = countBy(could.flatMap((w) => [...new Set(w)]));
  const open = lettersOf(state.mode).filter((l) => !state.tried.includes(l));
  const often = OFTEN[state.mode] ?? OFTEN.tr;
  const best = maxBy(open, (l) => (in_[l] ?? 0) * 100 - often.indexOf(l));
  return guess(state, seat, best);
}

export default { play, wait: (state) => (state.word ? 1400 : 1200) };
