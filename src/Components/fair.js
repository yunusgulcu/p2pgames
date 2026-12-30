import { inPublic, shown } from "../publicRooms";

// A table's shared map as a page at a public one reads it (publicRooms.js):
// anyone's page can write anything there, and what it writes is shown, so a
// string is one its game writes where it writes it, or none, and a number
// one a game comes to. In a private room, as it is.

const words = (s) => s.split(" ");
const one = (list) => (s) => list.includes(s);
const match = (re) => (s) => re.test(s);
const any = () => true;

// what a string under each key can be, at every game; under any other, none
const SAYS = {
  // never shown: whose something is, which game, a position's hash, the
  // round a player's ready for
  ...Object.fromEntries(
    words(
      "id ids user players who away userKey runner color source deal seen game tile gameId ready back",
    ).map((k) => [k, any]),
  ),
  // shown as `shown` (publicRooms.js) and Okey's readState have them
  ...Object.fromEntries(
    words("name awayName message rules setup rank").map((k) => [k, any]),
  ),
  // checked by the word list, or against it: Hangman's isWord, Word tiles'
  // checked, Word search's hidden
  word: match(/^\p{L}{1,20}$/u),
  words: match(/^\p{L}{1,20}$/u),
  // one letter each
  ...Object.fromEntries(
    words("bag board hands tried cells grid tiles on").map((k) => [
      k,
      match(/^(\p{L}\p{M}?\??|[★?]|)$/u),
    ]),
  ),
  // a picture
  cards: match(/^\p{Extended_Pictographic}\uFE0F?$/u),
  kind: one(
    words(
      "new undo move roll game bid bury end play trick trump place shot hop resign draw line concede disc pass stone letter word call card throw chow kong pung win sow miss pair turn put take fold raise check mark bet deal split double hit stand step wall swap write keep close join solved lost over b k n p q r",
    ),
  ),
  phase: one(words("play over ask bet bid bury trump call place")),
  taken: one(words("p n b r q k")),
  gameState: one(words("start play roundEnd finish")),
  type: one(words("kut seri pair")),
  // what a round of Okey opens with
  melds: one(words("kut seri pair")),
  move: one(words("drew took opened laid added swapped finished")),
  call: one(words("rifki tricks hearts last men queens number trumps")),
  kinds: one(words("solid stripe")),
  shots: one(words("hit miss")),
  // a word or two of these and how many: "8", "151p", "0.1", "super"
  mode: match(
    /^(\d{1,4}p?(\.(\d{1,3}|pairs|x10)){0,3}|tavla|dama|checkers|classic|super|easy|medium|hard|small|big|fly|walk|any|across|en|tr|mixed)$/,
  ),
  result: one(words("won lost drawn")),
  // why a game of Chess was drawn, what a hand of Mahjong was worth
  draw: one([
    "50 moves with nothing taken: a draw",
    "Stalemate: a draw",
    "The same position three times: a draw",
    "Too few pieces left to win: a draw",
  ]),
  what: one([
    "All chows",
    "All honours",
    "All kongs",
    "All one suit",
    "All ones and nines",
    "All pungs",
    "Dragons",
    "Four hidden pungs",
    "Great dragons",
    "Great winds",
    "Mixed one suit",
    "Nine gates",
    "Nothing laid down",
    "On a kong's extra tile",
    "Ones, nines and honours",
    "Robbing a kong",
    "Self-drawn",
    "Small dragons",
    "Small winds",
    "The last tile",
    "The round's wind",
    "Thirteen orphans",
    "Won at once",
    "Your own wind",
  ]),
};
// one of Okey's tiles by its id, wherever it's told of
const TILE = /^(red|black|blue|yellow|green|purple)(\d{1,2}|👌)-\d$/;

// numbers no one's shown, as big as they come (a page's own in the room,
// `userKey` and `runner`)
const LONG = words("id seed since userKey runner");
// a player's time, in ms, for a title (Stats/history.js)
const TIMES = words("turnMs longest");
// where things lie anywhere on the table, not in whole squares
const BALLS = words("pool threecushion carrom jigsaw");
const MOST = 1e5;
// how many there are to draw, one by one: a point's checkers, pieces still in
// hand (cards elsewhere), a match's deals on its sheet, a card's place in
// Tombala's box, as big as the furthest one picked; never fewer than none
const COUNTS = { checkers: 30, hand: 500, deals: 100 };
const mostOf = (key, game) =>
  (TIMES.includes(key) && 1e8) ||
  (game === "tombala" && key === "k" && 100) ||
  COUNTS[key] ||
  MOST;
function number(n, key, game) {
  if (!Number.isFinite(n)) return 0;
  if (LONG.includes(key)) return n;
  // when Okey's discard came, what's left to wait counted from it; elsewhere
  // a square
  if (key === "at" && n > MOST) return Math.min(n, Date.now() + 10_000);
  const most = mostOf(key, game);
  const near = Math.max(COUNTS[key] ? 0 : -most, Math.min(most, n));
  // half a point at the least (Go's komi)
  return BALLS.includes(game) && key !== "score"
    ? near
    : Math.round(near * 2) / 2;
}

// lists and maps inside each other, further than any game goes: one a few
// thousand deep, a few KB to send, would run a page that reads it out of
// stack, here and wherever it's drawn
const DEEP = 16;

// `value`, read under `key` in `game`'s map: the same one where nothing's
// wrong in it, so nothing drawn from it is drawn again
const read = new WeakMap();
export function checked(value, key, game, depth = 0) {
  if (typeof value === "string")
    return SAYS[key]?.(value) || (game === "okey" && TILE.test(value))
      ? value
      : null;
  if (typeof value === "number") return number(value, key, game);
  if (!value || typeof value !== "object") return value;
  if (depth > DEEP) return null;
  if (read.has(value)) return read.get(value);
  const list = Array.isArray(value);
  // a type of Yjs's own, bytes: no game writes one
  if (!list && Object.getPrototypeOf(value) !== Object.prototype) return null;
  const now = list
    ? value.map((v) => checked(v, key, game, depth + 1))
    : Object.fromEntries(
        Object.entries(value).map(([k, v]) => [
          k,
          checked(v, k, game, depth + 1),
        ]),
      );
  const same = Object.keys(value).every((k) => Object.is(now[k], value[k]));
  read.set(value, same ? value : now);
  return read.get(value);
}

// what every table reads of a game, and of what each did at a puzzle
// (Table/does.js), before its own rules: one without it is none
const isGame = (g) => Array.isArray(g.players) && Number.isFinite(g.last?.n);
const isDone = (d) =>
  Array.isArray(d.list) && d.list.every((m) => m && Number.isFinite(m.n));
const SHAPES = { game: isGame, does: isDone };
const whole = (value, key) =>
  value == null || !SHAPES[key] || SHAPES[key](value) ? value : null;

// The map itself, `get` checked: Okey's keys go by their deal first
// ("x1y2/hand-1"), a seat's by the seat last
const maps = new WeakMap();
export function fair(map, game) {
  if (!inPublic()) return map;
  if (!maps.has(map)) {
    const get = (key) => {
      const at = key.replace(/^.*\//, "").replace(/-.*$/, "");
      return whole(checked(map.get(key), at, game), at) ?? undefined;
    };
    maps.set(
      map,
      new Proxy(map, {
        get(_, k) {
          if (k === "get") return get;
          const v = map[k];
          return typeof v === "function" ? v.bind(map) : v;
        },
      }),
    );
  }
  return maps.get(map);
}

// What another page posts of a finished game's players for the titles
// (Stats/store.js), each by the name picked for them
export const told = (players) =>
  inPublic()
    ? [checked(players, "players", "stats") ?? []]
        .flat()
        .filter((p) => p?.id)
        .map(shown)
    : players;
