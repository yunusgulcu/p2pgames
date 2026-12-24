import { countBy, sum } from "lodash-es";
import { JACK, KING, QUEEN, deal, rankOf, suitOf, takes } from "../Cards/cards";

// King, as it's played in Turkey, Rıfkı
// (https://www.pagat.com/compendium/rifki.html): four players, each on their
// own, thirteen cards each, twenty hands. Each names what's played in five of
// them: trumps twice, and three of the six penalties, none of which is played
// more than twice in a game.
// - Trumps: a trick is 50 points. Follow suit, or with none of it play a
//   trump; with neither, anything.
// - Penalties, no trumps: every trick −50 (tricks), each heart −30 (hearts),
//   each king and jack −60 (men), each queen −100 (queens), the king of
//   hearts −320 (rifki), each of the last two tricks −180 (last). It ends
//   once there's none left to take.
// - In a penalty, one of its cards is played when it can't take the trick (a
//   higher of its suit is there), and thrown first on a suit its holder is
//   out of. At hearts and rifki no heart is led till one's been thrown,
//   unless its leader has nothing else.
// - All twenty add up to nothing: the most points win.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - hand: the one played, from 1; caller: who names it; call: what's named,
//   a penalty's name or a suit 0–3, or null
// - calls: every one named so far, { seat, call }
// - hands: each seat's cards; trick: [{ seat, card }]; lastTrick: { cards,
//   by }; before: who took the one before that
// - taken: how many tricks each has; got: the penalty cards each has taken
// - broken: a heart has been thrown
// - rows: each hand, { by, call, points }; phase: "call", "play" or "over",
//   then `turn` deals the next (dealNext), or is null once the game's won
// - last: { n, kind: "new" | "call" | "card" | "trick", seat, card, by }
export const HANDS = 20;
export const PENALTIES = ["tricks", "hearts", "men", "queens", "rifki", "last"];
const HEARTS = 1;
const EACH = { tricks: 50, hearts: 30, men: 60, queens: 100, rifki: 320 };
// which cards a penalty is on, and how many of them there are
const IS = {
  hearts: (c) => suitOf(c) === HEARTS,
  men: (c) => [KING, JACK].includes(rankOf(c)),
  queens: (c) => rankOf(c) === QUEEN,
  rifki: (c) => suitOf(c) === HEARTS && rankOf(c) === KING,
};
const COUNT = { hearts: 13, men: 8, queens: 4, rifki: 1 };
export const isTrumps = (call) => typeof call === "number";
export const pays = (call, card) => !!IS[call]?.(card);
const noHearts = (call) => call === "hearts" || call === "rifki";

export function newGame(prev, ids, mode, rolled) {
  const caller = rolled?.starter ?? ids.findIndex(Boolean);
  return dealt(
    {
      players: ids,
      calls: [],
      rows: [],
      score: ids.map(() => 0),
      winners: null,
      last: { n: prev?.last?.n ?? 0 },
    },
    caller,
  );
}

const dealt = (state, caller) => ({
  ...state,
  hand: state.rows.length + 1,
  caller,
  call: null,
  phase: "call",
  hands: deal(4),
  trick: [],
  lastTrick: null,
  taken: [0, 0, 0, 0],
  got: [[], [], [], []],
  broken: false,
  turn: caller,
  last: { n: state.last.n + 1, kind: "new" },
});

export const dealNext = (state) =>
  state.phase === "over" && state.turn !== null
    ? dealt(state, state.turn)
    : undefined;

// how many times `call` can still be named by `seat`: any suit's trumps
export function leftOf({ calls }, seat, call) {
  const own = calls.filter((c) => c.seat === seat);
  const trumps = own.filter((c) => isTrumps(c.call)).length;
  if (isTrumps(call)) return 2 - trumps;
  if (own.length - trumps > 2) return 0;
  return 2 - (countBy(calls, "call")[call] ?? 0);
}

export function name(state, seat, call) {
  if (state.phase !== "call" || state.turn !== seat) return;
  if (!leftOf(state, seat, call)) return;
  return {
    ...state,
    call,
    calls: [...state.calls, { seat, call }],
    phase: "play",
    last: { n: state.last.n + 1, kind: "call", seat },
  };
}

// why a card can't be played now, or nothing
export function whyNot({ hands, trick, call, broken }, seat, card) {
  const hand = hands[seat];
  const suit = suitOf(card);
  if (!trick.length) {
    const shut = noHearts(call) && !broken && suit === HEARTS;
    return shut && hand.some((c) => suitOf(c) !== HEARTS)
      ? "No heart is led till one's been thrown"
      : undefined;
  }
  const led = suitOf(trick[0].card);
  const own = hand.filter((c) => suitOf(c) === led);
  if (own.length) {
    if (suit !== led) return "Follow the suit led";
    if (isTrumps(call)) return;
    const high = Math.max(
      ...trick.filter((p) => suitOf(p.card) === led).map((p) => p.card),
    );
    const due = own.some((c) => pays(call, c) && c < high);
    return due && !(pays(call, card) && card < high)
      ? "A penalty card that can't take the trick has to go"
      : undefined;
  }
  if (isTrumps(call))
    return suit !== call && hand.some((c) => suitOf(c) === call)
      ? "Play a trump"
      : undefined;
  return !pays(call, card) && hand.some((c) => pays(call, c))
    ? "Throw a penalty card"
    : undefined;
}
export const legal = (state, seat) =>
  state.hands[seat].filter((c) => !whyNot(state, seat, c));

export function play(state, seat, card) {
  if (state.phase !== "play" || state.turn !== seat) return;
  if (!state.hands[seat].includes(card) || whyNot(state, seat, card)) return;
  const { call } = state;
  const trick = [...state.trick, { seat, card }];
  const n = state.last.n + 1;
  const next = {
    ...state,
    hands: state.hands.with(
      seat,
      state.hands[seat].filter((c) => c !== card),
    ),
    trick,
    broken: state.broken || suitOf(card) === HEARTS,
    turn: (seat + 1) % 4,
    last: { n, kind: "card", seat, card },
  };
  if (trick.length < 4) return next;
  const { seat: by } = takes(trick, isTrumps(call) ? call : null);
  const got = trick.map((p) => p.card).filter((c) => pays(call, c));
  const done = {
    ...next,
    trick: [],
    lastTrick: { cards: trick, by },
    before: state.lastTrick?.by ?? null,
    taken: state.taken.with(by, state.taken[by] + 1),
    got: state.got.with(by, [...state.got[by], ...got]),
    turn: by,
    last: { n, kind: "trick", seat, card, by },
  };
  const all = sum(done.got.map((g) => g.length)) === COUNT[call];
  return all || !done.hands[0].length ? over(done) : done;
}

function pointsOf({ call, taken, got, lastTrick, before }, seat) {
  if (isTrumps(call)) return 50 * taken[seat];
  if (call === "last")
    return -180 * [before, lastTrick.by].filter((s) => s === seat).length;
  if (call === "tricks") return -EACH.tricks * taken[seat];
  return -EACH[call] * got[seat].length;
}

function over(state) {
  const points = state.players.map((_, s) => pointsOf(state, s) || 0);
  const score = state.score.map((v, s) => v + points[s]);
  const done = state.hand >= HANDS;
  const top = Math.max(...score);
  return {
    ...state,
    phase: "over",
    rows: [...state.rows, { by: state.caller, call: state.call, points }],
    score,
    turn: done ? null : (state.caller + 1) % 4,
    winners: done ? score.flatMap((v, s) => (v === top ? [s] : [])) : null,
  };
}
