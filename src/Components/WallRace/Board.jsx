import { useState } from "react";
import { tell, useChangedAt } from "../Table";
import Spot, { useBoardKeys } from "../Table/Spot";
import { tint } from "../Table/Face";
import { Pawn, PawnShape } from "../Table/Pawn";
import { seatColors, useMedia } from "../Okey/constants";
import { MID, SIZE, build, step, steps, whyNot } from "./rules";

// The board in squares: S of each one shown, the rest of it the groove a
// wall stands in; as whoever looks at it sits, their side at the bottom
const S = 0.8;
const all = Array.from({ length: SIZE }, (_, i) => i);
const key = ({ x, y, on }) => `${on}${x}-${y}`;
const LATELY_MS = 1200;

const Wall = ({ wall: { x, y, on }, className = "", ...props }) => (
  <rect
    className={`wr-wall ${className}`}
    x={on === "h" ? x + 0.06 : x + S + 0.02}
    y={on === "h" ? y + S + 0.02 : y + 0.06}
    width={on === "h" ? 1.68 : 0.16}
    height={on === "h" ? 0.16 : 1.68}
    rx="0.05"
    {...props}
  />
);

// A square lit can be stepped to. A groove is where a wall goes: under a
// mouse it shows there, a finger's first tap shows it and a second on it
// puts it up, as the arrows and Space do.
export default function Board({ state, table }) {
  const { live, mine, act } = table;
  const { pawns, walls, side, turn, last } = state;
  const me = mine.includes(turn) ? turn : null;
  const seat = mine.find((s) => pawns[s]) ?? 0;
  const turned = -90 * (side[seat] ?? 0);
  const [aim, setAim] = useState(null);
  const touch = useMedia("(pointer: coarse)");
  const fresh = useChangedAt(last.n, live) > Date.now() - LATELY_MS;
  const to = me === null ? [] : steps(state, me);
  const shown =
    aim && me !== null && aim.n === last.n && !whyNot(state, me, aim.wall)
      ? aim.wall
      : null;
  useBoardKeys(me !== null, `s${pawns[me]?.join("-")}`);
  const put = (wall, sure) => {
    const why = whyNot(state, me, wall);
    if (why) return tell(why);
    if (!sure && touch && (!shown || key(shown) !== key(wall)))
      return setAim({ wall, n: last.n });
    act(build(state, me, wall));
  };
  const groove = (on, x, y) => {
    // the last one along starts a square sooner, all of it on the board
    const wall = { on, x: Math.min(x, SIZE - 2), y: Math.min(y, SIZE - 2) };
    const h = on === "h";
    return (
      <Spot
        key={`${on}${x}-${y}`}
        id={`${on}${x}-${y}`}
        as="rect"
        className="wr-groove"
        x={h ? x : x + S - 0.15}
        y={h ? y + S - 0.15 : y}
        width={h ? S : 0.5}
        height={h ? 0.5 : S}
        data-groove={`${on}${x}-${y}`}
        onPointerEnter={(e) =>
          e.pointerType === "mouse" && setAim({ wall, n: last.n })
        }
        onPointerLeave={(e) => e.pointerType === "mouse" && setAim(null)}
        onClick={() => put(wall)}
      />
    );
  };
  return (
    <svg
      className="wr-board"
      viewBox={`-0.55 -0.55 ${SIZE + 0.9} ${SIZE + 0.9}`}
    >
      <defs>
        <linearGradient id="wr-tile" x2="0.7" y2="1">
          <stop offset="0" stopColor="#eec488" />
          <stop offset="0.5" stopColor="#d9a866" />
          <stop offset="1" stopColor="#bd8846" />
        </linearGradient>
        <linearGradient id="wr-ivory" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#e2cd9f" />
        </linearGradient>
      </defs>
      <g transform={`rotate(${turned} ${MID + S / 2} ${MID + S / 2})`}>
        {/* each side's colour along the one it's going to */}
        {side.map(
          (s, i) =>
            s !== null && (
              <rect
                key={i}
                className="wr-goal"
                style={{ "--seat": seatColors[tint(i)] }}
                x="0"
                y="-0.4"
                width={SIZE - 0.2}
                height="0.22"
                rx="0.08"
                transform={`rotate(${90 * s} ${MID + S / 2} ${MID + S / 2})`}
              />
            ),
        )}
        {all.flatMap((y) =>
          all.map((x) => (
            <rect
              key={`${x}-${y}`}
              className="wr-square"
              x={x}
              y={y}
              width={S}
              height={S}
              rx="0.07"
            />
          )),
        )}
        {me !== null &&
          state.left[me] > 0 &&
          all.flatMap((y) =>
            all.flatMap((x) => [
              x < SIZE - 1 && groove("v", x, y),
              y < SIZE - 1 && groove("h", x, y),
            ]),
          )}
        {to.map(([x, y]) => (
          <Spot
            key={`s${x}-${y}`}
            id={`s${x}-${y}`}
            as="rect"
            className="wr-to"
            style={{ "--seat": seatColors[tint(me)] }}
            x={x}
            y={y}
            width={S}
            height={S}
            rx="0.07"
            data-square={`${x}-${y}`}
            onClick={() => act(step(state, me, [x, y]))}
          />
        ))}
        {me !== null && (
          // where the arrows start, the piece's own square
          <Spot
            id={`s${pawns[me].join("-")}`}
            as="rect"
            className="wr-own"
            x={pawns[me][0]}
            y={pawns[me][1]}
            width={S}
            height={S}
            onClick={() => {}}
          />
        )}
        {walls.map((wall, i) => (
          <Wall
            key={key(wall)}
            wall={wall}
            data-wall={key(wall)}
            className={
              fresh && last.kind === "wall" && i === walls.length - 1
                ? "last"
                : ""
            }
          />
        ))}
        {shown && (
          <Wall
            wall={shown}
            className={`aim${touch ? " sure" : ""}`}
            onClick={() => put(shown, true)}
          />
        )}
        {pawns.map(
          (p, i) =>
            p && (
              <Pawn
                key={i}
                seat={i}
                x={p[0] + S / 2}
                y={p[1] + S / 2}
                data-pawn={i}
              >
                <g className="wr-pawn" transform={`rotate(${-turned})`}>
                  <PawnShape />
                </g>
              </Pawn>
            ),
        )}
      </g>
    </svg>
  );
}
