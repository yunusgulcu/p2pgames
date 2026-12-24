import { useEffect, useRef, useState } from "react";
import { Undo, tell, useChangedAt } from "../Table";
import { t } from "../../i18n";
import { useDrag } from "../../hooks/useDrag";
import { useHolds } from "../../hooks/useHolds";
import { useEscape, useKey } from "../../hooks/useKey";
import { made } from "../../hooks/useStore";
import { useWake } from "../../hooks/useWake";
import * as checkers from "./rules";
import "./checkers.css";
import NextTap from "../Table/NextTap";
import Spot, { useBoardKeys } from "../Table/Spot";
import { winsOf } from "../Table/match";

// The back of the backgammon case: a board of eight by eight, walnut and
// ash, the backgammon checkers on it (backgammon.css) and each player's
// word and Undo at their side of it (checkers.css lays them out). Each sees their own pieces at the bottom.
const COLOR = ["white", "black"];
// as long as a piece takes to slide (checkers.css)
const SLIDE_MS = 400;

const { colOf, rowOf } = checkers;

// the square `i`'s column and row as `viewer` sees the board
const spot = (i, viewer) =>
  viewer === 0 ? [colOf(i), rowOf(i)] : [7 - colOf(i), 7 - rowOf(i)];

// a side of the board: its player's word and Undo
function Side({ far, over, said, onUndo, children }) {
  return (
    <div
      className={`ck-side${far ? " far" : ""}${over ? " over" : ""}`}
      data-felt=""
    >
      {children}
      {said && <p className="ck-said">{said}</p>}
      {onUndo && <Undo className="ck-undo" onClick={onUndo} />}
    </div>
  );
}

const disc = (p) => ({
  className: `bg-checker ${COLOR[p.seat]}${p.king ? " king" : ""}`,
});

// The game on its board (`table`, Table's useTable): the seat to move taps
// a piece and where it goes, or drags it there, a hop at a time, jumping on
// while it must;
// the turn is its mover's to take back till the other moves; once it's
// over, a tap on the board starts the next game.
// Another game of the same squares (Chess) has its own `rules`, with
// `plans(state, from)` where a move can be picked while the other's to move:
// this page's alone, made as the turn comes if it still can be, let go by a
// tap anywhere else, Escape or an Undo; `draw`, a
// piece as it's drawn, { className, children }; `lit(i)`, a square's class;
// `beside(seat)`, what's at a seat's side; and `Asks`, what a move that
// needs a choice is asked by ({ seat, over, pick(choice), close }).
export default function Board({
  state,
  table,
  rules = checkers,
  draw = disc,
  lit,
  beside,
  Asks,
}) {
  const { hop, movable, targets, undo, whyNot } = rules;
  const { live, mine, near, far, across, names, note, act, deal } = table;
  const me = mine.includes(state.turn) ? state.turn : mine[0];
  const playing = me !== undefined && state.turn === me;
  const away = (seat) => across && seat !== near;
  const [picked, setPicked] = useState(null);
  const from = playing ? movable(state) : [];
  const waits = !!rules.plans && !playing && mine.length && state.turn !== null;
  const yours = (i) => state.cells[i]?.seat === me;
  // mid-jump, or the only piece that can go, it's picked already
  const up = !state.jumping && from.includes(picked) ? picked : null;
  const sel = !playing
    ? waits && picked !== null && yours(picked)
      ? picked
      : null
    : state.jumping
      ? state.jumping.at
      : (up ?? (from.length === 1 ? from[0] : null));
  const held = useHolds(table, up);
  const goes = (i) => (waits ? rules.plans(state, i) : targets(state, i));
  const to = sel === null ? [] : goes(sel);

  // pieces slide only for a hop seen happen, and are simply in place once
  // they have, or when the game arrives or the board turns
  const movedAt = useChangedAt(state.last.n, live);
  const sliding = Date.now() - movedAt < SLIDE_MS;
  useWake(sliding ? movedAt + SLIDE_MS : null);

  // a move waiting for its choice, while the game stands as it did
  const [asked, setAsked] = useState(null);
  const asks = playing && asked?.n === state.last.n ? asked : null;
  const go = (from, to, choice) => {
    act(hop(state, me, from, to, choice));
    setPicked(null);
    setAsked(null);
  };
  // the move planned for the next turn, in this game; a pawn's on the last
  // row makes a queen
  const [plan, setPlan] = useState(null);
  const planned = plan?.game === table.game?.id ? plan : null;
  useEffect(() => {
    if (!planned || !playing || table.check.open) return;
    setPlan(null);
    if (targets(state, planned.from).includes(planned.to))
      go(planned.from, planned.to);
  }, [planned, playing, table.check.open]); // eslint-disable-line react-hooks/exhaustive-deps
  const forget = () => {
    setPicked(null);
    setPlan(null);
  };
  useEscape(waits && (planned || sel !== null) ? forget : null);
  // the piece on `from` sent to `to`, where it can go there
  const send = (from, to) => {
    if (!goes(from).includes(to)) return false;
    if (waits) {
      made("plan");
      setPicked(null);
      setPlan({ from, to, game: table.game.id });
    } else if (rules.promotes?.(state, from, to))
      setAsked({ from, to, n: state.last.n });
    else go(from, to);
    return true;
  };
  const tap = (i) => {
    if (sel !== null && send(sel, i)) return;
    if (waits) {
      setPlan(null);
      setPicked(yours(i) && i !== sel ? i : null);
    }
    if (!playing) return;
    if (from.includes(i)) {
      setPicked(i === sel ? null : i);
    } else {
      const why = yours(i)
        ? whyNot(state, i)
        : sel !== null && whyNot(state, sel, i);
      if (why) tell(why, away(me));
    }
  };
  const scene = useRef();
  const { drag, down, dragged } = useDrag({
    scene,
    at: "at",
    lift: (i) => {
      setPlan(null);
      setPicked(i);
    },
    drop: (i, on) => {
      setPicked(null);
      if (on === null || on === i || !yours(i) || send(i, on) || !playing)
        return;
      const why = whyNot(state, i, on);
      if (why) tell(why, away(me));
    },
  });

  const over = state.turn === null && state.last.kind !== "new";
  const said = state.winner
    ? winsOf(state, names[state.winner.seat])
    : state.draw
      ? t(state.draw === true ? "Draw" : state.draw)
      : (note ?? (state.check != null && state.turn !== null && t("Check!")));
  const back = state.back?.seat;
  const canUndo = mine.includes(back) && state.turn !== null;
  useKey("n", over && deal);
  useBoardKeys(me !== undefined && state.turn !== null, sel ?? from[0] ?? 0);
  const side = (seat, isFar) => (
    <Side
      far={isFar}
      over={away(seat)}
      // what's said is for both: the far side's copy only face to face
      said={(!isFar || across) && said}
      onUndo={
        canUndo && back === seat
          ? () => {
              act(undo(state, back));
              forget();
            }
          : null
      }
    >
      {beside?.(seat)}
    </Side>
  );

  const squares = [];
  const pieces = [];
  state.cells.forEach((p, i) => {
    const [x, y] = spot(i, near);
    const dark = (rowOf(i) + colOf(i)) % 2 === 1;
    squares.push(
      <Spot
        key={i}
        id={i}
        className={`ck-square${dark ? " dark" : ""}${to.includes(i) ? " target" : ""}${i === planned?.from || i === planned?.to ? " planned" : ""}${lit?.(i) ?? ""}`}
        style={{ "--x": x, "--y": y }}
        data-at={i}
        aria-label={String.fromCharCode(97 + colOf(i)) + (8 - rowOf(i))}
        onPointerDown={(e) =>
          (waits ? yours(i) : from.includes(i)) && down(e, i)
        }
        onClick={() => !dragged.current && tap(i)}
      />,
    );
    if (!p) return;
    const { className, children } = draw(p);
    const cls = [
      className,
      (i === sel || (!playing && i === held)) && "picked",
      sel === null && from.includes(i) && "movable",
      drag?.pos === i && "ck-dragged",
    ];
    // its middle under the pointer, in squares
    const q = drag?.pos === i && scene.current.clientWidth / 8;
    const [left, top] = q
      ? [drag.x / q - 0.46, drag.y / q - 0.46]
      : [x + 0.04, y + 0.04];
    pieces.push(
      <div
        key={p.id}
        className={cls.filter(Boolean).join(" ")}
        style={{ "--x": left, "--y": top }}
      >
        {children}
      </div>,
    );
  });
  // in the same order every time: a piece moved in the page doesn't slide
  pieces.sort((a, b) => a.key - b.key);

  return (
    <div className="ck-scene">
      {side(far, true)}
      <div className={`ck-board${sliding ? " sliding" : ""}`}>
        <div className="ck-squares" ref={scene}>
          {squares}
          {pieces}
        </div>
        {asks && (
          <Asks
            seat={me}
            over={away(me)}
            pick={(choice) => go(asks.from, asks.to, choice)}
            close={() => {
              setPicked(null);
              setAsked(null);
            }}
          />
        )}
        {over && deal && <NextTap table={table} onClick={deal} />}
      </div>
      {side(near, false)}
    </div>
  );
}
