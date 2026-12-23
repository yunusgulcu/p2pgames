import { minBy } from "lodash-es";

// Who sits where as a saved game's played again (Saves.jsx): `then`, its
// seats as they were, `now`, the table's, each { id, bot } and whatever
// else the table keeps of it, null for a seat not in the game (or empty),
// an `id` of null for one in it that nobody had. Bots are back in their
// seats, and whoever's at the table in the one they had. Someone new to it
// (a friend, or you on another browser) takes an absent player's, their
// own seat first, else a bot's, else one beside the game. An absent
// player's seat goes on with the bot in it now, or waits for them.
export function seatSaved(then, now) {
  const has = (list, id) => list.find((u) => u && !u.bot && u.id === id);
  const out = then.map((u) => (u?.bot ? u : u && has(now, u.id)) ?? null);
  const rank = (i) => {
    if (!out[i]) return then[i] ? 0 : 2;
    return out[i].bot ? 1 : 3;
  };
  now.forEach((u, own) => {
    if (!u || u.bot || has(then, u.id)) return;
    const seat = minBy([own, ...then.keys()], rank);
    if (rank(seat) < 3) out[seat] = u;
  });
  return out.map((u, i) => u ?? (then[i] && now[i]?.bot ? now[i] : then[i]));
}
