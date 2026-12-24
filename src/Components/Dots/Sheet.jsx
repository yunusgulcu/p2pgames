import { Fragment, useState } from "react";
import { t } from "../../i18n";
import { useChangedAt } from "../Table";
import Spot, { useBoardKeys } from "../Table/Spot";
import { winsOf } from "../Table/match";
import Paper, { H, W } from "../TicTacToe/Paper";
import { line, wob } from "../TicTacToe/ink";
import { N, draw, placeOf, undo } from "./rules";
import "./dots.css";

// The dots on the paper (Paper.jsx), a tap between two of them a line in
// the ink of whoever drew it, a box closed scribbled over in it
const CELL = 16;
const X0 = (W - CELL * N) / 2;
const Y0 = (H - CELL * N) / 2;
// as long as the ink takes: a line, and the boxes it closes (dots.css)
const INK_MS = 1000;
const INK = ["x", "o"];
const at = (x, y) => [X0 + CELL * x, Y0 + CELL * y];

// a line's two dots
const endsOf = (i) => {
  const { x, y, down } = placeOf(i);
  return [at(x, y), down ? at(x, y + 1) : at(x + 1, y)];
};
const straight = (i) => `M${endsOf(i).join("L")}`;

function Line({ i, seat, fresh }) {
  const [d] = useState(() => line(...endsOf(i).flat(), 0.5));
  return (
    <g className={`tt-ink ${INK[seat]}${fresh ? " fresh" : ""}`}>
      <path className="db-line" d={d} pathLength="1" />
    </g>
  );
}

function Scribble({ box, seat, fresh }) {
  const [d] = useState(() => {
    const [x, y] = at(box % N, Math.floor(box / N));
    const points = Array.from({ length: 9 }, (_, k) => {
      const side = k % 2 ? CELL - 3 : 3;
      return `${(x + side + wob(0.8)).toFixed(1)} ${(y + 2.6 + (k * (CELL - 5.2)) / 8 + wob(0.4)).toFixed(1)}`;
    });
    return `M${points.join("L")}`;
  });
  return (
    <g className={`tt-ink ${INK[seat]}${fresh ? " fresh" : ""}`}>
      <path className="db-box" d={d} pathLength="1" />
    </g>
  );
}

// where a tap is a line's: out to the middles of the boxes beside it
function reachOf(i) {
  const { x, y, down } = placeOf(i);
  const ends = down
    ? [
        [x, y],
        [x + 0.5, y + 0.5],
        [x, y + 1],
        [x - 0.5, y + 0.5],
      ]
    : [
        [x, y],
        [x + 0.5, y - 0.5],
        [x + 1, y],
        [x + 0.5, y + 0.5],
      ];
  return ends.map(([x, y]) => at(x, y).join()).join(" ");
}

export default function Sheet({ state, table }) {
  const { live, mine, names, note, act, deal } = table;
  const { last, winner, lines, boxes } = state;
  const me = mine.includes(state.turn) ? state.turn : mine[0];
  const playing = me !== undefined && state.turn === me;
  const seenAt = useChangedAt(last.n, live);
  const fresh = Date.now() - seenAt < INK_MS;
  useBoardKeys(
    me !== undefined && state.turn !== null,
    lines.indexOf(null, Math.floor(lines.length / 4)),
  );
  const status =
    note ??
    (winner
      ? winsOf(state, names[winner.seat])
      : last.took?.length && !playing
        ? t(`${names[state.turn]} plays again`)
        : me !== undefined && !playing
          ? t(`Waiting for ${names[state.turn]}`)
          : null);
  const back = state.back?.seat;
  return (
    <Paper
      table={table}
      sheet={state.sheet}
      fresh={fresh && last.kind === "new"}
      status={status}
      back={back}
      onUndo={mine.includes(back) && (() => act(undo(state, back)))}
      next={state.turn === null && !note && deal}
    >
      {boxes.map(
        (seat, box) =>
          seat !== null && (
            <Scribble
              key={box}
              box={box}
              seat={seat}
              fresh={fresh && !!last.took?.includes(box)}
            />
          ),
      )}
      {lines.map((seat, i) => (
        <Fragment key={i}>
          <Spot
            id={i}
            as="polygon"
            className={`db-reach${playing && seat === null ? ` open ${INK[me]}` : ""}`}
            data-line={i}
            points={reachOf(i)}
            onClick={() => playing && act(draw(state, me, i))}
          />
          <path className="db-would" d={straight(i)} />
        </Fragment>
      ))}
      {lines.map(
        (seat, i) =>
          seat !== null && (
            <Line key={i} i={i} seat={seat} fresh={fresh && last.at === i} />
          ),
      )}
      {Array.from({ length: (N + 1) ** 2 }, (_, k) => {
        const [cx, cy] = at(k % (N + 1), Math.floor(k / (N + 1)));
        return <circle key={k} className="db-dot" cx={cx} cy={cy} r="1.3" />;
      })}
    </Paper>
  );
}
