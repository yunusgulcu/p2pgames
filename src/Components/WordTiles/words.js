import { useEffect, useState } from "react";
import en from "./assets/en.txt?url";
import tr from "./assets/tr.txt?url";

// The words that count, by the language played, one a line, sorted, two
// letters to the board's thirteen:
// - en.txt: ENABLE (enable1.txt, public domain), every form of a word
// - tr.txt: Vikisözlük, the Turkish Wiktionary, by its writers, under CC
//   BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/), alone, so
//   what counts is what it has: every word its pages
//   (https://tr.wiktionary.org) have a Turkish entry for, not the form of
//   another (EVLER) or a spelling it calls wrong. Changed: only words of
//   small letters, â î û as a i u. Made afresh by scripts/words.mjs.
//   TDK's dictionary, what Turkish word games go by, isn't free to share.
// Neither leaves a word out for being rude, for the players or the bot.
const URLS = { en: [en], tr: [tr], mixed: [en, tr] };
const AGAIN_MS = 3000;

// tried till it comes: with no words nobody can play, a bot neither
async function read(url) {
  for (;;) {
    try {
      const res = await fetch(url);
      if (res.ok) return (await res.text()).trim().split("\n");
    } catch {
      // cut off: again
    }
    await new Promise((go) => setTimeout(go, AGAIN_MS));
  }
}

// `words` sorted, for the bot to look prefixes up in, and `has(word)`.
// Mixed, an English word's i may be the dotless tile too: WIN, as English
// writes it, beside WİN.
export function dictionary(lists) {
  const words = lists.length > 1 ? [...new Set(lists.flat())].sort() : lists[0];
  const all = new Set(words);
  const english = lists.length > 1 && new Set(lists[0]);
  return {
    words,
    has: (word) =>
      all.has(word) || (english && english.has(word.replaceAll("ı", "i"))),
  };
}

// a language's dictionary, fetched once a page
const kept = {};
export const load = (mode) =>
  (kept[mode] ??= Promise.all(URLS[mode].map(read)).then(dictionary));

// the dictionary of the language played, null till it's come, and with no
// `mode`
export function useWords(mode) {
  const [got, setGot] = useState(null);
  useEffect(() => {
    if (!mode) return;
    let on = true;
    load(mode).then((dict) => on && setGot({ mode, dict }));
    return () => {
      on = false;
    };
  }, [mode]);
  return got?.mode === mode ? got.dict : null;
}
