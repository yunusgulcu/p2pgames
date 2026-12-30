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

// Whose a connection is, in a public room: { client, user }, the page at its
// other end and the player that first said it was. A page tells of others
// too, for those not connected to each other, so what it says is taken
//   - of itself, by its own `peer`, as one page and one player for as long as
//     it's connected: another, once muted, is a page opened anew;
//   - of a page this one isn't connected to, as hearsay;
//   - of one that is connected, never: that one says so itself.
// (awareness → { room, of }, `of` a Map: peer → { client, user })
const links = new WeakMap();
const connected = (room, peer) =>
  !!room.webrtcConns.get(peer)?.connected || room.bcConns.has(peer);
export function takes(awareness, room, from, client, state) {
  const known = links.get(awareness);
  known.room = room;
  const { of } = known;
  for (const peer of of.keys()) if (!connected(room, peer)) of.delete(peer);
  // its own, by the others gone from: y-protocols says it's here
  if (client === awareness.clientID) return state === null;
  const now = awareness.states.get(client)?.peer;
  const holder =
    [...of].find(([, link]) => link.client === client)?.[0] ??
    (room.bcConns.has(now) ? now : undefined);
  if (holder !== undefined && holder !== from) return false;
  if (state === null) return true;
  const { peer, user } = state;
  if (peer !== from)
    return (
      holder === undefined && peer !== room.peerId && !connected(room, peer)
    );
  const link = of.get(from);
  if (!link) {
    // whatever others said of it before, however new they made it out to be
    awareness.meta.delete(client);
    of.set(from, { client, user: user?.id });
    return true;
  }
  if (link.client !== client) return false;
  link.user ??= user?.id;
  return link.user === user?.id;
}
// the player at the other end of the connection to `peer`, or null: one who
// says they're somebody already here, on another connection, is nobody (a
// player's own second browser too)
export function playerOf(awareness, peer) {
  const { room, of } = links.get(awareness) ?? {};
  const user = of?.get(peer)?.user;
  if (!user) return null;
  const [first] =
    [...of].find(([p, link]) => link.user === user && connected(room, p)) ?? [];
  return first === peer ? user : null;
}
// whether what page `client` says of itself came from that page, over its
// own connection; in a private room it's taken so
export const isDirect = (awareness, client) =>
  !links.has(awareness) ||
  [...links.get(awareness).of.values()].some((l) => l.client === client);

// `awareness` with every presence set in it checked, before any is read
const kept = new WeakSet();
export function checkPresence(awareness) {
  if (!inPublic() || kept.has(awareness)) return;
  kept.add(awareness);
  links.set(awareness, { room: null, of: new Map() });
  // asked for each page another tells of (patches/, y-webrtc's messageAwareness)
  awareness.takes = (...said) => takes(awareness, ...said);
  const { states } = awareness;
  const set = states.set.bind(states);
  states.set = (client, state) => set(client, present(state));
  for (const [client, state] of [...states]) states.set(client, state);
}
