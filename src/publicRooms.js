import { toast } from "react-hot-toast";
import { BOT_NAMES, nameFor } from "./Components/botName";
import { t } from "./i18n";

// The rooms anyone can walk into: a game's name is the code of one, always
// at that game (/yacht, or /yat, which goes there), where words are played in
// a language too (/hangman in English, /adamasmaca in Turkish), its next tables
// /yacht-2, /yacht-3…; every other code is a private room's. Strangers meet
// there, so in one:
// - pages reach each other only through the TURN relay (main.jsx), so no one
//   learns another's address;
// - nothing of one's own is said: a reaction or an emote (Talk.jsx), no
//   words, voice message or voice call (call.js), and each goes by a name
//   picked for them (`shown`), not the one they typed; nothing's drawn
//   (Drawing.jsx), and no page keeps the room (lastRoom.js);
// - a turn has its time, whoever's gone is played by a bot (hooks/useGone.js),
//   a player whose turns run out in a row too (hooks/useTurnTimer.js),
//   and nothing that ends or replaces a game, or frees another's seat, is in ⋯.
// Every page keeps to it by itself, and to what it takes from the others:
// there's no server to hold one to it.
// Every game (Menu.jsx's PLAYS) has one, by its code: the room's `game`, the
// `mode` it's played in where a game has more than one, and its other names.
const at = (game, mode, ...also) => ({ game, mode, also });
export const PUBLIC = {
  okey: at("okey"),
  backgammon: at("backgammon", "tavla", "tavla"),
  batak: at("batak"),
  chess: at("chess", undefined, "satranc"),
  pisyedili: at("pisyedili"),
  pisti: at("pisti"),
  king: at("king", undefined, "rifki"),
  yacht: at("yacht", undefined, "yat"),
  wordtiles: at("wordtiles", "en"),
  kelime: at("wordtiles", "tr"),
  poker: at("poker", undefined, "holdem"),
  21: at("twentyone", undefined, "blackjack"),
  dominoes: at("dominoes", undefined, "domino"),
  fourinarow: at("fourinarow"),
  seabattle: at("seabattle", undefined, "amiralbatti"),
  tombala: at("tombala"),
  dama: at("backgammon", "dama"),
  ludo: at("ludo", undefined, "kizmabirader"),
  tictactoe: at("tictactoe", "classic", "xox"),
  hangman: at("hangman", "en"),
  adamasmaca: at("hangman", "tr"),
  morris: at("morris", undefined, "dokuztas"),
  wallrace: at("wallrace", undefined, "duvaryarisi"),
  oldmaid: at("oldmaid", undefined, "papazkacti"),
  mahjong: at("mahjong", undefined, "macong"),
  pool: at("pool", undefined, "bilardo"),
  threecushion: at("threecushion", undefined, "3cushion", "ucbant", "3bant"),
  carrom: at("carrom", undefined, "karom"),
  sudoku: at("sudoku"),
  minesweeper: at("minesweeper", undefined, "mayintarlasi"),
  wordsearch: at("wordsearch", "en"),
  kelimeavi: at("wordsearch", "tr"),
  jigsaw: at("jigsaw", undefined, "yapboz"),
  mangala: at("mangala"),
  snakes: at("snakes", undefined, "snakesandladders", "yilanmerdiven"),
  memory: at("memory", undefined, "hafiza"),
  sos: at("sos"),
  dots: at("dots", undefined, "dotsandboxes"),
  checkers: at("backgammon", "checkers"),
  gomoku: at("gomoku"),
  go: at("go"),
  supertictactoe: at("tictactoe", "super", "superxox"),
};

// The games played in their players' own words or lines have none: what's
// written or drawn there is all the game, and strangers say nothing of their
// own. Their names are no room's, a table's number after one neither: each
// who opens one has a new private room at that game (main.jsx).
export const CLOSED = {
  namecity: at("namecity", "en"),
  isimsehir: at("namecity", "tr"),
  drawandguess: at("drawguess", "en"),
  cizbil: at("drawguess", "tr"),
};

// what a code names among `rooms`: { name, n: which table } and its game
function roomIn(rooms, code) {
  const [, by, n = "1"] =
    code.toLowerCase().match(/^([a-z0-9]+)(?:-([1-9]\d?))?$/) ?? [];
  const name = Object.keys(rooms).find(
    (c) => c === by || rooms[c].also.includes(by),
  );
  return name ? { ...rooms[name], name, n: Number(n) } : null;
}
// the public room a code is, { game, mode, name: its game's code, n: which
// table, id: its one code }, or null
export function publicRoom(code) {
  const room = roomIn(PUBLIC, code);
  if (!room) return null;
  const { game, mode, name, n } = room;
  return { game, mode, name, n, id: tableCode(name, n) };
}
// the game a code would be the public room of, had it one: { game, mode }
export const closedRoom = (code) => roomIn(CLOSED, code);
export const tableCode = (name, n) => (n > 1 ? `${name}-${n}` : name);
// the code of a way to play a game (one of PLAYS), in this page's language:
// its public room's, or none
const codeIn =
  (rooms) =>
  ({ game, mode, first }) =>
    Object.keys(rooms).find(
      (c) => rooms[c].game === game && rooms[c].mode === (mode ?? first?.()),
    );
export const codeOf = codeIn(PUBLIC);
// where a public room's page goes for it: there, or to a room of its own
export const addressOf = (play) => codeOf(play) ?? codeIn(CLOSED)(play);

// the one this page is in, or null; a page never changes rooms
export const inPublic = () =>
  publicRoom(globalThis.location?.pathname.split("/")[1] ?? "");

// a player's colour there: one by its name, as useStore.js picks them, never
// a picture
export const colour = (c) =>
  typeof c === "string" && /^[a-z]{1,20}$/.test(c) ? c : "gray";

// A player as a public room's pages name them, whatever their page sent: by
// the name picked for their id, a bot by one of the bots' own, and so whose
// seat they play meanwhile (`away`). The same one for the same player sent,
// so nothing drawn from it is drawn again.
const BOTS = new Set(BOT_NAMES.map((n) => `🤖 ${n}`));
const named = new WeakMap();
export function shown(user) {
  if (!user || typeof user !== "object" || !inPublic()) return user;
  // no player's: nobody
  if (typeof user.id !== "string") return null;
  if (!named.has(user)) {
    const bot = BOTS.has(user.name) ? user.name : `🤖 ${BOT_NAMES[0]}`;
    named.set(user, {
      ...user,
      name: user.bot ? bot : nameFor(user.id),
      ...(user.color != null && { color: colour(user.color) }),
      ...(user.awayName != null && { awayName: nameFor(user.away) }),
    });
  }
  return named.get(user);
}

// a turn's seconds there, where no more or less was picked
export const PUBLIC_SECONDS = 60;

// a seat given up there by whoever isn't playing it (`leave()`), and why
export const giveUp = (leave) => {
  leave();
  toast(t("Your time ran out twice: a bot plays for you till you sit down"), {
    id: "idle",
    duration: Infinity,
  });
};
