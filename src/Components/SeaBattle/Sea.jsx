import Spot from "../Table/Spot";
import { t } from "../../i18n";
import { SHIPS, SIDE } from "./rules";

const ALL = Array.from({ length: SIDE * SIDE }, (_, at) => at);
const xy = (at) => [at % SIDE, Math.floor(at / SIDE)];
export const nameOf = (at) =>
  `${"ABCDEFGHIJ"[at % SIDE]}${Math.floor(at / SIDE) + 1}`;

// a ship from above, `length` squares long, its bow pointed, a turret a
// square
function Ship({ ship, i, sunk, ...props }) {
  const long = SHIPS[i];
  const [x, y] = xy(ship.at);
  return (
    <g
      className={`bs-ship${sunk ? " sunk" : ""}`}
      data-ship={i}
      transform={`translate(${x} ${y})${ship.down ? " rotate(90) translate(0 -1)" : ""}`}
      {...props}
    >
      <path
        d={`M0.3 0.16H${long - 0.75}Q${long - 0.25} 0.2 ${long - 0.06} 0.5Q${long - 0.25} 0.8 ${long - 0.75} 0.84H0.3Q0.08 0.84 0.08 0.5T0.3 0.16Z`}
      />
      {Array.from({ length: long }, (_, k) => (
        <circle key={k} cx={k + 0.5} cy="0.5" r={k % 2 ? 0.13 : 0.19} />
      ))}
    </g>
  );
}

// A sea of ten by ten: its `ships` to be seen ([ship, index]…), the shots
// on it, `last` the latest ringed, `aim` the square about to be shot at.
// `onShot(at, touched)`: a tap on a square not shot at yet, while it's
// `open` to shots; `ship`: more
// for each ship (laying them, Lay.jsx).
export default function Sea({
  ships = [],
  sunk = [],
  shots,
  last,
  aim,
  open,
  onShot,
  ship,
  children,
  ...props
}) {
  return (
    <svg viewBox={`0 0 ${SIDE} ${SIDE}`} {...props}>
      <defs>
        <radialGradient id="bs-deep" cx="0.4" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#3f94bd" />
          <stop offset="0.55" stopColor="#1f6a96" />
          <stop offset="1" stopColor="#0f4066" />
        </radialGradient>
        <linearGradient id="bs-steel" x2="0" y2="1">
          <stop offset="0" stopColor="#e3e9ed" />
          <stop offset="0.5" stopColor="#b4bec5" />
          <stop offset="1" stopColor="#7f8b93" />
        </linearGradient>
        <pattern
          id="bs-waves"
          width="2.5"
          height="1.25"
          patternUnits="userSpaceOnUse"
        >
          <path
            className="bs-wave"
            d="M0.2 0.4q0.25 -0.18 0.5 0t0.5 0M1.450 1q0.25 -0.18 0.5 0t0.5 0"
          />
        </pattern>
      </defs>
      <rect className="bs-water" width={SIDE} height={SIDE} />
      <rect fill="url(#bs-waves)" width={SIDE} height={SIDE} />
      <path
        className="bs-lines"
        d={ALL.slice(1, SIDE)
          .map((i) => `M${i} 0V${SIDE}M0 ${i}H${SIDE}`)
          .join("")}
      />
      {ships.map(([one, i]) => (
        <Ship key={i} ship={one} i={i} sunk={sunk.includes(i)} {...ship?.(i)} />
      ))}
      {ALL.map((at) => {
        const [x, y] = xy(at);
        const shot = shots[at];
        return (
          shot && (
            <g
              key={at}
              className={`bs-shot ${shot}${at === last ? " last" : ""}`}
              transform={`translate(${x + 0.5} ${y + 0.5})`}
            >
              {shot === "hit" && (
                <path d="M0-.42.12-.16.36-.24.2 0 .4.18.12.16 0 .42-.12.16-.4.18-.2 0-.36-.24-.12-.16Z" />
              )}
              <circle r={shot === "hit" ? 0.12 : 0.16} />
              {at === last && <circle className="bs-ring" r="0.44" />}
            </g>
          )
        );
      })}
      {onShot &&
        ALL.map((at) => {
          const [x, y] = xy(at);
          const free = open && !shots[at];
          return (
            <Spot
              key={at}
              id={at}
              as="rect"
              className={`bs-square${free ? " free" : ""}${aim === at ? " aim" : ""}`}
              data-at={at}
              role="button"
              aria-disabled={!free}
              aria-label={t(`Shoot at ${nameOf(at)}`)}
              x={x}
              y={y}
              width="1"
              height="1"
              onClick={(e) =>
                free && onShot(at, e?.nativeEvent.pointerType === "touch")
              }
            />
          );
        })}
      {aim !== null && aim !== undefined && (
        <path
          className="bs-aim"
          d={`M${xy(aim)[0] + 0.5} 0V${SIDE}M0 ${xy(aim)[1] + 0.5}H${SIDE}`}
        />
      )}
      {children}
    </svg>
  );
}

// where each of a fleet's ships is, for Sea's `ships`
export const listed = (fleet) => (fleet ?? []).map((ship, i) => [ship, i]);
