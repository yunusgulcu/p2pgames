import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DATA, STEPS } from "./cloudLimits";
import { withSave } from "./Components/saveCode";
import { deviceSecret, self, useAuthStore } from "./hooks/useStore";
import { customNanoid } from "./utils/customNanoid";
import { add, sent, unsent, useStatsTick } from "./Components/Stats/store";

// Cloud saves (YourGames.jsx): this player's finished games and saves put up
// on the site (functions/api/sync.js), and their other devices' brought down:
// all that's new either way as a page opens, and what's new here as a game
// ends or the page is left. Every finished game from every device is kept;
// of one saved game on two, the later. Someone is the same player on another
// device by their key, the id and the secret of this one. This device's
// settings stay its own. Off, nothing goes either way, and what's up stays
// up till it's deleted there.
export const useCloud = create(
  persist(
    () => ({
      on: true,
      // the last this device has seen of what's up, and the saves it's put
      // there, by game, as when
      since: 0,
      saves: {},
    }),
    { name: "cloud", storage: createJSONStorage(() => localStorage) },
  ),
);

// another tab's: what's switched off or deleted there is here too
globalThis.addEventListener?.("storage", (e) => {
  if (e.key === "cloud") useCloud.persist.rehydrate();
});

const LETTERS = 1024 * 1024; // a post's, about
const PUTS = 40;

const post = (body) =>
  fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

// This player's id made theirs on the site, cloud saves on or off: whoever
// posts with one first has it (functions/api/games.js), and everyone in a room
// sees it, so before any stranger does (main.jsx). Only the id and the secret
// go. One somebody else has already is given up in a public room (`anew`), for
// a new one. The site out of reach: the next time a page opens.
export async function claim(anew) {
  if (import.meta.env.DEV) return;
  try {
    const { id } = self();
    if (localStorage.getItem("claimed") === id) return;
    const { status } = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        claim: true,
        player: { id, secret: deviceSecret() },
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (status === 204) localStorage.setItem("claimed", id);
    if (status !== 403 || !anew) return;
    useAuthStore.getState().login({ ...self(), id: customNanoid() });
    useCloud.setState({ since: 0, saves: {} });
    await claim();
  } catch {
    // no site, or storage blocked
  }
}

const player = () => {
  const { id, name } = self();
  return { id, name, secret: deviceSecret() };
};

const read = (key) => {
  try {
    return [JSON.parse(localStorage.getItem(key)) ?? []].flat();
  } catch {
    return [];
  }
};
// this device's saves, each { item, at, data }
const savesHere = () =>
  Object.keys(localStorage)
    .filter((k) => /^[a-z0-9]+-save$/.test(k))
    .flatMap((k) =>
      read(k)
        .filter((s) => s?.game && s.code)
        .map((s) => ({
          item: `save:${k.slice(0, -5)}:${s.game}`,
          at: s.at,
          data: JSON.stringify(s),
        })),
    );

const parsed = (s) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

async function take(items, me) {
  const games = items.filter((i) => i.item.startsWith("game:"));
  const file = { games: [], summaries: [] };
  for (const { data, steps } of games) {
    const { game, summary } = parsed(data) ?? {};
    if (!game || !summary) continue;
    file.games.push({ ...game, ...(steps && { packed: steps }), sent: me });
    file.summaries.push(summary);
  }
  if (file.games.length) await add(file);
  for (const { item, data } of items) {
    const [, table] = /^save:([a-z0-9]+):/.exec(item) ?? [];
    const save = table && parsed(data);
    if (typeof save?.code !== "string" || typeof save.game !== "string")
      continue;
    const key = `${table}-save`;
    localStorage.setItem(key, JSON.stringify(withSave(read(key), save)));
    seen(save);
  }
}
const seen = ({ game, at }) =>
  useCloud.setState(({ saves }) => ({ saves: { ...saves, [game]: at } }));

async function sync(fetching) {
  useCloud.persist.rehydrate(); // another tab may have switched it off just now
  const { on } = useCloud.getState();
  const { currentUser } = useAuthStore.getState();
  if (!on || !currentUser) return;
  const who = player();
  const up = useCloud.getState().saves;
  const saves = savesHere().filter((s) => up[parsed(s.data).game] !== s.at);
  const games = (await unsent(who.id)).map(({ game, summary }) => {
    const { packed, sent: _, ...rest } = game; // eslint-disable-line no-unused-vars
    const steps = packed?.length <= STEPS ? packed : undefined;
    const pruned = rest.pruned || !steps;
    return {
      item: `game:${game.id}`,
      at: summary.end,
      data: JSON.stringify({ game: { ...rest, pruned }, summary }),
      steps,
    };
  });
  // (one the site has no room for would have the rest refused with it)
  const all = [...saves, ...games].filter((i) => i.data.length <= DATA);
  let more = fetching || all.length > 0;
  while (more) {
    const put = [];
    let letters = 0;
    while (all.length && put.length < PUTS) {
      letters += all[0].data.length + (all[0].steps?.length ?? 0);
      if (put.length && letters > LETTERS) break;
      put.push(all.shift());
    }
    const res = await post({
      player: who,
      since: useCloud.getState().since,
      put,
    });
    // refused, or there's none (a preview deploy): the next time
    if (!res.ok) return;
    const answer = await res.json();
    await take(answer.items, who.id);
    await sent(
      put.flatMap((i) => (i.item.startsWith("game:") ? [i.item.slice(5)] : [])),
      who.id,
    );
    for (const i of put) if (i.item.startsWith("save:")) seen(parsed(i.data));
    useCloud.setState({ since: answer.since });
    more = answer.more || all.length > 0;
  }
  // only those still here
  const here = new Set(savesHere().map((s) => parsed(s.data).game));
  useCloud.setState(({ saves }) => ({
    saves: Object.fromEntries(
      Object.entries(saves).filter(([game]) => here.has(game)),
    ),
  }));
}

// one at a time, this browser's other tabs' too
const inTurn = async (what) =>
  navigator.locks ? navigator.locks.request("cloud", what) : what();
// (the dev server has nowhere to send to)
const go = (fetching) =>
  import.meta.env.DEV ? null : inTurn(() => sync(fetching)).catch(() => {});

let soon;
export function startCloud() {
  setTimeout(() => go(true), 3000);
  // a game's end worked out: once its steps are packed
  useStatsTick.subscribe(() => {
    clearTimeout(soon);
    soon = setTimeout(() => go(false), 5000);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) go(false);
  });
}
export const turn = (on) => {
  useCloud.setState({ on });
  if (on) go(true);
};

// this player's key, to be them on another device
export const keyOf = () => {
  const { id, secret } = player();
  return `${id}.${secret}`;
};
// The key as a QR code has it: the site's address with the key after its #,
// which no request sends, so a phone's own camera opens the site with it
export const keyLink = () => `${location.origin}/#key=${keyOf()}`;
// the key in a link, or alone: { id, secret }, or undefined
export const readKey = (text) =>
  /^(?:https?:\/\/\S+\/#key=)?(?<id>[\w-]{1,64})\.(?<secret>[\w-]{16,128})$/.exec(
    text.trim(),
  )?.groups;
// the one the site was opened with, or null: out of the address and the
// history at once, before anything else reads them
export function linkedKey() {
  if (!location.hash.startsWith("#key=")) return null;
  const link = location.href;
  history.replaceState(null, "", location.pathname);
  return readKey(link) ? link : null;
}
// Another device's key taken here: this device's games are that player's
// from now on, and theirs come down. Returns why not, or nothing.
export async function takeKey(key) {
  const { id, secret } = readKey(key) ?? {};
  if (!id) return "That isn't a key";
  const res = await post({ check: true, player: { id, secret } }).catch(
    () => null,
  );
  if (res?.status === 403) return "No player has that key";
  if (!res?.ok) return "Couldn't reach the site: try again";
  const { name } = await res.json();
  const { currentUser, login } = useAuthStore.getState();
  localStorage.setItem("secret", secret);
  login({ ...currentUser, id, name });
  useAuthStore.setState({ named: true });
  useCloud.setState({ on: true, since: 0, saves: {} });
}
// everything of theirs up there gone, and nothing more put up
export const dropAll = () =>
  inTurn(async () => {
    const res = await post({ player: player(), drop: true }).catch(() => null);
    if (!res?.ok) return false;
    useCloud.setState({ on: false, since: 0, saves: {} });
    return true;
  });
