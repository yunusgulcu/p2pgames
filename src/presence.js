import { nameFor } from "./Components/botName";
import { colour, inPublic } from "./publicRooms";

// What another page says of itself (its presence, awareness) as a public
// room's page takes it (publicRooms.js): anyone's page can say anything
// there, and it's read all over, so it's checked once, as it comes. Each
// field is of the kind its own page sends, or it's left out; so is any other.
const num = Number.isFinite;
const id = (v) => typeof v === "string" && v.length <= 100;
const either = (v) => num(v) || id(v);
const none = (v) => v === null || v === undefined;
const ids = (v) =>
  none(v) || (Array.isArray(v) && v.length <= 100 && v.every(id));

const FIELDS = {
  build: num, // version.js
  deal: id,
  peer: id, // Components/direct.js
  call: (v) => typeof v === "boolean", // Components/call.js
  // hooks/useWatch.js
  watch: (v) => ids(v.asks) && ids(v.lets) && (none(v.sees) || id(v.sees)),
  // Components/knock.js; from no seat, a watcher's
  knock: (v) =>
    num(v.x) && num(v.y) && num(v.at) && (none(v.by) || either(v.by)),
  turn: (v) => id(v.key) && num(v.left), // hooks/useTurnTimer.js
  holds: (v) => id(v.play) && either(v.at), // hooks/useHolds.js
  hand: (v) => id(v.at) && either(v.n) && id(v.holds), // Okey/Watched.jsx
  // Table/Shot.jsx
  aims: (v) =>
    id(v.play) &&
    num(v.angle) &&
    num(v.power) &&
    Array.isArray(v.spin) &&
    v.spin.length === 2 &&
    v.spin.every(num) &&
    (none(v.at) || (num(v.at.x) && num(v.at.y))),
  crank: (v) => num(v.deg) && (none(v.pick) || num(v.pick)), // Tombala
};

export function present(state) {
  if (!state || typeof state !== "object") return {};
  const { user } = state;
  return {
    ...Object.fromEntries(
      Object.entries(FIELDS).flatMap(([k, ok]) =>
        !none(state[k]) && ok(state[k]) ? [[k, state[k]]] : [],
      ),
    ),
    ...(id(user?.id) &&
      user.id && {
        user: {
          id: user.id,
          name: nameFor(user.id),
          color: colour(user.color),
        },
      }),
  };
}

// `awareness` with every presence set in it checked, before any is read
const kept = new WeakSet();
export function checkPresence(awareness) {
  if (!inPublic() || kept.has(awareness)) return;
  kept.add(awareness);
  const { states } = awareness;
  const set = states.set.bind(states);
  states.set = (client, state) => set(client, present(state));
  for (const [client, state] of [...states]) states.set(client, state);
}
