import { addressOf } from "./emote/[[path]].js";

const BTTV = "https://api.betterttv.net/3/cached/emotes/global";
const SEVEN = "https://7tv.io/v3/emote-sets/global";
const DAY = 86400;

const read = async (url, take) => {
  try {
    const res = await fetch(url, {
      cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": DAY } },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? take(await res.json()) : [];
  } catch {
    return []; // one of them down: the other's alone
  }
};

// The emotes 💬 knows (src/Components/emotes.js): BTTV's and 7TV's global
// sets, each { name, src }, `src` on this site (emote/[[path]].js), so
// neither service learns a player's address. Without those laid over the
// emote before them (BTTV's `modifier`, 7TV's flag 1), nothing by themselves.
export async function onRequestGet() {
  const sets = await Promise.all([
    read(BTTV, (all) =>
      all
        .filter((e) => !e.modifier)
        .map((e) => ({ name: e.code, path: ["bttv", e.id] })),
    ),
    read(SEVEN, ({ emotes }) =>
      emotes
        .filter((e) => !(e.flags & 1))
        .map((e) => ({ name: e.name, path: ["7tv", e.id] })),
    ),
  ]);
  const emotes = sets
    .flat()
    .filter((e) => typeof e.name === "string" && addressOf(e.path))
    .map(({ name, path }) => ({ name, src: `/api/emote/${path.join("/")}` }));
  // with one set missing, asked again soon
  const age = sets.every((s) => s.length) ? DAY : 60;
  return Response.json(emotes, {
    headers: { "Cache-Control": `public, max-age=${age}` },
  });
}
