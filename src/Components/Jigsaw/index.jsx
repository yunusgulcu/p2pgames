import { useEffect, useMemo, useRef, useState } from "react";
import { opened } from "../../hooks/useKey";
import { t } from "../../i18n";
import { holdTouch, letGo } from "../holdTouch";
import { seatColors, useMedia } from "../Okey/constants";
import { useTable } from "../Table";
import { SIX } from "../Table/Around";
import { tint } from "../Table/Face";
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
  newGame,
  turned,
  unturned,
  upOf,
} from "./rules";
import "./jigsaw.css";

const deal = (prev, ids, mode) => newGame(prev, ids, mode, PICTURES.length);
const ARROWS = {
  ArrowLeft: [-0.5, 0],
  ArrowRight: [0.5, 0],
  ArrowUp: [0, -0.5],
  ArrowDown: [0, 0.5],
};
const half = (v) => Math.round(v * 2) / 2;

function Board({ game, picture, board, does }) {
  const { open, add } = does;
  const { size, at, placed, top } = board;
  const { wide, high } = size;
  // the pieces over and under the frame, or where there's more width, beside it
  const upright = !useMedia("(min-aspect-ratio: 17/10)");
  const scene = useRef(null);
  // the piece in hand, where it is on this screen: { p, x, y, key }
  const [held, setHeld] = useState(null);
  const cuts = useMemo(
    () => at.map((_, p) => outline(size, game.seed, p)),
    [game.seed, at.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const seen = (p) => (upright ? turned(size, at[p]) : at[p]);
  const box = upright
    ? [-wide * OVER, -upOf(size), wide * (1 + 2 * OVER), high + 2 * upOf(size)]
    : [
        -wide * ASIDE,
        -high * OVER,
        wide * (1 + 2 * ASIDE),
        high * (1 + 2 * OVER),
      ];
  const inside = (x, y) => [
    Math.min(Math.max(x, box[0]), box[0] + box[2] - 1),
    Math.min(Math.max(y, box[1]), box[1] + box[3] - 1),
  ];
  const put = ({ p, x, y }) => {
    const [a, b] = upright ? unturned(size, [x, y]) : [x, y];
    add({ p, x: a, y: b });
    setHeld(null);
  };
  useBoardKeys(open && !held?.key, `p${top.find((p) => !placed.has(p)) ?? 0}`);
  const down = (e, p) => {
    if (e.button > 0) return;
    const place = (ev) =>
      new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
        scene.current.getScreenCTM().inverse(),
      );
    const from = place(e);
    const [x, y] = seen(p);
    let now = null;
    const move = (ev) => {
      const to = place(ev);
      const [a, b] = inside(x + to.x - from.x, y + to.y - from.y);
      now = { p, x: a, y: b };
      setHeld(now);
    };
    const up = (ev) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      letGo();
      if (now && ev.type === "pointerup") put(now);
      else setHeld(null);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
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
        const [x, y] = inside(held.x + by[0], held.y + by[1]);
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
  const over = game.turn === null;
  const order = [
    ...top.filter((p) => placed.has(p)),
    ...top.filter((p) => !placed.has(p) && p !== held?.p),
    ...(held && !placed.has(held.p) ? [held.p] : []),
  ];
  return (
    <div className="pz" data-felt="">
      <svg className="jg-scene" ref={scene} viewBox={box.join(" ")}>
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
            const [hx, hy] = homeOf(size, p);
            const up = held?.p === p;
            const [x, y] = up ? [held.x, held.y] : seen(p);
            const by = placed.get(p);
            return (
              <Spot
                key={p}
                id={`p${p}`}
                as="g"
                className={`jg-piece${up ? " held" : ""}${by === undefined ? "" : " placed"}`}
                style={{ transform: `translate(${x}px, ${y}px)` }}
                onPointerDown={(e) => open && by === undefined && down(e, p)}
                onClick={(e) => open && lift(e, p)}
              >
                <clipPath id={`jg-${p}`}>
                  <path d={cuts[p]} />
                </clipPath>
                <image
                  href={picture.src}
                  x={-hx}
                  y={-hy}
                  width={wide}
                  height={high}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#jg-${p})`}
                />
                <path
                  d={cuts[p]}
                  className="jg-edge"
                  style={
                    by === undefined
                      ? undefined
                      : { stroke: seatColors[tint(by)] }
                  }
                />
              </Spot>
            );
          })}
      </svg>
    </div>
  );
}

// The room's jigsaw, put together by everyone at the table at once
export default function Jigsaw() {
  const table = useTable("jigsaw", deal, SIX, "24", null, TOGETHER);
  const { game, map } = table;
  const does = useDoes(table);
  const board = game ? boardOf(game, does.moves) : { did: [] };
  // a player's own, while it's in the room, or a painting
  const picture =
    useOwnPicture(map) ?? PICTURES[(game?.picture ?? 0) % PICTURES.length];
  return (
    <Together
      table={table}
      does={does}
      board={board}
      draws={{ area: ".jg-scene" }}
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
          <OwnPicture table={table} />
        </>
      }
    >
      {game && (
        <Board
          key={game.id}
          game={game}
          picture={picture}
          board={board}
          does={does}
        />
      )}
    </Together>
  );
}
