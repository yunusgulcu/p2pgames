import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { Undo } from ".";
import { winsOf } from "./match";
import NextTap from "./NextTap";
import "./stage.css";
import "./stage.float.css";

// A board for two on the felt, `children`, as big as fits, `ratio` its width
// over its height: under it a word for the players (`says`, or whose turn it
// is, or who's won) and Undo for whoever played last (`undo(seat)`: the game
// with it taken back); face to face on one device, the same over it, turned
// to the one across; `tool(far)`: what's played with, beside the word. The
// game over, the board glows, and a tap on it starts the next. `className`: its frame's.
export default function Stage({
  table,
  state,
  says,
  undo,
  tool,
  ratio = 1,
  className = "",
  children,
}) {
  const { game, mine, near, across, names, note, act, deal } = table;
  const { winner, turn, back } = state;
  // a round of it (`hand`) over, the next to come
  const rest = turn !== null && state.phase === "over";
  const over = (turn === null || rest) && !note;
  const next = over && deal;
  useKey("n", next);
  const waits = mine.length > 0 && turn !== null && !mine.includes(turn);
  const said =
    note ??
    (winner
      ? winsOf(state, names[winner.seat])
      : rest
        ? says
        : game && over
          ? t("Draw")
          : waits
            ? t(`Waiting for ${names[turn]}`)
            : says);
  const strip = (far) => (
    <div className={`tb-strip${far ? " over" : ""}`} data-felt="">
      {said && <p>{said}</p>}
      {tool?.(far)}
      {undo &&
        back &&
        mine.includes(back.seat) &&
        (across && back.seat !== near) === far && (
          <Undo className="tb-back" onClick={() => act(undo(back.seat))} />
        )}
    </div>
  );
  return (
    <div
      className={`tb-stage${across ? " across" : ""}`}
      style={{ "--ratio": ratio }}
      data-felt=""
    >
      {across && strip(true)}
      <div className={`tb-board ${className}${next ? " ready" : ""}`}>
        {children}
        {next && <NextTap table={table} onClick={next} />}
      </div>
      {strip(false)}
    </div>
  );
}
