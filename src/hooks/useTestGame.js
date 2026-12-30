import { useEffect, useRef } from "react";

// For the tests, in development and in builds in e2e mode, never the site's:
// a table's game as window[name], `get` and `set`, its `map` as another page
// could write it (and what `more` adds). A
// change, a test's or another page's, is in the game at once and drawn
// later; window.drawn() waits till every table here shows its game as it
// is, its keys and drops acting on it (e2e/test.js awaits it).
const tables = new Set();
if (import.meta.env.DEV) {
  const frame = () => new Promise(requestAnimationFrame);
  window.drawn = async () => {
    while ([...tables].some((t) => t.drawn < t.changes)) await frame();
    // the table sizes itself the frame after it renders (useTileSize)
    await frame();
    await frame();
  };
}

export function useTestGame(name, map, get, set, more) {
  const table = useRef({ changes: 0, drawn: 0 }).current;
  const shown = table.changes;
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const change = () => table.changes++;
    map.observe(change);
    tables.add(table);
    return () => {
      map.unobserve(change);
      tables.delete(table);
    };
  }, [map, table]);
  // after this render's children have taken theirs in (effects run from the
  // inside out)
  useEffect(() => {
    table.drawn = shown;
  });
  if (import.meta.env.DEV || import.meta.env.MODE === "e2e") {
    window[name] = { ...window[name], map, get, set, ...more };
  }
}
