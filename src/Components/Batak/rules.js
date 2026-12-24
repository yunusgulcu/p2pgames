import { deal, deck52, rankOf, sorted, suitOf, takes } from "../Cards/cards";
import { lastOf, seatIn, seatOut } from "../Table/midgame";

// İhaleli Batak, for four, each on their own (or in pairs, or two or three
// players, below): 13 cards each, a bid for the
// most tricks names trumps, and the bidder has to take as many. A game is
// a match of `deals` deals (DEALS, the table's mode), each seat dealing in
// turn; the most points at the end wins it.
// - The deal passes round, each seat dealing in turn, dealt again while
//   a hand has nothing over 10 (no A K Q J); the bidding starts
//   at the seat after the dealer's, going round (`next`, counter-clockwise
//   as the table seats them, Board.jsx). Each bids one more than the
//   highest so far, at least 5, or passes, out for good; the last one in
//   takes it. All four pass: the first to speak takes it, at 4 (no one
//   would bid more, a trick a point).
// - The bidder names trumps and leads. Follow the suit led, higher than
//   the highest of it on the table while you can (not once it's been
//   trumped); with none of it, trump, higher than a trump on the table
//   while you can; with neither, play anything. Trumps aren't led till
//   one's been played, unless they're all a hand has.
// - The highest trump takes a trick, or with none, the highest of the suit
//   led; whoever takes it leads the next. `score` says what a deal's worth.
//
// The reference, house rules differing from table to table: Turkish
// Wikipedia's Batak (oyun), the singles game,
// https://tr.wikipedia.org/wiki/Batak_(oyun) (read 2026-11). It decides:
// the bidding from the dealer's right, counter-clockwise; at least 5 to
// bid; everyone passing, the first to speak has to take it at 4 ("ihale (4
// el alma zorunluluğu) ihaleye ilk giren kişiye"); a trump on the table
// over-trumped while you can; a hand with nothing over 10 dealt again (el
// iptal). Where it says nothing, or says otherwise, this table's own
// choice, changed only for a source or as a setting:
// - el iptal at once, by itself (it: that hand's player may ask for it;
//   no one keeps such a hand);
// - higher than the highest of the suit led on the table while you can
//   (it asks only for the suit), and a trump when you can't follow (it
//   says you may);
// - no trump led till one's been played, unless it's all a hand has (it:
//   never leading one, but with its A K Q in a row);
// - the bidder leading (it doesn't say);
// - a point a trick, the bid lost going down (it: 10 a trick bid and 1 an
//   overtrick, -10 a trick bid going down); anyone else who takes none
//   goes down too (it: they're "batmak");
// - a match of `deals` deals, or to so many points (it doesn't say); none
//   of its other extras (el almaz, King) or variants (kanlı).
//
// More ways to play it, from the same article, by how many sit down and the
// table's mode (`optsOf`):
// - Partners (eşli, four players): those across from each other take
//   tricks together, at least 8 to bid, the dealer has to take it at 7;
//   both have what the two are worth. Our own choice: the bidder's partner
//   plays their own hand, not laid open.
// - Three (gömmeli): 16 cards each and four put aside, at least 8 to bid,
//   7 if everyone passes; whoever else takes fewer than two goes down. The
//   bidder names trumps, takes the four up and buries any four (our own
//   choice: it buries them unseen).
// - Two, all our own choice, the article having none: 13 cards each, the
//   rest unseen, at least 7 to bid, 6 if both pass.
// - ×10: its own scores, 10 a trick bid and 1 an overtrick, -10 a trick bid
//   going down; anyone else 10 a trick.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - players: the seated ids; deals: the match's length, 0 endless (ending:
//   ended in ⋯, the deal being played its last); round: the deal being
//   played, from 1; dealer: the seat that dealt it
// - rows: each deal played, { dealer, bidder, contract, trump, points };
//   score: each seat's total, the rows' sum
// - hands: each seat's cards (Cards/cards.js), shown only to its player
// - buried: with three, the four cards aside
// - phase: "bid", "trump", "bury" (with three), "play", "over"; bids: each seat's, null not yet
//   spoken, 0 passed; bidder, contract: who took it, for how many
// - trump: the suit, once named; broken: a trump's been played
// - trick: [{ seat, card }…] on the table; lastTrick: { cards, by }, the
//   one taken last, left in sight till the next lead; taken: each seat's
//   tricks
// - points: each seat's for the deal once it's over (phase "over"); then
//   it's the next dealer's turn to deal (dealNext), or after the last deal
//   no one's, the match won by `winners`, the seats with the most
// - turn: who bids, names trumps, plays or deals next, null once the match
//   is over
// - back: { seat, was }, the last bid and the bidding before it, its
//   maker's to take back (undo) till the next one speaks or trumps are named
// - last: { n, kind, seat… }, what happened last, for the bots and sounds
const ALONE = { min: 5, forced: 4, least: 1, cards: 13 };
const PAIRS = { min: 8, forced: 7, least: 1, cards: 13 };
const THREE = { min: 8, forced: 7, least: 2, cards: 16 };
const TWO = { min: 7, forced: 6, least: 1, cards: 13 };
// how it's played: by so many, and in pairs or not
export const wayOf = ({ players, pairs }) => {
  const n = players.filter(Boolean).length;
  return n === 2 ? TWO : n === 3 ? THREE : pairs ? PAIRS : ALONE;
};

export const seatsOf = ({ players }) => [0, 1, 2, 3].filter((s) => players[s]);
export const next = (seat, state) => {
  const all = seatsOf(state);
  return all.find((s) => s > seat) ?? all[0];
};
// the tricks a seat has, with its partner's
export const tricksOf = ({ taken, pairs }, seat) =>
  taken[seat] + (pairs ? taken[(seat + 2) % 4] : 0);
// whether a seat's the bidder, or their partner
export const onBid = ({ bidder, pairs }, seat) =>
  seat === bidder || (!!pairs && bidder !== null && seat === (bidder + 2) % 4);

// the lengths a match can be, in deals, everyone dealing as often; 0
// endless, played till someone starts a new one (⋯)
export const DEALS = [4, 8, 12, 16, 32, 0];
// or to so many points, ten times that where they're ×10
export const TARGETS = [25, 50, 100];
// The table's mode: "8" deals, then what else is on, "0.50.pairs.x10"
export function optsOf(mode) {
  const [deals, ...more] = String(mode).split(".");
  return {
    deals: DEALS.includes(Number(deals)) ? Number(deals) : 8,
    target: TARGETS.find((n) => more.includes(String(n))) ?? 0,
    pairs: more.includes("pairs"),
    x10: more.includes("x10"),
  };
}
export const modeOf = ({ deals, target, pairs, x10 }) =>
  [target ? 0 : deals, target, pairs && "pairs", x10 && "x10"]
    .filter((v, i) => i === 0 || v)
    .join(".");

// A new match, its first deal dealt
export function newGame(prev, ids, mode = "8", rolled) {
  const same = !!prev && ids.every((id, i) => prev.players[i] === id);
  // dealt again before anyone spoke (New Game in ⋯): the same dealer
  // (the seat before whoever the roll picked to speak first)
  const at = { players: ids };
  const all = seatsOf(at);
  const first = rolled?.starter ?? all[1];
  const dealer = !same
    ? (all.findLast((s) => s < first) ?? all.at(-1))
    : prev.last.kind === "new" && (prev.round ?? 1) === 1
      ? prev.dealer
      : next(prev.dealer, at);
  const { deals, target, x10 } = optsOf(mode);
  const match = {
    mode,
    players: ids,
    deals,
    target: target * (x10 ? 10 : 1),
    x10,
    round: 0,
    rows: [],
    score: [0, 0, 0, 0],
    winners: null,
    last: { n: prev?.last?.n ?? 0 },
  };
  return dealt(match, dealer);
}

// the next deal of the match, dealt by the seat whose turn it is once one
// is over
export function dealNext(state, seat) {
  if (state.phase !== "over" || state.turn === null || state.turn !== seat) {
    return;
  }
  return dealt(state, seat);
}

// an endless match ended (⋯), once a deal's been played: whoever leads
// wins it, at once between deals or in one just dealt (no bid yet), its
// cards put away; mid-deal it ends once that deal's played (`ending`), so
// no one ends it to get out of a deal going badly
export function endMatch(state) {
  const { deals, phase, turn, rows, bids, score, ending } = state;
  if (deals !== 0 || turn === null || !rows.length || ending) return;
  const dealt = phase === "bid" && bids.every((b) => b === null);
  if (phase !== "over" && !dealt) return { ...state, ending: true };
  const top = Math.max(...seatsOf(state).map((s) => score[s]));
  return {
    ...state,
    phase: "over",
    points: rows.at(-1).points,
    hands: [[], [], [], []],
    trick: [],
    lastTrick: null,
    turn: null,
    winners: seatsOf(state).filter((s) => score[s] === top),
    last: { n: state.last.n + 1, kind: "end" },
  };
}

// a deal: the hands dealt by `dealer`, again while one has no A K Q J (el
// iptal, about one deal in 70), the bidding from the seat after
function dealt(state, dealer) {
  const all = seatsOf(state);
  const { cards } = wayOf(state);
  let held;
  do held = deal(all.length, cards);
  while (!held.every((h) => h.some((c) => rankOf(c) > 10)));
  const hands = [0, 1, 2, 3].map((s) => held[all.indexOf(s)] ?? []);
  return {
    ...state,
    pairs: optsOf(state.mode).pairs && all.length === 4,
    round: state.round + 1,
    dealer,
    hands,
    buried:
      all.length === 3
        ? deck52().filter((c) => !held.some((h) => h.includes(c)))
        : [],
    phase: "bid",
    bids: [null, null, null, null],
    bidder: null,
    contract: null,
    trump: null,
    broken: false,
    trick: [],
    lastTrick: null,
    taken: [0, 0, 0, 0],
    points: null,
    turn: next(dealer, state),
    back: null,
    last: { n: state.last.n + 1, kind: "new" },
  };
}

export const highest = (bids) => Math.max(0, ...bids);

// what the seat to speak may bid: 0 to pass, or one over the highest so
// far, at least the least there is (wayOf), up to every trick
export function bidsOpen(state) {
  const { min, cards } = wayOf(state);
  const from = Math.max(min, highest(state.bids) + 1);
  const n = Math.max(0, cards + 1 - from);
  return [0, ...Array.from({ length: n }, (_, i) => from + i)];
}

export function bid(state, seat, n) {
  if (state.phase !== "bid" || state.turn !== seat) return;
  if (!bidsOpen(state).includes(n)) return;
  const bids = state.bids.with(seat, n);
  const last = { n: state.last.n + 1, kind: "bid", seat, bid: n };
  const back = {
    seat,
    was: {
      bids: state.bids,
      phase: "bid",
      turn: seat,
      bidder: null,
      contract: null,
    },
  };
  const left = seatsOf(state).filter((s) => bids[s] !== 0);
  if (left.length === 1 && highest(bids) > 0) {
    const [bidder] = left;
    return {
      ...state,
      bids,
      phase: "trump",
      bidder,
      contract: bids[bidder],
      turn: bidder,
      back,
      last,
    };
  }
  // everyone passed: the first to speak has to take it, the dealer in pairs
  if (!left.length) {
    const { forced } = wayOf(state);
    const bidder = state.pairs ? state.dealer : next(state.dealer, state);
    return {
      ...state,
      bids: bids.with(bidder, forced),
      phase: "trump",
      bidder,
      contract: forced,
      turn: bidder,
      back,
      last,
    };
  }
  let turn = next(seat, state);
  while (bids[turn] === 0) turn = next(turn, state);
  return { ...state, bids, turn, back, last };
}

export function undo(state, seat) {
  if (state.back?.seat !== seat) return;
  return {
    ...state,
    ...state.back.was,
    back: null,
    last: { n: state.last.n + 1, kind: "undo" },
  };
}

export function trump(state, seat, suit) {
  if (state.phase !== "trump" || state.turn !== seat) return;
  if (!(suit >= 0 && suit < 4)) return;
  const named = {
    ...state,
    phase: "play",
    trump: suit,
    back: null,
    last: { n: state.last.n + 1, kind: "trump", seat, suit },
  };
  if (!state.buried?.length) return named;
  // the four aside, the bidder's to hold till four are buried
  const hand = sorted([...state.hands[seat], ...state.buried]);
  return { ...named, phase: "bury", hands: state.hands.with(seat, hand) };
}

export const BURIED = 4;
export function bury(state, seat, cards) {
  if (state.phase !== "bury" || state.turn !== seat) return;
  const hand = state.hands[seat];
  if (new Set(cards).size !== BURIED || !cards.every((c) => hand.includes(c)))
    return;
  return {
    ...state,
    phase: "play",
    hands: state.hands.with(
      seat,
      hand.filter((c) => !cards.includes(c)),
    ),
    buried: cards,
    last: { n: state.last.n + 1, kind: "bury", seat },
  };
}

// the cards `seat` may play now
export function legal(state, seat) {
  const hand = state.hands[seat];
  const { trick, trump } = state;
  const of = (suit) => hand.filter((c) => suitOf(c) === suit);
  if (!trick.length) {
    const rest = hand.filter((c) => suitOf(c) !== trump);
    return state.broken || !rest.length ? hand : rest;
  }
  // over the highest of `suit` on the table, if any of `cards` are
  const higher = (cards, suit) => {
    const top = Math.max(
      -1,
      ...trick.map((p) => p.card).filter((c) => suitOf(c) === suit),
    );
    const over = cards.filter((c) => c > top);
    return over.length ? over : cards;
  };
  const led = suitOf(trick[0].card);
  const trumped = led !== trump && trick.some((p) => suitOf(p.card) === trump);
  if (of(led).length) return trumped ? of(led) : higher(of(led), led);
  if (of(trump).length) return higher(of(trump), trump);
  return hand;
}

// why `card` can't be played, to the one whose turn it is
export function whyNot(state, seat, card) {
  if (state.phase !== "play" || state.turn !== seat) return;
  const ok = legal(state, seat);
  if (ok.includes(card)) return;
  if (!state.trick.length) return "No trumps till one's been played";
  const led = suitOf(state.trick[0].card);
  if (suitOf(ok[0]) === led && suitOf(card) !== led) {
    return "Follow the suit led";
  }
  if (suitOf(ok[0]) !== suitOf(card))
    return "Trump it: you have none of the suit led";
  return "Play higher: you have one that beats it";
}

// a deal's points: each seat's tricks, its partner's with them, but less the
// contract for a bidder short of it, or anyone else who took too few
// (they've gone down, batmak); ×10, as the article has it
export function score(state) {
  const { players, contract, x10 } = state;
  const { least } = wayOf(state);
  const ten = x10 ? 10 : 1;
  return players.map((id, s) => {
    if (!id) return 0;
    const n = tricksOf(state, s);
    const bid = onBid(state, s);
    if (n < (bid ? contract : least)) return -contract * ten;
    return bid && x10 ? contract * ten + n - contract : n * ten;
  });
}

export function play(state, seat, card) {
  if (state.phase !== "play" || state.turn !== seat) return;
  if (!legal(state, seat).includes(card)) return;
  const hands = state.hands.with(
    seat,
    state.hands[seat].filter((c) => c !== card),
  );
  const trick = [...state.trick, { seat, card }];
  const broken = state.broken || suitOf(card) === state.trump;
  const n = state.last.n + 1;
  if (trick.length < seatsOf(state).length) {
    return {
      ...state,
      hands,
      trick,
      broken,
      turn: next(seat, state),
      last: { n, kind: "play", seat, card },
    };
  }
  const by = takes(trick, state.trump).seat;
  const taken = state.taken.with(by, state.taken[by] + 1);
  const done = {
    ...state,
    hands,
    trick: [],
    lastTrick: { cards: trick, by },
    broken,
    taken,
    turn: by,
    last: { n, kind: "trick", seat, card, by },
  };
  if (hands[by].length) return done;
  const points = score(done);
  const { dealer, bidder, contract, trump } = state;
  // a game from before matches: one deal
  const rows = [
    ...(state.rows ?? []),
    { dealer, bidder, contract, trump, points },
  ];
  const totals = state.score.map((p, s) => p + points[s]);
  const { deals = 1, target, ending } = state;
  const all = seatsOf(state);
  const top = Math.max(...all.map((s) => totals[s]));
  const end =
    (deals > 0 && rows.length >= deals) ||
    (target > 0 && top >= target) ||
    !!ending;
  return {
    ...done,
    phase: "over",
    points,
    rows,
    score: totals,
    // the next seat deals the next deal; after the last, the match is won
    turn: end ? null : next(dealer, state),
    winners: end ? all.filter((s) => totals[s] === top) : null,
  };
}

// the deal under way dealt again, for whoever's in it now
const again = (state, dealer = state.dealer) =>
  dealt({ ...state, round: state.round - 1 }, dealer);

// a seat closed: between deals it's out of the next, during one that's
// dealt again without it
export function closeSeat(state, seat) {
  const out = {
    ...seatOut(state, seat),
    score: state.score.with(seat, 0),
  };
  if (state.phase === "over") return out;
  return again(out, seat === state.dealer ? next(seat, out) : state.dealer);
}

// one more in it between deals, or in one no one's bid in yet, dealt again;
// level with whoever's last
export function joinSeat(state, seat, id) {
  const fresh = state.phase === "bid" && state.bids.every((b) => b === null);
  if (state.phase !== "over" && !fresh) return;
  const into = {
    ...seatIn(state, seat, id),
    score: state.score.with(seat, state.score[lastOf(state)]),
  };
  return fresh ? again(into) : into;
}
