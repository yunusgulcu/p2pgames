import { useEffect, useState } from "react";
import { inPublic } from "./publicRooms";

// The build this page runs (its time, vite.config.js); in development a
// test can play a newer one (sessionStorage "build")
export const BUILD =
  (import.meta.env.DEV &&
    Number(globalThis.sessionStorage?.getItem("build"))) ||
  __BUILD__;

// The newest build the site serves, asked on load, whenever you come back
// to the tab and every 10 minutes (a table left open all evening)
function useSiteBuild() {
  const [build, setBuild] = useState(0);
  useEffect(() => {
    const check = () =>
      document.visibilityState === "visible" &&
      fetch("/version.json", { cache: "no-store" })
        .then((r) => r.json())
        .then((v) => setBuild(Number(v.build) || 0))
        .catch(() => {}); // offline, or the dev server (no version.json)
    check();
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 10 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, []);
  return build;
}

// For a file of the site's that didn't load: a deploy since this page opened
// gives its files new names, the old ones gone. Reloads into the newer build,
// once each; false when that's not it (no network, no newer build).
export async function reloadedForNewer() {
  try {
    const r = await fetch("/version.json", { cache: "no-store" });
    const build = Number((await r.json()).build) || 0;
    if (build <= BUILD) return false;
    if (sessionStorage.getItem("reloadedFor") === String(build)) return false;
    sessionStorage.setItem("reloadedFor", build);
    location.reload();
    return true;
  } catch {
    return false;
  }
}

// the newest build a table's pages (`states`) say they run, and whether one of
// a newer has our `deal`. In a public room (publicRooms.js) a stranger's page
// can say any, one newer each time: there it's only ever the `site`'s own
export function newerAt(states, deal, site) {
  const newer = [...states.values()].filter((s) => s?.build > BUILD);
  const newest = inPublic()
    ? newer.length && site
    : Math.max(0, ...newer.map((s) => s.build));
  return { newest, kept: newest > BUILD && newer.some((s) => s.deal === deal) };
}

// the table's first page, which does what one page does for all: none where the
// game hasn't loaded, or broke off
export const atTable = (state) => typeof state?.deal === "string";
export const firstAt = (states) =>
  Math.min(...[...states].flatMap(([id, s]) => (atTable(s) ? [id] : [])));

// Everyone at a table says which build they run, and which `deal` of the
// game they have (awareness): a newer build there, or on the site, is
// offered in ⋯, a dot on it (DotsMenu.jsx). While no hand is on (`free`)
// the table's is picked up by itself, once one of its pages has our deal
// (not just come in, the game still on its way): it keeps the game while
// this page reloads, once a build, so a page the site still serves old
// can't loop. Never on the site's build alone: the whole table would reload
// at once, and the game with it. Returns whether there is one.
export function useNewVersion({ states, setLocalState, deal = "", free }) {
  useEffect(() => {
    setLocalState((s) =>
      s?.build === BUILD && s?.deal === deal ? s : { ...s, build: BUILD, deal },
    );
  }, [setLocalState, deal]);
  // no longer at the table: another game, or this one broke off
  useEffect(
    () => () => setLocalState((s) => s && { ...s, deal: undefined }),
    [setLocalState],
  );
  const site = useSiteBuild();
  const { newest, kept } = newerAt(states, deal, site);
  useEffect(() => {
    if (!kept || !free) return;
    try {
      if (sessionStorage.getItem("reloadedFor") === String(newest)) return;
      sessionStorage.setItem("reloadedFor", newest);
      location.reload();
    } catch {
      // blocked: nothing to stop a loop, so it's left to ⋯
    }
  }, [kept, free, newest]);
  return Math.max(newest, site) > BUILD;
}
