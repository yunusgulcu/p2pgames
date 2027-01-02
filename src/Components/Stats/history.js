import { rankOf, suitOf } from "../Cards/cards";
import { TILES } from "../Dominoes/rules";
import {
  countBy,
  groupBy,
  isEqual,
  isPlainObject,
  omit,
  sortBy,
  sum,
} from "lodash-es";
import { MELDS } from "../Okey/game";
import { isOkey } from "../Okey/melds";
import { isElden, outcome, totalOf } from "../Okey/okey";
import { BAR } from "../Backgammon/rules";
import { could, tilesById } from "./missed";
import { seatOf } from "../Mangala/rules";
import { rollCounts, rowCounts } from "./passed";

// A game as this device records it (store.js): after every change seen, a
// step with what changed (`ops`) since the one before, a short hash of the
// game after it (`h`) and the hash it follows on from (`from`; null for the
// whole game: the first step, or the first after the page was closed, a
// gap). Nothing is said about what a move was: every stat is worked out
// afterwards from the replay (summarize), so one thought of later counts
// every game already recorded. A step that doesn't follow on from the hash
// so far (a second tab's copy of it) is passed over, so copies of a game
// can be put together as they are.

// JSON with every object's keys in order: the same game is the same text,
// and the same hash, on every page
const canonical = (value) =>
  JSON.stringify(value, (_, v) =>
    isPlainObject(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );

// FNV-1a, 32 bits
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// Okey as it's recorded: where each tile is (`tiles`, its id → p the pile,
// h2 seat 2's rack, d2 its discards, i2 its inbox, m3 the fourth meld, f
// the tile that finished), and the rest of the state as it is. Not the
// order of a rack, rearranged all game long.
export function okeyView(s) {
  const tiles = {};
  const put = (list, at) => list?.forEach((t) => t && (tiles[t.id] = at));
  put(s.drawPile, "p");
  for (const p of s.players) {
    put(p.hand, `h${p.id}`);
    put(p.discardPile, `d${p.id}`);
    put(p.inbox, `i${p.id}`);
  }
  s.melds?.forEach((m, k) => put(m.tiles, `m${k}`));
  put([s.finishTile], "f");
  return {
    ...omit(s, ["drawPile", "finishTile"]),
    melds: s.melds?.map((m) => omit(m, "tiles")),
    players: s.players.map((p) =>
      omit(p, ["hand", "discardPile", "inbox", "rowSlots"]),
    ),
    tiles,
  };
}

// a game of `kind` as it's recorded, plain JSON, and its hash
export function snapshot(kind, state) {
  const text = canonical(kind === "okey" ? okeyView(state) : state);
  return { view: JSON.parse(text), h: hash(text) };
}

const isObject = (v) => v !== null && typeof v === "object";

// the same objects two levels down (a list's items one more): what Yjs
// hasn't rewritten keeps its object (readState, Okey/sync.js), so the same
// game, with no snapshot to take. A list or object rebuilt with the same
// contents isn't, and is snapshotted as before.
const sameKeys = (a, b, same) => {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a);
  return (
    ka.length === Object.keys(b).length && ka.every((k) => same(a[k], b[k]))
  );
};
const shallow = (a, b) => a === b || sameKeys(a, b, (x, y) => x === y);
export const sameObjects = (a, b) =>
  a === b ||
  sameKeys(
    a,
    b,
    (x, y) =>
      shallow(x, y) ||
      (Array.isArray(x) &&
        Array.isArray(y) &&
        x.length === y.length &&
        x.every((v, i) => shallow(v, y[i]))),
  );

// What changed from `a` to `b`, plain JSON both: [path, value] for each
// value set, [path] for a key gone; an array shorter by its length
export function diff(a, b, path = [], out = []) {
  if (isObject(a) && isObject(b) && Array.isArray(a) === Array.isArray(b)) {
    const list = Array.isArray(b);
    if (list && b.length < a.length) out.push([[...path, "length"], b.length]);
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (list && Number(k) >= b.length) continue;
      if (!(k in b)) out.push([[...path, k]]);
      else diff(a[k], b[k], [...path, k], out);
    }
  } else if (!isEqual(a, b)) out.push([path, b]);
  return out;
}

// `node` with `value` ([] to remove) at `path`, copying only the objects
// on the way: the step before keeps its own
function setIn(node, [k, ...rest], value) {
  if (k === undefined) return value[0];
  const copy = Array.isArray(node) ? [...node] : { ...node };
  if (rest.length) copy[k] = setIn(copy[k], rest, value);
  else if (value.length) copy[k] = value[0];
  else delete copy[k];
  return copy;
}

export const patch = (view, ops) =>
  ops.reduce((v, [path, ...value]) => setIn(v, path, value), view);

// the step from `last` ({ view, h }, or none) to `now`, at `at`, or null
// when nothing changed
export function step(last, now, at) {
  if (last?.h === now.h) return null;
  return {
    at,
    from: last?.h ?? null,
    h: now.h,
    ops: diff(last?.view ?? {}, now.view),
  };
}

// the game after each step that follows on, in order: { view, at, h, gap }
export function replay(steps) {
  const out = [];
  let last = null;
  for (const s of steps) {
    let view;
    // where it is already (the same step, or the whole game, again)
    if (last && s.h === last.h) continue;
    if (s.from === null) view = patch({}, s.ops);
    else if (last && s.from === last.h) view = patch(last.view, s.ops);
    else continue;
    last = { view, at: s.at, h: s.h, gap: s.from === null && !!last };
    out.push(last);
  }
  return out;
}

const MINUTE = 60 * 1000;

// What each seat did, by game, from two steps in a row: add(seat, count),
// `ms` apart, `memo` kept from step to step

// what's counted of the table's life as well as the play (useLife,
// Okey/OkeyContext.jsx)
const LIFE = ["knocks", "pours", "spins", "moved"];

// the same tile as `id`, another of the set, at `where`
function twinOn(view, byId, id, where) {
  const { color, rank } = byId.get(id) ?? {};
  return Object.entries(view.tiles).some(([other, at]) => {
    if (at !== where || other === id) return false;
    const tile = byId.get(other);
    return tile?.color === color && tile?.rank === rank;
  });
}

// Okey, within a round in play: who took whose discard (from the side, or
// claimed out of turn), whose tiles were caught by whom, who called wrongly,
// who finished the round and who opened first; who drew an okey, added to
// someone else's meld, took how long over their turns, could have finished or
// opened but threw, threw an okey or the tile another finished with, drew the
// twin of one on their own discards, and was left at a round's end unopened,
// holding an okey or a tile or two short of done
function okeyCounts(prev, view, add, ms, memo) {
  if (prev.gameId === view.gameId) {
    for (const [seat, now] of Object.entries(view.life ?? {})) {
      for (const k of LIFE) {
        const more = (now[k] ?? 0) - (prev.life?.[seat]?.[k] ?? 0);
        if (more > 0) add(seat, k, more);
      }
    }
  }
  // a deal, a round dealt again, a game set up: tiles dealt, not played
  if (
    prev.gameState !== "play" ||
    prev.deal !== view.deal ||
    prev.round !== view.round
  ) {
    memo.turn = 0;
    return;
  }
  const byId = tilesById(view.rules);
  const okey = (id) => byId.has(id) && isOkey(byId.get(id), view.okeyTile);
  for (const p of prev.players) {
    if (!p.user && p.away) add(p.id, "awayMs", ms);
  }
  const player = prev.currentPlayer;
  const at = prev.players.find((p) => p.id === player);
  const over = view.gameState !== "play";
  const passed = over || view.currentPlayer !== player;
  // a turn's own time: past the others' to claim the discard, which everyone
  // sits out alike (okey.claimWait), and none of a ready check's; not one
  // seen in part, across a gap
  if (!prev.owes && !prev.held) memo.turn = (memo.turn ?? 0) + ms;
  if (passed) {
    const { outOfTurnTakes, claimWaitSeconds = 0 } = view.rules ?? {};
    const wait = outOfTurnTakes ? claimWaitSeconds * 1000 : 0;
    if (at?.user && !memo.partly) {
      const took = Math.max((memo.turn ?? 0) - wait, 0);
      add(player, "turnMs", took);
      add(player, "longest", took);
      add(player, "turns");
    }
    memo.turn = 0;
    memo.partly = false;
  }
  // a turn's tiles laid, once it's over, if it opened
  if (passed) {
    const moves = (over ? view : prev).turnMoves ?? [];
    const mine = moves.filter((m) => m.by === player);
    if (mine.some((m) => m.move === "opened")) {
      const laid = mine.filter(
        (m) => MELDS.includes(m.move) && m.move !== "swapped",
      );
      add(player, "big", sum(laid.map((m) => m.tiles.length)));
    }
  }
  if (!prev.drawn && view.drawn && !passed) memo.drawn = view;
  if (passed) {
    const { drawn } = memo;
    memo.drawn = null;
    if (!over && drawn?.currentPlayer === player && at?.user && !at.user.bot) {
      const { finish, open } = could(drawn);
      if (finish) add(player, "missed");
      if (open && !isElden(view) && !view.opened?.[player]) add(player, "held");
    }
  }
  if (over) {
    for (const p of view.players) {
      if (!isElden(view) && !view.opened?.[p.id]) add(p.id, "late");
    }
    for (const [id, where] of Object.entries(view.tiles)) {
      if (where[0] === "h" && okey(id)) add(where.slice(1), "hoarded");
    }
    const left = countBy(Object.values(view.tiles));
    const won = Object.values(view.tiles).includes("f");
    for (const p of won ? view.players : []) {
      const n = left[`h${p.id}`];
      if (view.opened?.[p.id] && (n === 1 || n === 2)) add(p.id, "close");
    }
  }
  for (const [id, to] of Object.entries(view.tiles)) {
    const from = prev.tiles[id];
    if (!from || from === to) continue;
    const [a, x, b, y] = [from[0], from.slice(1), to[0], to.slice(1)];
    if (a === "d" && (b === "h" || b === "i") && x !== y) {
      // out of turn it's a claim, seen in the inbox or already on the rack
      const turns = y === String(player);
      add(y, turns ? "took" : "claimed");
      add(x, "fed");
      if (turns) memo.taken = x;
    }
    // a taken discard put back on its pile (101)
    if (a === "h" && b === "d" && x !== y) {
      add(x, "took", -1);
      add(y, "fed", -1);
      memo.taken = null;
    }
    if (b === "f") {
      add(x, "finished");
      if (okey(id)) add(x, "flourish");
    }
    if (a === "h" && b === "d" && x === y && okey(id)) add(x, "burned");
    if (a === "p" && b === "h" && twinOn(prev, byId, id, `d${y}`)) {
      add(y, "again");
    }
    if (a === "p" && (b === "h" || b === "i") && okey(id)) add(y, "okeys");
    // onto someone else's meld, and off it again (an okey swapped out for
    // its tile is one on and one off)
    const added = a === "h" && b === "m";
    const back = a === "m" && b === "h";
    if (added || back) {
      const [seat, meld] = added ? [x, y] : [y, x];
      const { owner } = prev.melds?.[meld] ?? {};
      if (owner && String(owner) !== seat) add(seat, "built", added ? 1 : -1);
    }
  }
  // the round finished the turn a discard was taken, by whoever took it
  if (memo.taken && Object.values(view.tiles).includes("f")) {
    add(memo.taken, "crowned");
  }
  if (passed) memo.taken = null;
  for (const p of view.players) {
    const was = prev.players.find((q) => q.id === p.id);
    // a call of a tile that didn't fit (okey.catchDiscard)
    const wrong = (p.calls?.wrong ?? 0) - (was?.calls?.wrong ?? 0);
    if (wrong > 0) add(p.id, "wrong", wrong);
    const before = was?.caught ?? [];
    for (const id of p.caught ?? []) {
      if (before.includes(id)) continue;
      add(p.id, "caught");
      // still on the pile of whoever threw it
      if (view.tiles[id]?.[0] === "d") add(view.tiles[id].slice(1), "dropped");
    }
  }
  // an opening taken back that turn wasn't one
  const [was, now] = [prev, view].map((v) => Object.keys(v.opened ?? {}));
  if (!was.length) for (const p of now) add(p, "first");
  if (!now.length) for (const p of was) add(p, "first", -1);
}

// Backgammon (not the checkers on the back of its case): dice rolled,
// doubles among them, checkers sent to the bar, by who sent them, and those
// back in from it at the first roll; what a turn passed up (passed.js)
function backgammonCounts(prev, view, add, ms, memo) {
  if (!view.checkers || !prev.checkers) return;
  rollCounts(prev, view, add, memo);
  const { by } = view;
  if (view.rolled !== prev.rolled) {
    add(by, "rolls");
    if (view.dice[0] === view.dice[1]) add(by, "doubles");
    if (memo.barred === by && view.turn === by) add(by, "entered");
    memo.barred = null;
  }
  // a hit taken back wasn't one; one's own checker back on the bar isn't
  const other = 1 - by;
  const hit = view.checkers[other]?.[BAR] - prev.checkers[other]?.[BAR];
  if (hit && ["move", "undo"].includes(view.last.kind)) {
    add(by, "hits", hit);
    memo.barred = view.checkers[other][BAR] ? other : null;
  }
}

// Checkers, Dama and Chess: the other's pieces taken, kings made or pawns
// promoted, and checks given, by whoever moved, or took the move back
function checkersCounts(prev, view, add) {
  if (!view.cells || !prev.cells) return;
  const kind = view.last.kind;
  if (kind !== "hop" && kind !== "undo") return;
  const by = kind === "undo" ? view.turn : prev.turn;
  const more = (of) =>
    view.cells.filter((p) => p && of(p)).length -
    prev.cells.filter((p) => p && of(p)).length;
  const taken = -more((p) => p.seat !== by);
  const kings = more((p) => p.seat === by && p.king);
  if (taken) add(by, "taken", taken);
  if (kings) add(by, "kings", kings);
  const pawns = more((p) => p.seat === by && p.kind === "p");
  if (pawns) add(by, "promoted", -pawns);
  if (kind === "hop" && view.check === 1 - by) add(by, "checks");
  if (kind === "undo" && prev.check === 1 - by) add(by, "checks", -1);
}

// Mangala: stones taken from the other's side, those swept up at the end
// too, and turns won again, by whoever sowed, or took the sowing back
function mangalaCounts(prev, view, add) {
  const undone = view.last.kind === "undo";
  const last = undone ? prev.last : view.last;
  if (last.kind !== "sow") return;
  const by = undone ? view.turn : prev.turn;
  const n = undone ? -1 : 1;
  const theirs = last.took.filter(([, pit]) => seatOf(pit) !== by).length;
  if (theirs) add(by, "taken", n * theirs);
  if (last.again) add(by, "extra", n);
  // whoever's side ran out swept up the other's
  if (last.swept.length) {
    add(1 - seatOf(last.swept[0][1]), "taken", n * last.swept.length);
  }
}

// Dots and boxes, and SOS: the boxes closed or the S-O-S made (`what`), and
// turns won again with them, by whoever drew, or took the line back
const paperCounts = (what, made) => (prev, view, add) => {
  const undone = view.last.kind === "undo";
  const last = undone ? prev.last : view.last;
  const n = made(last);
  if (!n) return;
  const by = undone ? view.turn : prev.turn;
  add(by, what, undone ? -n : n);
  if ((undone ? prev : view).turn === by) add(by, "extra", undone ? -1 : 1);
};

// Batak: bids passed, and a trick taken with a trump over another suit; as
// each deal ends, its tricks, the bid (the highest one taken), made or
// missed, and who took none at all
function batakCounts(prev, view, add) {
  if (prev.phase === "bid" && view.phase !== "bid") {
    view.bids?.forEach((b, s) => b === 0 && add(s, "passes"));
  }
  if (view.last.kind === "trick" && view.last.n !== prev.last.n) {
    const { cards, by } = view.lastTrick;
    const won = cards.find((c) => c.seat === by).card;
    const cut =
      suitOf(won) === view.trump && suitOf(cards[0].card) !== view.trump;
    if (cut) add(by, "cuts");
  }
  const deals = (v) => v.rows?.length ?? 0;
  if (deals(view) !== deals(prev) + 1) return;
  const { bidder, contract, points } = view.rows.at(-1);
  add(bidder, "high", contract);
  view.taken.forEach((n, s) => {
    if (view.players && !view.players[s]) return;
    if (n) add(s, "tricks", n);
    if (s === bidder) add(s, points[s] > 0 ? "made" : "broke");
    else if (!n) add(s, "none");
  });
}

// Word tiles: words made; a turn's points, its words and the longest of
// them, the most of each; all seven tiles laid at once, jokers laid, and
// turns that laid nothing
function wordCounts(prev, view, add) {
  if (view.moves.length !== prev.moves.length + 1) return;
  const { seat, points, words } = view.moves.at(-1);
  if (!words?.length) return add(seat, "idle");
  add(seat, "best", points);
  add(seat, "long", Math.max(...words.map((w) => [...w].length)));
  add(seat, "words", words.length);
  add(seat, "crossed", words.length);
  const put = view.last.put ?? [];
  if (put.length === 7) add(seat, "sevens");
  // a joker's square has its sign after the letter (WordTiles/letters.js)
  const jokers = put.filter((at) => [...view.board[at]].length > 1).length;
  if (jokers) add(seat, "jokers", jokers);
}

// Ludo: pieces sent home, by whom and whose, sixes thrown, and throws that
// moved nothing
function ludoCounts(prev, view, add) {
  const { kind, seat, die, sent, n } = view.last;
  if (n !== prev.last.n + 1) return;
  if (kind === "roll") {
    if (die === 6) add(seat, "sixes");
    if (view.die === null) add(seat, "stuck");
  } else if (sent) {
    add(seat, "sent");
    add(sent.seat, "returned");
  }
}

// Snakes and ladders: ladders climbed, snakes slid down and the furthest
// of those slides, and sixes thrown
function snakesCounts(prev, view, add) {
  const { kind, seat, die, hit, to, n } = view.last;
  if (n !== prev.last.n + 1 || kind !== "move") return;
  if (die === 6) add(seat, "sixes");
  if (to > hit) add(seat, "climbs");
  if (to < hit) {
    add(seat, "slides");
    add(seat, "fall", hit - to);
  }
}

// Sea battle: shots that hit, those in the water, and the most hits one
// after another
function seabattleCounts(prev, view, add, ms, memo) {
  const { kind, seat, hit, n } = view.last;
  if (n !== prev.last.n + 1 || kind !== "shot") return;
  add(seat, hit ? "struck" : "splash");
  memo[seat] = hit ? (memo[seat] ?? 0) + 1 : 0;
  if (hit) add(seat, "volley", memo[seat]);
}

// Yacht: yachts and straights, places taken for nothing, those marked at the
// first roll, and the most points at once
function yachtCounts(prev, view, add) {
  const { kind, seat, place, points, rolls, n } = view.last;
  if (n !== prev.last.n + 1 || kind !== "mark") return;
  if (points === 50) add(seat, "yachts");
  if (points && (place === 8 || place === 9)) add(seat, "straights");
  if (!points) add(seat, "zeros");
  if (rolls === 1) add(seat, "firsts");
  add(seat, "topmark", points);
}

// an empty seat closed at its own turn (Table/midgame.js), the wait before
// it for nobody
const closedAt = (turn, { last }) =>
  last?.kind === "close" && last.seat === turn;

// Memory: pairs found, how many in one turn, those with neither card seen
// before (luck) and those whose second had been (remembered); and a first
// card's twin seen before, not found
function memoryCounts(prev, view, add, ms, memo) {
  const { kind, at, n } = view.last;
  const by = prev.turn;
  if (closedAt(by, view)) memo.run = 0;
  if (n !== prev.last.n + 1 || !["pair", "miss"].includes(kind)) return;
  const [first, second] = at;
  const knew = (i) => prev.seen.includes(i);
  if (kind === "miss") {
    memo.run = 0;
    const twin = view.cards.findIndex(
      (c, i) => c === view.cards[first] && i !== first,
    );
    if (knew(twin)) add(by, "forgot");
    return;
  }
  memo.run = (memo.run ?? 0) + 1;
  add(by, "pairs");
  add(by, "run", memo.run);
  if (knew(second)) add(by, "recalled");
  else if (!knew(first)) add(by, "luck");
}

// Pis yedili: cards drawn for 7s, by whom and for whose, the special ones
// played, rounds gone out of, and the most cards held at once
function sevenCounts(prev, view, add, ms, memo) {
  const { kind, seat, card, count, n } = view.last;
  if (n !== prev.last.n + 1) return;
  if (kind === "play") {
    const rank = rankOf(card % 52);
    if (prev.pile.length) {
      if (rank === 14) add(seat, "aces");
      if (rank === 11) add(seat, "jacks");
      if (rank === 8) add(seat, "skips");
    }
    if (rank === 7) memo.by = seat;
  }
  if (kind === "draw") {
    if (prev.owed) {
      add(seat, "eaten", count);
      add(memo.by ?? null, "stung", count);
    }
    add(seat, "handful", view.hands[seat].length);
  }
  roundCounts(prev, view, add);
}

// a round won, of a game of them
function roundCounts(prev, view, add) {
  if (view.rows.length !== prev.rows.length + 1) return;
  const { by, points } = view.rows.at(-1);
  if (by === null) return;
  add(by, "finished");
  if (points[by]) add(by, "jackpot", points[by]);
}

// Dominoes: doubles laid, tiles drawn, turns the others had to pass after
// one's play, rounds won and the most points in one
function dominoCounts(prev, view, add) {
  const { kind, seat, tile, passed, n } = view.last;
  if (n !== prev.last.n + 1) return;
  if (kind === "draw") add(seat, "drawn");
  if (kind === "play") {
    const [a, b] = TILES[tile];
    if (a === b) add(seat, "twins");
    const others = (passed ?? []).filter((s) => s !== seat).length;
    if (others) add(seat, "blocked", others);
  }
  roundCounts(prev, view, add);
}

// a round of a game that scores each: whoever did best at it alone, how much
// it brought them, and whoever did worst
function bestOf(prev, view, add) {
  if (view.rows.length !== prev.rows.length + 1) return;
  const { points } = view.rows.at(-1);
  const all = points.flatMap((n, s) => (view.players[s] ? [[s, n ?? 0]] : []));
  const [most, least] = [Math.max, Math.min].map((of) =>
    of(...all.map(([, n]) => n)),
  );
  if (most === least) return;
  const top = all.filter(([, n]) => n === most);
  if (top.length === 1) add(top[0][0], "finished");
  for (const [s] of top) if (most > 0) add(s, "jackpot", most);
  for (const [s, n] of all) if (n === least) add(s, "lows");
}

// What a play itself was, by its game: `of(last, view)` the counts it adds
// to whoever made it, [name, how many]
const playCounts = (of, rounds) => (prev, view, add) => {
  if (rounds) bestOf(prev, view, add);
  const { last } = view;
  if (last.n !== prev.last.n + 1) return;
  const by = last.by ?? last.seat ?? prev.turn;
  for (const [what, n] of of(last, view)) if (n) add(by, what, Number(n));
};
const rolled = ({ kind, potted, foul }) =>
  kind === "shot"
    ? [
        ["potted", potted?.length],
        ["fouls", !!foul],
      ]
    : [];
const PLAYED = {
  king: playCounts(({ kind }) => [["tricks", kind === "trick"]], true),
  pisti: playCounts(
    ({ bonus, took }) => [
      ["pistis", !!bonus],
      ["swept", took],
    ],
    true,
  ),
  poker: playCounts(
    ({ kind, allin }) => [
      ["folds", kind === "fold"],
      ["raises", kind === "raise"],
      ["allins", !!allin],
    ],
    true,
  ),
  twentyone: playCounts(
    ({ kind }) => [
      ["asked", kind === "hit"],
      ["dared", kind === "double"],
    ],
    true,
  ),
  oldmaid: (prev, view, add) => {
    playCounts(({ kind, pair, card }) =>
      kind === "take"
        ? [
            ["pairs", !!pair],
            ["misfits", !pair],
            ["visits", rankOf(card) === 13],
          ]
        : [],
    )(prev, view, add);
    if (view.rows.length === prev.rows.length + 1)
      add(view.rows.at(-1).by, "widowed");
  },
  wallrace: playCounts(({ kind }) => [
    ["walls", kind === "wall"],
    ["steps", kind === "step"],
  ]),
  mahjong: (prev, view, add) => {
    playCounts(
      ({ kind }) => [["claims", ["kong", "pung", "chow"].includes(kind)]],
      true,
    )(prev, view, add);
    if (view.rows.length !== prev.rows.length + 1) return;
    const { from } = view.rows.at(-1);
    if (from != null) add(from, "crowned");
  },
  namecity: bestOf,
  drawguess: bestOf,
  pool: playCounts(rolled),
  threecushion: playCounts(({ kind, made, met, rails }) =>
    kind === "shot"
      ? [
          ["caroms", !!made],
          ["rails", rails],
          ["almost", !made && met === 2],
        ]
      : [],
  ),
  carrom: playCounts(rolled),
  morris: playCounts(({ mill }) => [["mills", !!mill]]),
};

// at every table but Okey, whose turns have a wait in them: a turn's time,
// from the one before it, a Batak card a turn of its own (whoever takes a
// trick leads the next); not one seen in part, across a gap.
// shortcut: a ready check's wait counts in the turn it held; record the
// check with the game if a title goes wrong by it
function turnCounts(kind, prev, view, add, ms, memo) {
  const player = prev.turn;
  if (
    prev.id !== view.id ||
    player === null ||
    player < 0 ||
    prev.phase === "over"
  ) {
    memo.turn = 0;
    return;
  }
  memo.turn = (memo.turn ?? 0) + ms;
  if (view.last?.kind === "undo" || closedAt(player, view)) memo.partly = true;
  const passed =
    view.turn !== player ||
    !!view.winner ||
    (kind === "batak" && view.last.n !== prev.last.n);
  if (!passed) return;
  if (!memo.partly) {
    add(player, "turnMs", memo.turn);
    add(player, "longest", memo.turn);
    add(player, "turns");
  }
  memo.turn = 0;
  memo.partly = false;
}

// Okey's, from the score sheet at the game's end: the most points in one
// round, and the most places climbed from the lowest a player's total stood
function okeyEnd(end, seat) {
  const scores = end.scores?.[seat] ?? [];
  const seats = Object.keys(end.scores ?? {}).filter((s) =>
    end.players.some((p) => String(p.id) === s),
  );
  if (!scores.length || !seats.includes(String(seat))) return {};
  const place = (n) => {
    const then = {
      ...end,
      scores: Object.fromEntries(
        seats.map((s) => [s, end.scores[s].slice(0, n)]),
      ),
    };
    const mine = totalOf(then, Number(seat));
    return seats.filter((s) => totalOf(then, Number(s)) < mine).length;
  };
  const places = scores.map((_, i) => place(i + 1));
  return {
    heavy: Math.max(...scores, 0),
    climbed: Math.max(...places) - places.at(-1),
  };
}

// the games of so many in a row
const ROWS = ["tictactoe", "fourinarow", "gomoku"];
const COUNTS = {
  okey: okeyCounts,
  backgammon: backgammonCounts,
  checkers: checkersCounts,
  chess: checkersCounts,
  mangala: mangalaCounts,
  dots: paperCounts("boxes", (last) => last.took?.length),
  sos: paperCounts("sos", (last) => last.made),
  batak: batakCounts,
  wordtiles: wordCounts,
  memory: memoryCounts,
  ludo: ludoCounts,
  snakes: snakesCounts,
  seabattle: seabattleCounts,
  yacht: yachtCounts,
  pisyedili: sevenCounts,
  dominoes: dominoCounts,
  ...PLAYED,
  ...Object.fromEntries(
    ROWS.map((kind) => [
      kind,
      (prev, view, add, ms, memo) => rowCounts(kind, prev, view, add, memo),
    ]),
  ),
};
// what a game's counted and given titles as: checkers, on the back of the
// backgammon case, its own
export const gameOf = (kind, mode) =>
  ["checkers", "dama"].includes(mode) ? "checkers" : kind;

// the stats a game's summary has, worked out again for every game recorded
// whenever this changes
export const VERSION = 11;

// The titles, in the order the full table shows them (Awards.jsx), each
// for whoever did the most of it at that game's table: `of`, a player's
// number, else their count of that name; `least`, the smallest wins; `in`,
// the games it's given at, Okey when not given
const EVERY = [
  ...["okey", "backgammon", "checkers", "chess", "go", "batak", "wordtiles"],
  ...[
    "mangala",
    "dots",
    "sos",
    "memory",
    "ludo",
    "snakes",
    "seabattle",
    "yacht",
    "pisyedili",
    "dominoes",
  ],
  ...["oldmaid", "pisti", "king", "poker", "twentyone"],
  ...["morris", "wallrace", "hangman"],
  ...["mahjong", "pool", "threecushion", "carrom", "namecity", "drawguess"],
  ...["sudoku", "minesweeper", "wordsearch", "jigsaw"],
  ...ROWS,
];
// those played in rounds, each scored (bestOf)
const ROUNDS = [
  ...["king", "pisti", "poker", "twentyone", "mahjong"],
  ...["namecity", "drawguess"],
];
const pace = (p) => (p.bot || !p.turns ? null : p.turnMs / p.turns);
export const TITLES = {
  took: { name: "The Scavenger" },
  fed: { name: "The Feeder" },
  claimed: { name: "The Snatcher" },
  caught: { name: "Hawk-eye" },
  dropped: { name: "Butterfingers" },
  wrong: { name: "Cries Wolf" },
  crowned: { name: "Kingmaker", in: ["okey", "mahjong"] },
  burned: { name: "Money to Burn" },
  first: { name: "Early Bird" },
  big: { name: "Big Opener" },
  built: { name: "The Builder" },
  finished: {
    name: "The Closer",
    in: ["okey", "pisyedili", "dominoes", ...ROUNDS],
  },
  late: { name: "Late Bloomer" },
  flourish: { name: "Showstopper" },
  missed: { name: "Missed It", in: ["okey", ...ROWS] },
  open: { name: "Asleep on Guard", in: ROWS },
  close: { name: "So Close" },
  held: { name: "Poker Face" },
  quick: { name: "Quick Draw", of: pace, least: true, in: EVERY },
  slow: {
    name: "The Thinker",
    of: (p) => (p.bot ? null : (p.longest ?? 0)),
    amount: true,
    in: EVERY,
  },
  okeys: { name: "Lucky Draw" },
  again: { name: "Déjà Vu" },
  hoarded: { name: "The Hoarder" },
  heavy: { name: "Heavy Hand", amount: true },
  climbed: { name: "Comeback Kid" },
  knocks: { name: "Knock Knock" },
  pours: { name: "The Tea Maker" },
  spins: { name: "Spinning Top" },
  moved: { name: "The Tidier", amount: true },
  away: {
    name: "Be Right Back",
    of: (p) => Math.floor((p.awayMs ?? 0) / MINUTE),
  },
  doubles: { name: "Lucky Roller", in: ["backgammon"] },
  hits: { name: "The Bouncer", in: ["backgammon"] },
  entered: { name: "Straight Back In", in: ["backgammon"] },
  spared: { name: "The Merciful", in: ["backgammon"] },
  stayed: { name: "In No Hurry", in: ["backgammon"] },
  taken: { name: "The Hunter", in: ["checkers", "chess", "go", "mangala"] },
  kings: { name: "Royal House", in: ["checkers"] },
  checks: { name: "On the Attack", in: ["chess"] },
  extra: { name: "One More Go", in: ["mangala", "dots", "sos"] },
  boxes: { name: "Landowner", in: ["dots"] },
  sos: { name: "Mayday", in: ["sos"] },
  promoted: { name: "Rags to Riches", in: ["chess"] },
  tricks: { name: "Trick Magnet", in: ["batak", "king"] },
  high: { name: "The Gambler", amount: true, in: ["batak"] },
  made: { name: "True to Their Word", in: ["batak"] },
  broke: { name: "Big Talker", in: ["batak"] },
  none: { name: "Empty-handed", in: ["batak"] },
  cuts: { name: "The Cutter", in: ["batak"] },
  passes: { name: "The Quiet One", in: ["batak"] },
  best: { name: "Big Word", amount: true, in: ["wordtiles"] },
  long: { name: "Long Story", amount: true, in: ["wordtiles"] },
  words: { name: "The Wordsmith", in: ["wordtiles"] },
  crossed: { name: "Crossroads", amount: true, in: ["wordtiles"] },
  sevens: { name: "Clean Sweep", in: ["wordtiles"] },
  jokers: { name: "Star Player", in: ["wordtiles"] },
  idle: { name: "Lost for Words", in: ["wordtiles"] },
  sent: { name: "The Bully", in: ["ludo"] },
  returned: { name: "Punching Bag", in: ["ludo"] },
  sixes: { name: "Six Appeal", in: ["ludo", "snakes"] },
  yachts: { name: "The Admiral", in: ["yacht"] },
  straights: { name: "Straight Shooter", in: ["yacht"] },
  zeros: { name: "Sunk Cost", in: ["yacht"] },
  firsts: { name: "First Time Lucky", in: ["yacht"] },
  topmark: { name: "Big Fish", amount: true, in: ["yacht"] },
  stung: { name: "The Stinger", in: ["pisyedili"] },
  eaten: { name: "Glutton for Punishment", in: ["pisyedili"] },
  aces: { name: "Ace Up the Sleeve", in: ["pisyedili"] },
  jacks: { name: "The Trendsetter", in: ["pisyedili"] },
  skips: { name: "Traffic Warden", in: ["pisyedili"] },
  handful: { name: "Hands Full", amount: true, in: ["pisyedili"] },
  twins: { name: "Seeing Double", in: ["dominoes"] },
  drawn: { name: "The Digger", in: ["dominoes"] },
  blocked: { name: "Road Block", in: ["dominoes"] },
  jackpot: { name: "Jackpot", amount: true, in: ["dominoes", ...ROUNDS] },
  struck: { name: "Sharpshooter", in: ["seabattle"] },
  splash: { name: "Making Waves", in: ["seabattle"] },
  volley: { name: "Dead Eye", amount: true, in: ["seabattle"] },
  climbs: { name: "Social Climber", in: ["snakes"] },
  slides: { name: "Snake Charmer", in: ["snakes"] },
  fall: { name: "Freefall", amount: true, in: ["snakes"] },
  stuck: { name: "Going Nowhere", in: ["ludo"] },
  pairs: { name: "The Matchmaker", in: ["memory", "oldmaid"] },
  run: { name: "On a Roll", amount: true, in: ["memory"] },
  recalled: { name: "Elephant Memory", in: ["memory"] },
  luck: { name: "Beginner's Luck", in: ["memory"] },
  forgot: { name: "In One Ear", in: ["memory"] },
  lows: { name: "Room to Grow", in: ROUNDS },
  pistis: { name: "The Pouncer", in: ["pisti"] },
  swept: { name: "The Vacuum", in: ["pisti"] },
  folds: { name: "Better Safe", in: ["poker"] },
  raises: { name: "Turning Up the Heat", in: ["poker"] },
  allins: { name: "All or Nothing", in: ["poker"] },
  asked: { name: "Hit Me", in: ["twentyone"] },
  dared: { name: "Double Dare", in: ["twentyone"] },
  misfits: { name: "Mismatched", in: ["oldmaid"] },
  visits: { name: "Royal Visit", in: ["oldmaid"] },
  widowed: { name: "Left with the King", in: ["oldmaid"] },
  walls: { name: "The Mason", in: ["wallrace"] },
  steps: { name: "The Runner", in: ["wallrace"] },
  claims: { name: "I'll Have That", in: ["mahjong"] },
  potted: { name: "The Shark", in: ["pool", "carrom"] },
  fouls: { name: "Oops", in: ["pool", "carrom"] },
  caroms: { name: "Good Angles", in: ["threecushion"] },
  rails: { name: "The Long Way Round", in: ["threecushion"] },
  almost: { name: "Just Short", in: ["threecushion"] },
  mills: { name: "The Miller", in: ["morris"] },
};

// the titles given at `game` (gameOf); a game with none of its own has none
export const titlesOf = (game) =>
  Object.keys(TITLES).filter((k) => (TITLES[k].in ?? ["okey"]).includes(game));

// a player's number for title `k`, or null for none (a bot's pace)
export const numberOf = (p, k) =>
  TITLES[k].of ? TITLES[k].of(p) : Math.max(p[k] ?? 0, 0);

// who has the most of title `k` (or the least), of the `players` with any; no
// one where they all have the same
export function winners(players, k) {
  const all = players.map((p) => numberOf(p, k)).filter((n) => n !== null);
  const numbers = all.filter((n) => n > 0);
  if (!numbers.length || (all.length > 1 && new Set(all).size === 1)) return [];
  const best = (TITLES[k].least ? Math.min : Math.max)(...numbers);
  return players.filter((p) => numberOf(p, k) === best);
}

// How far a player stands out at title `k`: for a count, the standard
// deviations over an even share of the table's (as if everyone were as
// likely to do each one), so 8 of 9 is more than 1 of 1; for an amount or a
// time, how far off the average, as a share of it (3 of them as one)
function standing(players, p, k) {
  const { of, amount, least } = TITLES[k];
  const all = players.map((q) => numberOf(q, k)).filter((n) => n !== null);
  const mean = sum(all) / all.length;
  const off = (numberOf(p, k) - mean) * (least ? -1 : 1);
  if (amount || of === pace) return (3 * off) / mean;
  return off / Math.sqrt(mean * (1 - 1 / players.length));
}

// A title for everyone, each going to one player: whoever has the most of
// it, where they stand out most, however narrowly; whoever has the most of
// nothing left gets the one they come nearest in
export function withTitles(players, game = "okey") {
  const picks = sortBy(
    titlesOf(game).flatMap((k) => {
      const best = winners(players, k);
      return players
        .filter((p) => numberOf(p, k) > 0)
        .map((p) => ({
          id: p.id,
          k,
          short: !best.includes(p),
          z: players.length > 1 ? standing(players, p, k) : 0,
        }));
    }),
    ["short", (x) => -x.z],
  );
  const titles = {};
  for (const { id, k } of picks) {
    if (!titles[id] && !Object.values(titles).includes(k)) titles[id] = k;
  }
  return players.map((p) => ({ ...p, title: titles[p.id] ?? null }));
}

// One finished game's players as each page that recorded it summarized
// them (`posts`, [key, players] each), put together alike on every page:
// each count the most any page counted, as a page that missed steps mostly
// counts fewer, the rest as the first post has it, the posts taken in order
// of their keys (they come over the network in any order); the titles
// worked out from that.
// shortcut: the most any page counted, not a merge of their steps: a page
// that missed a take put back (101's, counted off) keeps the higher count;
// merge the steps if a title is seen going to the wrong player
export function together(posts, game) {
  const byId = new Map();
  for (const [, players] of sortBy(posts, ([key]) => key)) {
    for (const p of players) {
      const was = byId.get(p.id);
      if (!was) {
        byId.set(p.id, { ...p });
        continue;
      }
      for (const [k, n] of Object.entries(p)) {
        if (typeof n !== "number" || k === "seat") continue;
        was[k] = Math.max(was[k] ?? n, n);
      }
    }
  }
  return withTitles([...byId.values()], game);
}

// who sits where, seat → { id, name, bot }: Okey's seats, a table's as it
// records them beside its game (`seats`)
const seatsIn = (kind, view) =>
  kind === "okey"
    ? Object.fromEntries(
        view.players
          .filter((p) => p.user)
          // a seat played for its player meanwhile (okey.handOver) is theirs
          .map((p) => [
            p.id,
            p.away && !p.user.bot ? { id: p.away, name: p.awayName } : p.user,
          ]),
      )
    : Object.fromEntries(
        (view.seats ?? []).flatMap((u, i) => (u ? [[i, u]] : [])),
      );

// how it went for whoever had seat `seat` at the end
function resultOf(kind, view, seat) {
  if (kind === "okey") return outcome(view, seat);
  // several winners: Batak's, the bidder or the three against them; none for
  // one at the table and not in the game
  if (view.winners) {
    if (view.players && !view.players[seat]) return null;
    return view.winners.includes(seat) ? "won" : "lost";
  }
  if (!view.winner) return "drawn";
  return view.winner.seat === seat ? "won" : "lost";
}

// the time from one step to the next: at most five minutes, so a table left
// open over dinner doesn't count, and none across a gap
const between = (views, i) =>
  views[i].gap ? 0 : Math.min(views[i].at - views[i - 1].at, 5 * MINUTE);

const sameName = (a, b) =>
  !!a && !!b && a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

// the games whose score stands by itself, whoever it was played against: kept
// for the high scores (StatsDialog.jsx)
const SCORED = ["yacht", "wordtiles"];
// in the game with nothing scored yet: whoever joins in the middle, or takes
// a bot's seat, starts from points that aren't theirs
const fromStart = (view, seat) => !!view.players?.[seat] && !view.score[seat];

// Everyone who sat at the game, with what they did while sitting there (a
// count goes to whoever had the seat then) and how it went for whoever had
// each seat at the end; someone who left before it, none. A name that
// stood up and sat back down on another device (a laptop, then a phone:
// another player id) is one person, `ids` both, when the two were never
// seated at once. One page playing both seats has played both sides, and
// its result is none either.
function people(kind, views) {
  const byId = {};
  const lastIn = {};
  const count = COUNTS[gameOf(kind, views[0].view.mode)];
  const memo = {};
  // the most of its kind, not added up
  const most = [
    "big",
    "longest",
    "best",
    "long",
    "crossed",
    "high",
    "run",
    "fall",
    "volley",
    "topmark",
    "handful",
    "jackpot",
  ];
  const plus = (k, a = 0, b = 0) => (most.includes(k) ? Math.max(a, b) : a + b);
  const add = (seat, key, by = 1) => {
    const p = lastIn[seat];
    if (p) p.n[key] = plus(key, p.n[key], by);
  };
  views.forEach(({ view, gap }, i) => {
    for (const [seat, u] of Object.entries(seatsIn(kind, view))) {
      const p = (byId[u.id] ??= {
        ids: [u.id],
        first: i,
        whole: SCORED.includes(kind) && fromStart(view, seat),
        n: {},
      });
      Object.assign(p, { name: u.name, bot: !!u.bot, seat: Number(seat) });
      p.last = i;
      lastIn[seat] = p;
    }
    if (gap)
      Object.assign(memo, {
        drawn: null,
        taken: null,
        move: null,
        roll: null,
        partly: true,
      });
    else if (i > 0) {
      const [prev, ms] = [views[i - 1].view, between(views, i)];
      count?.(prev, view, add, ms, memo);
      if (kind !== "okey") turnCounts(kind, prev, view, add, ms, memo);
    }
  });
  const end = views.at(-1).view;
  const seats =
    kind === "okey"
      ? end.players.filter((p) => p.user || end.scores?.[p.id]).map((p) => p.id)
      : // a table's every seat, two before Batak's four
        Array.from(end.seats ?? [0, 1], (_, i) => i);
  for (const seat of seats) {
    const p = lastIn[seat];
    if (!p) continue;
    p.result = p.result === undefined ? resultOf(kind, end, seat) : null;
    if (kind === "okey") Object.assign(p.n, okeyEnd(end, seat));
  }
  const merged = [];
  for (const p of sortBy(Object.values(byId), "first")) {
    const same = merged.find(
      (q) => !q.bot && !p.bot && sameName(q.name, p.name) && q.last < p.first,
    );
    if (!same) {
      merged.push({ ...p, n: { ...p.n } });
      continue;
    }
    same.ids.push(...p.ids);
    for (const [k, v] of Object.entries(p.n)) same.n[k] = plus(k, same.n[k], v);
    Object.assign(same, { name: p.name, seat: p.seat, last: p.last });
    same.result = p.result ?? same.result;
  }
  return merged.map(({ ids, name, bot, seat, result, whole, n }) => ({
    id: ids[0],
    ids,
    name,
    bot,
    seat,
    result: result ?? null,
    ...(whole && result && { score: end.score[seat] }),
    ...n,
  }));
}

// A finished game's summary from its record (`meta`: its id, kind, mode,
// who recorded it, `me`), or null with nothing to replay: when it was
// played, for how long (between), and who played it (people), with Go's
// stones taken at the end, and their titles.
// each page summarizes its own record, so a page with a gap can
// count fewer and give other titles; copies put together later fix that
export function summarize(meta, steps) {
  const views = replay(steps);
  const last = views.at(-1);
  if (!last) return null;
  let players = people(meta.kind, views);
  if (meta.kind === "go") {
    players = players.map((p) => ({ ...p, taken: last.view.taken[p.seat] }));
  }
  return {
    id: meta.id,
    kind: meta.kind,
    mode: meta.mode ?? null,
    me: meta.me,
    v: VERSION,
    h: last.h,
    // Backgammon's won with a mars: the other had borne nothing off
    mars: last.view.winner?.points === 2,
    start: views[0].at,
    end: last.at,
    ms: sum(views.slice(1).map((_, i) => between(views, i + 1))),
    players: withTitles(players, gameOf(meta.kind, meta.mode)),
  };
}

// Who's who across games (summaries `all`): each person's ids in a game
// joined up, so one seen switching devices in any game is one person in
// every game either device played, before it or after; a player's one id
// for them all
export function identities(all) {
  const root = {};
  const find = (id) => (root[id] && root[id] !== id ? find(root[id]) : id);
  for (const s of all) {
    for (const p of s.players) {
      for (const id of p.ids) root[find(id)] = find(p.ids[0]);
    }
  }
  return (p) => find(p.ids[0]);
}

// the games never finished to drop: all but the latest two of each kind,
// which may still be carried on (a save loaded, a page come back)
export const unfinishedGone = (games) =>
  Object.values(
    groupBy(
      games.filter((g) => !g.over),
      "kind",
    ),
  ).flatMap((gs) => sortBy(gs, (g) => -(g.at ?? 0)).slice(2));
