import { COMMON } from "../commonWords";
import { typed } from "../WordTiles/letters";
import { givenTo } from "../Table/match";

// Hangman (https://en.wikipedia.org/wiki/Hangman_(game)), for two: one thinks
// of a word, the other finds it a letter at a time; each letter it hasn't
// draws one more line of the man, and the sixth, as it's mostly played, his
// last leg, loses. The word found is its finder's game and point, not found
// the other's; who thinks of it changes each game.
// - Any word of 3 to 12 letters, no spaces, in the language played (the
//   table's mode, "tr" or "en"): nobody checks it's one, as at a table.
//   Our own choice at a public table (publicRooms.js), where no one says
//   anything of their own to strangers: one the word list has (`isWord`).
//
// The state, the same in every page (Table: `turn`, `winner`, `score`):
// - thinks: the seat with the word; word: it, null till it's thought of
// - tried: the letters guessed, in order
// - last: { n, kind: "new" | "word" | "letter", hit }

export const LIVES = 6;
export const [SHORT, LONG] = [3, 12];
export const ALPHABET = {
  tr: [..."abcçdefgğhıijklmnoöprsştuüvyz"],
  en: [..."abcdefghijklmnopqrstuvwxyz"],
};
export const lettersOf = (mode) => ALPHABET[mode] ?? ALPHABET.tr;
export const small = (text, mode) =>
  text.trim().toLocaleLowerCase(mode === "en" ? "en" : "tr");
// the letter a key types, or null
export const letterOf = (key, mode) =>
  [
    key.toLocaleLowerCase(mode === "en" ? "en" : "tr"),
    ...typed(key, mode),
  ].find((l) => lettersOf(mode).includes(l)) ?? null;

export function newGame(prev, ids, mode = "tr", rolled) {
  const same =
    !!prev && prev.players[0] === ids[0] && prev.players[1] === ids[1];
  const thinks = !same
    ? (rolled?.starter ?? 0)
    : prev.last.kind === "new"
      ? prev.thinks
      : 1 - prev.thinks;
  const n = (prev?.last?.n ?? 0) + 1;
  return {
    mode,
    thinks,
    word: null,
    tried: [],
    players: ids,
    score: same ? prev.score : [0, 0],
    turn: thinks,
    winner: null,
    last: { n, kind: "new" },
    sheet: n,
  };
}

// why it can't be the word, or nothing
export function whyNot(state, word) {
  const letters = [...word];
  if (letters.some((l) => !lettersOf(state.mode).includes(l)))
    return "One word, letters only";
  if (letters.length < SHORT || letters.length > LONG)
    return `${SHORT} to ${LONG} letters`;
}

// one there is: in the word list (`has`, WordTiles/words.js), or among those
// everyone knows, which a bot thinks of
export const isWord = ({ mode, word }, has) =>
  typeof word === "string" &&
  !whyNot({ mode }, word) &&
  ((COMMON[mode] ?? COMMON.tr).includes(word) || has(word));

// a word that isn't one given back: its thinker's to think of again
export const again = (state) => ({
  ...state,
  word: null,
  tried: [],
  turn: state.thinks,
  winner: null,
  last: { n: state.last.n + 1, kind: "new" },
});

export function think(state, seat, text) {
  const word = small(text, state.mode);
  if (state.turn !== seat || state.word || whyNot(state, word)) return;
  return {
    ...state,
    word,
    turn: 1 - seat,
    last: { n: state.last.n + 1, kind: "word" },
  };
}

export const wrong = ({ word, tried }) =>
  tried.filter((l) => !word?.includes(l));

export function guess(state, seat, letter) {
  if (!state.word || state.turn !== seat) return;
  if (state.tried.includes(letter) || !lettersOf(state.mode).includes(letter))
    return;
  const next = {
    ...state,
    tried: [...state.tried, letter],
    last: {
      n: state.last.n + 1,
      kind: "letter",
      hit: state.word.includes(letter),
    },
  };
  const found = [...state.word].every((l) => next.tried.includes(l));
  if (!found && wrong(next).length < LIVES) return next;
  const winner = found ? seat : 1 - seat;
  return {
    ...next,
    turn: null,
    winner: { seat: winner },
    score: next.score.with(winner, next.score[winner] + 1),
  };
}

export function resign(state, seat) {
  if (state.turn === null) return;
  return givenTo(state, 1 - seat, "resign");
}
