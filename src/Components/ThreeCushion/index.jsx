import { useUpright } from "../Okey/constants";
import { t } from "../../i18n";
import { Table, useHeard, useRoundEnd, useTable, useTok } from "../Table";
import { Ball, Bed, Spot, cue, paint } from "../Table/Billiards";
import Shot, { CM, Spin, Strength, useShot } from "../Table/Shot";
import Stage from "../Table/Stage";
import bot from "./bot";
import {
  FAST,
  FOOT,
  HEAD,
  R,
  RED,
  TABLE,
  TO,
  against,
  newGame,
  resign,
  shoot,
} from "./rules";
import "./threecushion.css";

const EDGE = 15;
const [W, H] = [TABLE.wide * CM, TABLE.high * CM];
// each ball, and the dots on it that show it spin
const COLORS = [
  ["#fbf8ee", "#c62828"],
  ["#ffc928", "#c62828"],
  ["#d3222a", "#fff3e0"],
];
const CLOTH = ["#2f86c9", "#1a62a3", "#0d3a68"];
const WOOD = ["#7a3324", "#4e1b12", "#35100a", "#1c0704"];

const Dotted = ({ n, face }) => (
  <Ball r={R * CM} color={COLORS[n][0]} count={6} face={face}>
    <circle r="0.620" fill={COLORS[n][1]} />
  </Ball>
);

const Felt = () => (
  <Bed wide={W} high={H} edge={EDGE} cloth={CLOTH} wood={WOOD}>
    {[HEAD, { x: TABLE.wide / 2, y: HEAD.y }, FOOT].map((at) => (
      <Spot key={at.x} {...at} />
    ))}
  </Bed>
);

// the cushions counted on the way to the second ball, the first three
const counts =
  ({ from, k, vx, vy }) =>
  (path) => {
    const first = path.find(({ at }) => at >= 0)?.at;
    const second = path.findIndex(({ at }) => at >= 0 && at !== first);
    return (second < 0 ? path : path.slice(0, second))
      .filter(({ at }) => at < 0)
      .slice(against(from[k], vx, vy))
      .slice(0, 3)
      .map(({ x, y, f }, i) => ({ x, y, f, n: i + 1 }));
  };

// What's to know as a turn starts
function said({ last, opening, run }) {
  if (opening) return t("The red first");
  if (last.made) return t(run > 1 ? `Point! ${run} in a row` : "Point!");
  if (last.met === 2) return t(`Only ${last.rails} cushions`);
  return null;
}

// Three-cushion billiards at the table for two (rules.js)
export default function ThreeCushion() {
  const table = useTable(
    "threecushion",
    newGame,
    ["White", "Yellow"],
    null,
    bot,
    { shows: (last) => last.ms ?? 0 },
  );
  const { game, mine, live, act, showing, across, near } = table;
  const upright = useUpright();
  const state = game ?? { ...newGame(null, []), turn: null };
  const { turn, last, balls } = state;
  const can = !showing && mine.includes(turn);
  const shot = useShot({
    room: table,
    table: TABLE,
    discs: balls,
    last,
    live,
    k: turn ?? 0,
    can,
    to: turn === null ? null : balls[RED],
    fast: FAST,
    spins: true,
    onShoot: (...shot) => act(shoot(state, turn, ...shot)),
  });
  const tok = useTok();
  const roundEnd = useRoundEnd();
  useHeard(game?.last, ({ kind }) => kind === "new" && tok(), tok);
  useHeard(game?.winner && !showing ? { n: last.n } : undefined, () =>
    roundEnd(true),
  );
  // the point's told once it's seen made
  const before = (seat) =>
    state.points[seat] - Number(showing && !!last.made && last.seat === seat);
  return (
    <Table
      table={table}
      draws={{ area: ".sh-table" }}
      mark={(seat) => (
        <svg className="tc-ball" viewBox="-3.500 -3.500 7 7">
          <Dotted n={seat} />
        </svg>
      )}
      info={(seat) =>
        game && {
          value: `${before(seat)}/${TO}`,
          title: t("Points in this game"),
        }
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
        state={showing ? { ...state, winner: null, turn: last.seat } : state}
        ratio={
          upright
            ? (H + EDGE * 2) / (W + EDGE * 2)
            : (W + EDGE * 2) / (H + EDGE * 2)
        }
        className="tc-board"
        says={showing || turn === null ? null : said(state)}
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
          disc={(n, face) => <Dotted n={n} face={face} />}
          paint={paint}
          tool={(power, spin) => cue(R * CM, power, spin)}
          trail={(k) => COLORS[k][0]}
          counts={last.kind === "shot" ? counts(last) : undefined}
        >
          <Felt />
        </Shot>
      </Stage>
    </Table>
  );
}
