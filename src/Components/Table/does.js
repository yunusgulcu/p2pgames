import { useMemo } from "react";

// A puzzle everyone at the table solves at once (Sudoku, Minesweeper, the
// word search, the jigsaw): no turns, so what each does is in a list of
// their own, `does-<seat>` in the table's map ({ id: the game's, list }),
// written by their page alone, and two moves at once never go over each
// other. Every page reads the lists as one (`inOrder`) and works the board
// out from it, so all show the same.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - turn: -1 while it's being solved, nobody's; null once it's over
// - winners: all who had a part in it once it's solved, none if it's lost
// - score: what each has done over the games, counted by the game

// for useTable: from one player up, whoever comes sitting down by themselves
export const TOGETHER = {
  lobby: true,
  min: 1,
  turns: false,
  sits: true,
  aside: "does",
  carries: true,
};

export const newPuzzle = (prev, players, mode, more) => ({
  mode,
  players,
  score: players.map((id, s) =>
    id && prev?.players[s] === id ? prev.score[s] : 0,
  ),
  turn: -1,
  winners: null,
  last: { n: (prev?.last?.n ?? 0) + 1, kind: "new" },
  ...more,
});

// The lists as one, [{ ...move, seat }]: by each move's number `n`, one more
// than any its page had seen, and at the same number by seat
export const inOrder = (lists) =>
  lists
    .flatMap((list, seat) => (list ?? []).map((m) => ({ ...m, seat })))
    .sort((a, b) => a.n - b.n || a.seat - b.seat);

// over: solved or not, `did` what each seat did in it
export const finish = (game, ids, did, won) => ({
  ...game,
  players: game.players.map((id, s) => ids[s] ?? (did[s] ? id : null)),
  score: game.score.map((n, s) => n + (did[s] ?? 0)),
  did,
  turn: null,
  winners: won ? [...ids.keys()].filter((s) => ids[s] || did[s]) : [],
  last: { n: game.last.n + 1, kind: won ? "solved" : "lost" },
});

// what's been done in the game in play, and `add(move, instead)`, one more of
// yours, in place of those before it that `instead` says are nothing now
export function useDoes({ map, seats, game, mine, check }) {
  const lists = seats.map((_, s) => {
    const own = game && map.get(`does-${s}`);
    return own?.id === game?.id ? own?.list : undefined;
  });
  const moves = useMemo(() => inOrder(lists), lists); // eslint-disable-line react-hooks/exhaustive-deps
  const me = mine[0];
  const open = !!game && game.turn !== null && me !== undefined && !check.open;
  const add = (move, instead) => {
    if (!open) return;
    // as they are now: two moves can come before a page draws
    const own = map.get(`does-${me}`);
    const all = own?.id === game.id ? own.list : [];
    const list = instead ? all.filter((m) => !instead(m)) : all;
    const n = Math.max(moves.at(-1)?.n ?? 0, all.at(-1)?.n ?? 0) + 1;
    map.set(`does-${me}`, { id: game.id, list: [...list, { ...move, n }] });
  };
  return { moves, add, open, me };
}
