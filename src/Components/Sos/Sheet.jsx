import { useState } from "react";
import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { useChangedAt } from "../Table";
import Spot, { useBoardKeys } from "../Table/Spot";
import { winsOf } from "../Table/match";
import Paper, { H, W } from "../TicTacToe/Paper";
import { line, ring, wob } from "../TicTacToe/ink";
import { N, undo, write } from "./rules";
import "./sos.css";
import "./sos.float.css";

// The squares on the paper (Paper.jsx), a tap on one the letter picked, in
// the ink of whoever wrote it, and a line through each S-O-S in its maker's
const CELL = 13.4;
const X0 = (W - CELL * N) / 2;
const Y0 = (H - CELL * N) / 2;
// as long as the ink takes: a letter, and the lines it makes (sos.css)
const INK_MS = 1000;
const INK = ["x", "o"];
const middle = (i) => [
  X0 + CELL * ((i % N) + 0.5),
  Y0 + CELL * (Math.floor(i / N) + 0.5),
];

// an S drawn by hand, from its top right round to its bottom left
function ess(x, y, r) {
  const p = (dx, dy) =>
    `${(x + dx * r + wob(0.25)).toFixed(1)} ${(y + dy * r + wob(0.25)).toFixed(1)}`;
  return `M${p(0.62, -0.72)}C${p(0.1, -1.25)} ${p(-0.95, -0.85)} ${p(-0.6, -0.3)}C${p(-0.35, 0.08)} ${p(0.75, 0)} ${p(0.68, 0.55)}C${p(0.55, 1.2)} ${p(-0.45, 1.15)} ${p(-0.7, 0.68)}`;
}

function Letter({ at, letter, seat, fresh }) {
  const [d] = useState(() => {
    const [x, y] = middle(at);
    return letter === "S" ? ess(x, y, CELL * 0.3) : ring(x, y, CELL * 0.28);
  });
  return (
    <g className={`tt-ink ${INK[seat]}${fresh ? " fresh" : ""}`}>
      <path className="so-letter" d={d} pathLength="1" />
    </g>
  );
}

function Made({ made: { seat, line: on }, fresh }) {
  const [d] = useState(() => {
    const [[x1, y1], [x2, y2]] = [middle(on[0]), middle(on[2])];
    const [dx, dy] = [(x2 - x1) * 0.14, (y2 - y1) * 0.14];
    return line(x1 - dx, y1 - dy, x2 + dx, y2 + dy, 0.5);
  });
  return (
    <g className={`tt-ink ${INK[seat]}${fresh ? " fresh" : ""}`}>
      <path className="so-made" d={d} pathLength="1" />
    </g>
  );
}

export default function Sheet({ state, table }) {
  const { live, mine, near, across, names, note, act, deal } = table;
  const { last, winner, cells, by, made } = state;
  const me = mine.includes(state.turn) ? state.turn : mine[0];
  const playing = me !== undefined && state.turn === me;
  const [letter, setLetter] = useState("S");
  useKey("s", playing && (() => setLetter("S")));
  useKey("o", playing && (() => setLetter("O")));
  const seenAt = useChangedAt(last.n, live);
  const fresh = Date.now() - seenAt < INK_MS;
  useBoardKeys(
    me !== undefined && state.turn !== null,
    N * Math.floor(N / 2) + Math.floor(N / 2),
  );
  const [grid] = useState(() =>
    Array.from({ length: N + 1 }, (_, i) => [
      line(X0 + CELL * i, Y0 - 1, X0 + CELL * i, H - Y0 + 1, 0.4),
      line(X0 - 1, Y0 + CELL * i, W - X0 + 1, Y0 + CELL * i, 0.4),
    ]).flat(),
  );
  const status =
    note ??
    (winner
      ? winsOf(state, names[winner.seat])
      : state.draw
        ? t("Draw")
        : me !== undefined && !playing
          ? t(`Waiting for ${names[state.turn]}`)
          : null);
  const back = state.back?.seat;
  const lately = last.kind === "write" ? last.made : 0;
  return (
    <Paper
      table={table}
      sheet={state.sheet}
      fresh={fresh && last.kind === "new"}
      status={status}
      back={back}
      onUndo={mine.includes(back) && (() => act(undo(state, back)))}
      next={state.turn === null && !note && deal}
      below={
        playing && (
          <div
            className={`so-pick ${INK[me]}${across && me !== near ? " over" : ""}`}
            role="radiogroup"
            aria-label={t("Letter")}
          >
            {["S", "O"].map((l) => (
              <button
                key={l}
                role="radio"
                aria-checked={l === letter}
                onClick={() => setLetter(l)}
              >
                {l}
              </button>
            ))}
          </div>
        )
      }
    >
      <g className="tt-grid">
        {grid.map((d) => (
          <path key={d} className="fine" d={d} />
        ))}
      </g>
      {cells.map(
        (l, i) =>
          l && (
            <Letter
              key={i}
              at={i}
              letter={l}
              seat={by[i]}
              fresh={fresh && last.at === i}
            />
          ),
      )}
      {made.map((m, i) => (
        <Made
          key={m.line.join()}
          made={m}
          fresh={fresh && i >= made.length - lately}
        />
      ))}
      {cells.map((l, i) => {
        const [x, y] = middle(i);
        return (
          <Spot
            key={i}
            id={i}
            as="rect"
            className={`tt-cell${playing && !l ? " open" : ""}`}
            data-cell={i}
            x={x - CELL / 2}
            y={y - CELL / 2}
            width={CELL}
            height={CELL}
            onClick={() => playing && act(write(state, me, i, letter))}
          />
        );
      })}
    </Paper>
  );
}
