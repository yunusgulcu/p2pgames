import { create } from "zustand";

// The emotes 💬 knows, their names → their pictures (functions/api/emotes.js).
// One's said as its name, a word like any other, and each page draws those it
// knows: a page without them reads the word.
export const useEmotes = create(() => new Map());

let asked = false;
// once a page; none on the dev server, which has no /api
export function loadEmotes() {
  if (asked) return;
  asked = true;
  fetch("/api/emotes")
    .then((r) => r.json())
    .then((all) =>
      useEmotes.setState(new Map(all.map((e) => [e.name, e.src])), true),
    )
    .catch(() => (asked = false));
}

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

// the names to pick from while `text` is written: those its last word is in,
// else all
export function offered(text, emotes) {
  const word = lastWord(text).toLowerCase();
  const all = [...emotes.keys()];
  const some =
    word.length > 1 ? all.filter((n) => n.toLowerCase().includes(word)) : [];
  return some.length ? some : all;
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
