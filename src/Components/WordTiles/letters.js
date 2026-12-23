// The letter tiles, by the language played (the table's mode). How many of
// each, and what each is worth, are this game's own, worked out from how
// often a letter comes up in its word list (words.js), in words up to
// eight letters: about one tile in eighty for each 1.25%, never fewer than
// one, the rarer the more it's worth; mixed, from the two lists' average.
// Letters are kept in lower case, where Turkish i and ı differ; JOKER
// stands for any.
export const JOKER = "?";
const JOKERS = 2;
// four players or more have more to draw from
const MORE = 1.3;

// each letter, how many tiles, and what it's worth
const parse = (text) =>
  Object.fromEntries(
    text.split(" ").map((s) => {
      const [n, worth] = s.slice(1).split("/").map(Number);
      return [s[0], { n, worth }];
    }),
  );
const LETTERS = {
  tr: parse(
    "a10/1 e7/2 i6/2 k5/2 l5/2 m4/3 r4/3 t4/3 n4/3 ı3/3 s3/3 u2/4 o2/4 d2/4 y2/4 ü2/5 z2/5 b2/5 ş1/5 c1/5 p1/5 ç1/5 h1/5 g1/5 v1/6 f1/6 ö1/6 ğ1/7 j1/9",
  ),
  en: parse(
    "e9/1 s7/1 a6/2 i6/2 r6/2 o5/2 n5/2 t4/2 l4/2 d3/3 u3/3 c3/3 g2/4 p2/4 m2/4 h2/4 b2/4 y1/5 f1/5 k1/5 w1/6 v1/6 z1/8 x1/8 j1/9 q1/9",
  ),
  mixed: parse(
    "a9/1 e9/1 i6/2 s6/2 r5/2 l5/2 t5/2 n4/2 o4/3 m4/3 k4/3 u3/3 d3/3 c2/4 p2/4 b2/4 g2/4 y2/4 ı2/4 h2/4 f1/5 z1/5 ü1/6 v1/6 ş1/6 ç1/6 w1/7 ö1/7 ğ1/8 j1/9 x1/9 q1/10",
  ),
};

export const lettersOf = (mode) => LETTERS[mode] ?? LETTERS.tr;

export const alphabet = (mode) =>
  Object.keys(lettersOf(mode)).sort((a, b) => a.localeCompare(b, "tr"));

// every tile of the language's, in order, `big` for the bigger board's
export const allTiles = (mode, big) => {
  const times = (n) => Math.round(n * (big ? MORE : 1));
  return [
    ...Object.entries(lettersOf(mode)).flatMap(([l, { n }]) =>
      Array(times(n)).fill(l),
    ),
    ...Array(times(JOKERS)).fill(JOKER),
  ];
};

// as it's written on a tile: English's i has no dot, Turkish's has
export const shown = (text, mode) =>
  text.toLocaleUpperCase(mode === "en" ? "en" : "tr");

// The letter a key types, the likeliest first: as typed, then the one a
// keyboard without Turkish letters (or with them, playing in English) has
// in its place
const TWIN = { c: "ç", g: "ğ", i: "ı", ı: "i", o: "ö", s: "ş", u: "ü" };
export function typed(key, mode) {
  if ([...key].length !== 1) return [];
  const own = lettersOf(mode);
  const l = key.toLocaleLowerCase(mode === "en" ? "en" : "tr");
  return [l, TWIN[l]].filter((x) => own[x]);
}
