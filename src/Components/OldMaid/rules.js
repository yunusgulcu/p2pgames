import { groupBy, shuffle, sortBy } from "lodash-es";
import { KING, deck52, rankOf } from "../Cards/cards";
import { after, seatOut } from "../Table/midgame";

// Old Maid as it's played in Turkey, Papaz kaçtı, two to six players
// (https://www.pagat.com/passing/oldmaid.html, its Papaz Kaçtı): a deck with
// one king of its four, 49 cards, dealt out. Two of a number are laid down;
// then, round the table, each takes a card unseen from the one before them,
// and lays it down if it makes a pair. Whoever's left with the king has a
// point against them; at 3 (ENDS, the table's mode; 5 in the reference, a
// long game) the game's over, and the fewest win.
// - Someone out of cards is safe; the next one with cards offers theirs.
// - Pairs are laid by themselves: nothing's gained by keeping one.
//
// The state, the same in every page (Table: `turn`, `winners`, `score`):
// - hands: each seat's cards, in the order they're held out, null for one
//   not in it
// - from: whose hand the turn's player takes from
// - laid: the last pair laid down, { seat, cards }, or null; pairs: how many
//   have been
// - ends: the points that end it; rows: each round, { points, by }, `by` the
//   one left with the king
// - starter: who offered first; phase: "play" or "over", then `turn` deals
//   the next round (dealNext), or is null once the game's over
// - last: { n, kind: "new" | "take", seat, from, card, pair }
export const ENDS = [1, 3, 5];
export const isKing = (card) => rankOf(card) === KING;

const inHand = (hand) => !!hand?.length;

export function newGame(prev, ids, mode = "3", rolled) {
  const to = ENDS.includes(Number(mode)) ? Number(mode) : 3;
  return dealt(
    {
      mode,
      ends: to,
      players: ids,
      rows: [],
      score: ids.map(() => 0),
      winners: null,
      last: { n: prev?.last?.n ?? 0 },
    },
    rolled?.starter ?? ids.findIndex(Boolean),
  );
}

// the pairs out of a hand, and what's left of it
function lay(hand) {
  const left = Object.values(groupBy(hand, rankOf)).flatMap((of) =>
    of.length % 2 ? [of.at(-1)] : [],
  );
  return sortBy(left, (c) => hand.indexOf(c));
}

function dealt(state, starter) {
  const seats = state.players.flatMap((id, s) => (id ? [s] : []));
  const [king] = shuffle(deck52().filter(isKing));
  const cards = shuffle(deck52().filter((c) => !isKing(c) || c === king));
  const at = (s) => (seats.indexOf(s) - seats.indexOf(starter)) % seats.length;
  const hands = state.players.map((id, s) =>
    id
      ? lay(
          cards.filter(
            (_, i) =>
              i % seats.length === (at(s) + seats.length) % seats.length,
          ),
        )
      : null,
  );
  const held = hands.flatMap((h) => h ?? []).length;
  return offered(
    {
      ...state,
      hands,
      starter,
      phase: "play",
      laid: null,
      pairs: (49 - held) / 2,
      last: { n: state.last.n + 1, kind: "new" },
    },
    starter,
  );
}

// `seat` holds out their cards, or once they've none the next who has, for
// the one after to take from; only one left with cards has the king
function offered(state, seat) {
  const { hands } = state;
  if (hands.filter(inHand).length > 1) {
    const from = inHand(hands[seat]) ? seat : after(hands, seat, inHand);
    return { ...state, from, turn: after(hands, from, inHand) };
  }
  const by = hands.findIndex(inHand);
  const score = state.score.with(by, state.score[by] + 1);
  const done = score[by] >= state.ends;
  const least = Math.min(...score.filter((_, s) => state.players[s]));
  return {
    ...state,
    phase: "over",
    from: null,
    score,
    rows: [
      ...state.rows,
      { by, points: state.players.map((id, s) => id && Number(s === by)) },
    ],
    turn: done ? null : after(state.players, state.starter),
    winners: done
      ? score.flatMap((v, s) => (state.players[s] && v === least ? [s] : []))
      : null,
  };
}

export const dealNext = (state) =>
  state.phase === "over" && state.turn !== null
    ? dealt(state, state.turn)
    : undefined;

// the card at `at` in the hand held out, taken
export function take(state, seat, at) {
  const { hands, from, turn, phase } = state;
  const card = hands[from]?.[at];
  if (phase !== "play" || turn !== seat || card === undefined) return;
  const twin = hands[seat].find((c) => rankOf(c) === rankOf(card));
  const pair = twin !== undefined;
  // held anywhere among the rest, so the one who takes next can't tell
  const own = pair
    ? hands[seat].filter((c) => c !== twin)
    : shuffle([...hands[seat], card]);
  return offered(
    {
      ...state,
      hands: hands
        .with(
          from,
          hands[from].filter((c) => c !== card),
        )
        .with(seat, own),
      laid: pair ? { seat, cards: [twin, card] } : state.laid,
      pairs: state.pairs + Number(pair),
      last: { n: state.last.n + 1, kind: "take", seat, from, card, pair },
    },
    seat,
  );
}

// a seat closed: its cards go to the next one with any, who lays their pairs
export function closeSeat(state, seat) {
  const next = { ...seatOut(state, seat), score: state.score.with(seat, 0) };
  if (state.phase === "over") {
    return { ...next, hands: state.hands.with(seat, null) };
  }
  const to = after(state.hands, seat, inHand);
  const hand = lay([...state.hands[to], ...state.hands[seat]]);
  const hands = state.hands.with(seat, null).with(to, hand);
  const pairs =
    state.pairs +
    (state.hands[to].length + state.hands[seat].length - hand.length) / 2;
  const { from } = state;
  return offered({ ...next, hands, pairs }, hands[from] ? from : to);
}
