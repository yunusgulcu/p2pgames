import { t } from "../../i18n";

// A match at the two-player tables (Table's useTable, ⋯ → Settings): so
// many games, whoever's sure of the most first, or at Backgammon first to
// so many points, a mars two (World Backgammon Federation's way, without
// its doubling cube). 0: none, the score just carries on. A game says its
// match's length (`match`) and the score that takes it (`to`).
export const LENGTHS = [0, 3, 5, 7, 9];

export const toWin = (length, points) => (points ? length : (length + 1) / 2);

export const matchOver = (game) =>
  !!game?.to && game.score.some((s) => s >= game.to);

// the game to deal next, `next`, in the match on (`prev`, still going: the
// same players, `same`, at the same game) or in a new one of `length`,
// from nothing
export function inMatch(next, prev, { length, points, same }) {
  const on = same && prev?.match && !matchOver(prev);
  const match = on ? prev.match : length;
  // none, nor one just over: the score as it carries on
  if (!match && !prev?.match) return next;
  return {
    ...next,
    ...(match && { match, to: toWin(match, points) }),
    score: on ? next.score : next.score.map(() => 0),
  };
}

// a game ended before its end, resigned or called, the point `seat`'s
export const givenTo = (state, seat, kind) => ({
  ...state,
  turn: null,
  winner: { seat },
  score: state.score.with(seat, state.score[seat] + 1),
  back: null,
  last: { n: state.last.n + 1, kind },
});

// what's said as a game's won, and on the way to the one after it
export const winsOf = (state, name) =>
  t(matchOver(state) ? `${name} wins the match!` : `${name} wins!`);
export const nextOf = (state) =>
  t(
    // a game of rounds (Table's `hand`), still going
    ["over", "judge"].includes(state?.phase) && state.turn !== null
      ? "Next round"
      : matchOver(state)
        ? "New match"
        : "Next game",
  );
