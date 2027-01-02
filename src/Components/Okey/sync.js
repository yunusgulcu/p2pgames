import { isEqual, omit } from "lodash-es";
import { ANIMALS, BOT_NAMES, MOODS, nameFor } from "../botName";
import { inPublic, shown } from "../../publicRooms";
import { t } from "../../i18n";
import { DEFAULTS, PRESETS, invalid, roundName } from "./rulesets";
import { colorMap, seatColors } from "./constants";

// The game state is split into Yjs keys by who writes them, so moves made at
// the same moment by different players don't overwrite each other: a hand is
// moved by its owner, the draw pile and turn by the player whose turn it is,
// seats by whoever sits or leaves, a claim by its claimer, and an inbox is
// filled at a discard and emptied by its owner, a caught list and wrong
// calls by the caller, a player's own rack rows by them, and the lobby's settings (`setup`, the ruleset the next game
// starts with) by anyone in the room. Start / new game / reset go
// under fresh keys behind one "deal" pointer, so a move racing them can't mix
// in. Two writes to the *same* key at once still resolve last-writer-wins.
// A client that hasn't received the doc yet (a phone rejoining) writes to the
// "lobby" deal and never moves the pointer, so its empty table can't replace
// a game in progress; once the doc arrives, the pointer wins over the lobby.
// Outside the state, at the map's root and each its writer's: the fake okeys'
// spin (`spun`, kept through every deal), each player's press for the next
// round (`ready-<seat>`, hooks/useRoom.js), gone with the deal, and a ready
// check (`check`, and each press `back-<seat>`), kept till it's over; and
// what each did besides play (`life-<seat>`, OkeyContext.jsx), by game.
function parts(s) {
  return {
    seats: s.players.map((p) =>
      omit(p, [
        "hand",
        "discardPile",
        "inbox",
        "claim",
        "caught",
        "calls",
        // your rack's lines on your screen (game.lineOf): this device's own
        "line",
      ]),
    ),
    turn: omit(s, ["deal", "players", "message", "drawPile", "rules", "setup"]),
    // the same all game: apart, so it isn't sent again with every move
    rules: s.rules ?? null,
    setup: s.setup ?? null,
    message: s.message,
    drawPile: s.drawPile,
    ...Object.fromEntries(
      s.players.flatMap((p) => [
        [`hand-${p.id}`, p.hand],
        [`discard-${p.id}`, p.discardPile],
        [`inbox-${p.id}`, p.inbox ?? []],
        [`claim-${p.id}`, p.claim ?? null],
        [`caught-${p.id}`, p.caught ?? []],
        [`calls-${p.id}`, p.calls ?? null],
      ]),
    ),
  };
}

// a seat as a public room names who's at it, and whose it is (publicRooms.js)
const seated = (seat) =>
  inPublic()
    ? {
        ...seat,
        user: shown(seat.user),
        ...(seat.awayName != null && { awayName: nameFor(seat.away) }),
      }
    : seat;

// Rules as a public room reads them (publicRooms.js), and writes them: a
// preset's by its own name, any other's "Custom", a name someone typed
// being words to strangers; each round by the name its opening makes, and
// every setting of the kind it is, or they're the preset's own. The same
// one for the same rules read, so nothing drawn from them is drawn again.
const plain = new WeakMap();
const sized = (v) => typeof v !== "number" || Math.abs(v) <= 1000;
function playable(rules) {
  try {
    return (
      !invalid({ ...rules, name: "-" }) &&
      Object.entries(DEFAULTS).every(
        ([k, to]) =>
          rules[k] === undefined ||
          (to === null && rules[k] === null) ||
          (typeof rules[k] === typeof (to ?? 0) && sized(rules[k])),
      )
    );
  } catch {
    return false;
  }
}
export function unnamed(rules) {
  if (!rules || !inPublic()) return rules;
  if (!plain.has(rules)) {
    const preset = PRESETS.find((p) => p.id === rules.id);
    plain.set(
      rules,
      playable(rules)
        ? {
            ...rules,
            id: String(rules.id),
            name: preset?.name ?? t("Custom"),
            rounds: rules.rounds.map((r) => ({
              ...r,
              name: r.opening ? `${r.opening.points}` : roundName(r.melds),
            })),
          }
        : (preset ?? PRESETS[0]),
    );
  }
  return plain.get(rules);
}

// What the table says of a move, as a public room reads it: one of the
// lines the game writes, the names in it of the words the picked names and
// the bots' are made of, in either language; any other line is none.
const WORDS = ["Someone", "Player", ...BOT_NAMES, ...MOODS, ...ANIMALS]
  .flatMap((w) => [w, t(w, false), t(w, true)])
  .join("|");
const SAID = [
  "",
  "Partners take four players",
  "not enough players to start the game",
  "Up to N players with these rules",
  "Round N: dealt again",
  "Round N: no tiles left(, dealt again)?",
  "@ left",
  "@ plays for @",
  "@ (opened a seat|closed a seat|changed the rules)",
  "@ put the tile back: \\+N",
  "@ called @: \\+N",
  "@ finished round N( ×N)?",
  "@( & @){0,3} wins?( with -?N|!)",
].map(
  (line) =>
    new RegExp(
      `^${line
        .replaceAll("N", "\\d{1,4}")
        .replaceAll("@", `(🤖 )?(${WORDS})( (${WORDS}))?`)}$`,
    ),
);
export const said = (message) =>
  !inPublic() || SAID.some((re) => re.test(message)) ? message : "";

// A tile is whatever another page wrote, so it's read by its id alone
// (red7-0: its colour, its rank, which copy): the rank, colour and name are
// made from that again, and one whose id isn't a tile's is no tile. Its own
// object where nothing's wrong, so nothing drawn from it is drawn again.
const ID = new RegExp(
  `^(${Object.keys(colorMap).join("|")})([1-9]|1\\d|👌)-\\d$`,
);
export function tile(t) {
  const [, color, n] = (typeof t?.id === "string" && t.id.match(ID)) || [];
  if (!color) return null;
  const rank = n === "👌" ? n : +n;
  const name = color + n;
  return t.rank === rank && t.color === colorMap[color] && t.name === name
    ? t
    : { ...t, rank, color: colorMap[color], name };
}
// tiles in a row; a rack's keep their slots, an empty one where one's refused
function tilesOf(list, slots) {
  if (!Array.isArray(list)) return [];
  const read = list.map((t) => (t == null && slots ? null : tile(t)));
  const kept = slots ? read : read.filter(Boolean);
  return kept.length === list.length && kept.every((t, i) => t === list[i])
    ? list
    : kept;
}
// the turn's own: the indicator, the tile thrown to finish, the melds laid
function turnOf(turn) {
  if (!turn) return turn;
  const read = {
    okeyTile: turn.okeyTile && tile(turn.okeyTile),
    finishTile: turn.finishTile && tile(turn.finishTile),
    melds: turn.melds?.map((m) => {
      const tiles = tilesOf(m?.tiles);
      return tiles === m?.tiles ? m : { ...m, tiles };
    }),
  };
  if (read.melds?.every((m, i) => m === turn.melds[i])) read.melds = turn.melds;
  return Object.keys(read).every((k) => read[k] === turn[k])
    ? turn
    : { ...turn, ...read };
}

// what every page reads of a deal
const whole = (map, deal) =>
  typeof map.get(`${deal}/turn`)?.gameState === "string" &&
  Array.isArray(map.get(`${deal}/drawPile`)) &&
  Array.isArray(map.get(`${deal}/seats`));

export function readState(map) {
  const at = map.get("deal") ?? "lobby";
  // at a public table another page can point it at anything: at what's no
  // deal, it's the lobby, where a game can be started, or none, as if empty
  const deal = !inPublic() || whole(map, at) ? at : "lobby";
  if (inPublic() && !whole(map, deal)) return null;
  const get = (key) => map.get(`${deal}/${key}`);
  const kept = get("seats");
  // (a seat's number is shown: at a public table, one of the game's)
  const seats = inPublic()
    ? kept?.filter((s) => Number.isInteger(s?.id) && s.id in seatColors)
    : kept;
  return (
    seats && {
      ...turnOf(get("turn")),
      rules: unnamed(get("rules") ?? null),
      setup: unnamed(get("setup") ?? null),
      deal,
      message: said(get("message")),
      drawPile: get("drawPile") && tilesOf(get("drawPile")),
      players: seats.map((seat) => ({
        ...seated(seat),
        hand: tilesOf(get(`hand-${seat.id}`), true),
        discardPile: tilesOf(get(`discard-${seat.id}`)),
        inbox: tilesOf(get(`inbox-${seat.id}`)),
        claim: get(`claim-${seat.id}`) ?? null,
        caught: get(`caught-${seat.id}`) ?? [],
        ...(get(`calls-${seat.id}`) && { calls: get(`calls-${seat.id}`) }),
      })),
    }
  );
}

const KEPT = /^(spun|check|back-.*|life-.*)$/;

export function replaceState(map, next) {
  const deal = Math.random().toString(36).slice(2);
  map.doc.transact(() => {
    // the fake okeys' spin (OkeyContext) stays through every game, and a
    // ready check through a seat freed mid-round, not back to the lobby
    const kept = next.gameState === "start" ? /^spun$/ : KEPT;
    for (const key of [...map.keys()]) {
      if (!kept.test(key)) map.delete(key);
    }
    for (const [key, value] of Object.entries(parts(next))) {
      map.set(`${deal}/${key}`, value);
    }
    map.set("deal", deal);
  });
}

// Mid-round, a seat `next` has played from another page than in `prev`, by
// someone else than its own player back in it: a bot in place of whoever
// went silent, their bots taken on, a seat taken over. The page that had it
// may only be cut off and playing on, two pages writing one hand, so the
// table goes under a fresh deal (replaceState), where what the other still
// writes can't mix in. A player back in their own seat (a reload) is the
// same hand's one writer: the deal stays, their turn's time with it.
export const handed = (prev, next) =>
  next.gameState === "play" &&
  next.players.some((p) => {
    const was = prev.players.find((q) => q.id === p.id);
    const back = !p.user?.bot && p.user?.id === (was?.away ?? was?.user?.id);
    return was && p.userKey && was.userKey !== p.userKey && !back;
  });

// Writes only the keys `next` changed relative to `prev`, the state it was
// computed from, into prev's deal, so a stale `prev` can't revert someone
// else's move or leak into a newer deal.
export function writeState(map, prev, next) {
  const before = prev ? parts(prev) : {};
  const deal = prev?.deal ?? "lobby";
  map.doc.transact(() => {
    for (const [key, value] of Object.entries(parts(next))) {
      if (!isEqual(before[key], value)) map.set(`${deal}/${key}`, value);
    }
  });
}
