import { IDS } from "./emoteList";

// The emotes 💬 knows, their names → their pictures, which come through the
// site (functions/api/emote), so neither 7TV nor BTTV learns a player's address; the dev
// server has none, and shows their names. One's said as its name, a word like
// any other, and each page draws those it knows.
export const EMOTES = new Map(
  Object.entries(IDS).map(([name, id]) => [
    name,
    `/api/emote/${id.length === 24 ? "bttv" : "7tv"}/${id}`,
  ]),
);

// `text` in pieces, each { word } or { word, src }: an emote is a whole word,
// its letters' case its own
export const wordsOf = (text, emotes) =>
  text
    .split(/(\s+)/)
    .filter(Boolean)
    .map((word) =>
      emotes.has(word) ? { word, src: emotes.get(word) } : { word },
    );

// the word being written at the end of `text`
export const lastWord = (text) => text.match(/\S*$/)[0];

// the names the last word of `text` is in, from two letters on: the word
// itself first, then those starting with it
export function found(text, emotes) {
  const word = lastWord(text).toLowerCase();
  if (word.length < 2) return [];
  const far = (n) =>
    n === lastWord(text)
      ? 0
      : n.toLowerCase() === word
        ? 1
        : n.toLowerCase().startsWith(word)
          ? 2
          : 3;
  return [...emotes.keys()]
    .filter((n) => n.toLowerCase().includes(word))
    .sort((a, b) => far(a) - far(b));
}

// the names to pick from while `text` is written: those found, else all
export function offered(text, emotes) {
  const some = found(text, emotes);
  return some.length ? some : [...emotes.keys()];
}

// `text` with `name` picked: in place of the last word where it was being
// looked for by it, else after it
export function withEmote(text, name) {
  const word = lastWord(text);
  const found =
    word.length > 1 && name.toLowerCase().includes(word.toLowerCase());
  const before = found ? text.slice(0, -word.length) : text;
  return `${before}${/\S$/.test(before) ? " " : ""}${name} `;
}
