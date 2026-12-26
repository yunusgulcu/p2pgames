import { useCallback, useEffect, useState } from "react";
import { shown } from "../publicRooms";

// Watching a player's hand, by their leave. It travels as each page's
// presence (awareness), never the game: a watcher writes nothing to it.
// `watch` on a page's presence: { asks: [user ids it has asked], sees: the
// one it's watching, lets: [user ids it lets watch] }. An accept lasts
// while both pages are in the room (a reload forgets it); it's a courtesy
// the app keeps, not a lock: every hand reaches every browser.
//
// `states`: the room's presence (useAwareness), `user`: this page's
// ({ id, name }); `awareness` null at a table with no hands to watch.
// Returns, for someone watching: `ask(id)`, `see(id)` (a player who's let
// them), `stop()`, `asked` (ids), `allowed` (ids that have let them),
// `sees` (the id watched now, only while it's let); for a player:
// `requests` ([{ id, name }] asking, not answered yet), `accept(id)`,
// `decline(id)` (which sticks while they're here), `letting` ([{ id,
// name }] let in) and `end(id)`; for
// everyone: `watchers(id)`, the names of those watching that player.
export function useWatch(awareness, states, user) {
  const me = user?.id;
  const [mine, setMine] = useState({ asks: [], sees: null, lets: [] });
  const [declined, setDeclined] = useState([]);
  useEffect(() => {
    awareness?.setLocalStateField("watch", mine);
  }, [awareness, mine]);
  // read at every render: `states` is one map, changed in place
  const others = [...states.values()]
    .filter((s) => s?.user?.id && s.user.id !== me)
    .map((s) => ({ ...shown(s.user), watch: s.watch ?? {} }));
  const lets = (o) => o.watch.lets ?? [];
  const allowed = others.filter((o) => lets(o).includes(me)).map((o) => o.id);
  const sees = allowed.includes(mine.sees) ? mine.sees : null;
  const requests = others.filter(
    (o) =>
      (o.watch.asks ?? []).includes(me) &&
      !mine.lets.includes(o.id) &&
      !declined.includes(o.id),
  );
  const add = (list, id) => (list.includes(id) ? list : [...list, id]);
  // asked: the one watched now stays till the new one says yes
  const [wants, setWants] = useState(null);
  const ask = useCallback((id) => {
    setMine((m) => ({ ...m, asks: add(m.asks, id) }));
    setWants(id);
  }, []);
  const let_ = allowed.includes(wants);
  useEffect(() => {
    if (!let_) return;
    setMine((m) => ({ ...m, sees: wants }));
    setWants(null);
  }, [let_, wants]);
  const see = useCallback((id) => setMine((m) => ({ ...m, sees: id })), []);
  const stop = useCallback(() => setMine((m) => ({ ...m, sees: null })), []);
  const accept = useCallback(
    (id) => setMine((m) => ({ ...m, lets: add(m.lets, id) })),
    [],
  );
  const decline = useCallback((id) => setDeclined((d) => add(d, id)), []);
  const end = useCallback((id) => {
    setMine((m) => ({ ...m, lets: m.lets.filter((x) => x !== id) }));
    setDeclined((d) => add(d, id));
  }, []);
  // who watches `id`: those who say so and are let, this page among them
  const watchers = (id) => [
    ...others
      .filter(
        (o) =>
          o.watch.sees === id &&
          (id === me
            ? mine.lets.includes(o.id)
            : others.some((p) => p.id === id && lets(p).includes(o.id))),
      )
      .map((o) => o.name),
    ...(sees === id ? [user.name] : []),
  ];
  return {
    ask,
    see,
    stop,
    asked: mine.asks,
    allowed,
    sees,
    requests,
    accept,
    decline,
    end,
    // those this page lets watch, still here
    letting: others
      .filter((o) => mine.lets.includes(o.id))
      .map(({ id, name }) => ({ id, name })),
    watchers,
  };
}
