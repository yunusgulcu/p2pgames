import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { customNanoid } from "../utils/customNanoid";
import { speak } from "../i18n";
import { nameFor, randomName } from "../Components/botName";
import { inPublic } from "../publicRooms";

// No player till one's made (below); `named`: the name's the player's own,
// not one picked for them; `own`: that name, in a public room
const initialState = {
  currentUser: null,
  named: true,
  own: null,
};

// In a public room (publicRooms.js) the player goes by the name picked for
// their id, a typed one being words to strangers. Their own is kept beside
// it, for this device and the site (`self`), never for the room.
const abroad = (s) =>
  inPublic() && s.currentUser
    ? {
        ...s,
        own: s.currentUser.name,
        currentUser: { ...s.currentUser, name: nameFor(s.currentUser.id) },
      }
    : s;
const selfOf = ({ currentUser, own }) =>
  currentUser && own != null ? { ...currentUser, name: own } : currentUser;

const colors = ["red", "green", "blue", "orange", "yellow"];

// a name's letters at most: the site takes no longer one
// (functions/api/games.js)
export const NAME = 64;
const short = (user) => user && { ...user, name: user.name?.slice(0, NAME) };

// a new player, this browser's from now on
export const newUser = (name) => ({
  id: customNanoid(),
  name,
  color: colors[Math.floor(Math.random() * colors.length)],
});

// A secret this browser keeps beside its player, never on the player the
// room sees: what makes a post this player's (Stats/store.js's report)
export function deviceSecret() {
  let secret = localStorage.getItem("secret");
  if (!secret) {
    secret = crypto.randomUUID();
    localStorage.setItem("secret", secret);
  }
  return secret;
}

// Kept on this browser for good (localStorage): every tab and every visit
// is the same player. A new one in a private window that won't keep it.
export const useAuthStore = create(
  persist(
    (set) => ({
      ...initialState,
      login: (currentUser) => set(() => abroad({ currentUser })),
      // a new name (the sidebar): the same player
      rename: (name) =>
        set(({ currentUser }) =>
          abroad({ currentUser: { ...currentUser, name }, named: true }),
        ),
      logout: () => set(initialState),
    }),
    {
      name: "user",
      storage: createJSONStorage(() => localStorage),
      // what's kept is the player under their own name, wherever it's read
      partialize: ({ own, ...s }) => ({
        ...s,
        currentUser: selfOf({ ...s, own }),
      }),
      merge: (kept, now) =>
        abroad({
          ...now,
          ...kept,
          currentUser: short(kept?.currentUser ?? now.currentUser),
        }),
    },
  ),
);
// the player under their own name, a public room's page too
export const self = () => selfOf(useAuthStore.getState());

// this device's sound level, 0 to 1, for every game (each table's ⋯ menu)
export const useVolume = create(
  persist((set) => ({ volume: 1, setVolume: (volume) => set({ volume }) }), {
    name: "volume",
    storage: createJSONStorage(() => localStorage),
  }),
);

// the players this device hears nothing from, neither what they say nor
// their knocks, by id (Components/Talk.jsx); they aren't told
export const useMuted = create(
  persist(
    (set) => ({
      ids: [],
      toggle: (id) =>
        set(({ ids }) => ({
          ids: ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id],
        })),
    }),
    { name: "muted", storage: createJSONStorage(() => localStorage) },
  ),
);
export const muted = (id) => useMuted.getState().ids.includes(id);

// the keys' keycaps on the tables' buttons (their ⋯ menus): on at first on
// a computer, off on a touch screen, which can still turn them on
export const computer = globalThis.matchMedia?.(
  "(hover: hover) and (pointer: fine)",
).matches;
export const useKeyHints = create(
  persist(
    (set) => ({ hints: !!computer, setHints: (hints) => set({ hints }) }),
    {
      name: "key-hints",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

// hints on this device (Components/Hint.jsx): `done`, the moves made here, or
// whose hint was closed; `played` and `rest`, when one's due (hintTime.js)
export const useHints = create(
  persist(
    (set) => ({
      on: true,
      done: [],
      played: {},
      rest: 0,
      set: (on) => set({ on }),
    }),
    { name: "hints", storage: createJSONStorage(() => localStorage) },
  ),
);
export const made = (id) => {
  const { done } = useHints.getState();
  if (!done.includes(id)) useHints.setState({ done: [...done, id] });
};

// your turn, or a ready check someone else starts, while you're away from the
// page, notified by the browser (useNotice.js; ⋯ → Settings, a computer's):
// off till it's asked for, as the browser asks then whether it may
export const useNotify = create(
  persist(
    (set) => ({ notify: false, setNotify: (notify) => set({ notify }) }),
    {
      name: "notify",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

// this device's language, "en" or "tr" (⋯ → Settings); null till one's
// picked: the device's own. t() reads it (i18n.js), root.jsx redraws.
export const useLanguage = create(
  persist((set) => ({ lang: null, setLang: (lang) => set({ lang }) }), {
    name: "language",
    storage: createJSONStorage(() => localStorage),
  }),
);
speak(useLanguage.getState().lang);
useLanguage.subscribe(({ lang }) => speak(lang));

// backgammon's home on the left on this device, as some play it (its ⋯ menu)
export const useLeftHome = create(
  persist((set) => ({ left: false, setLeft: (left) => set({ left }) }), {
    name: "left-home",
    storage: createJSONStorage(() => localStorage),
  }),
);

// two playing on this device sit face to face, the screen between them:
// what's one's to read is turned to them (each table's ⋯ menu)
export const useFacing = create(
  persist(
    (set) => ({ facing: false, setFacing: (facing) => set({ facing }) }),
    {
      name: "facing",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

// your hand of cards in two rows on this device, at every card table (⋯ →
// Settings); a phone held upright has them anyway, one row's cards too
// narrow there to tap
export const useHandRows = create(
  persist((set) => ({ rows: false, setRows: (rows) => set({ rows }) }), {
    name: "hand-rows",
    storage: createJSONStorage(() => localStorage),
  }),
);

// Tombala's numbers read out as they're drawn, on this device (⋯ →
// Settings): for the screen everyone watches, a TV, not every phone at once
export const useReadAloud = create(
  persist((set) => ({ aloud: false, setAloud: (aloud) => set({ aloud }) }), {
    name: "read-aloud",
    storage: createJSONStorage(() => localStorage),
  }),
);

// the room's "next round waits for" as this device last saw it:
// { wait, at, by }, `at` when someone last switched it (0: never), carried
// to every room this device joins, where the newest switch wins
// (hooks/useRoom.js)
export const useWaitAllSeen = create(
  persist(() => ({ wait: "all", at: 0, by: null }), {
    name: "wait-all",
    storage: createJSONStorage(() => localStorage),
  }),
);

// the site's buttons (SiteButtons.jsx), for this page only: the menu open
// or not (root.jsx draws it)
export const useSiteButtons = create(() => ({ menu: false }));

// the level the Okey table kept for itself before, moved here once: set,
// so it's saved (loading alone saves nothing)
try {
  const old = localStorage.getItem("okey-volume");
  if (old !== null) {
    const v = Number(old);
    if (localStorage.getItem("volume") === null && Number.isFinite(v)) {
      useVolume.getState().setVolume(v);
    }
    localStorage.removeItem("okey-volume");
  }
} catch {
  // storage blocked: full volume
}

// another tab's login or new name, here too: one player, one name; and a
// switch another tab saw, so this one never saves an older one over it
globalThis.addEventListener?.("storage", (e) => {
  if (e.key === "user") useAuthStore.persist.rehydrate();
  if (e.key === "wait-all") useWaitAllSeen.persist.rehydrate();
});

// the name an older build remembered, for a player kept for each tab: in
// as that, once
try {
  const name = localStorage.getItem("name");
  if (name && !useAuthStore.getState().currentUser) {
    useAuthStore.getState().login(newUser(name));
  }
  localStorage.removeItem("name");
} catch {
  // blocked storage: a name picked for them (below)
}

// a browser with no player yet plays at once, under a name picked for it,
// changed where it likes (☰ → ✎), the menu dotted till it is (SiteButtons)
if (!useAuthStore.getState().currentUser) {
  useAuthStore.setState(
    abroad({ currentUser: newUser(randomName()), named: false }),
  );
}
