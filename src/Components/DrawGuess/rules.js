import { sampleSize } from "lodash-es";
import { small } from "../Hangman/rules";
import { COMMON } from "../commonWords";

// Draw and guess, a paper game's kin (https://en.wikipedia.org/wiki/Charades,
// drawn, as it's played online), two to six: each draws in turn one of three
// words, the rest write what they think it is, all at once, in DRAW_MS; the
// sooner someone finds it the more it's worth to them, and it's worth
// something to whoever drew it each time. Everyone draws TIMES times. Our own
// choices: 10 points to the first who finds it, 2 less for each after, never
// under 4, and 4 for each to its drawer; two of its letters show on the way
// (HINTS). The words are those everyone knows (commonWords.js), in the
// table's mode's language.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - turn: who draws; phase: "pick" one of `words`, "draw" `word`, "over":
//   the time's out or everyone's found it
// - drawn: how many turns have been drawn; rows: each one's word and points
// What's drawn and guessed is beside it, in the table's map (index.jsx).

export const DRAW_MS = 80000;
export const HINTS = [40000, 60000];
export const TIMES = 2;

const pick = (state) => ({
  ...state,
  phase: "pick",
  word: null,
  words: sampleSize(COMMON[state.mode] ?? COMMON.tr, 3),
});

export function newGame(prev, players, mode = "tr") {
  const starter = players.findIndex(Boolean);
  return pick({
    mode,
    players,
    score: players.map(() => 0),
    turn: starter,
    winners: null,
    drawn: 0,
    rows: [],
    last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  });
}

export const choose = (state, seat, word) =>
  state.phase === "pick" && state.turn === seat && state.words.includes(word)
    ? {
        ...state,
        phase: "draw",
        word,
        last: { n: state.last.n + 1, kind: "draw" },
      }
    : undefined;

// whoever's to pick a word gone from their seat: on to the next to draw, on
// the page of the first who's here, `seat`
export const skips = (state, players, seat) =>
  state?.phase === "pick" &&
  state.turn !== null &&
  !players[state.turn] &&
  players.findIndex(Boolean) === seat;

const plain = (text, mode) => small(text, mode).replace(/[\s-]/g, "");
export const isIt = ({ word, mode }, text) =>
  !!word && plain(text, mode) === plain(word, mode);

// one of the words there are to draw
export const isWord = ({ mode }, text) =>
  (COMMON[mode] ?? COMMON.tr).some((w) => plain(w, mode) === plain(text, mode));

// the seats that found it, the soonest first, out of the guesses in order
// ([{ seat, text }]); whoever draws can't
export function foundBy(state, guesses) {
  const out = [];
  for (const { seat, text } of guesses) {
    if (seat !== state.turn && !out.includes(seat) && isIt(state, text))
      out.push(seat);
  }
  return out;
}
export const pointsFor = (state, found) =>
  state.players.map((_, s) => {
    if (s === state.turn) return found.length * 4;
    const k = found.indexOf(s);
    return k < 0 ? 0 : Math.max(10 - 2 * k, 4);
  });

export function close(state, guesses) {
  if (state.phase !== "draw") return;
  const points = pointsFor(state, foundBy(state, guesses));
  return {
    ...state,
    phase: "over",
    score: state.score.map((n, s) => n + points[s]),
    rows: [...state.rows, { by: state.turn, word: state.word, points }],
    last: { n: state.last.n + 1, kind: "over" },
  };
}

// the next to draw, or the game over once everyone has, TIMES times each;
// `players`: who's at the table now
export function next(state, players = state.players) {
  const here = [...players.keys()].filter((s) => players[s]);
  const drawn = state.drawn + 1;
  const last = { n: state.last.n + 1, kind: "new" };
  if (drawn >= here.length * TIMES) {
    const best = Math.max(...here.map((s) => state.score[s]));
    return {
      ...state,
      drawn,
      turn: null,
      winners: here.filter((s) => state.score[s] === best),
      last,
    };
  }
  const turn = here.find((s) => s > state.turn) ?? here[0];
  return pick({ ...state, players, drawn, turn, last });
}

// the word as those guessing see it, `ms` into its drawing: a line for each
// letter, one of them shown at each hint, not its first
export function seenAs({ word }, ms) {
  const letters = [...word];
  const n = Math.min(HINTS.filter((at) => ms >= at).length, letters.length - 2);
  const at = [Math.floor(letters.length / 2), letters.length - 1].slice(0, n);
  return letters.map((l, i) => (at.includes(i) ? l : "_"));
}
