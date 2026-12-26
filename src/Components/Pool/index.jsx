import { useUpright } from "../Okey/constants";
import { t } from "../../i18n";
import { Table, useHeard, useTable, useTok } from "../Table";
import { Ball, Bed, Spot, cue, paint } from "../Table/Billiards";
import Shot, { CM, Spin, Strength, useShot } from "../Table/Shot";
import Stage from "../Table/Stage";
import { nearest } from "../Table/discs";
import bot from "./bot";
import {
  FAST,
  FOOT,
  HEAD,
  R,
  TABLE,
  eightTo,
  kindOf,
  leftOf,
  newGame,
  place,
  resign,
  shoot,
} from "./rules";
import "./pool.css";

const EDGE = 13;
const [W, H] = [TABLE.wide * CM, TABLE.high * CM];
const COLORS = [
  "#fdfbf3",
  "#f7c325",
  "#1d4fb8",
  "#d32f2f",
  "#5e35b1",
  "#ef6c00",
  "#1b7a3d",
  "#7b1f2b",
  "#1c1c1f",
];
const colorOf = (n) => COLORS[n > 8 ? n - 8 : n];

// the white has a red dot on every side, so its spin's seen
const Numbered = ({ n, face }) => (
  <Ball
    r={R * CM}
    color={colorOf(n)}
    caps={n > 8 ? COLORS[0] : null}
    count={n ? 2 : 6}
    face={face}
  >
    {n ? (
      <>
        <circle r="1.300" fill="#fdfbf3" />
        <text className="pl-number" y="0.620">
          {n}
        </text>
      </>
    ) : (
      <circle r="0.380" fill="#c62828" />
    )}
  </Ball>
);

const CLOTH = ["#23a88d", "#128068", "#0a4f41"];
const WOOD = ["#9a5a2e", "#6f3b1c", "#532a11", "#331707"];

// `lit`: the one pocket the 8 may go in, or null
const Felt = ({ lit }) => (
  <Bed wide={W} high={H} edge={EDGE} cloth={CLOTH} wood={WOOD}>
    <path className="pl-line" d={`M${HEAD.x * CM} 0V${H}`} />
    <Spot {...FOOT} />
    {TABLE.pockets.map(({ x, y, r }, i) => (
      <g key={i} transform={`translate(${x * CM} ${y * CM})`}>
        <circle
          className={`pl-ring${i === lit ? " lit" : ""}`}
          r={r * CM * 1.02}
        />
        <circle className="pl-pocket" r={r * CM * 0.86} />
      </g>
    ))}
  </Bed>
);

// where the aim starts: at the nearest ball that's theirs to hit
function firstAt({ balls, kinds, broken }, seat) {
  if (!broken || !balls[0]) return FOOT;
  const own = [...balls.keys()].filter(
    (n) => balls[n] && n && (!kinds || kindOf(n) === kinds[seat]),
  );
  return own.length ? nearest(TABLE, balls, 0, own) : balls[8];
}

// What's to know as a turn starts
function said(state, seat) {
  const { last, hand, kinds, broken } = state;
  if (hand) return t("Foul: the white's yours to place");
  if (last.kind === "new" || !broken) return t("Break");
  if (!kinds) return t("Any ball but the 8");
  if (eightTo(state, seat) !== null) return t("The 8, in the lit pocket");
  if (!leftOf(state, seat)) return t("The 8");
  return kinds[seat] === "solid" ? t("Yours: 1 to 7") : t("Yours: 9 to 15");
}

// the table before a game, racked once: not again each time it's drawn
const EMPTY = { ...newGame(null, []), turn: null };

// Pool, eight-ball, at the table for two (rules.js)
export default function Pool() {
  const table = useTable("pool", newGame, ["Red", "Blue"], "any", bot, {
    shows: (last) => last.ms ?? 0,
  });
  const { game, mine, live, act, showing, across, near } = table;
  const upright = useUpright();
  const state = game ?? EMPTY;
  const { turn } = state;
  const can = !showing && mine.includes(turn);
  const shot = useShot({
    room: table,
    table: TABLE,
    discs: state.balls,
    last: state.last,
    live,
    can,
    to: turn === null ? null : firstAt(state, turn),
    fast: FAST,
    spins: true,
    onShoot: (...shot) => act(shoot(state, turn, ...shot)),
    put: state.hand ? (x, y) => place(state, turn, x, y)?.balls : undefined,
    onPut: (x, y) => act(place(state, turn, x, y)),
  });
  const tok = useTok();
  useHeard(game?.last, ({ kind }) => kind === "new" && tok(), tok);
  return (
    <Table
      table={table}
      draws={{ area: ".sh-table" }}
      mark={(seat) => (
        <svg className="pl-kind" viewBox="-3.500 -3.500 7 7">
          {state.kinds ? (
            <Numbered n={state.kinds[seat] === "solid" ? 3 : 11} />
          ) : (
            <circle r="2.860" fill="none" stroke="currentColor" />
          )}
        </svg>
      )}
      info={(seat) =>
        state.kinds && { value: leftOf(state, seat), title: t("Balls left") }
      }
      end={
        mine.length > 0 &&
        turn !== null &&
        (() => act(resign(game, mine.includes(turn) ? turn : mine[0])))
      }
      ending="Resign"
      everyone={
        table.setMode && (
          <label>
            <span>{t("The 8 goes in across from your last ball")}</span>
            <input
              type="checkbox"
              checked={table.mode === "across"}
              onChange={(e) =>
                table.setMode(e.target.checked ? "across" : "any")
              }
            />
          </label>
        )
      }
    >
      <Stage
        table={table}
        state={
          showing ? { ...state, winner: null, turn: state.last.seat } : state
        }
        ratio={
          upright
            ? (H + EDGE * 2) / (W + EDGE * 2)
            : (W + EDGE * 2) / (H + EDGE * 2)
        }
        className="pl-board"
        says={showing || turn === null ? null : said(state, turn)}
        tool={(far) =>
          can &&
          (across && turn !== near) === far && (
            <>
              <Spin shot={shot} />
              <Strength shot={shot} />
            </>
          )
        }
      >
        <Shot
          shot={shot}
          edge={EDGE}
          turn={upright ? 90 : 0}
          disc={(n, face) => <Numbered n={n} face={face} />}
          paint={paint}
          tool={(power, spin) => cue(R * CM, power, spin)}
        >
          <Felt lit={showing || turn === null ? null : eightTo(state, turn)} />
        </Shot>
      </Stage>
    </Table>
  );
}
