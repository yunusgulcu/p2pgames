import * as bot from "../Okey/bot";
import { checkFinished } from "../Okey/checkFinish";
import { tileSet } from "../Okey/game";
import { isOkey, meldOrder, rankOf } from "../Okey/melds";
import { isElden, seat } from "../Okey/okey";

// every tile the game is played with, by its id
const sets = new Map();
export function tilesById(rules) {
  const { tileSets, colours, numbers } = rules ?? {};
  const key = [tileSets, colours, numbers].join();
  if (!sets.has(key)) {
    sets.set(key, new Map(tileSet(rules ?? {}).map((t) => [t.id, t])));
  }
  return sets.get(key);
}

// A meld's tiles in order again (a record says only which it holds), or null
// for a seri whose okey could stand at either end
function inOrder({ type }, tiles, ind, wrap) {
  if (type !== "seri") return tiles;
  const real = tiles.filter((t) => !isOkey(t, ind));
  const ranks = real.map((t) => rankOf(t, ind)).sort((a, b) => a - b);
  const okeys = tiles.length - real.length;
  if (okeys && ranks.at(-1) - ranks[0] + 1 !== tiles.length) return null;
  return meldOrder(tiles, "seri", ind, wrap);
}

// the game as it's played from a recorded view (history.js, okeyView); the
// melds whose order isn't known are left out, so they take no tile
function stateOf(view) {
  const byId = tilesById(view.rules);
  const at = {};
  for (const [id, where] of Object.entries(view.tiles)) {
    if (byId.has(id)) (at[where] ??= []).push(byId.get(id));
  }
  const from = (where, source) =>
    (at[where] ?? []).map((t) => ({ ...t, source, hidden: false }));
  return {
    ...view,
    finishTile: null,
    drawPile: from("p", "draw-pile"),
    melds: (view.melds ?? []).flatMap((m, k) => {
      const tiles = inOrder(
        m,
        from(`m${k}`, "table"),
        view.okeyTile,
        view.rules.wrapRuns,
      );
      return tiles ? [{ ...m, tiles }] : [];
    }),
    players: view.players.map((p) => ({
      ...p,
      hand: from(`h${p.id}`, `hand-${p.id}`),
      discardPile: from(`d${p.id}`, `discard-${p.id}`),
      inbox: from(`i${p.id}`, `inbox-${p.id}`),
    })),
  };
}

// What the player whose turn it is, a tile drawn, could do this turn, however
// their rack lay: { finish, open } (`open` once they have already, too).
// Played out as a bot that never slips plays it (bot.js), so each one found
// is one the rules allow
// shortcut: one the bot doesn't see isn't counted either; search every way to
// lay the hand if players say one was missed
export function could(view) {
  let s = stateOf(view);
  const me = s.currentPlayer;
  let open = !!s.opened?.[me];
  const { hand } = seat(s, me);
  if (isElden(s)) {
    const wrap = s.rules.wrapRuns;
    // seven pairs, which the bot doesn't play for
    if (
      hand.some((t) =>
        checkFinished(
          hand.filter((u) => u !== t),
          s.okeyTile,
          wrap,
        ),
      )
    )
      return { finish: true, open };
  }
  for (let i = 0; i < 40; i++) {
    const next = bot.build(s, me, 0);
    if (!next) break;
    open ||= !!next.opened?.[me];
    if (next.finishTile) return { finish: true, open };
    if (next.currentPlayer !== me || !next.drawn) break;
    s = next;
  }
  return { finish: false, open };
}
