import { sample } from "lodash-es";
import { lettersOf, small } from "../Hangman/rules";
import { newPuzzle } from "../Table/does";

// İsim Şehir Hayvan (https://en.wikipedia.org/wiki/Categories_(word_game)),
// two to six, all writing at once: a letter drawn, each writes a name, a
// city, an animal, a plant, a thing and a country starting with it; the
// first one done gives the rest a minute more. A word is 10 points, 5 if
// someone else wrote it too. Our own choices, house rules differing:
// - The only one with a word for something has 20 for it.
// - The players judge: a word more than half of the others strike out is
//   nothing, as is one not starting with the letter.
// - Letters no word or hardly any starts with aren't drawn (RARE), and none
//   twice in a game of ROUNDS letters.
//
// The state beside does.js's: `letter`, `used` (those before it), `round`,
// `phase` "write" | "judge", `rows` each round's points. What each wrote is
// their page's (`does-<seat>`: { id, round, words, done, struck: ["seat/k"] }),
// written once they're done.

export const ASKED = ["Name", "City", "Animal", "Plant", "Thing", "Country"];
export const ROUNDS = 5;
export const REST_MS = 60000;
const RARE = { tr: "ğjıüöv", en: "qxzyujk" };

const drawn = (mode, used) =>
  sample(
    lettersOf(mode).filter(
      (l) => !used.includes(l) && !(RARE[mode] ?? RARE.tr).includes(l),
    ),
  );

export const newGame = (prev, players, mode = "tr") =>
  newPuzzle(prev?.turn === null ? null : prev, players, mode, {
    letter: drawn(mode, []),
    used: [],
    round: 1,
    phase: "write",
    rows: [],
  });

// everyone's done, or the time's up: the words out for all to see
export const judge = (state) => ({
  ...state,
  phase: "judge",
  last: { n: state.last.n + 1, kind: "judge" },
});

const clean = (word, mode) => small(word ?? "", mode).replace(/\s+/g, " ");

// The words of the round, `sheets` each seat's own page's: seat by seat, for
// each asked for, { word, struck: by how many, out, points }, or null for a
// seat with no sheet
export function marked({ letter, mode }, sheets) {
  const in_ = sheets.flatMap((s, seat) => (s ? [seat] : []));
  const words = sheets.map((s) =>
    s ? ASKED.map((_, k) => clean(s.words[k], mode)) : null,
  );
  const cells = words.map(
    (own, seat) =>
      own &&
      own.map((word, k) => {
        const struck = in_.filter(
          (by) => by !== seat && sheets[by].struck?.includes(`${seat}/${k}`),
        ).length;
        const out =
          !word ||
          ![...word][0].startsWith(letter) ||
          struck * 2 > in_.length - 1;
        return { word, struck, out };
      }),
  );
  return cells.map(
    (own, seat) =>
      own &&
      own.map((c, k) => {
        if (c.out) return { ...c, points: 0 };
        const others = in_
          .filter((s) => s !== seat && !cells[s][k].out)
          .map((s) => cells[s][k].word);
        const points = !others.length ? 20 : others.includes(c.word) ? 5 : 10;
        return { ...c, points };
      }),
  );
}
export const sumOf = (cells) => cells?.reduce((n, c) => n + c.points, 0) ?? 0;

// the round's points given, and the next letter, or the game over
export function next(state, sheets, players = state.players) {
  const points = marked(state, sheets).map(sumOf);
  const score = state.score.map((n, s) => n + points[s]);
  const rows = [...state.rows, { letter: state.letter, points }];
  const n = state.last.n + 1;
  if (state.round === ROUNDS) {
    const best = Math.max(...score.filter((_, s) => players[s]));
    return {
      ...state,
      score,
      rows,
      turn: null,
      winners: [...score.keys()].filter((s) => players[s] && score[s] === best),
      last: { n, kind: "over" },
    };
  }
  const used = [...state.used, state.letter];
  return {
    ...state,
    players,
    score,
    rows,
    used,
    letter: drawn(state.mode, used),
    round: state.round + 1,
    phase: "write",
    last: { n, kind: "new" },
  };
}
