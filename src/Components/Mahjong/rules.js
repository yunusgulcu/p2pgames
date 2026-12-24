import { shuffle } from "lodash-es";
import { EAST, KINDS, faanOf, kindOf, runs } from "./hand";

// Mahjong, Hong Kong's (https://en.wikipedia.org/wiki/Mahjong, scored by
// https://en.wikipedia.org/wiki/Hong_Kong_mahjong_scoring_rules), for four:
// 13 tiles each; draw one, throw one, till four sets of three and a pair
// are yours. A thrown tile can be claimed: by anyone to win with or for a
// pung or kong (three, four alike), by the next player for a chow (three in
// a row); a win goes before a pung, a pung before a chow, and of two who'd
// win the hand worth more, or the nearer.
// - What a hand's worth is in faan (hand.js), turned into points by its
//   "half spicy" table: whoever threw the tile pays them all, or for one
//   drawn, half as much again, a third from each of the three.
// - The dealer is East and deals again after winning or a hand no one won;
//   else the deal passes on. Once round all four is a round, East's wind,
//   then South's…
// Our own choices, tables differing: no flowers; seven pairs isn't a hand;
// no least faan to win with, or 1 or 3 (the most usual) as the table's mode
// says; a game is one round, or four.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - least, rounds: from the mode, "<faan>.<rounds>"
// - dealer, first: who deals, and who dealt the game's first hand; round:
//   the wind's, from 0; hand: how many hands have been played, from 1
// - wall: the tiles to come, drawn from its end, a kong's extra from its
//   start; hands: each seat's; drawn: the tile just drawn by whose turn it
//   is; melds: each seat's laid down, { kind, at, tiles, from, hidden }
// - river: the tiles thrown and not claimed, { tile, seat }; thrown: how
//   many ever
// - phase: "play", whose turn it is throws one; "ask", they may claim
//   `asked`, { tile, from, rob }; `asks` the ones to ask, in order, { seat,
//   can: [{ kind, tiles }] }; "over"
// - rows: each hand played, { dealer, points, by, from, faan, what }

export const LEAST = [0, 1, 3];
export const ROUNDS = [1, 4];
const POINTS = [1, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128, 192, 256, 384];
export const next = (seat) => (seat + 1) % 4;
export const windOf = ({ dealer }, seat) => (seat - dealer + 4) % 4;
const byKind = (a, b) => a - b;

export function newGame(prev, ids, mode = "0.1", rolled) {
  const same = !!prev && ids.every((id, i) => prev.players[i] === id);
  const [least, rounds] = mode.split(".").map(Number);
  const first = same ? next(prev.first) : (rolled?.starter ?? 0);
  return dealt({
    mode,
    players: ids,
    least: LEAST.includes(least) ? least : 0,
    rounds: ROUNDS.includes(rounds) ? rounds : 1,
    score: [0, 0, 0, 0],
    winners: null,
    first,
    dealer: first,
    round: 0,
    hand: 0,
    rows: [],
    last: { n: prev?.last?.n ?? 0 },
  });
}

function dealt(state) {
  const wall = shuffle([...Array(KINDS * 4).keys()]);
  const hands = [0, 1, 2, 3].map(() => wall.splice(-13).sort(byKind));
  return draw(
    {
      ...state,
      hand: state.hand + 1,
      wall,
      hands,
      melds: [[], [], [], []],
      river: [],
      thrown: 0,
      asks: [],
      asked: null,
      last: { n: state.last.n + 1, kind: "new" },
    },
    state.dealer,
  );
}

// the next tile to `seat`, `spare` a kong's extra; none left, no one's won
function draw(state, seat, spare = false) {
  const { wall } = state;
  if (!wall.length) return over(state, { points: [0, 0, 0, 0] }, true);
  const tile = spare ? wall[0] : wall.at(-1);
  return {
    ...state,
    wall: spare ? wall.slice(1) : wall.slice(0, -1),
    hands: state.hands.with(seat, [...state.hands[seat], tile].sort(byKind)),
    drawn: tile,
    spare,
    phase: "play",
    asks: [],
    asked: null,
    turn: seat,
  };
}

const step = (state, more) => ({
  ...state,
  last: { n: state.last.n + 1, ...more },
});

// what `seat`'s hand is worth, won with the tile it's drawn or `asked`
export function worth(state, seat) {
  const { asked, drawn, hands, melds, thrown } = state;
  const self = state.phase === "play";
  if (self ? state.turn !== seat || drawn === null : !asked) return null;
  const tile = self ? drawn : asked.tile;
  const held = hands[seat].filter((t) => t !== tile);
  const claimed = melds.some((m) => m.length > 0);
  const won = faanOf([...held, tile].map(kindOf), melds[seat], {
    self,
    seat: EAST + windOf(state, seat),
    round: EAST + state.round,
    rob: !!asked?.rob,
    last: !state.wall.length,
    spare: self && state.spare,
    first: !claimed && (self ? thrown === 0 : thrown === 1),
  });
  return won && won.faan >= state.least ? won : null;
}

// what `seat` may do with a thrown tile, but win
function claims(state, seat, { tile, from }) {
  const at = kindOf(tile);
  const like = state.hands[seat].filter((t) => kindOf(t) === at);
  const pungs = [];
  if (like.length === 3 && state.wall.length)
    pungs.push({ kind: "kong", tiles: like });
  if (like.length >= 2) pungs.push({ kind: "pung", tiles: like.slice(0, 2) });
  const chows = [];
  if (seat === next(from))
    for (const low of [at - 2, at - 1, at]) {
      if (low < 0 || !runs(low) || Math.floor(low / 9) !== Math.floor(at / 9))
        continue;
      const tiles = [low, low + 1, low + 2]
        .filter((k) => k !== at)
        .map((k) => state.hands[seat].find((t) => kindOf(t) === k));
      if (tiles.every((t) => t !== undefined))
        chows.push({ kind: "chow", tiles, at: low });
    }
  return { pungs, chows };
}

// a tile thrown, or added to a pung for a kong (`rob`): whoever may claim
// it asked in turn, those who'd win first, else on it goes
function offer(state, asked) {
  const { from, rob } = asked;
  const now = { ...state, phase: "ask", asked };
  const others = [1, 2, 3].map((k) => (from + k) % 4);
  const asks = [];
  const add = (seat, can) => {
    if (!can.length) return;
    if (asks.at(-1)?.seat === seat) asks.at(-1).can.push(...can);
    else asks.push({ seat, can: [...can] });
  };
  others
    .map((seat) => ({ seat, won: worth(now, seat) }))
    .filter(({ won }) => won)
    .sort((a, b) => b.won.faan - a.won.faan)
    .forEach(({ seat }) => add(seat, [{ kind: "win" }]));
  if (!rob) {
    const can = others.map((seat) => [seat, claims(state, seat, asked)]);
    can.forEach(([seat, { pungs }]) => add(seat, pungs));
    can.forEach(([seat, { chows }]) => add(seat, chows));
  }
  return on({ ...now, asks });
}

// the next to ask, or no one: the tile lies there, the next player draws,
// or the kong it was for is made
function on(state) {
  const { asks, asked } = state;
  if (asks.length) return { ...state, turn: asks[0].seat };
  if (asked.rob) return draw(state, asked.from, true);
  return draw(
    {
      ...state,
      river: [...state.river, { tile: asked.tile, seat: asked.from }],
    },
    next(asked.from),
  );
}

export function discard(state, seat, tile) {
  if (state.phase !== "play" || state.turn !== seat) return;
  if (!state.hands[seat].includes(tile)) return;
  const thrown = step(
    {
      ...state,
      hands: state.hands.with(
        seat,
        state.hands[seat].filter((t) => t !== tile),
      ),
      drawn: null,
      thrown: state.thrown + 1,
    },
    { kind: "throw", seat, tile },
  );
  return offer(thrown, { tile, from: seat });
}

export const pass = (state, seat) =>
  state.phase === "ask" && state.turn === seat
    ? on(step({ ...state, asks: state.asks.slice(1) }, { kind: "pass", seat }))
    : undefined;

// what's asked of `seat` now
export const canClaim = (state, seat) =>
  state.phase === "ask" && state.turn === seat ? state.asks[0].can : [];

// the thrown tile taken, `claim` one of canClaim's
export function claim(state, seat, { kind, tiles, at }) {
  const can = canClaim(state, seat).some((c) => c.kind === kind && c.at === at);
  if (!can) return;
  if (kind === "win") return win(state, seat);
  const { tile, from } = state.asked;
  const taken = step(
    {
      ...state,
      hands: state.hands.with(
        seat,
        state.hands[seat].filter((t) => !tiles.includes(t)),
      ),
      melds: state.melds.with(seat, [
        ...state.melds[seat],
        {
          kind,
          at: at ?? kindOf(tile),
          tiles: [...tiles, tile].sort(byKind),
          from,
        },
      ]),
      asks: [],
      asked: null,
      drawn: null,
      phase: "play",
      turn: seat,
    },
    { kind, seat, tile },
  );
  return kind === "kong" ? draw(taken, seat, true) : taken;
}

// the kongs `seat` can lay down in its own turn, by kind: four in hand, or
// the fourth of a pung laid down
export function kongs(state, seat) {
  if (state.phase !== "play" || state.turn !== seat) return [];
  if (state.drawn === null || !state.wall.length) return [];
  const kinds = [...new Set(state.hands[seat].map(kindOf))];
  return kinds.filter(
    (k) =>
      state.hands[seat].filter((t) => kindOf(t) === k).length === 4 ||
      state.melds[seat].some((m) => m.kind === "pung" && m.at === k),
  );
}

export function kong(state, seat, at) {
  if (!kongs(state, seat).includes(at)) return;
  const tiles = state.hands[seat].filter((t) => kindOf(t) === at);
  const melds = state.melds[seat];
  const pung = melds.findIndex((m) => m.kind === "pung" && m.at === at);
  const laid =
    pung < 0
      ? [...melds, { kind: "kong", at, tiles, hidden: true }]
      : melds.with(pung, {
          ...melds[pung],
          kind: "kong",
          tiles: [...melds[pung].tiles, ...tiles],
        });
  const now = step(
    {
      ...state,
      hands: state.hands.with(
        seat,
        state.hands[seat].filter((t) => !tiles.includes(t)),
      ),
      melds: state.melds.with(seat, laid),
      drawn: null,
    },
    { kind: "kong", seat, tile: tiles[0] },
  );
  // one added to a pung may be robbed
  if (pung < 0) return draw(now, seat, true);
  return offer(now, { tile: tiles[0], from: seat, rob: true });
}

export function win(state, seat) {
  if (state.turn !== seat) return;
  const won = worth(state, seat);
  if (!won) return;
  const self = state.phase === "play";
  const base = POINTS[won.faan];
  const from = self ? null : state.asked.from;
  const points = [0, 1, 2, 3].map((s) => {
    if (s === seat) return self ? (base * 3) / 2 : base;
    return self ? -base / 2 : s === from ? -base : 0;
  });
  const hands = self
    ? state.hands
    : state.hands.with(seat, [...state.hands[seat], state.asked.tile]);
  const tile = self ? state.drawn : state.asked.tile;
  return over({ ...state, hands }, { by: seat, from, tile, points, ...won });
}

function over(state, row, none) {
  const score = state.score.map((n, s) => n + row.points[s]);
  const stays = none || row.by === state.dealer;
  const dealer = stays ? state.dealer : next(state.dealer);
  const round = state.round + (!stays && dealer === state.first ? 1 : 0);
  const end = round >= state.rounds;
  const best = Math.max(...score);
  return step(
    {
      ...state,
      phase: "over",
      score,
      rows: [...state.rows, { dealer: state.dealer, ...row }],
      asks: [],
      asked: null,
      then: { dealer, round },
      turn: end ? null : dealer,
      winners: end ? [0, 1, 2, 3].filter((s) => score[s] === best) : null,
    },
    { kind: none ? "none" : "win", seat: row.by ?? state.turn },
  );
}

export const dealNext = (state) => dealt({ ...state, ...state.then });
