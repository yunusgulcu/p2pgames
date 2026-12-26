import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useCursor } from "../../hooks/useCursor";
import { opened } from "../../hooks/useKey";
import { t } from "../../i18n";
import { holdTouch, letGo } from "../holdTouch";
import { seatColors, useMedia } from "../Okey/constants";
import { useTable } from "../Table";
import { SIX } from "../Table/Around";
import { tint } from "../Table/Face";
import Pointers from "../Table/Pointers";
import Spot, { useBoardKeys } from "../Table/Spot";
import Together, { Level } from "../Table/Together";
import { TOGETHER, useDoes } from "../Table/does";
import { outline } from "./cut";
import OwnPicture from "./OwnPicture";
import { useOwnPicture } from "./own";
import { PICTURES } from "./pictures";
import {
  ASIDE,
  OVER,
  SIZES,
  boardOf,
  homeOf,
  isHome,
  lieOf,
  newGame,
  short,
  turned,
  unturned,
  upOf,
} from "./rules";
import { useLook } from "./look";
import PickPicture from "./PickPicture";
import { fit, inside, roomRound } from "./room";
import "./jigsaw.css";
import "./jigsaw.float.css";

const deal = (prev, ids, mode) => newGame(prev, ids, mode, PICTURES.length);
const ARROWS = {
  ArrowLeft: [-0.5, 0],
  ArrowRight: [0.5, 0],
  ArrowUp: [0, -0.5],
  ArrowDown: [0, 0.5],
};
const half = (v) => Math.round(v * 2) / 2;

// the table round the drawing (room.js), as the page is laid out now
function useRoomRound(scene, least) {
  const [room, setRoom] = useState(null);
  const view = least.join(" ");
  useLayoutEffect(() => {
    const look = () => {
      const now = roomRound(scene.current, view.split(" ").map(Number));
      setRoom((was) =>
        JSON.stringify(was) === JSON.stringify(now) ? was : now,
      );
    };
    const observer = new ResizeObserver(look);
    const table = scene.current.closest(".tb-around");
    [
      scene.current,
      table,
      ...table.querySelectorAll(".tb-seats, .tb-says, .tb-says > *"),
    ].forEach((el) => observer.observe(el));
    look();
    return () => observer.disconnect();
  }, [scene, view]);
  return room;
}

// what another page says it has in hand (Pointers.jsx), one of `n` pieces
const isHeld = (h, n) =>
  Number.isInteger(h?.p) &&
  h.p >= 0 &&
  h.p < n &&
  [h.x, h.y].every(Number.isFinite);

// the pieces in the others' hands, { user: { p, x, y, up } }, each a moment
// longer than it's held: where it's put comes another way, maybe after
const LET_GO_MS = 500;
function useTheirs(n) {
  const [theirs, setTheirs] = useState({});
  const going = useRef({});
  useEffect(() => () => Object.values(going.current).forEach(clearTimeout), []);
  const onHolds = (id, holds) => {
    if (isHeld(holds, n)) {
      clearTimeout(going.current[id]);
      delete going.current[id];
      const { p, x, y, up } = holds;
      setTheirs((old) => ({ ...old, [id]: { p, x, y, up: !!up } }));
    } else if (theirs[id])
      going.current[id] ??= setTimeout(() => {
        delete going.current[id];
        setTheirs((old) => {
          const rest = { ...old };
          delete rest[id];
          return rest;
        });
      }, LET_GO_MS);
  };
  return [theirs, onHolds];
}

// A piece, drawn again only as it changes: there are up to a thousand.
// `how`: in hand (`held`), in another's (`carried`), or `placed`; `by`: whose
const Piece = memo(function Piece({ p, x, y, size, cut, src, how, by, acts }) {
  const [hx, hy] = homeOf(size, p);
  return (
    <Spot
      id={`p${p}`}
      as="g"
      className={`jg-piece ${how}`}
      style={{ transform: `translate(${x}px, ${y}px)` }}
      onPointerDown={(e) =>
        acts.current.open && how !== "placed" && acts.current.down(e, p)
      }
      onClick={(e) => acts.current.open && acts.current.lift(e, p)}
    >
      <clipPath id={`jg-${p}`}>
        <path d={cut} />
      </clipPath>
      <image
        href={src}
        x={-hx}
        y={-hy}
        width={size.wide}
        height={size.high}
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#jg-${p})`}
      />
      <path
        d={cut}
        className="jg-edge"
        data-spot=""
        style={by === undefined ? undefined : { stroke: seatColors[tint(by)] }}
      />
    </Spot>
  );
});

// px from the screen's edge
const EDGE = 40;

function Board({ table, picture, board, does }) {
  const { game } = table;
  const { open, add } = does;
  const { size, at, placed, top } = board;
  const { wide, high } = size;
  // the pieces over and under the frame, or where there's more width, beside it
  const upright = !useMedia("(min-aspect-ratio: 17/10)");
  const scene = useRef(null);
  // the piece in hand, where it is on this screen: { p, x, y, key }
  const [held, setHeld] = useState(null);
  const [theirs, onHolds] = useTheirs(at.length);
  const cuts = useMemo(
    () => at.map((_, p) => outline(size, game.seed, p)),
    [game.seed, at.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // what the drawing shows whatever the screen; the table goes on round it
  const least = upright
    ? [-wide * OVER, -upOf(size), wide * (1 + 2 * OVER), high + 2 * upOf(size)]
    : [
        -wide * ASIDE,
        -high * OVER,
        wide * (1 + 2 * ASIDE),
        high * (1 + 2 * OVER),
      ];
  const measured = useRoomRound(scene, least);
  const room = measured ?? { box: least, taken: [] };
  const lie = useMemo(
    () =>
      at.map((home, p) =>
        placed.has(p) ? home : fit(room, lieOf(board, p, upright, room.box)),
      ),
    [board, measured, upright], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const seen = (p) => lie[p];
  const drop = useRef(null);
  const [view, look] = useLook(scene, room, least, {
    focus: () => keyed,
    onPinch: () => drop.current?.(),
  });
  // one in another's hand, where it is on this screen
  const seenHeld = ({ p, x, y, up }) =>
    inside(
      room.box,
      lieOf(
        { size, at: { [p]: [x, y, up] }, moved: new Set([p]) },
        p,
        upright,
        room.box,
      ),
    );
  const carried = new Map(
    Object.entries(theirs)
      .filter(([, { p }]) => !placed.has(p) && p !== held?.p)
      .map(([id, h]) => [
        h.p,
        { at: seenHeld(h), by: table.seats.findIndex((u) => u?.id === id) },
      ]),
  );
  const put = ({ p, x, y }) => {
    const [a, b] = fit(room, [x, y]);
    const move = { p, x: short(a), y: short(b), ...(upright && { up: true }) };
    // your moves of it before go: where it was is nothing to anyone
    add(move, (m) => m.p === p && !isHome(size, m));
    setHeld(null);
  };
  useBoardKeys(open && !held?.key, `p${top.find((p) => !placed.has(p)) ?? 0}`);
  const down = (e, p) => {
    if (e.button > 0 || look.fingers.size > 1) return;
    const place = (ev) =>
      new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
        scene.current.getScreenCTM().inverse(),
      );
    const from = place(e);
    const [x, y] = seen(p);
    let now = null;
    let last = null;
    const move = (ev) => {
      last = ev;
      const to = place(ev);
      const [a, b] = inside(room.box, [x + to.x - from.x, y + to.y - from.y]);
      now = { p, x: a, y: b };
      setHeld(now);
    };
    // at the screen's edge, closer up, the table goes by under it
    const edge = (v, size) =>
      v < EDGE ? v - EDGE : v > size - EDGE ? v - size + EDGE : 0;
    const timer = setInterval(() => {
      if (!last) return;
      const [dx, dy] = [
        edge(last.clientX, innerWidth),
        edge(last.clientY, innerHeight),
      ];
      if (!dx && !dy) return;
      move(last);
      look.pan(dx / 3, dy / 3);
    }, 16);
    const up = (ev) => {
      clearInterval(timer);
      drop.current = null;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      letGo();
      if (now && ev?.type === "pointerup") put(now);
      else setHeld(null);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    drop.current = () => up();
    holdTouch();
  };
  // Space lifts the piece under the cursor, the arrows carry it half a piece
  // at a time, Space puts it down, Escape back where it was
  const lift = (e, p) => {
    if (e || placed.has(p)) return;
    const [x, y] = seen(p);
    setHeld({ p, x: half(x), y: half(y), key: true });
  };
  useEffect(() => {
    if (!held?.key || !open) return;
    const onKey = (e) => {
      if (opened()) return;
      const by = ARROWS[e.key];
      if (by) {
        const [x, y] = inside(room.box, [held.x + by[0], held.y + by[1]]);
        setHeld({ ...held, x, y });
      } else if (e.key === " ") put(held);
      else if (e.key === "Escape") setHeld(null);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  });
  const acts = useRef();
  acts.current = { down, lift, open };
  // the keys' piece, in hand or under the cursor, kept in sight
  const cursor = useCursor((s) => (s.on ? s.at : null));
  const under = /^spot-p(\d+)$/.exec(cursor)?.[1];
  const keyed = held?.key ? [held.x, held.y] : under && lie[under];
  useEffect(() => {
    if (keyed && view.zoom > 1) look.show(keyed);
  }, [cursor, held]); // eslint-disable-line react-hooks/exhaustive-deps
  // a point on something at `a`, `b`, with it at `c`, `d`
  const along = ([x, y], [a, b], [c, d]) => [x - a + c, y - b + d];
  // a point on this screen's drawing, `from` where its pieces lie `to` where
  // they were let go, or back: on a loose piece, on the same spot of it, else
  // as a piece there would be moved (`turned`)
  const across = (from, to, move, [x, y]) => {
    const p = top.findLast((p) => {
      const [a, b] = from(p);
      return !placed.has(p) && x >= a && x < a + 1 && y >= b && y < b + 1;
    });
    if (p !== undefined) {
      return along([x, y], from(p), to(p));
    }
    return upright
      ? move(size, [x - 0.5, y - 0.5]).map((v) => v + 0.5)
      : [x, y];
  };
  const lies = (p) => (at[p][2] ? unturned(size, at[p]) : at[p]);
  const liesHeld = ({ x, y, up }) => (up ? unturned(size, [x, y]) : [x, y]);
  const hand = useMemo(
    () => held && { p: held.p, x: held.x, y: held.y, up: upright },
    [held, upright],
  );
  const read = (x, y) => {
    const p = new DOMPoint(x, y).matrixTransform(
      scene.current.getScreenCTM().inverse(),
    );
    return hand
      ? along([p.x, p.y], [hand.x, hand.y], liesHeld(hand))
      : across(seen, lies, unturned, [p.x, p.y]);
  };
  const show = (point, holds) => {
    const now = isHeld(holds, cuts.length)
      ? along(point, liesHeld(holds), seenHeld(holds))
      : across(lies, seen, turned, point);
    if (!measured) return [0, 0];
    const { scale, off, size: px } = measured;
    return [view.x, view.y].map(
      (from, k) => ((now[k] - from) * scale * view.zoom + off[k]) / px[k],
    );
  };
  const over = game.turn === null;
  const order = [
    ...top.filter((p) => placed.has(p)),
    ...top.filter((p) => !placed.has(p) && !carried.has(p) && p !== held?.p),
    ...carried.keys(),
    ...(held && !placed.has(held.p) ? [held.p] : []),
  ];
  return (
    <div className="pz pz-board" data-felt="">
      <svg
        className="jg-scene"
        ref={scene}
        viewBox={`${view.x} ${view.y} ${least[2] / view.zoom} ${least[3] / view.zoom}`}
      >
        <rect className="jg-frame" width={wide} height={high} rx="0.06" />
        {/* the picture, faint, to go by */}
        <image
          href={picture.src}
          width={wide}
          height={high}
          preserveAspectRatio="xMidYMid slice"
          opacity={over ? 1 : 0.16}
        />
        {!over &&
          order.map((p) => {
            const up = held?.p === p;
            const other = carried.get(p);
            const [x, y] = up ? [held.x, held.y] : (other?.at ?? lie[p]);
            return (
              <Piece
                key={p}
                p={p}
                x={x}
                y={y}
                size={size}
                cut={cuts[p]}
                src={picture.src}
                how={
                  up
                    ? "held"
                    : placed.has(p)
                      ? "placed"
                      : other
                        ? "carried"
                        : ""
                }
                by={placed.get(p) ?? other?.by}
                acts={acts}
              />
            );
          })}
      </svg>
      <Pointers
        table={table}
        read={read}
        show={show}
        holds={hand}
        onHolds={onHolds}
      />
    </div>
  );
}

// The room's jigsaw, put together by everyone at the table at once
export default function Jigsaw() {
  const table = useTable("jigsaw", deal, SIX, "24", null, TOGETHER);
  const { game, map } = table;
  const does = useDoes(table);
  const { moves } = does;
  const board = useMemo(
    () => (game ? boardOf(game, moves) : { did: [] }),
    [game, moves],
  );
  // a player's own, while it's in the room, or the painting picked for it, or
  // the game's
  const picture =
    useOwnPicture(map) ??
    PICTURES[map.get("picture")?.painting] ??
    PICTURES[(game?.picture ?? 0) % PICTURES.length];
  return (
    <Together
      table={table}
      does={does}
      board={board}
      draws={{ area: ".jg-frame" }}
      tips={game && game.turn !== null ? ["look"] : []}
      beside={
        game && (
          <p className="jg-name">
            {game.turn === null
              ? picture.name
                ? `${t(picture.name)}, ${picture.by}`
                : t(`${picture.by}'s picture`)
              : `${board.placed.size}/${board.at.length}`}
          </p>
        )
      }
      everyone={
        <>
          <Level
            table={table}
            label="Pieces"
            levels={Object.fromEntries(Object.keys(SIZES).map((n) => [n, n]))}
          />
          <PickPicture table={table} />
          <OwnPicture table={table} />
        </>
      }
    >
      {game && (
        <Board
          key={game.id}
          table={table}
          picture={picture}
          board={board}
          does={does}
        />
      )}
    </Together>
  );
}
