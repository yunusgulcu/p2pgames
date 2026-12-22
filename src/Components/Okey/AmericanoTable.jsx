import {
  Fragment,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useDrop } from "react-dnd";
import { findKey, sum } from "lodash";
import { OkeyContext } from "./OkeyContext";
// playOnMeld here is the rule, tried out for the ghost
import {
  laidThisTurn,
  addPick as pickOn,
  canLay,
  claimants,
  penaltiesSoFar,
  playOnMeld as onMeld,
  upForClaim,
  allSeats,
  partner,
  tableSeats,
  nameOf,
} from "./okey";
import { twistsOf } from "./rulesets";
import {
  colorOf,
  coloursOf,
  isOkey,
  okeyStandsFor,
  rankOf,
  shownOrder,
} from "./melds";
import { cursorX, useCursor, usePlace } from "../../hooks/useCursor";
import {
  colorMap,
  seatColors,
  symbols,
  UPRIGHT,
  useUpright,
} from "./constants";
import Tile, { TileFace, lastTurn, markOf } from "./Tile";
import { t } from "../../i18n";
import { useSharedSummary } from "../Stats/store";
import { useAuthStore } from "../../hooks/useStore";
import { ScoreSheet } from "../ScoreSheet";
import { initial } from "../botName";
import { setupOf } from "./rulesets";
import { TITLES } from "../Stats/history";
import "./fresh.css";

// What the tiles held over a meld (one, or a pick: `ids`) would do there, by
// the rules: the faces they'd show past each end (`before`, `after`) and in
// the place of an okey each would replace (`swaps`, by its index); an okey
// in a seri shows the tile it would stand for, in a küt a blank back. Null
// if the rules would refuse them, or lay them elsewhere.
function ghostOf(state, player, ids, index, atEnd) {
  const next =
    ids.length > 1
      ? pickOn(state, player, [ids], index, atEnd)
      : onMeld(state, player, ids[0], index, atEnd);
  if (!next || typeof next === "string") return null;
  const old = state.melds[index].tiles;
  const now = next.melds[index]?.tiles ?? [];
  const added = now.flatMap((x, i) => (ids.includes(x.id) ? [i] : []));
  if (added.length !== ids.length) return null;
  const ind = state.okeyTile;
  const face = (i) => {
    if (!isOkey(now[i], ind)) return now[i].id;
    if (next.melds[index].type !== "seri") return null;
    const { rank, colors } = okeyStandsFor(next.melds[index], i, ind);
    return `${findKey(colorMap, (c) => c === colors[0])}${rank}`;
  };
  // the new tiles leading and trailing; any other stands where an okey did
  const lead = added.findIndex((i, k) => i !== k);
  const b = lead === -1 ? added.length : lead;
  const grown = now.length - old.length;
  const before = added.slice(0, Math.min(b, grown));
  const rest = added.slice(before.length);
  const after = rest.slice(rest.length - (grown - before.length));
  const swaps = rest.slice(0, rest.length - after.length);
  return {
    before: before.map(face),
    after: after.map(face),
    swaps: new Map(swaps.map((i) => [i - before.length, face(i)])),
  };
}

const Ghost = ({ face, at = "" }) => (
  <span className={`ghost ${at}`}>
    {face ? <TileFace id={face} /> : <span className="tile" />}
  </span>
);

// one tile of a bigger pick brings the pick: on a meld, added to it if
// it all fits there; otherwise opening or laying down, wherever it lands
const inPick = (selected, tile) =>
  selected.length > 1 && selected.includes(tile.id);

function Meld({ meld, index }) {
  const { playOnMeld, okeyState, me, selected, addPick, myHand } =
    useContext(OkeyContext);
  const box = useRef(null);
  // the end a tile goes on: the half of the meld it's over
  const endOf = (monitor) => {
    const r = box.current.getBoundingClientRect();
    return monitor.getClientOffset()?.x > r.left + r.width / 2;
  };
  const [overEnd, setAtEnd] = useState(false);
  // whether it went on
  const put = (tile, end) => {
    // a tile taken back off the table goes to the rack (Rack.jsx)
    if (tile.source === "table") return false;
    if (inPick(selected, tile)) return addPick(index, end);
    return playOnMeld(tile, index, end);
  };
  const [{ dragged }, drop] = useDrop(
    () => ({
      accept: "TILE",
      hover: (e, monitor) => setAtEnd(endOf(monitor)),
      // react-dnd takes an object or nothing back
      drop: (e, monitor) => void put(e.tile, endOf(monitor)),
      collect: (monitor) => ({
        dragged: monitor.isOver() ? monitor.getItem().tile : null,
      }),
    }),
    [playOnMeld, index, selected, addPick],
  );
  // By keys (useCursor): the meld one place, stopped at only when there's
  // something to do there: carrying tiles from the rack while I may add to
  // the melds (whether they fit there or not: no hints), or to take back a
  // tile I added this turn. A tile put down on it goes
  // on the end the rules take it at; at both (an okey), on the end nearer
  // the column the cursor came along, `x`. Space there lifts a tile I added
  // to it this turn, at the end nearer `x` if both were, to take it back.
  const fits = (tile, end) => {
    const next = inPick(selected, tile)
      ? pickOn(
          okeyState,
          me,
          [
            myHand(me)
              .filter((t) => t && selected.includes(t.id))
              .map((t) => t.id),
          ],
          index,
          end,
        )
      : onMeld(okeyState, me, tile.id, index, end);
    return !!next && typeof next !== "string";
  };
  const nearer = (x) => {
    const r = box.current.getBoundingClientRect();
    return x >= r.left + r.width / 2;
  };
  // the end the keys chose (useCursor's `end`: the arrows, on a tile that
  // goes on either), or the nearer
  const endFor = (tile, x) => {
    const near = useCursor.getState().end ?? nearer(x);
    return fits(tile, near) || !fits(tile, !near) ? near : !near;
  };
  const cursor = usePlace(`meld-${index}`, {
    el: () => box.current,
    group: "melds",
    alone: true,
    stop: (lifted) =>
      lifted
        ? lifted.tile.source !== "table" && canLay(okeyState, me)
        : [meld.tiles[0], meld.tiles.at(-1)].some(back),
    lift: (x) => {
      const ends = [nearer(x), !nearer(x)].filter((end) =>
        back(meld.tiles.at(end ? -1 : 0)),
      );
      if (!ends.length) return null;
      const tile = meld.tiles.at(ends[0] ? -1 : 0);
      return { tile, ids: [tile.id] };
    },
    // the end a carried tile shows on, when it could go on either
    side: (item) =>
      fits(item.tile, true) && fits(item.tile, false)
        ? endFor(item.tile, cursorX())
        : null,
    drop: (item, x) => put(item.tile, endFor(item.tile, x)),
  });
  useCursor((s) => cursor && s.end); // the ghost follows the end chosen
  const lifted = useCursor((s) => cursor && s.lifted?.tile);
  const held = dragged ?? (lifted || null);
  const atEnd = dragged ? overEnd : lifted && endFor(lifted, cursorX());
  // a tile I put down this turn can be dragged back to my rack
  const back = (x) => laidThisTurn(okeyState, me, x.id);
  const ghost = useMemo(() => {
    if (!held) return null;
    // a pick: its tiles as they lie on my rack
    const ids = inPick(selected, held)
      ? myHand(me)
          .filter((x) => x && selected.includes(x.id))
          .map((x) => x.id)
      : [held.id];
    return ghostOf(okeyState, me, ids, index, atEnd);
  }, [held, okeyState, me, index, atEnd, selected, myHand]);
  // a full küt (every colour, no okey left to swap out) is one tile,
  // once none of it can be taken back
  const ind = okeyState.okeyTile;
  const full =
    meld.type === "kut" &&
    meld.tiles.length === coloursOf(ind) &&
    !meld.tiles.some((x) => isOkey(x, ind) || back(x));
  const moves = lastTurn(okeyState);
  const marks = meld.tiles.map((x) => markOf(moves, x.id)).filter(Boolean);
  const mark = marks.length ? Math.min(...marks) : null;
  // newly laid or added (game.js `lastMelded`: till someone else lays or
  // adds), told from the rest as the table reorders: each such tile `new`
  // (fresh.css)
  const newly = new Set(okeyState.lastMelded ?? []);
  const isNew = (x) => newly.has(x.id);
  // a ghost past an end opens a slot there: the meld shrinks to make room,
  // so nothing else on the table moves (nor the half it's over)
  const ends = (at) =>
    ghost?.[at].map((face, i) => <Ghost key={i} face={face} at={at} />);
  const [b, a] = [ghost?.before.length ?? 0, ghost?.after.length ?? 0];
  const n = meld.tiles.length;
  return (
    <div
      ref={(el) => {
        box.current = el;
        drop(el);
      }}
      className={`meld ${held ? "over" : ""} ${cursor ? "cursor" : ""}`}
      data-meld={index}
      style={
        a + b
          ? {
              "--squeeze": n / (n + a + b),
              "--before": b,
              "--after": a,
              "--origin": `${(b / (a + b)) * 100}%`,
            }
          : undefined
      }
    >
      {ends("before")}
      {full ? (
        <div
          className={`tile full ${mark ? "marked" : ""}`}
          data-mark={mark ?? undefined}
        >
          <div className="rank">{rankOf(meld.tiles[0], ind)}</div>
          <div className="syms">
            {meld.tiles.map((x) => {
              // a fake okey takes the okey's colour
              const color = findKey(colorMap, (c) => c === colorOf(x, ind));
              return (
                <span key={x.id} className={`c-${color}`}>
                  {symbols[color]}
                </span>
              );
            })}
          </div>
        </div>
      ) : (
        meld.tiles.map((x, i) =>
          ghost?.swaps.has(i) ? (
            <Ghost key={x.id} face={ghost.swaps.get(i)} />
          ) : (
            <Tile
              key={x.id}
              tile={x}
              disabled={!back(x)}
              className={isNew(x) ? "new" : undefined}
              // tiles side by side from one move show its number once, on
              // the last of them
              numbered={
                markOf(moves, x.id) !== markOf(moves, meld.tiles[i + 1]?.id)
              }
            />
          ),
        )
      )}
      {ends("after")}
    </div>
  );
}

// a made-up opening under the round's rule, to show what it asks for: sets
// of 7s and 10s, runs from 3 and 8, pairs of 2s, 5s, 8s and 11s
const COLORS = ["red", "blue", "black", "yellow"];
function Example({ melds }) {
  return (
    <span
      className="example"
      // how many tiles and groups, for a phone to fit them in one row
      style={{
        "--tiles": sum(melds.map(([, size]) => size)),
        "--groups": melds.length,
      }}
    >
      {melds.map(([type, size], i) => (
        <span key={i}>
          {Array.from({ length: size }, (_, j) => {
            const [color, rank] =
              type === "kut"
                ? [COLORS[j], 7 + 3 * i]
                : type === "seri"
                  ? [COLORS[i], 3 + 5 * i + j]
                  : [COLORS[i], 2 + 3 * i];
            return <TileFace key={j} id={`${color}${rank}`} />;
          })}
        </span>
      ))}
    </span>
  );
}

// which round and what opens it, until everyone has: in the round's place on
// the table's right (RoundInfo), or upright in the top row (Board.jsx)
export function RoundWhat() {
  const { okeyState } = useContext(OkeyContext);
  const { round, players, rules, gameState, opened } = okeyState;
  if (gameState === "start") return null;
  const { rounds } = rules;
  const { melds } = rounds[round - 1];
  // its length in letters, for a phone to fit it in one line
  const name = t(rounds[round - 1].name);
  return (
    <span className="what">
      {rounds.length > 1 && (
        <>
          <span className="num">{t(`Round ${round}/${rounds.length}`)}</span>
          <small className="name" style={{ "--chars": name.length }}>
            {name}
          </small>
        </>
      )}
      {twistsOf(rules).length > 0 && (
        <small className="twist">
          {twistsOf(rules)
            .map(([, title]) => t(title))
            .join(" · ")}
        </small>
      )}
      {/* what opens the round, until everyone has */}
      {melds &&
        gameState === "play" &&
        !players.every((p) => opened?.[p.id]) && <Example melds={melds} />}
    </span>
  );
}

// where the round stands, on the table's right: which round and what opens
// it (or how it ended), and who wants the last discard
export function RoundInfo() {
  const { okeyState, me } = useContext(OkeyContext);
  const { players, rules, gameState } = okeyState;
  const up = useUpright();
  const message =
    okeyState.message ||
    (gameState === "play" && !okeyState.drawPile.length && "No tiles left");
  if (gameState === "start") {
    return message && <h3 className="round">{t(message)}</h3>;
  }
  const offer = upForClaim(okeyState);
  // everyone sees who wants the discard, so others can claim it too
  const wanting = claimants(okeyState);
  const from = offer && players.find((p) => p.id === offer.from);
  const { owes } = okeyState;
  const who = (id) => {
    const p = players.find((x) => x.id === id);
    return nameOf(p) ?? p.awayName ?? t(`Player ${id}`);
  };
  const offered = from?.discardPile.at(-1);
  return (
    <h3 className="round">
      {/* a game of one hand is just that hand; upright it's in the top row */}
      {!up && <RoundWhat />}
      {/* Americano: your out-of-turn takes this round, of the most allowed */}
      {gameState === "play" && okeyState.takes?.[me] > 0 && (
        <small className="takes">
          {t(`taken ${okeyState.takes[me]}/${rules.maxTakes}`)}
        </small>
      )}
      {message && <small>{t(message)}</small>}
      {owes && (
        <small className="claims">
          {t(
            owes.from === me
              ? `Tap a tile to give: ${who(owes.to)}`
              : `${who(owes.from)} gives a tile: ${who(owes.to)}`,
          )}
        </small>
      )}
      {wanting.length > 0 && offered && (
        <small className="claims">
          {t(
            `${wanting.map(nameOf).join(", ")} ${
              wanting.length > 1 ? "want" : "wants"
            } ${
              offered.rank === "👌"
                ? "fake okey"
                : offered.name.replace(/^([a-z]+)/, "$1 ")
            }`,
          )}
        </small>
      )}
    </h3>
  );
}

const SAID = {
  drew: "drew from the pile",
  took: "took the discard",
  opened: "opened",
  laid: "laid down",
  added: "added to a meld",
  swapped: "took an okey",
  finished: "finished",
};

// once the round is over, how it finished, under where it stands: each move
// of the finisher's last turn, numbered as its tiles are marked on the
// table, with its first tile
export function LastTurn() {
  const { okeyState } = useContext(OkeyContext);
  const moves = lastTurn(okeyState);
  if (!moves.length) return null;
  const name = (id) =>
    nameOf(okeyState.players.find((p) => p.id === id)) ?? t(`Player ${id}`);
  return (
    <ol className="moves">
      {moves.map((m, i) => (
        <li key={i}>
          <b>{i + 1}</b>
          <span className="said">
            {t(
              m.move === "took" && m.from !== undefined
                ? `${name(m.by)} took ${name(m.from)}'s discard`
                : `${name(m.by)} ${SAID[m.move]}`,
            )}
          </span>
          <TileFace id={m.tiles[0]} />
        </li>
      ))}
    </ol>
  );
}

// how far the melds shrink to fit before the table tries its tiles smaller,
// a twentieth at a time, at most a fifth
// the share of its size (Melds' --fit) below which the table's own tiles
// give way: a phone upright's melds are bigger to start with
const CROWDED = 0.5;
const CROWDED_UP = 0.75;

// the melds on the table, and under them while the draw pile is in the
// middle (Board.jsx)
// the band's melds don't all show: too tall, or one (a run of 13) too wide
// for a phone's, which can't wrap it
const overflows = (el) =>
  el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth;

export function Melds({ underPile }) {
  const { okeyState, me, selected, layMelds } = useContext(OkeyContext);
  const { melds, opened } = okeyState;

  // Picked tiles open (or, once opened, lay down) when one of them is
  // dragged onto the table; a drop on a meld adds to that meld instead.
  // Before you may lay, the rules say why not (Draw a tile first).
  const laying = canLay(okeyState, me) && selected.length > 0;
  const [{ over }, drop] = useDrop(
    () => ({
      accept: "TILE",
      drop: (e, monitor) => {
        if (monitor.didDrop() || !selected.includes(e.tile.id)) return;
        layMelds();
      },
      collect: (monitor) => ({ over: monitor.isOver({ shallow: true }) }),
    }),
    [selected, layMelds],
  );

  // by kind (shownOrder), each kind from a line of its own; or as laid, line
  // after line, for the rest of a deal those lines have shrunk too far (fit,
  // below): either way none moves as another's laid. Each Meld keeps its
  // place in `melds` as its index and key, which every move names
  const [flatDeal, setFlatDeal] = useState(null);
  const flat = flatDeal !== null && flatDeal === okeyState.deal;
  const order = useMemo(
    () => (flat ? melds.map((_, i) => i) : shownOrder(melds)),
    [melds, flat],
  );
  const band = useRef(null);

  // every meld stays in view: they all shrink until they fit the band
  // the table's tiles given way this deal (below)
  const give = useRef({});
  const layout = order.map((i) => melds[i].tiles.length).join();
  useLayoutEffect(() => {
    const el = band.current;
    const shrink = () => {
      let scale = 1;
      el.style.setProperty("--fit", scale);
      while (overflows(el) && scale > 0.3) {
        scale -= 0.05;
        el.style.setProperty("--fit", scale);
      }
      return scale;
    };
    // "Drag here" shows only where it costs the melds nothing: on a phone
    // its line would shrink the whole table each time you pick a tile
    const fit = () => {
      const hint = el.querySelector(".hint");
      if (hint) hint.hidden = false;
      const scale = shrink();
      if (scale < 1 && !flat) {
        el.dataset.flat = "";
        const without = shrink();
        delete el.dataset.flat;
        if (scale < without * 0.9) setFlatDeal(okeyState.deal);
        el.style.setProperty("--fit", scale);
      }
      if (hint && scale < 1) {
        hint.hidden = true;
        if (shrink() === scale) hint.hidden = false;
      }
      // still too many: a finger scrolls the band (rack.css)
      el.style.touchAction = overflows(el) ? "pan-y pinch-zoom" : "";
      return scale;
    };
    // Shrunk past a quarter, the melds may come out bigger with the table's
    // tiles a little smaller, the room those free going to the melds, or
    // smaller, as the melds wrap in whole rows: the table tries a size
    // smaller (Board.jsx useTileSize), keeps it while the melds come out
    // bigger, and takes it back once they don't, done for the deal. A step
    // each time the table changes size, as a turned phone does, in the
    // frame after: its own resizing calls the observer back.
    const box = el.closest(".fit");
    const share = (detail) =>
      requestAnimationFrame(() =>
        box?.dispatchEvent(new CustomEvent("tileshare", { detail })),
      );
    const meld = () =>
      el.querySelector(".meld .tile")?.getBoundingClientRect().width ?? 0;
    const refit = () => {
      const scale = fit();
      if (give.current.deal !== okeyState.deal) {
        give.current = { deal: okeyState.deal, share: 1 };
      }
      const g = give.current;
      if (g.done) return;
      if (g.trying) {
        if (meld() > g.meld * 1.02) g.share = g.trying;
        else {
          g.done = true;
          share(g.share);
        }
        g.trying = null;
        if (g.done) return;
      }
      if (
        scale >= (matchMedia(UPRIGHT).matches ? CROWDED_UP : CROWDED) ||
        g.share <= 0.8
      ) {
        return;
      }
      g.meld = meld();
      g.trying = Math.round((g.share - 0.05) * 100) / 100;
      share(g.trying);
    };
    refit();
    // the table's size, not the band's: under the pile the band is as tall
    // as its melds, and refitting would resize what it watches
    const observer = new ResizeObserver(refit);
    observer.observe(el.parentElement);
    return () => observer.disconnect();
  }, [layout, underPile, laying, flat, okeyState.gameState, okeyState.deal]);

  return (
    <div
      ref={(el) => {
        band.current = el;
        drop(el);
      }}
      className={`melds ${laying ? "droppable" : ""} ${over ? "over" : ""}`}
    >
      {laying && (
        <span className="hint">
          {t(opened[me] ? "Drag here to lay down" : "Drag here to open")}
        </span>
      )}
      {order.map((i, k) => (
        <Fragment key={i}>
          {!flat && k > 0 && melds[i].type !== melds[order[k - 1]].type && (
            <span className="kind" />
          )}
          <Meld meld={melds[i]} index={i} />
        </Fragment>
      ))}
    </div>
  );
}

// what each title is for, as its count says it (Stats/history.js)
const WHY = {
  took: (n) => `Took the discard from the side ${n} times`,
  fed: (n) => `Had their discards taken ${n} times`,
  claimed: (n) => `Claimed a discard out of turn ${n} times`,
  caught: (n) => `Caught a thrown tile ${n} times`,
  dropped: (n) => `Had a thrown tile caught ${n} times`,
  finished: (n) => `Finished ${n} rounds`,
  first: (n) => `Opened first in ${n} rounds`,
  wrong: (n) => `Called a tile that didn't fit ${n} times`,
};

// A title won at the game, under its winner's name: a tap (or click) on it
// says why, their count and everyone else's at the table, in a card over
// the screen (the browser's own popover: a tap anywhere else closes it)
function Title({ won, all }) {
  const k = won.title;
  const card = `why-${won.seat}`;
  const others = all
    .filter((p) => p.id !== won.id)
    .map((p) => `${p.name} ${Math.max(p[k] ?? 0, 0)}`)
    .join(", ");
  return (
    <>
      <button className="title" popoverTarget={card}>
        {t(TITLES[k])}
      </button>
      <div popover="auto" id={card} className="why">
        <b>
          {won.name}: {t(TITLES[k])}
        </b>
        <span>{t(WHY[k](won[k]))}</span>
        <span>{t(`The others: ${others}`)}</span>
      </div>
    </>
  );
}

// the score sheet, from its button at the table's top right: a column a
// player, or a pair's when four play in pairs; the hand being played shows
// what's owed so far (a caught tile, an okey thrown…), scored at its end.
// Once the game's over, a title under anyone who stood out at it
// (Stats/history.js), the same on every page in the room (useSharedSummary).
export function Scores() {
  const { okeyState } = useContext(OkeyContext);
  const { round, gameState } = okeyState;
  // in the lobby, the next game's rounds, none played yet
  const rules = okeyState.rules ?? setupOf(okeyState);
  const scores = okeyState.scores ?? {};
  const lobby = gameState === "start";
  const over = gameState === "finish";
  const me = useAuthStore((s) => s.currentUser?.id);
  const all = useSharedSummary(over ? okeyState.gameId : null, me);
  // whoever has the seat at the end, in the game's summary (one who left
  // has no result there), and their title, if they won one
  const at = (p) => all?.find((x) => x.seat === p.id && x.result);
  const titleOf = (p) => at(p)?.title;
  // every seat at the table, empty ones too (between games: P1, P2…); a
  // freed seat keeps its column: whoever sits there next carries it on
  const seated = tableSeats(okeyState).map((p) => p.id);
  const players = allSeats(okeyState.players).filter(
    (p) => seated.includes(p.id) || scores?.[p.id],
  );
  const columns = rules.partners
    ? players
        .filter((p) => p.id < partner(okeyState.players, p.id).id)
        .map((p) => [p, partner(okeyState.players, p.id)])
    : players.map((p) => [p]);
  const live = gameState === "play" ? round - 1 : -1;
  // a player's line, with what they owe so far on the hand being played
  const line = (p, i) => {
    const owed = i === live ? penaltiesSoFar(okeyState, p.id) : 0;
    const scored = scores[p.id]?.[i];
    return scored == null && !owed ? null : (scored ?? 0) + owed;
  };
  const cell = (team, i) => {
    const values = team.map((p) => line(p, i));
    if (values.every((v) => v === null)) return "";
    const value = sum(values);
    // a finish that doesn't double is a line
    return !rules.finishDoubled &&
      team.length === 1 &&
      value === rules.finishScore
      ? "—"
      : value;
  };
  const name = (p) => nameOf(p) ?? t(`P${p.id}`);
  // blank for someone new: their total comes with the deal
  const total = (team) =>
    team.some((p) => scores?.[p.id])
      ? sum(team.map((p) => sum(scores?.[p.id] ?? [])))
      : null;
  // the lowest total leads (okey.js's winner), unless all are level
  const totals = columns.map(total).filter((v) => v !== null);
  const lead = totals.some((v) => v !== totals[0]) && Math.min(...totals);
  return (
    <ScoreSheet
      columns={columns.map((team) => ({
        key: team[0].id,
        head: (
          <>
            {team.map((p, j) => (
              <span key={p.id} style={{ "--c": seatColors[p.id] }}>
                {j > 0 && " & "}
                {/* a dot in their seat's colour; upright their avatar, in
                    place of the name (rack.css) */}
                <i aria-hidden="true">
                  <b>{p.user ? initial(name(p)) : name(p)}</b>
                </i>
                <span className="name">{name(p)}</span>
              </span>
            ))}
            {team.filter(titleOf).map((p) => (
              <Title key={p.id} won={at(p)} all={all} />
            ))}
          </>
        ),
      }))}
      rows={rules.rounds.map((r, i) => ({
        // by place: 101's eleven rounds all have the same name
        key: i,
        // rounds still to come, dimmed
        className:
          i === live
            ? "running"
            : lobby || (i >= round && gameState !== "finish")
              ? "later"
              : "",
        // its melds a line each upright, after each + (rack.css)
        label: t(r.name)
          .split(" + ")
          .map((part, k, all) => (
            <span key={k} className="part">
              {part}
              {k < all.length - 1 && " + "}
            </span>
          )),
        cells: columns.map((team) => cell(team, i)),
      }))}
      totals={columns.map(total)}
      lead={lead}
    />
  );
}
