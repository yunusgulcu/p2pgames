import { cloneDeep, max, omit, pick, shuffle, sortBy, sum } from "lodash-es";
import * as game from "./game";
import { nameOf } from "./game";
import {
  colorOf,
  coloursOf,
  isOkey,
  meldOrder,
  okeyStandsFor,
  rankOf,
  splitMelds,
} from "./melds";
import { AMERICANO, invalid, setupOf } from "./rulesets";

// The one module the table, the bots and scripts play by: these are
// game.js's own (a hand's moves that need nothing more, and the table's
// facts); its draw, discard and finish are only whole as wrapped here.
export {
  allSeats,
  decodeSave,
  encodeSave,
  ended,
  gatherOrder,
  gathers,
  initialState,
  justOpened,
  moveTiles,
  partner,
  partnerOf,
  pileFor,
  pileOut,
  placeAround,
  placeTiles,
  previous,
  restore,
  rowOf,
  lineOf,
  withLine,
  seat,
  seatAt,
  setsOf,
  shuffleDiscards,
  shuffledPile,
  tableSeats,
  standIn,
  nameOf,
  tiles,
  tileSet,
} from "./game";

// Every game, played in rounds, each opening (el açma) its own way: with
// the melds it asks for (Americano's), with points or pairs (101's), or
// not at all, finished from the hand (Elden, classic). Same shape as
// game.js: (state, player, ...args) => new state | message. The numbers
// and switches come from the game's ruleset (state.rules, rulesets.js).

const { seat, roundOver } = game;
const tableTile = (tile) => ({ ...tile, source: "table", hidden: false });
export const roundOf = (state) => state.rules.rounds[state.round - 1];
// a round finished from the hand: nothing is laid down
export const isElden = (state) =>
  !roundOf(state).melds && !roundOf(state).opening;
// A tile on your own rack turned face down, or up again, while the round is
// played: once it's over, the hands show as they ended
export const canFlip = (state, player, tile) =>
  state.gameState === "play" && tile.source === `hand-${player}`;
export function flipTile(state, player, tileId) {
  const tile = seat(state, player)?.hand.find((t) => t?.id === tileId);
  if (!tile || !canFlip(state, player, tile)) return;
  const s = cloneDeep(state);
  const flipped = seat(s, player).hand.find((t) => t?.id === tileId);
  flipped.hidden = !flipped.hidden;
  return s;
}

// Whether `player` may lay tiles down now: on their turn, once drawn, in a
// round that lays (not Elden)
export const canLay = (state, player) =>
  state.gameState === "play" &&
  state.currentPlayer === player &&
  state.drawn &&
  !isElden(state);
const wrap = (state) => state.rules.wrapRuns;
const pairsOf = (tiles) => Array(tiles.length / 2).fill(["pair", 2]);
// a round that opens with pairs (Americano's 4 çift)
export const pairRound = (state) =>
  !!state.rules?.rounds?.[state.round - 1]?.melds?.some(
    ([type]) => type === "pair",
  );

// Whether anyone may look through the discard piles: on a pair round
// (peekPairRounds), or once someone's opened with pairs (peekWithPairs)
export const canPeek = (state) =>
  (pairRound(state) && state.rules.peekPairRounds) ||
  (state.rules.peekWithPairs &&
    Object.values(state.openedWithPairs ?? {}).some(Boolean));

// `first`: whose turn the first round starts with, by place among the
// players (the roll, hooks/useRoll.js); the rounds after go on round from it
export function startGame(state, deal, rules = AMERICANO, first = 0) {
  if (rules.partners && state.players.filter((p) => p.user).length !== 4) {
    return { ...state, message: "Partners take four players" };
  }
  const s = game.startGame({ ...state, rules }, deal, first);
  if (s.gameState !== "play") return s;
  // a new game, wrong calls forgotten (catchDiscard)
  const players = s.players.map((p) => omit(p, "calls"));
  return { ...s, players, first, round: 1, scores: {} };
}

// Whoever's in the seats `ids`, in that order, in the same seats from the
// first: sat down as they rolled (useRoll.js)
const SITS = ["user", "userKey", "away", "awayName"];
export function sitAsRolled(state, ids) {
  const to = ids.toSorted((a, b) => a - b);
  return {
    ...state,
    players: state.players.map((p) => {
      const from = ids[to.indexOf(p.id)];
      if (from === undefined) return p;
      return { ...omit(p, SITS), ...pick(seat(state, from), SITS) };
    }),
  };
}

// The round void, back to before it was dealt (its penalties too): seats can
// be freed and taken, and Next Round deals it again, from the same seat
export function redealRound(state) {
  if (roundOver(state)) return roundOver(state);
  return {
    ...state,
    players: game.allSeats(state.players, game.seatsOf(state)).map((p) => ({
      ...p,
      hand: [],
      discardPile: [],
      inbox: [],
      claim: null,
      caught: [],
    })),
    melds: [],
    turnMoves: [],
    lastMelded: [],
    finishTile: null,
    offer: null,
    owes: null,
    drawPile: game.shuffledPile(state.rules),
    okeyTile: null,
    gameState: "roundEnd",
    replay: true,
    message: `Round ${state.round}: dealt again`,
  };
}

// Standing up from a seat: empty, and out of the deals until someone sits
// in it, its scores kept. Mid-round its hand stays in the round, for a
// friend to sit down to.
export function standUp(state, player) {
  if (!seat(state, player)) return;
  const s = cloneDeep(state);
  const leaver = seat(s, player);
  s.message = `${leaver.user?.name ?? "Someone"} left`;
  leaver.user = null;
  leaver.userKey = null;
  delete leaver.away; // nobody sits back down in it by themselves
  delete leaver.awayName;
  return s;
}

// A player leaving the round, or their empty seat closed (closeSeat): stood
// up from, and mid-round out of the round too, its hand, discards and inbox
// shuffled back into the middle pile (its melds stay on the table) and the
// turn passing on if it was theirs, so nobody waits on it.
export function leaveRound(state, player) {
  const s = standUp(state, player);
  if (!s || state.gameState !== "play") return s;
  if (state.rules.partners) return "Partners take four players";
  if (state.players.length < 3) return "A round takes two players";
  if (s.currentPlayer === player) {
    Object.assign(s, game.turnStart(game.next(s.players, player).id));
    s.offer = null;
  }
  if (s.offer?.from === player) s.offer = null;
  if ([s.owes?.from, s.owes?.to].includes(player)) s.owes = null;
  if (s.tookDiscard?.player === player || s.tookDiscard?.from === player) {
    s.tookDiscard = null;
  }
  const { hand, discardPile, inbox } = seat(s, player);
  const back = [...hand, ...discardPile, ...(inbox ?? [])].filter(Boolean);
  const ids = back.map((t) => t.id);
  s.drawPile = shuffle([
    ...s.drawPile,
    ...back.map((t) => ({ ...t, source: "draw-pile", hidden: true })),
  ]);
  s.players = s.players.filter((p) => p.id !== player);
  // back in the pile, a caught tile is a tile like any other
  for (const p of s.players)
    p.caught = p.caught?.filter((id) => !ids.includes(id));
  if (ids.includes(s.lastDiscard)) s.lastDiscard = null;
  return s;
}

// Sitting down in `player`'s seat as `user`, played by the page `key`. In a
// seat in the round its hand is theirs (one they dropped out of, stood up
// from, or a bot's, which a person takes over but a bot keeps away for
// them). Mid-round in one that isn't, they're dealt a hand from the middle
// pile (game.dealsIn) and play when the turn reaches them, starting level
// with whoever's losing, as between rounds.
export function sit(state, player, user, key) {
  const s = cloneDeep(state);
  let taken = seat(s, player);
  if (!taken && state.gameState === "play") {
    if (state.rules.partners) return "Partners take four players";
    if (!game.dealsIn(state)) return "Not enough tiles left to deal you in";
    const size = state.rules.handSize;
    const hand = game.dealHand(
      s.drawPile,
      player,
      size,
      undefined,
      2 * game.rowOf(s, player),
    );
    const dealt = new Set(hand.filter(Boolean).map((t) => t.id));
    s.drawPile = s.drawPile.filter((t) => !dealt.has(t.id));
    taken = {
      ...game.seatAt(s, player),
      hand,
      discardPile: [],
      inbox: [],
      claim: null,
      caught: [],
    };
    s.players = sortBy([...s.players, taken], "id");
    if (!s.scores[player] && s.round > 1) {
      s.scores = {
        ...s.scores,
        [player]: levelled(s.scores, s.players, s.round - 1),
      };
    }
  }
  if (!taken) return;
  taken.user = user;
  taken.userKey = key;
  if (!user.bot) {
    delete taken.away;
    delete taken.awayName;
  }
  s.message = "";
  return s;
}

// Seats whose page has gone from `present` (the pages at the table, by
// key), never this page's own (`localID`: it drops out only as this page
// unloads, where marking it away would have it sit back down, over and
// over). A player's is left for them to come back to (away); a bot is
// played on by the page with the lowest key. Seeing no one else means this
// page is the one offline: a phone waking up drops everyone it hasn't heard
// from in 30s, and must not unseat them, nor play their bots; alone at a
// table of bots (a reload), it does.
// `open`: a public room, where one left alone doesn't wait for the rest
export function markGone(state, present, localID, userId, open = false) {
  const gone = state.players.filter(
    (p) => p.userKey && p.userKey !== localID && !present.has(p.userKey),
  );
  if (!gone.length) return;
  const alone = !open && present.size <= 1;
  const others = state.players.some(
    (p) => p.user && !p.user.bot && p.user.id !== userId,
  );
  const adopt = localID === Math.min(...present.keys()) && (!alone || !others);
  const s = cloneDeep(state);
  let changed = false;
  let leaver = null;
  for (const p of s.players) {
    if (!gone.some((g) => g.id === p.id)) continue;
    if (p.user?.bot) {
      if (adopt) p.userKey = localID;
      changed ||= adopt;
      continue;
    }
    if (alone) continue;
    leaver = p.user?.name || "Someone";
    // theirs to come back to (sit), their name on the seat meanwhile; a
    // stand-in's (handOver) stays its player's
    p.away ??= p.user?.id;
    p.awayName ??= p.user?.name;
    p.user = null;
    p.userKey = null;
    changed = true;
  }
  if (!changed) return;
  return { ...s, ...(leaver && { message: `${leaver} left` }) };
}

// The seat `user` sits back down in by themselves: the one they dropped out
// of (away), unless someone took it (a bot playing it meanwhile makes way),
// or theirs still held by a page of theirs that's gone from `present` (a
// tab duplicated with their login leaves the seat to the first)
export const seatToSitBack = (state, user, present) =>
  state.players.find((p) =>
    p.user && !p.user.bot
      ? p.user.id === user.id && !present.has(p.userKey)
      : p.away === user.id,
  )?.id;

// The empty seats the ⋯ menu offers a bot (and mid-round Sit): outside a
// round the table's; mid-round those it can take on, dealt in (dealsIn),
// the ones the table would show between rounds
export function freeSeats(state) {
  // outside a round, every empty seat at the table
  if (state.gameState !== "play") {
    return game
      .tableSeats(state)
      .filter(game.isFree)
      .map((p) => p.id);
  }
  if (!game.dealsIn(state)) return [];
  const all = game.allSeats(state.players, game.seatsOf(state));
  return game
    .tableSeats({ ...state, players: all })
    .filter((p) => game.isFree(p) && !seat(state, p.id))
    .map((p) => p.id);
}

// A player lets someone watching their hand play it while they're away
// (⋯, one they've let watch: useWatch): `user`, on the page `key`, has the
// seat, which stays its player's to come back to (away) and under their
// name, its score theirs. Sitting down in it again (sit) takes it back at
// once; the stand-in handing it back (handBack), or their page going
// (markGone), leaves it waiting for its player, who sits back down by
// themselves (seatToSitBack).
export function handOver(state, player, user, key) {
  const mine = seat(state, player);
  if (!mine?.user || mine.user.bot || mine.away || !user?.id || !key) return;
  const seated = (p) => p.user?.id === user.id || p.away === user.id;
  if (state.players.some(seated)) return;
  const s = cloneDeep(state);
  const taken = seat(s, player);
  s.message = `${user.name} plays for ${taken.user.name}`;
  Object.assign(taken, {
    away: taken.user.id,
    awayName: taken.user.name,
    user,
    userKey: key,
  });
  return s;
}

export function handBack(state, player) {
  if (!game.standIn(seat(state, player))) return;
  const s = cloneDeep(state);
  Object.assign(seat(s, player), { user: null, userKey: null });
  s.message = "";
  return s;
}

// The table grows or shrinks by a seat, in the lobby or during a game (⋯),
// only ever by someone at it asking: a seat stood up from stays a seat.
// One more while the tiles in play hold every hand (the rulesets' own
// check); an empty one closed, whichever it is: the last, the count goes
// down, another is left out by its number (rules.closed), so nobody
// changes place, colour or score, and opening a seat brings it back first.
// The seat is sat down in, dealt in and scored as any empty one, and the
// next game keeps the table as it is. Not with partners, who are four.
const table = (state) =>
  state.gameState === "start" ? setupOf(state) : state.rules;
// mid-round an empty seat's hand waits for whoever sits down, and goes back
// into the pile if it's closed
const taken = (state, p) =>
  !!(p.user || p.away || (state.gameState !== "play" && p.hand.length));

// the seats showing, the empty ones too (between rounds' and a round's)
const showing = (state) =>
  game.tableSeats({
    ...state,
    players: game.allSeats(state.players, table(state).seats),
  });

// the seats that can be closed: the empty ones showing, while two stay, in
// the round too
export function closable(state, player) {
  if (!seat(state, player)?.user || table(state).partners) return [];
  const shown = showing(state);
  if (shown.length <= 2) return [];
  const two = state.gameState === "play" && state.players.length <= 2;
  return shown
    .filter((p) => !taken(state, p) && !(two && seat(state, p.id)))
    .map((p) => p.id);
}

function reseat(state, player, rules, said) {
  const wrong = invalid(rules);
  if (wrong) return wrong;
  const lobby = state.gameState === "start";
  return {
    ...state,
    [lobby ? "setup" : "rules"]: rules,
    ...(!lobby && { message: `${nameOf(seat(state, player))} ${said}` }),
  };
}

export function openSeat(state, player) {
  const rules = table(state);
  if (!seat(state, player)?.user) return;
  if (rules.partners) return "Partners take four players";
  const closed = rules.closed ?? [];
  const back = Math.min(...closed);
  const next = closed.length
    ? { ...rules, closed: closed.filter((id) => id !== back) }
    : { ...rules, seats: rules.seats + 1 };
  return reseat(state, player, next, "opened a seat");
}

export function closeSeat(state, player, id) {
  const rules = table(state);
  if (!closable(state, player).includes(id)) {
    return (
      taken(state, seat(state, id) ?? { hand: [] }) && "Free the seat first"
    );
  }
  const left =
    state.gameState === "play" && seat(state, id)
      ? leaveRound(state, id)
      : state;
  // left out by its number; the table ends at its last seat not closed
  let closed = [...(rules.closed ?? []), id];
  let { seats } = rules;
  while (closed.includes(seats)) seats--;
  closed = closed.filter((x) => x < seats);
  return reseat(left, player, { ...rules, seats, closed }, "closed a seat");
}

// The seat a page joining the table sits down in by itself: the first empty
// one at the table (mid-round, one stood up from, its hand there to take
// over; never dealt in, that's the ⋯ menu's); none while its player has a
// seat to come back to
export function seatToJoin(state, user) {
  if (state.players.some((p) => p.away === user.id)) return;
  return game.tableSeats(state).find(game.isFree)?.id;
}

// The same in a public room, where a bot plays only till someone comes: its
// seat after the empty ones, and mid-round one dealt in, last
export function seatToTake(state, user) {
  if (state.players.some((p) => p.away === user.id)) return;
  return (
    seatToJoin(state, user) ??
    state.players.find((p) => p.user?.bot)?.id ??
    (state.gameState === "play" ? freeSeats(state)[0] : undefined)
  );
}

// A new name goes on the player's seat, and nothing else changes
export function rename(state, user) {
  const mine = state.players.find((p) => p.user?.id === user.id);
  if (!mine || mine.user.name === user.name) return;
  return {
    ...state,
    players: state.players.map((p) => (p === mine ? { ...p, user } : p)),
  };
}

// A new seat's score line, level with whoever is losing: the worst total
// among `players`, in the last of the `rows` rounds scored so far
const levelled = (scores, players, rows) => [
  ...Array(rows - 1).fill(null),
  max(players.filter((p) => scores[p.id]).map((p) => sum(scores[p.id]))) ?? 0,
];

// Deals every seat sat in, and every seat whose player dropped out (away):
// they can sit back down (a phone that slept) or a friend take over, and
// the seat is scored either way. A seat back after rounds without it has
// each one it missed written as that round's worst, so sitting out never
// pays; someone who sits in a new seat starts level with whoever is losing.
export function nextRound(state, deal) {
  if (state.gameState !== "roundEnd") return;
  const players = state.players.filter((p) => p.user || p.away);
  if (players.length < 2) return "not enough players to start the game";
  // a hand nobody finished is dealt again by the same player
  const round = state.replay ? state.round : state.round + 1;
  const scores = { ...state.scores };
  const worstOf = (i) =>
    max(Object.values(state.scores).map((line) => line[i]));
  for (const p of players) {
    const line = [...(scores[p.id] ?? [])];
    // from its first score to the rounds played before this deal
    const first = line.findIndex((v) => v != null);
    for (let i = first + 1; first >= 0 && i < round - 1; i++) {
      const paid = worstOf(i);
      if (line[i] == null && paid != null) line[i] = paid;
    }
    if (first >= 0) scores[p.id] = line;
  }
  for (const p of players)
    scores[p.id] ??= levelled(scores, players, state.round);
  return game.dealRound(
    { ...state, players, scores, round },
    game.shuffledPile(state.rules),
    deal,
    ((state.first ?? 0) + round - 1) % players.length,
  );
}

// Picks a game up from anywhere: a fresh deal at `round`, with each seated
// player's total so far (in the row before that round) and `starter` to
// play first.
export function setUp(state, round, totals, starter, rules = AMERICANO) {
  const s = startGame(state, undefined, rules);
  if (s.gameState !== "play") return s.message;
  const carried = (id) =>
    round > 1 ? [...Array(round - 2).fill(null), Number(totals[id]) || 0] : [];
  return game.dealRound(
    {
      ...s,
      round,
      scores: Object.fromEntries(s.players.map((p) => [p.id, carried(p.id)])),
    },
    game.shuffledPile(s.rules),
    undefined,
    Math.max(
      0,
      s.players.findIndex((p) => p.id === starter),
    ),
  );
}

const KEEP = "Keep a tile to discard";

// a penalty during play, on top of the hand's score at its end
function penalize(s, player, points) {
  s.penalties = {
    ...s.penalties,
    [player]: (s.penalties?.[player] ?? 0) + points,
  };
}

// Why the player can't take these tile ids out of their hand now, if they
// can't
function cantTake(state, player, ids) {
  if (roundOver(state)) return roundOver(state);
  if (state.currentPlayer !== player) return "Not your turn";
  if (!state.drawn) return "Draw a tile first";
  const hand = seat(state, player).hand;
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => hand.some((t) => t?.id === id))
  ) {
    return "Select tiles from your rack";
  }
  if (hand.filter(Boolean).length - ids.length < 1) return KEEP;
}

// Takes the groups (arrays of tile ids) out of the player's hand on their
// turn. Returns [newState, groups of tiles] or a message.
function takeFromHand(state, player, groups) {
  const ids = groups.flat();
  const cant = cantTake(state, player, ids);
  if (cant) return cant;
  const hand = seat(state, player).hand;
  const s = cloneDeep(state);
  const me = seat(s, player);
  const tiles = groups.map((g) =>
    g.map((id) => hand.find((t) => t?.id === id)),
  );
  me.hand = me.hand.map((t) => (t && ids.includes(t.id) ? null : t));
  return [s, tiles];
}

function canBuild(state, player) {
  if (isElden(state)) return "No laying down this round: finish from your hand";
  if (!state.opened[player]) return "Open your hand first";
  if (game.justOpened(state, player) && !state.rules.buildWhenOpening) {
    return "You can lay more from next turn";
  }
}

// A meld's points: each tile at face value, an okey as the tile it stands
// for where it sits
const points = (meld, ind) =>
  sum(
    meld.tiles.map((t, i) =>
      isOkey(t, ind) ? okeyStandsFor(meld, i, ind).rank : rankOf(t, ind),
    ),
  );

// The sets and runs a row of picked tiles makes as it lies on the rack (an
// okey counts where it stands), the most points it can; a tile that fits
// none stays on the rack.
function asLaid(row, ind, wrapRuns) {
  const best = [{ total: 0, melds: [] }]; // for the row up to each tile
  row.forEach((_, i) => {
    const keep = (j, total, melds) => {
      if (!best[j] || total > best[j].total) best[j] = { total, melds };
    };
    keep(i + 1, best[i].total, best[i].melds); // tile i stays
    for (let j = i + 3; j <= row.length; j++) {
      const g = row.slice(i, j);
      const seri = meldOrder(g, "seri", ind, wrapRuns);
      const kut = !seri && meldOrder(g, "kut", ind);
      const meld = seri
        ? { type: "seri", tiles: seri }
        : kut && { type: "kut", tiles: kut };
      if (meld) {
        keep(j, best[i].total + points(meld, ind), [...best[i].melds, meld]);
      }
    }
  });
  return best[row.length];
}

// the tiles side by side on a rack, group by group: an empty slot or the
// end of a line as the owner's screen shows it (every `line` slots, lineOf)
// separates them, so what's laid is what they see laid out, never regrouped
// across a line's end (upright, a run of more than ten goes down as two)
export function groupsOf(slots, line) {
  const groups = [];
  slots.forEach((t, i) => {
    if (!t) return;
    if (i % line === 0 || !slots[i - 1]) groups.push([]);
    groups.at(-1).push(t);
  });
  return groups;
}

// 101: what the sets and runs as they lie on a player's rack are worth, as
// the opening counts them
export const rackPoints = (state, player) =>
  sum(
    groupsOf(seat(state, player)?.hand ?? [], game.lineOf(state, player)).map(
      (g) => asLaid(g, state.okeyTile, wrap(state)).total,
    ),
  );

// 101's opening: sets and runs as laid out on the rack (a gap or a tile
// left out separates them, and an okey counts where it stands) worth
// `points`, or (withPairs) `pairs` pairs or more anywhere on the rack;
// picked tiles that make neither stay on the rack. Returns [melds, with
// pairs] or null.
// What opening with points takes this round: its points, or with
// katlamalı (raiseOpening) more than the highest opening so far
export const pointsToOpen = (state) =>
  Math.max(
    roundOf(state).opening.points,
    state.rules.raiseOpening ? (state.highestOpening ?? 0) + 1 : 0,
  );

function openingOf(state, player, ids, withPairs) {
  const { okeyTile: ind, rules } = state;
  const { opening } = roundOf(state);
  const hand = seat(state, player).hand;
  const groups = groupsOf(
    hand.map((t) => (ids.includes(t?.id) ? t : null)),
    game.lineOf(state, player),
  );
  const laid = groups.map((g) => asLaid(g, ind, wrap(state)));
  const melds = laid.flatMap((l) => l.melds);
  // all but the tile to finish with opens under the points too (finishInOne)
  const allButOne =
    rules.finishInOne &&
    sum(melds.map((m) => m.tiles.length)) === hand.filter(Boolean).length - 1;
  const total = sum(laid.map((l) => l.total));
  if (total >= pointsToOpen(state) || allButOne) return [melds, false, total];
  if (!withPairs) return null;
  // as many pairs as there are
  const tiles = groups.flat();
  for (let n = Math.floor(tiles.length / 2); n >= opening.pairs; n--) {
    const pairs = splitMelds(
      tiles,
      ind,
      Array(n).fill(["pair", 2]),
      false,
      true,
    );
    if (pairs) return [pairs, true];
  }
  return null;
}

// withPairs false (openAll): sets and runs only, pairs are picked by hand
export function openHand(state, player, groups, withPairs = true) {
  const { melds: required, opening } = roundOf(state);
  if (isElden(state)) return "No opening this round: finish from your hand";
  if (state.opened[player]) return "You've already opened";
  const picked = takeFromHand(state, player, groups);
  if (typeof picked === "string" && picked !== KEEP) return picked;
  if (!withPairs && required?.some(([type]) => type === "pair")) {
    return "Pick the pairs to open with";
  }
  const hand = seat(state, player).hand;
  const tiles = groups.flat().map((id) => hand.find((t) => t?.id === id));

  // the required melds, out of the picked tiles wherever they sit on the
  // rack; picked tiles left over stay on the rack
  const [melds, pairs] = opening
    ? (openingOf(state, player, groups.flat(), withPairs) ?? [])
    : [splitMelds(tiles, state.okeyTile, required, wrap(state), true), false];
  if (!melds) return openWith(state);
  const s = layOpening(state, player, melds, groups);
  if (typeof s === "string") return s;
  s.opened = { ...s.opened, [player]: true };
  if (pairs) s.openedWithPairs = { ...s.openedWithPairs, [player]: true };
  return s;
}

// what the round opens with, said when a pick or a turn falls short of it
const openWith = (state) => {
  const { name, opening } = roundOf(state);
  return opening
    ? `Open with ${pointsToOpen(state)}+ or ${opening.pairs} pairs`
    : `Open with exactly: ${name}`;
};

// an opening's melds, or some of them, out of the hand and onto the table
function layOpening(state, player, melds, groups) {
  const tiles = melds.flatMap((m) => m.tiles);
  const taken = takeFromHand(state, player, [tiles.map((t) => t.id)]);
  if (typeof taken === "string") return taken;
  const [s] = taken;
  lay(s, player, melds, groups.flat());
  game.logMove(s, player, "opened", tiles);
  return s;
}

// the ids of the tiles a player put on the table this turn, by these moves
const putDown = (state, player, moves) =>
  new Set(
    (state.turnMoves ?? [])
      .filter((m) => m.by === player && moves.includes(m.move))
      .flatMap((m) => m.tiles),
  );

// the melds a player laid this turn, as they lie
function laidNow(state, player, moves = ["opened", "laid"]) {
  const ids = putDown(state, player, moves);
  return state.melds.filter((m) => m.tiles.some((t) => ids.has(t.id)));
}

// what they're worth, the tiles added to them since left out
function worthOf(state, player, melds) {
  const added = putDown(state, player, ["added"]);
  return sum(
    melds.map((m) =>
      points(
        { ...m, tiles: m.tiles.filter((t) => !added.has(t.id)) },
        state.okeyTile,
      ),
    ),
  );
}

// the round's melds still to lay to open, each laid one filling a place of
// its kind, the biggest first
function stillToLay(state, player) {
  const left = sortBy(roundOf(state).melds, ([, size]) => -size);
  for (const m of sortBy(laidNow(state, player), (m) => -m.tiles.length)) {
    const i = left.findIndex(
      ([type, size]) => type === m.type && size <= m.tiles.length,
    );
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}

// Laid one at a time (takeBackMelds), a hand is open from the meld that
// meets the round's opening, and no longer once one taken back undoes it
function settleOpening(s, player) {
  const { opening } = roundOf(s);
  const laid = laidNow(s, player);
  const pairs = !!opening && laid.length > 0 && laid.every(isPair);
  const last = seat(s, player).hand.filter(Boolean).length === 1;
  const opens =
    laid.length > 0 &&
    (!opening
      ? !stillToLay(s, player).length
      : pairs
        ? laid.length >= opening.pairs
        : worthOf(s, player, laid) >= pointsToOpen(s) ||
          (s.rules.finishInOne && last));
  s.opened = omit(s.opened, player);
  s.openedWithPairs = omit(s.openedWithPairs, player);
  if (opens) s.opened[player] = true;
  if (opens && pairs) s.openedWithPairs[player] = true;
}
const isPair = (meld) => meld.type === "pair";

// Part of an opening (takeBackMelds): as many of the round's melds still to
// lay as the pick makes, or the sets and runs, else the pairs, in it.
// Nobody opens with both
function layPart(state, player, groups) {
  const { opening } = roundOf(state);
  const ids = groups.flat();
  const cant = cantTake(state, player, ids);
  if (cant && cant !== KEEP) return cant;
  const hand = seat(state, player).hand;
  const tiles = ids.map((id) => hand.find((t) => t?.id === id));
  const split = (shapes) =>
    shapes.length &&
    splitMelds(tiles, state.okeyTile, shapes, wrap(state), true);
  let melds;
  if (opening) {
    const laid = laidNow(state, player);
    if (!laid.some(isPair)) {
      melds = groupsOf(
        hand.map((t) => (ids.includes(t?.id) ? t : null)),
        game.lineOf(state, player),
      ).flatMap((g) => asLaid(g, state.okeyTile, wrap(state)).melds);
    }
    if (!melds?.length && laid.every(isPair)) {
      for (let n = Math.floor(tiles.length / 2); n && !melds?.length; n--) {
        melds = split(Array(n).fill(["pair", 2]));
      }
    }
  } else {
    // the most of them first
    const some = stillToLay(state, player).reduce(
      (all, shape) => [...all, ...all.map((s) => [...s, shape])],
      [[]],
    );
    for (const shapes of sortBy(some, (s) => -s.length)) {
      melds ||= split(shapes);
    }
  }
  if (!melds?.length) return openWith(state);
  const s = layOpening(state, player, melds, groups);
  if (typeof s !== "string") settleOpening(s, player);
  return s;
}

// The bots' opening (bot.js): the sets and runs the whole rack opens
// with, the highest tiles tried first (left on the rack they
// count against you) and the okeys last, so a meld without one goes
// first; then laid as they lie on the rack, an okey where it stands,
// kept back (still wild) when the opening lays all the rest without it
export function openAll(state, player) {
  const tiles = seat(state, player).hand.filter(Boolean);
  const okey = (t) => isOkey(t, state.okeyTile);
  const high = (t) => -rankOf(t, state.okeyTile);
  const ids = sortBy(tiles, [okey, high]).map((t) => t.id);
  const s = openHand(state, player, [ids], false);
  if (!s || typeof s === "string") return s;
  const kept = seat(s, player).hand.map((t) => t?.id);
  let laid = tiles.filter((t) => !kept.includes(t.id)).map((t) => t.id);
  const left = (r) => seat(r, player).hand.filter(Boolean).length;
  for (const t of tiles.filter(okey)) {
    const without = laid.filter((id) => id !== t.id);
    const r = openHand(state, player, [without], false);
    if (r && typeof r !== "string" && left(r) === tiles.length - without.length)
      laid = without;
  }
  return openHand(state, player, [laid], false);
}

// puts the new melds on the table, in the order their tiles were picked
function lay(s, player, melds, ids) {
  const first = (m) => Math.min(...m.tiles.map((t) => ids.indexOf(t.id)));
  const table = [...melds]
    .sort((a, b) => first(a) - first(b))
    .map(({ type, tiles }) => ({
      type,
      owner: player,
      tiles: tiles.map(tableTile),
    }));
  s.melds = [...s.melds, ...table];
}

// Lays the pick: the opening, or once open any melds. The opening goes
// down whole or, with takeBackMelds, in parts too, checked at the discard
export function layMelds(state, player, groups) {
  if (state.opened[player] || isElden(state))
    return layMore(state, player, groups);
  const part = state.rules.takeBackMelds && laidNow(state, player).length > 0;
  const whole = part ? null : openHand(state, player, groups);
  return typeof whole !== "string" && whole
    ? whole
    : state.rules.takeBackMelds
      ? layPart(state, player, groups)
      : whole;
}

function layMore(state, player, groups) {
  const blocked = canBuild(state, player);
  if (blocked) return blocked;
  const taken = takeFromHand(state, player, groups);
  if (typeof taken === "string") return taken;
  const [s, tiles] = taken;

  // whoever opened with pairs (101) lays only pairs (and adds to sets and
  // runs); the others lay pairs in a round that opens with them, or in 101
  // once someone has opened with pairs (pairsForAll)
  const flat = tiles.flat();
  if (s.openedWithPairs?.[player]) {
    const pairs =
      flat.length % 2 === 0 && splitMelds(flat, s.okeyTile, pairsOf(flat));
    if (!pairs)
      return "You opened with pairs: lay pairs, or add to sets and runs";
    lay(s, player, pairs, groups.flat());
    game.logMove(s, player, "laid", flat);
    return s;
  }
  const pairs =
    pairRound(s) ||
    (s.rules.pairsForAll && Object.values(s.openedWithPairs).some(Boolean));
  const melds = splitMelds(flat, s.okeyTile, undefined, wrap(s), false, pairs);
  if (!melds) {
    return pairs
      ? "That's not a pair, küt or seri"
      : "That's not a küt or a seri";
  }
  lay(s, player, melds, groups.flat());
  game.logMove(s, player, "laid", flat);
  return s;
}

// Picked tiles dropped on a meld: added to it, in whatever order they fit
// (9 then 8 onto 5-6-7 too), okeys last so they don't take a real tile's
// place. If they don't all fit, they open or lay down as anywhere on the
// table.
export function addPick(state, player, groups, meldIndex, atEnd) {
  const hand = seat(state, player)?.hand ?? [];
  const okey = (id) =>
    hand.some((t) => t?.id === id && isOkey(t, state.okeyTile));
  let s = state;
  let left = sortBy(groups.flat(), okey);
  let added = true;
  while (left.length && added) {
    added = false;
    for (const id of left) {
      const next = addToMeld(s, player, id, meldIndex, atEnd);
      if (next && typeof next !== "string") {
        s = next;
        left = left.filter((x) => x !== id);
        added = true;
      }
    }
  }
  if (!left.length && s !== state) return s;
  return layMelds(state, player, groups);
}

// a tile the player put down this turn, which they can take back: one added
// to a meld, or with takeBackMelds any they laid
export const laidThisTurn = (state, player, tileId) =>
  state.gameState === "play" &&
  state.currentPlayer === player &&
  putDown(
    state,
    player,
    state.rules.takeBackMelds ? ["opened", "laid", "added"] : ["added"],
  ).has(tileId);

// What comes off with a tile taken back: it alone, when what's left is
// still a meld (off a seri's end), or else the whole meld, when it's all the
// player's from this turn; null for neither
export function comesBack(state, player, tileId) {
  if (!laidThisTurn(state, player, tileId)) return null;
  const { type, tiles } = state.melds.find((m) =>
    m.tiles.some((t) => t.id === tileId),
  );
  const i = tiles.findIndex((t) => t.id === tileId);
  const end = type !== "seri" || i === 0 || i === tiles.length - 1;
  if (end && tiles.length > 3) return [tiles[i]];
  const mine = putDown(state, player, game.MELDS);
  return state.rules.takeBackMelds && tiles.every((t) => mine.has(t.id))
    ? tiles
    : null;
}

// Tiles put down this turn come back to the rack, at toIndex
export function takeBack(state, player, tileId, toIndex) {
  if (roundOver(state)) return roundOver(state);
  if (!laidThisTurn(state, player, tileId)) {
    return "Only a tile you laid this turn comes back";
  }
  const back = comesBack(state, player, tileId);
  if (!back) return "Take back the tile past it first";
  const ids = back.map((t) => t.id);
  const first = game.justOpened(state, player) || !state.opened[player];
  const s = cloneDeep(state);
  s.melds = s.melds
    .map((m) => ({ ...m, tiles: m.tiles.filter((t) => !ids.includes(t.id)) }))
    .filter((m) => m.tiles.length);
  const me = seat(s, player);
  me.hand = game.placeTiles(
    me.hand,
    game.lineOf(s, player),
    back.map((t) => ({ ...t, source: `hand-${player}`, hidden: false })),
    toIndex,
  );
  game.unlay(s, player, ids);
  if (first && s.rules.takeBackMelds) settleOpening(s, player);
  return s;
}

// atEnd: dropped on the meld's right half, so an okey added to a seri goes
// on its high end (the low end otherwise, or wherever it fits)
export function addToMeld(state, player, tileId, meldIndex, atEnd = false) {
  const blocked = canBuild(state, player);
  if (blocked) return blocked;
  // 101: a pairs opener adds at most pairsAddMax tiles a turn
  const max = state.rules.pairsAddMax;
  const added = (state.turnMoves ?? []).filter(
    (m) => m.by === player && m.move === "added",
  ).length;
  if (max && state.openedWithPairs?.[player] && added >= max) {
    return `You opened with pairs: ${max} tiles a turn`;
  }
  const meld = state.melds[meldIndex];
  if (!meld) return;
  // whether it fits comes before takeFromHand copies the whole state: a
  // bot tries every tile on every meld (bot.js add), the ghost every hover
  const cant = cantTake(state, player, [tileId]);
  if (cant) return cant;
  const tile = seat(state, player).hand.find((t) => t?.id === tileId);
  const ordered = withTile(state, meld, tile, wrap(state), atEnd);
  if (!ordered) return "That tile doesn't fit there";
  const [s] = takeFromHand(state, player, [[tileId]]);
  s.melds[meldIndex] = { ...meld, tiles: ordered.map(tableTile) };
  game.logMove(s, player, "added", [tile]);
  return s;
}

// The meld with the tile added, in order, or null. A seri keeps its order,
// so the tile goes on one end (the high end first when `atEnd`), and a
// table okey keeps the rank it stands for; the tile it stands for swaps it
// out instead (swapOkey).
function withTile(state, meld, tile, wrapRuns = wrap(state), atEnd = false) {
  const ind = state.okeyTile;
  const okeyRanks = (tiles) =>
    tiles.flatMap((t, i) =>
      isOkey(t, ind) ? [okeyStandsFor({ ...meld, tiles }, i, ind).rank] : [],
    );
  const low = [tile, ...meld.tiles];
  const high = [...meld.tiles, tile];
  const ends =
    meld.type !== "seri" ? [high] : atEnd ? [high, low] : [low, high];
  for (const tiles of ends) {
    const ordered = meldOrder(tiles, meld.type, ind, wrapRuns);
    const moved =
      ordered &&
      meld.type === "seri" &&
      !okeyRanks(meld.tiles).every((r) => okeyRanks(ordered).includes(r));
    if (ordered && !moved) return ordered;
  }
  return null;
}

// where in the meld a table okey stands for this tile, or -1
function okeyFor(meld, tile, ind) {
  if (isOkey(tile, ind)) return -1;
  return meld.tiles.findIndex((t, j) => {
    if (!isOkey(t, ind)) return false;
    const { rank, colors } = okeyStandsFor(meld, j, ind);
    return rankOf(tile, ind) === rank && colors.includes(colorOf(tile, ind));
  });
}

// Trades the real tile a table okey stands for (okeyStandsFor) for that
// okey, which goes to the hand. Once you've opened, any round; before that,
// from the ruleset's okeySwapFromRound and only to open with it the same
// turn (or put it back). A küt gives its okey up only with all four colours
// there.
const NO_OKEY = "No okey there that tile can replace";

export function swapOkey(state, player, tileId, meldIndex) {
  if (roundOver(state)) return roundOver(state);
  if (state.currentPlayer !== player) return "Not your turn";
  if (!state.drawn) return "Draw a tile first";
  const meld = state.melds[meldIndex];
  const tile = seat(state, player).hand.find((t) => t?.id === tileId);
  if (!meld || !tile) return;
  if (!state.rules.swapOkeys) return NO_OKEY;
  const i = okeyFor(meld, tile, state.okeyTile);
  if (i === -1) return NO_OKEY;
  if (meld.type === "kut" && meld.tiles.length < coloursOf(state.okeyTile)) {
    return "Complete the küt, a tile of every colour, to take its okey";
  }
  const opened = state.opened[player];
  const from = state.rules.okeySwapFromRound;
  // null (101): only once you've opened
  if (!opened && from == null) return "Open your hand first";
  if (!opened && state.round < from) {
    return `Before opening, okeys can be taken from round ${from}`;
  }

  const s = cloneDeep(state);
  const okey = { ...meld.tiles[i], source: `hand-${player}`, hidden: false };
  s.melds[meldIndex].tiles[i] = tableTile(tile);
  const me = seat(s, player);
  me.hand = me.hand.map((t) => (t?.id === tileId ? okey : t));
  game.logMove(s, player, "swapped", [tile]);
  return s;
}

// the tiles standing where okeys were taken from this turn, while the player
// hasn't opened: where each goes back if they can't (putOkeyBack)
export const okeyPlaces = (state, player) =>
  state.gameState === "play" && player && !state.opened[player]
    ? putDown(state, player, ["swapped"])
    : new Set();

// an okey taken before opening goes back where it came from, the real tile
// back to the hand, if you can't open with it after all: every one taken
// this turn (turnMoves) goes back before the discard, any okey in the hand
// for any of them
function putOkeyBack(state, player, tileId, meldIndex) {
  const swapped = putDown(state, player, ["swapped"]);
  const took = state.melds[meldIndex]?.tiles.findLast((t) => swapped.has(t.id));
  const okey = seat(state, player).hand.find((t) => t?.id === tileId);
  if (!took || state.opened[player] || !okey || !isOkey(okey, state.okeyTile)) {
    return;
  }
  const s = cloneDeep(state);
  const tiles = s.melds[meldIndex].tiles;
  const i = tiles.findIndex((t) => t.id === took.id);
  const real = { ...tiles[i], source: `hand-${player}` };
  tiles[i] = tableTile(okey);
  const me = seat(s, player);
  me.hand = me.hand.map((t) => (t?.id === tileId ? real : t));
  game.unlog(s, "swapped", took.id);
  return s;
}

// A tile dropped on a meld: swap out an okey if it can (that's why you'd
// drop the exact tile an okey stands for), otherwise add it.
export function playOnMeld(state, player, tileId, meldIndex, atEnd) {
  const back = putOkeyBack(state, player, tileId, meldIndex);
  if (back) return back;
  const swap = swapOkey(state, player, tileId, meldIndex);
  if (swap && typeof swap !== "string") return swap;
  const add = addToMeld(state, player, tileId, meldIndex, atEnd);
  // the tile is the one an okey stands for: say why it can't swap
  return typeof add === "string" && typeof swap === "string" && swap !== NO_OKEY
    ? swap
    : add;
}

// Taking a discard out of turn: the player whose turn it is may take the
// previous discard as their draw. If they draw from the pile instead, the
// discard is on offer to everyone else until they discard; the claimant
// earliest in turn order after them gets it plus a penalty tile from the pile.
// Their time to take it (claimWait) runs from when the turn reached the
// player, `turnStart` on their own clock: a late draw doesn't make them wait.
export function drawTile(
  state,
  player,
  tile,
  toIndex,
  now = Date.now(),
  turnStart = now,
) {
  if (state.owes) {
    return `First ${nameOf(seat(state, state.owes.from)) ?? "Someone"} gives a tile`;
  }
  const caught = isCaught(state, tile.id);
  if (caught && !state.rules.takeCaught) return "That tile was caught";
  const s = game.drawTile(state, player, tile, toIndex);
  if (!s || typeof s === "string") return s;
  // 101: a caught tile taken off its pile still costs whoever threw it
  if (caught) {
    penalize(s, Number(tile.source.split("-")[1]), state.rules.catchPenalty);
  }
  // a discard taken can go back on its pile this turn (returnDiscard); in
  // 101, taken before opening, it must, unless it's opened with
  // (takeMustBeUsed): `opened`, taken once open, as anyone likes
  if (tile.source.startsWith("discard-")) {
    s.tookDiscard = {
      player,
      tileId: tile.id,
      from: Number(tile.source.split("-")[1]),
      opened: !!state.opened?.[player],
    };
  }
  if (!state.rules.outOfTurnTakes) return s;
  const from = game.previous(s.players, player);
  const top = from.discardPile.at(-1);
  s.offer =
    tile.source === "draw-pile" && top && !isCaught(s, top.id)
      ? {
          id: offerId(s),
          from: from.id,
          tileId: top.id,
          at: Math.min(now, turnStart),
        }
      : null;
  return s;
}

// who the table waits for: whose turn it is, or before that whoever owes a
// tile (giveTile)
export const awaited = (state) => state.owes?.from ?? state.currentPlayer;

// one id per discard, so a claim made before the draw matches its offer
export const offerId = (s) => `${s.round}.${s.discards ?? 0}`;

// The discard the others can claim: the offer once the player whose turn it
// is draws from the pile; before that, the previous discard they could still
// take themselves, so a claim can wait for it (and lapses if they take it).
export function upForClaim(state) {
  // a round finished before a claim came through leaves no offer behind
  if (!state.rules?.outOfTurnTakes || state.gameState !== "play") return null;
  if (state.owes) return null; // the last claim still to be settled
  if (state.offer) return state.offer;
  if (state.drawn) return null;
  const from = game.previous(state.players, state.currentPlayer);
  const top = from.discardPile.at(-1);
  return top && top.id === state.lastDiscard && !isCaught(state, top.id)
    ? { id: offerId(state), from: from.id, tileId: top.id }
    : null;
}

// Out-of-turn take: the player drags the discard up for claim (upForClaim,
// even before the current player draws) onto an empty slot of their rack,
// where it waits as a ghost until the current player discards.
// Claims are per player (their own sync key), so claiming never collides
// with the current move. slot null takes the claim back.
export function claimDiscard(state, player, slot = null) {
  const offer = upForClaim(state);
  if (slot === null) {
    if (!seat(state, player)?.claim || state.owes?.to === player) return;
    const s = cloneDeep(state);
    seat(s, player).claim = null;
    return s;
  }
  if (state.gameState !== "play" || !offer) return "Nothing to take right now";
  if (player === state.currentPlayer) return "You already drew this turn";
  if (player === offer.from) return "That's your own tile";
  const { maxTakes } = state.rules;
  if ((state.takes?.[player] ?? 0) >= maxTakes) {
    return `You can take ${maxTakes} a round`;
  }
  if (seat(state, offer.from).discardPile.at(-1)?.id !== offer.tileId) {
    return "Nothing to take right now";
  }
  if (isCaught(state, offer.tileId)) return "That tile was caught";
  if (!state.drawPile.length && !pays(state, offer.from)) {
    return "No tiles left for the extra draw";
  }
  // the others make room for it where it's dropped, as for a draw
  const tile = seat(state, offer.from).discardPile.at(-1);
  const s = cloneDeep(state);
  const me = seat(s, player);
  const placed = game.placeAround(
    me.hand,
    game.lineOf(state, player),
    [tile],
    slot,
    tile.id,
    { tile, slot: -1 },
  );
  me.hand = placed.hand;
  // its penalty tile beside it, both moved along the rack from then on as
  // any tile (game.moveTiles); won, each lands where it is (resolveOffer)
  const row = game.lineOf(state, player);
  const penalty = penaltySlot(placed.hand, placed.slot, row);
  me.claim = { id: offer.id, slot: placed.slot, penalty };
  return s;
}

// Hands are only written by their owner, so won tiles wait in an inbox until
// the owner's client moves them onto the rack.
export function collectInbox(state, player) {
  if (!seat(state, player)?.inbox?.length) return;
  const s = cloneDeep(state);
  const me = seat(s, player);
  me.hand = intoHand(me.hand, me.inbox, game.lineOf(s, player));
  me.inbox = [];
  return s;
}

// Where a tile lands on a rack `width` slots a row when nobody picked a
// slot (Take, D, a claim's penalty tile): the last free slot with nothing
// beside it, so it joins none of the groups on the rack, else the last free
// one; -1 if there's none
export function freeSlot(hand, width) {
  const clear = (i) =>
    !hand[i] &&
    (i % width === 0 || !hand[i - 1]) &&
    ((i + 1) % width === 0 || !hand[i + 1]);
  const i = hand.findLastIndex((_, i) => clear(i));
  return i >= 0 ? i : hand.lastIndexOf(null);
}

// each won tile goes to the slot its ghost was in, if that's still free;
// one without (a claim's penalty tile with no room for its ghost) right
// beside the one before, in its row, else where it would go by itself
// (freeSlot)
function intoHand(hand, tiles, width) {
  const h = [...hand];
  let last = -1;
  const row = (j) => Math.floor(j / width);
  for (const { slot, ...t } of tiles) {
    const beside = [last + 1, last - 1].find(
      (j) => last >= 0 && h[j] === null && row(j) === row(last),
    );
    let i = slot !== undefined && h[slot] === null ? slot : beside;
    i ??= freeSlot(h, width);
    if (i === -1) i = h.length;
    h[i] = t;
    last = i;
  }
  return h;
}

// where a claim's penalty tile waits at first (claimDiscard), its claim in
// `slot`: beside it in its row, else where it would go by itself; -1 off
// the rack
export function penaltySlot(hand, slot, width) {
  const h = intoHand(hand, [{ id: "claim", slot }, { id: "penalty" }], width);
  const i = h.findIndex((t) => t?.id === "penalty");
  return i < hand.length ? i : -1;
}

// Who has claimed the discard on offer, first in line first: turn order
// after the player whose turn it is. Claims made before the draw stay
// hidden until then, so they can't sway the current player's choice.
export function claimants(state, current = state.currentPlayer) {
  const { offer, players } = state;
  if (!offer || isCaught(state, offer.tileId)) return [];
  const n = players.length;
  const start = players.findIndex((p) => p.id === current);
  return Array.from(
    { length: n - 1 },
    (_, k) => players[(start + 1 + k) % n],
  ).filter((p) => p.user && p.id !== offer.from && p.claim?.id === offer.id);
}

function resolveOffer(s, current) {
  const { offer } = s;
  const [winner] = claimants(s, current);
  s.offer = null;
  if (!winner || isCaught(s, offer.tileId)) return;
  if (seat(s, offer.from).discardPile.at(-1)?.id !== offer.tileId) return;
  if (pays(s, offer.from)) s.owes = { ...offer, to: winner.id };
  else if (s.drawPile.length) {
    award(s, winner, offer.from, s.drawPile.at(-1));
    s.drawPile = s.drawPile.slice(0, -1);
  }
}

// whether a claim on `from`'s discard is paid from their hand (thrownPays):
// with a tile to spare, their last being the one they finish with
const pays = (state, from) =>
  state.rules.thrownPays && seat(state, from).hand.filter(Boolean).length > 1;

// thrownPays: the tile `player`, whose discard was claimed, picks from their
// hand for whoever claimed it (`owes`); the table waits for it (drawTile)
export function giveTile(state, player, tileId) {
  const { owes } = state;
  if (state.gameState !== "play" || owes?.from !== player) return;
  const s = cloneDeep(state);
  const me = seat(s, player);
  const i = me.hand.findIndex((t) => t?.id === tileId);
  if (i < 0) return;
  const [tile] = me.hand.splice(i, 1, null);
  s.owes = null;
  award(s, seat(s, owes.to), player, tile);
  return s;
}

// the claimed discard and its extra tile to `winner`, each where its ghost
// was
function award(s, winner, fromId, extra) {
  const from = seat(s, fromId);
  const { claim } = winner;
  const won = [
    { ...from.discardPile.at(-1), slot: claim?.slot ?? -1, hidden: false },
    { ...extra, slot: claim?.penalty ?? -1, hidden: false },
  ];
  from.discardPile = from.discardPile.slice(0, -1);
  s.takes = { ...s.takes, [winner.id]: (s.takes?.[winner.id] ?? 0) + 1 };
  winner.inbox = [
    ...(winner.inbox ?? []),
    ...won.map((t) => ({ ...t, source: `hand-${winner.id}` })),
  ];
}

// Rounds 1–11 end when someone discards their last tile, or the pile runs out
// (then everyone, opened or not, scores what's left in their hand).
// someone besides the discarder could still take the tile on offer (not
// a bot: it claims the moment the tile's up, bot.js)
function claimable(state, player) {
  const { offer } = state;
  return (
    offer &&
    (state.drawPile.length > 0 || pays(state, offer.from)) &&
    !isCaught(state, offer.tileId) &&
    state.players.some(
      (p) =>
        p.user &&
        !p.user.bot &&
        p.id !== player &&
        p.id !== offer.from &&
        (state.takes?.[p.id] ?? 0) < state.rules.maxTakes,
    )
  );
}

// seconds the others still have to take the discard on offer before the
// player may discard: 0 once it's over, for their last tile, or when nobody
// else could take it
export function claimWait(state, player, now = Date.now()) {
  const last = seat(state, player)?.hand.filter(Boolean).length === 1;
  const wait =
    state.offer && state.rules.claimWaitSeconds - (now - state.offer.at) / 1000;
  return !last && wait > 0 && claimable(state, player) ? wait : 0;
}

// the seconds the player whose turn it is waits, from the turn reaching
// them, before they may discard (claimWait): the turn's ring fills in them
// (Rack.jsx). 0 when nothing is or will be on offer, or nobody could take it.
export const discardWait = (state) =>
  claimable({ ...state, offer: upForClaim(state) }, state.currentPlayer)
    ? state.rules.claimWaitSeconds
    : 0;

const LAST = "Throw your last tile to the middle to finish";
const onlyTile = (state, player) =>
  seat(state, player)?.hand.filter(Boolean).length === 1;

// The last tile never goes on a pile: it's thrown to the middle to finish
// (finishGame), as in Elden, so every round ends the same way
export function discardTile(state, player, tile, now = Date.now()) {
  if (state.currentPlayer === player && onlyTile(state, player)) return LAST;
  return throwTile(state, player, tile, now);
}

function throwTile(state, player, tile, now = Date.now()) {
  const wait = claimWait(state, player, now);
  if (wait) return `Give the others ${Math.ceil(wait)}s to take the discard`;
  if (!state.opened[player] && putDown(state, player, game.MELDS).size) {
    return putDown(state, player, ["opened", "laid", "added"]).size
      ? `${openWith(state)}, or take your tiles back`
      : "You took an okey: open your hand, or put the okey back";
  }
  const took = state.tookDiscard;
  if (
    state.rules.takeMustBeUsed &&
    took?.player === player &&
    !took.opened &&
    seat(state, player).hand.some((t) => t?.id === took.tileId)
  ) {
    return "Use the tile you took from the discard, or put it back";
  }
  const s = game.discardTile(state, player, tile);
  if (!s || typeof s === "string") return s;
  if (roundOf(state).opening && !state.openedWithPairs?.[player]) {
    // what this turn opened with, for the next to beat (raiseOpening)
    const melds = laidNow(state, player, ["opened"]);
    s.highestOpening = Math.max(
      s.highestOpening ?? 0,
      worthOf(state, player, melds),
    );
  }
  s.discards = (s.discards ?? 0) + 1;
  if (!seat(s, player).hand.some(Boolean)) {
    // the finishing tile lies in the middle, not on the pile
    seat(s, player).discardPile.pop();
    s.lastDiscard = null;
    // the finisher's turn: the discard emptied it for the next one
    s.turnMoves = state.turnMoves;
    game.finish(s, player, tile);
    return endRound(s, player, tile, game.justOpened(state, player));
  }
  if (s.rules.okeyDiscardPenalty && isOkey(tile, s.okeyTile)) {
    penalize(s, player, s.rules.okeyDiscardPenalty);
  }
  // whether it can be caught, by the table as it lies now (catchDiscard)
  s.discardFits = fitsTable(s, tile);
  resolveOffer(s, player);
  // the pile ran out: the round ends, or the next player shuffles the
  // discards into a new one (game.shuffleDiscards) or calls it (endPile)
  if (!s.drawPile.length && !s.rules.reshuffle) return endRound(s, null);
  return s;
}

export function endPile(state, player) {
  if (!game.pileOut(state, player)) return;
  return endRound(state, null);
}

export const isCaught = (state, tileId) =>
  state.players.some((p) => p.caught?.includes(tileId));

// what a player owes for this hand before it's scored: their tiles caught
// on their pile, and the penalties during play (an okey thrown, a caught
// tile taken off the pile, a discard put back); shown
// on the score sheet as it happens, added to the hand's score at its end
export function penaltiesSoFar(state, player) {
  const caught = state.players.flatMap((p) => p.caught ?? []);
  const pile = seat(state, player)?.discardPile ?? [];
  return (
    state.rules.catchPenalty *
      pile.filter((t) => caught.includes(t.id)).length +
    (state.penalties?.[player] ?? 0)
  );
}

// A discard taken goes back on its pile while it's still in the hand, and
// the player draws from the pile instead; in 101, taken before opening,
// where it must be opened with (takeMustBeUsed), for returnPenalty
export function returnDiscard(state, player) {
  const took = state.tookDiscard;
  const tile = seat(state, player)?.hand.find((t) => t?.id === took?.tileId);
  if (took?.player !== player || !tile) return;
  const s = cloneDeep(state);
  const me = seat(s, player);
  me.hand = me.hand.map((t) => (t?.id === tile.id ? null : t));
  const from = seat(s, took.from);
  from.discardPile = [...from.discardPile, game.onPile(tile, from.id)];
  s.lastDiscard = tile.id;
  s.drawn = false;
  s.tookDiscard = null;
  game.unlog(s, "took", tile.id);
  // back on the pile, a caught tile counts there again
  if (isCaught(s, tile.id)) penalize(s, from.id, -s.rules.catchPenalty);
  const cost = s.rules.takeMustBeUsed && !took.opened && s.rules.returnPenalty;
  if (cost) {
    penalize(s, player, cost);
    s.message = `${nameOf(me)} put the tile back: +${cost}`;
  }
  return s;
}

// the latest discard and who threw it, while it's still on top of their pile
function latestDiscard(state) {
  const from = state.players.find(
    (p) => p.discardPile.at(-1)?.id === state.lastDiscard,
  );
  return from ? [from, from.discardPile.at(-1)] : [];
}

// Why `player` can't catch the latest discard, if they can't, as anyone at
// the table can tell (whether it fit is catchDiscard's to say): it's anyone
// else's to catch, in 101 not their partner's, only until the next player
// draws (catchUntilDraw), once, and not a thrown okey already paid for
export function cantCatch(state, player) {
  if (roundOver(state)) return roundOver(state);
  const [from, tile] = latestDiscard(state);
  if (!tile) return "Nothing to catch";
  if (player === from.id) return "That's your own tile";
  if (
    state.rules.partners &&
    game.partner(state.players, from.id).id === player
  ) {
    return "That's your partner's tile";
  }
  if (state.rules.catchUntilDraw && state.drawn) return "Too late to catch it";
  if (isCaught(state, tile.id)) return "Already caught";
  // 101: a thrown okey already cost okeyDiscardPenalty
  if (state.rules.okeyDiscardPenalty && isOkey(tile, state.okeyTile)) {
    return "The okey's penalty is already written";
  }
  if (!state.melds.length) return DIDNT_FIT;
}
export const DIDNT_FIT = "That tile didn't fit a meld when it was thrown";

// Seconds the others still have to catch the latest discard before
// `player`, whose turn it is, takes it, or draws at all when a draw ends the
// catching (catchUntilDraw; `fromPile`): from the turn reaching them,
// `turnStart` on their own clock. Only for a tile that fit a meld when it
// was thrown (so the wait tells it does, our own choice: no game slowed by
// it otherwise), and someone else could catch (a bot isn't waited for: it
// answers a discard after a moment of its own, OkeyContext.jsx).
export function catchWait(
  state,
  player,
  fromPile,
  now = Date.now(),
  turnStart = now,
) {
  if (state.gameState !== "play" || state.currentPlayer !== player) return 0;
  if (state.drawn) return 0;
  if (fromPile && !state.rules.catchUntilDraw) return 0;
  const [, tile] = latestDiscard(state);
  if (!tile || !(state.discardFits ?? fitsTable(state, tile))) return 0;
  const catcher = state.players.some(
    (p) => p.user && !p.user.bot && p.id !== player && !cantCatch(state, p.id),
  );
  const wait = state.rules.catchWaitSeconds - (now - turnStart) / 1000;
  return catcher && wait > 0 ? wait : 0;
}

// Seconds `player`, whose turn it is, waits before moving `tile`: a discard
// while the others may take the last one (claimWait), a draw while they may
// catch it (catchWait), `turnStart` on their own clock
export const waitBefore = (
  state,
  player,
  tile,
  now = Date.now(),
  turnStart = now,
) =>
  tile.source === `hand-${player}`
    ? claimWait(state, player, now)
    : catchWait(state, player, tile.source === "draw-pile", now, turnStart);

// `tile` could go on the table as it is: added without moving an okey, or in
// place of the okey that stands for it; a 1 after 13 doesn't count
export function fitsTable(state, tile) {
  const ind = state.okeyTile;
  return state.melds.some((m) => {
    const j = okeyFor(m, tile, ind);
    const after13 = m.type === "seri" && j > 0 && rankOf(tile, ind) === 1;
    return withTile(state, m, tile, false) || (j >= 0 && !after13);
  });
}

// Calling a tile that didn't fit costs no points (our own choice), but
// everyone sees it: kept on the seat, `calls`: { wrong: how many this
// game, tile: the last one }.

// The latest discard, while it's still on top of its pile, can be caught by
// anyone else if it fits a meld on the table; called when it doesn't, a
// wrong call (above): it pops over the caller (moves.js), but it isn't a
// message in the side column, which a phone has little room for
export function catchDiscard(state, player) {
  const no = cantCatch(state, player);
  if (no) return no;
  const [from, tile] = latestDiscard(state);
  const s = cloneDeep(state);
  const me = seat(s, player);
  // the table as it lay when the tile was thrown: melds laid since (the
  // next player opening) don't count; a game from before kept no record
  if (!(state.discardFits ?? fitsTable(state, tile))) {
    // the same tile again: they know already
    if (me.calls?.tile === tile.id) return DIDNT_FIT;
    const wrong = (me.calls?.wrong ?? 0) + 1;
    me.calls = { wrong, tile: tile.id };
    return s;
  }
  me.caught = [...(me.caught ?? []), tile.id];
  s.message = `${nameOf(me)} called ${nameOf(from) ?? from.awayName}: +${s.rules.catchPenalty}`;
  return s;
}

// The tile thrown to the middle finishes: the last one, once the rest are
// laid down, or in Elden the whole hand at once, like the normal game
export function finishGame(state, player, tile) {
  if (!isElden(state)) {
    if (state.currentPlayer !== player) return "Not your turn";
    if (!onlyTile(state, player)) {
      return "Lay down your tiles, then throw the last one to the middle";
    }
    return throwTile(state, player, tile);
  }
  const s = game.finishGame(state, player, tile);
  if (!s || typeof s === "string") return s;
  return endRound(s, player, tile);
}

function handScore(hand, { okeyTile, rules }) {
  return sum(
    hand
      .filter(Boolean)
      .map((t) =>
        isOkey(t, okeyTile) ? rules.okeyInHandScore : rankOf(t, okeyTile),
      ),
  );
}

// a player's total so far, in pairs their team's (both partners'): the
// lowest wins the game
export const totalOf = (s, player) =>
  sum(s.scores?.[player] ?? []) +
  (s.rules.partners
    ? sum(s.scores?.[game.partner(s.players, player).id] ?? [])
    : 0);

// how the game went for `player`, by the totals: "won" with the lowest,
// "drawn" sharing it with someone on another side, otherwise "lost". The
// seats in it: taken, or a freed one's column (the score sheet's)
export function outcome(s, player) {
  const seats = s.players.filter((p) => p.user || s.scores?.[p.id]);
  const low = Math.min(...seats.map((p) => totalOf(s, p.id)));
  const mate = s.rules.partners && game.partner(s.players, player).id;
  const rival = seats.some(
    (p) => p.id !== player && p.id !== mate && totalOf(s, p.id) === low,
  );
  // a result, not a message to translate (i18n.test.js)
  const result = totalOf(s, player) > low ? "lost" : rival ? "drawn" : "won";
  return result;
}

// `last`: the finisher's last discard; `inOne`: they opened this turn
function endRound(state, finisher, last, inOne = false) {
  const s = cloneDeep(state);
  s.owes = null;
  const { rules } = s;
  const i = s.round - 1;
  const pairs = (id) => !!s.openedWithPairs?.[id];
  // doubling: the okey as the last discard doubles every score, the
  // finisher's only with finishDoubled; so does a win with pairs, or opened
  // and finished in one go while nobody else had opened (finishInOne), each
  const alone =
    rules.finishInOne &&
    inOne &&
    Object.keys(s.opened).every((id) => Number(id) === finisher);
  const times = !rules.doubling
    ? 1
    : (pairs(finisher) ? 2 : 1) *
      (last && isOkey(last, s.okeyTile) ? 2 : 1) *
      (alone ? 2 : 1);
  // a hand nobody finishes scores only the okeys held, and is dealt again
  // by the same player, unless it's scored as usual (pileOutCounts), then
  // only when everyone opened with pairs: nobody could finish
  const voided =
    !finisher && (!rules.pileOutCounts || s.players.every((p) => pairs(p.id)));
  // pairs: the finisher's partner pays nothing for their hand
  const mate = rules.partners && finisher && game.partner(s.players, finisher);
  for (const p of s.players) {
    p.hand = intoHand(p.hand, p.inbox ?? []);
    p.inbox = [];
    const okeys = p.hand.filter((t) => t && isOkey(t, s.okeyTile)).length;
    const notOpened = rules.notOpenedCounts
      ? (rules.notOpenedScore + rules.okeyInHandScore * okeys) * times
      : rules.notOpenedScore * Math.min(times, 2);
    const hand = voided
      ? rules.okeyInHandScore * okeys
      : p.id === finisher
        ? rules.finishScore * (rules.finishDoubled ? times : 1)
        : p.id === mate?.id
          ? 0
          : !isElden(s) && !s.opened[p.id] && !rules.notOpenedHand
            ? notOpened
            : handScore(p.hand, s) *
              (pairs(p.id) && rules.doubling ? 2 : 1) *
              times;
    const score = hand + penaltiesSoFar(s, p.id);
    // a hand dealt again adds to the same line
    s.scores[p.id] = s.scores[p.id] ?? [];
    s.scores[p.id][i] = (s.scores[p.id][i] ?? 0) + score;
  }
  game.showHands(s);
  const name = (id) => nameOf(seat(s, id)) ?? "Player";

  if (s.round < rules.rounds.length || voided) {
    return {
      ...s,
      players: game.allSeats(s.players, game.seatsOf(s)), // free seats to sit in
      gameState: "roundEnd",
      replay: voided,
      message: finisher
        ? `${name(finisher)} finished round ${s.round}${times > 1 ? ` ×${times}` : ""}`
        : voided
          ? `Round ${s.round}: no tiles left, dealt again`
          : `Round ${s.round}: no tiles left`,
    };
  }
  const total = (p) => totalOf(s, p.id);
  const low = Math.min(...s.players.map(total));
  // partners share a total, and others may be level with them
  const won = s.players.filter((p) => total(p) === low);
  const who = won.map((p) => name(p.id)).join(" & ");
  return {
    ...s,
    gameState: "finish",
    // a game of one hand is just won
    message: `${who} ${won.length > 1 ? "win" : "wins"}${
      rules.rounds.length > 1 ? ` with ${low}` : "!"
    }`,
  };
}
