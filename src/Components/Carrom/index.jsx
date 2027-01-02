import { t } from "../../i18n";
import { Table, useHeard, useRoundEnd, useTable, useTok } from "../Table";
import { brought } from "../Table/Around";
import Shot, { CM, Strength, useShot } from "../Table/Shot";
import Stage from "../Table/Stage";
import { nearest } from "../Table/discs";
import bot from "./bot";
import {
  ENDS,
  FAST,
  LINE,
  PIECE,
  STRIKER,
  TABLE,
  colorFor,
  colorOf,
  leftOf,
  newGame,
  next,
  place,
  resign,
  shoot,
} from "./rules";
import "./carrom.css";

const EDGE = 6;
const W = TABLE.wide * CM;
const MID = W / 2;

function Piece({ n }) {
  const r = (n ? PIECE.r : STRIKER.r) * CM;
  return (
    <>
      <circle className="cr-shade" cx="0.15" cy="0.25" r={r} />
      <g className={`cr-piece ${colorOf(n) ?? "striker"}`}>
        <circle r={r} />
        <circle r={r * 0.72} className="cr-rim" />
        <circle r={r * 0.3} className="cr-rim" />
      </g>
      <circle r={r} fill="url(#cr-round)" />
    </>
  );
}

// one side's line, its two red ends, and the arrow to the pocket
const Side = ({ turn }) => {
  const [a, b] = ENDS.map((x) => x * CM);
  const y = LINE[0] * CM;
  const r = PIECE.r * CM;
  return (
    <g transform={`rotate(${turn} ${MID} ${MID})`}>
      <path d={`M${a} ${y - r}H${b}M${a} ${y + r}H${b}`} />
      {[a, b].map((x) => (
        <g key={x}>
          <circle cx={x} cy={y} r={r} className="cr-end" />
          <circle cx={x} cy={y} r={r * 0.65} className="cr-red" />
        </g>
      ))}
      <path d="M6.500 6.500L20 20M20 20l-2.600 -0.600M20 20l-0.600 -2.600" />
    </g>
  );
};

const Wood = () => (
  <>
    <defs>
      <radialGradient id="cr-round" cx="0.35" cy="0.3" r="0.8">
        <stop offset="0" stopColor="#fff" stopOpacity="0.4" />
        <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.35" />
      </radialGradient>
      <radialGradient id="cr-light" cx="0.45" cy="0.4" r="0.75">
        <stop offset="0" stopColor="#f5d9a6" />
        <stop offset="1" stopColor="#dcae6d" />
      </radialGradient>
      <linearGradient id="cr-wood" x2="0.6" y2="1">
        <stop offset="0" stopColor="#7d4524" />
        <stop offset="0.5" stopColor="#552c15" />
        <stop offset="1" stopColor="#331808" />
      </linearGradient>
      {/* the frame's shade over the board's edge */}
      <filter id="cr-soft" x="-5%" y="-5%" width="110%" height="110%">
        <feGaussianBlur stdDeviation="1" />
      </filter>
    </defs>
    <rect
      className="cr-frame"
      x={-EDGE}
      y={-EDGE}
      width={W + EDGE * 2}
      height={W + EDGE * 2}
      rx="3"
    />
    <rect className="cr-ply" width={W} height={W} />
    <path
      className="cr-edge"
      d={`M-3 -3H${W + 3}V${W + 3}H-3zM0.300 1V${W - 0.2}H${W - 0.2}V1z`}
    />
    <g className="cr-lines">
      {[0, 90, 180, 270].map((turn) => (
        <Side key={turn} turn={turn} />
      ))}
      <circle cx={MID} cy={MID} r="8.500" />
      <circle cx={MID} cy={MID} r="7.800" />
      <circle cx={MID} cy={MID} r={PIECE.r * CM} className="cr-red" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path
          key={a}
          className="cr-petal"
          transform={`rotate(${a} ${MID} ${MID})`}
          d={`M${MID} ${MID - 1.8}q1.300 -2.800 0 -5.600q-1.300 2.800 0 5.600`}
        />
      ))}
    </g>
    {TABLE.pockets.map(({ x, y, r }, i) => (
      <circle
        key={i}
        className="cr-pocket"
        cx={x * CM}
        cy={y * CM}
        r={r * CM}
      />
    ))}
  </>
);

// the aim starts at the nearest of theirs
function firstAt(state, seat) {
  const { discs } = state;
  const own = [...discs.keys()].filter(
    (n) => discs[n] && colorOf(n) === colorFor(state, seat),
  );
  return discs[0] && nearest(TABLE, discs, 0, own);
}

function said({ last, queen, turn }) {
  if (queen && !queen.covered) return t("Cover the queen");
  if (last.foul && last.seat !== turn) return t("Foul: the striker went in");
  return null;
}

// Carrom at the table for two (rules.js)
export default function Carrom() {
  const table = useTable("carrom", newGame, ["White", "Black"], null, bot, {
    hand: { over: (s) => s.phase === "over" && s.turn !== null, next },
    shows: (last) => last.ms ?? 0,
    matches: false, // its score is the board's points
  });
  const { game, mine, live, act, showing, across, near, names } = table;
  const state = game ?? { ...newGame(null, []), turn: null };
  const { turn } = state;
  const rest = state.phase === "over";
  const can = !showing && !rest && mine.includes(turn);
  const shot = useShot({
    room: table,
    table: TABLE,
    discs: state.discs,
    last: state.last,
    live,
    can,
    to: turn === null ? null : firstAt(state, turn),
    fast: FAST,
    onShoot: (vx, vy) => act(shoot(state, turn, vx, vy)),
    put: turn === null ? undefined : (x) => place(state, turn, x)?.discs,
    onPut: (x) => act(place(state, turn, x)),
  });
  const tok = useTok();
  const roundEnd = useRoundEnd();
  useHeard(game?.last, ({ kind }) => kind === "new" && tok(), tok);
  // a board's end; the game's own applause is Table's
  useHeard(
    showing ? undefined : game?.last,
    () => rest && !game.winner && roundEnd(true),
  );
  const took = !showing && (rest || state.winner) && state.took;
  return (
    <Table
      table={table}
      draws={{
        area: ".sh-table",
        sent: { by: near },
        turn: (spot) => (spot.by === near ? spot : { x: -spot.x, y: -spot.y }),
      }}
      mark={(seat) => (
        <svg className="cr-kind" viewBox="-2 -2 4 4">
          <Piece n={colorFor(state, seat) === "white" ? 1 : 10} />
        </svg>
      )}
      info={(seat) =>
        took?.seat === seat
          ? brought(took.points)
          : game && { value: leftOf(state, seat), title: t("Pieces left") }
      }
      end={
        mine.length > 0 &&
        turn !== null &&
        (() => act(resign(game, mine.includes(turn) ? turn : mine[0])))
      }
      ending="Resign"
    >
      <Stage
        table={table}
        state={
          showing
            ? { ...state, winner: null, phase: "play", turn: state.last.seat }
            : state
        }
        className="cr-board"
        says={
          showing || turn === null
            ? null
            : rest
              ? t(`${names[took.seat]} takes the board`)
              : said(state)
        }
        tool={(far) =>
          can && (across && turn !== near) === far && <Strength shot={shot} />
        }
      >
        <Shot
          shot={shot}
          edge={EDGE}
          turn={near === 1 ? 180 : 0}
          disc={(n) => <Piece n={n} />}
        >
          <Wood />
        </Shot>
      </Stage>
    </Table>
  );
}
