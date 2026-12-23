// Cocked dice: once in a long while a die comes to rest leaning on the
// frame, and both are thrown again. Only for show: the roll that counts is
// the game's own from the start, and which throws are cocked is worked out
// from the game, the same on every page.

// one throw in this many
const ODDS = 250;
// how long they lie there before the throw that counts
export const COCKED_MS = 2600;
// off in the e2e's, but for the test of it (sessionStorage `cocked`)
const COCKS = import.meta.env.MODE !== "e2e";

// the dice of a cocked throw, seen before the ones that count, or null
export function cocked({ id, rolled, opening }) {
  if (!id || opening) return null;
  let h = 7;
  for (const c of `${id}/${rolled}`)
    h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = (h ^ (h >>> 15)) >>> 0;
  const falls = COCKS ? h % ODDS === 0 : !!globalThis.sessionStorage?.cocked;
  return falls ? [1 + ((h >>> 8) % 6), 1 + ((h >>> 16) % 6)] : null;
}
