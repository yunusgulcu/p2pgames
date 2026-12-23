import { useEffect, useRef, useState } from "react";
import { shuffle } from "lodash";
import { made } from "../../hooks/useStore";
import { opened, useKey } from "../../hooks/useKey";
import { tell, useChangedAt, useTok } from "../Table";
import { Face } from "../Table/Face";
import NextSign from "../Table/NextSign";
import TurnTime from "../Table/TurnTime";
import { t } from "../../i18n";
import { JOKER, shown, typed } from "./letters";
import {
  EMPTY,
  bonusOf,
  laid,
  middleOf,
  play,
  sizeOf,
  swap,
  whyNot,
  whyNotSwap,
} from "./rules";
import { Bag, Crossed, Letters, Tile } from "./Tile";
import { load } from "./words";

const LANGUAGES = [
  ["tr", "Turkish"],
  ["en", "English"],
  ["mixed", "Mixed"],
];
const BEFORE = {
  mode: null,
  board: EMPTY,
  bag: [],
  hands: [],
  moves: [],
  turn: null,
  last: {},
};
const NONE = {
  placed: [],
  cursor: null,
  picked: null,
  ask: null,
  out: null,
  wrong: [],
};
// how far a tile's dragged before it's a drag, not a tap, in px
const SLOP = 6;
// each arrow's way: along a row, down a column
const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const COLUMNS = "ABCDEFGHIJKLMNO";

export const nameAt = (table, s) =>
  table.seats[s]?.bot ? table.seats[s].name : table.names[s];

// The tiles of `hand` (their places in it) in the order this page has its
// rack in: what it still holds of `order`'s letters first, then the rest
function arranged(order, hand) {
  const left = hand.map((_, k) => k);
  const kept = order.flatMap((tile) => {
    const i = left.findIndex((k) => hand[k] === tile);
    return i < 0 ? [] : left.splice(i, 1);
  });
  return [...kept, ...left];
}

// the dictionary of the language played, null till it's come; none for a
// page that only watches
function useWords(mode) {
  const [got, setGot] = useState(null);
  useEffect(() => {
    if (!mode) return;
    let on = true;
    load(mode).then((dict) => on && setGot({ mode, dict }));
    return () => {
      on = false;
    };
  }, [mode]);
  return got?.mode === mode ? got.dict : null;
}

// The board, and beside it (under it upright) your rack. A tile goes down by
// a drag, by a tap on it and on a square, or by a tap on a square, then the
// word's letters, tapped or typed: a second tap on the square turns the word
// down the board, as ↓ does. A tap on a tile put down takes it back. All of
// it while the others play too, to be played on your turn.
// `late`: given the move that ends a turn out of time, the word on the board
// if it's one, or a pass.
export default function Play({ table, late }) {
  const { game, mine, act } = table;
  const state = game ?? BEFORE;
  const { mode, board, turn, last, moves } = state;
  const size = sizeOf(board);
  const middle = middleOf(board);
  const bonuses = bonusOf(board);
  const me = mine.find((s) => state.hands[s]);
  const on = me !== undefined && turn !== null;
  const yours = on && turn === me;
  const dict = useWords(table.seated && (game ? mode : table.mode));
  const tok = useTok();

  // yours, or one you watch by its player's leave, only to be seen
  const shows = me ?? table.watch.seat;
  const hand = state.hands[shows] ?? [];
  const [order, setOrder] = useState([]);
  const rack = arranged(order, hand);
  // What you're putting together, from your last turn to your next, so a
  // word can be tried while the others play: `placed`, { k, at, l, joker },
  // `k` the tile's place in your hand, back in the rack once someone else's
  // is on its square; `cursor`, the square the next letter goes on and which
  // way; `picked`, a tile tapped, to go where's tapped next; `ask`, a joker
  // waiting for its letter; `out`, tiles picked to swap, null while not
  // swapping; `wrong`, the squares of a word just refused
  const now = `${state.id}/${moves.filter((m) => m.seat === me).length}`;
  const [kept, setKept] = useState({});
  const move = on && kept.now === now ? kept : { ...NONE, now };
  const { picked, wrong } = move;
  const placed = move.placed.filter((p) => board[p.at] === null);
  const ask = placed.some((p) => p.k === move.ask) ? move.ask : null;
  const cursor = move.cursor && board[move.cursor.at] ? null : move.cursor;
  const out = yours ? move.out : null;
  const set = (part) =>
    setKept({ ...move, placed, cursor, wrong: [], ...part });

  const free = (at, down = placed) =>
    board[at] === null && !down.some((p) => p.at === at);
  // the next free square from `at`, `by` a step, or null past the edge
  const onFrom = (at, by, down) => {
    for (let i = at; ;) {
      const to = i + by;
      if (to < 0 || to >= board.length) return null;
      if (Math.abs(by) === 1 && Math.floor(to / size) !== Math.floor(i / size))
        return null;
      if (free(to, down)) return to;
      i = to;
    }
  };

  // your tile `k` on a square, a joker as `l`, or asking which
  const put = (k, at, l) => {
    const joker = hand[k] === JOKER;
    const down = [
      ...placed.filter((p) => p.k !== k),
      { k, at, l: joker ? l : hand[k], joker },
    ];
    const next =
      cursor?.at === at ? onFrom(at, cursor.down ? size : 1, down) : cursor?.at;
    tok();
    if (!yours) made("early");
    set({
      placed: down,
      picked: null,
      ask: joker && !l ? k : null,
      cursor: next == null ? null : { at: next, down: cursor.down },
    });
  };
  const back = (k) => {
    const { at } = placed.find((p) => p.k === k);
    set({
      placed: placed.filter((p) => p.k !== k),
      ask: null,
      cursor: cursor && { ...cursor, at },
    });
  };
  const settle = (l) =>
    set({
      placed: placed.map((p) => (p.k === ask ? { ...p, l } : p)),
      ask: null,
    });

  const tapSquare = (at) => {
    if (!on || out) return;
    const there = placed.find((p) => p.at === at);
    if (there) return back(there.k);
    if (!free(at)) return;
    if (picked !== null) return put(picked, at);
    made("square");
    set({
      cursor: { at, down: cursor?.at === at ? !cursor.down : !!cursor?.down },
    });
  };
  const tapTile = (k) => {
    if (!on) return;
    if (out) {
      const why = whyNotSwap(state);
      if (why) return tell(why);
      set({ out: out.includes(k) ? out.filter((x) => x !== k) : [...out, k] });
    } else if (cursor) put(k, cursor.at);
    else set({ picked: picked === k ? null : k });
  };
  const type = (letters) => {
    const left = (tile) =>
      hand.findIndex((x, k) => x === tile && !placed.some((p) => p.k === k));
    const l = letters.find((x) => left(x) >= 0);
    if (l) put(left(l), cursor.at);
    else if (left(JOKER) >= 0) put(left(JOKER), cursor.at, letters[0]);
  };

  // A tile dragged from the rack, or from where it was put down: along the
  // rack it moves the others over; to a square, it's put down; anywhere else,
  // it goes back. A finger's tile is held over it, so it shows.
  const [drag, setDrag] = useState(null);
  const dragged = useRef(false);
  const latest = useRef(null);
  latest.current = { on, out, free, put, back, placed, hand, rack };
  const grab = (e, k) => {
    dragged.current = false;
    if (!on || out || e.button > 0) return;
    const { clientX: x0, clientY: y0 } = e;
    const box = e.currentTarget.closest(".wt-table");
    const lift = e.pointerType === "touch" ? e.currentTarget.offsetHeight : 0;
    const under = (x, y, what) => {
      const el = document.elementFromPoint(x, y)?.closest(`[data-${what}]`);
      return el && box.contains(el) ? Number(el.dataset[what]) : null;
    };
    const slotAt = (ev) => under(ev.clientX, ev.clientY, "slot");
    const squareAt = (ev) =>
      slotAt(ev) === null ? under(ev.clientX, ev.clientY - lift, "at") : null;
    const onMove = (ev) => {
      if (
        !dragged.current &&
        Math.hypot(ev.clientX - x0, ev.clientY - y0) < SLOP
      )
        return;
      dragged.current = true;
      const { left, top } = box.getBoundingClientRect();
      setDrag({
        k,
        at: squareAt(ev),
        x: ev.clientX - left,
        y: ev.clientY - lift - top,
      });
      const { rack, hand } = latest.current;
      const to = rack.indexOf(slotAt(ev));
      if (to < 0 || rack[to] === k) return;
      const moved = rack.filter((x) => x !== k).toSpliced(to, 0, k);
      setOrder(moved.map((x) => hand[x]));
      made("rack");
    };
    const onUp = (ev) => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      setDrag(null);
      if (!dragged.current) return;
      // past the click, if any, that this pointerup sends
      setTimeout(() => (dragged.current = false));
      const it = latest.current;
      if (ev.type === "pointercancel" || !it.on || it.out || !it.hand[k])
        return;
      const at = squareAt(ev);
      const was = it.placed.find((p) => p.k === k);
      if (at !== null && it.free(at)) it.put(k, at, was?.l);
      else if (was && was.at !== at) it.back(k);
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
  };
  const click = (go) => () => !dragged.current && go();

  // the one button, by what's going on: play the word, swap what's picked,
  // or with nothing picked pass; and beside it the way out of that
  const ready = placed.length > 0 && placed.every((p) => p.l);
  const makes = ready ? laid(state, placed) : null;
  const lay = () => {
    if (!dict) return tell("The word list is still on its way");
    const why = whyNot(state, placed, dict.has);
    if (!why) return act(play(state, me, placed, dict.has));
    tell(why);
    // the words that aren't ones, shown on the board
    set({
      wrong: (makes.lines ?? []).filter((_, i) => !dict.has(makes.words[i])),
    });
  };
  late.current = (game, seat) =>
    (ready && dict && play(game, seat, placed, dict.has)) ||
    swap(game, seat, []);
  const change = () =>
    act(
      swap(
        state,
        me,
        out.map((k) => hand[k]),
      ),
    );
  const go = !yours ? null : out ? change : ready ? lay : null;
  const undo =
    on && (out || placed.length)
      ? () => set({ out: null, placed: [], picked: null, ask: null })
      : null;

  // Your keys, ahead of the table's own while the cursor's on the board, so
  // a K in a word doesn't knock: letters, the arrows, ⌫ the last tile back,
  // Enter to play, Esc to take it all back, then to leave the board
  const keys = useRef(null);
  keys.current = (e) => {
    if (!on) return;
    const letters = typed(e.key, mode);
    if (ask !== null) return letters.length && (() => settle(letters[0]));
    if (opened()) return;
    if (e.key === "Enter") return go;
    if (e.key === "Escape")
      return undo ?? (cursor && (() => set({ cursor: null })));
    if (out) return;
    if (e.key === "Backspace")
      return placed.length && (() => back(placed.at(-1).k));
    if (ARROWS[e.key]) {
      const [right, below] = ARROWS[e.key];
      const by = right + below * size;
      const down = !!below;
      if (cursor && cursor.down !== down)
        return () => set({ cursor: { ...cursor, down } });
      const at = cursor
        ? (onFrom(cursor.at, by) ?? cursor.at)
        : free(middle)
          ? middle
          : (onFrom(middle, by) ?? board.indexOf(null));
      return () => set({ cursor: { at, down } });
    }
    return cursor && letters.length && (() => type(letters));
  };
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]"))
        return;
      const press = keys.current(e);
      if (!press) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat || ARROWS[e.key] || e.key === "Backspace") press();
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, []);

  const over = !!game && turn === null;
  const next = over && table.deal;
  const start = !game && table.start;
  useKey("n", start || next);
  const { winners } = state;
  const said = (m) =>
    `${nameAt(table, m.seat)} +${m.points} ${m.words.map((w) => shown(w, mode)).join(", ")}`;
  const before = moves.at(-1);
  const best = moves.reduce(
    (a, m) => (m.points > (a?.points ?? 0) ? m : a),
    null,
  );
  // the last turn, or the game's best once it's over
  const did = over
    ? best && `★ ${said(best)}`
    : before &&
      (before.words?.length
        ? said(before)
        : t(
            `${nameAt(table, before.seat)} ${before.words ? "passed" : "swapped tiles"}`,
          ));
  const says = winners
    ? t(
        `${winners.map((s) => nameAt(table, s)).join(" & ")} ${winners.length > 1 ? "win" : "wins"}!`,
      )
    : yours
      ? t("Your turn")
      : game && t(`Waiting for ${nameAt(table, turn)}`);
  // a word someone else laid, seen laid, comes down a tile at a time
  const seen = useChangedAt(last.n, table.live) > 0;
  const fresh = seen && before && !mine.includes(before.seat) ? last.put : null;
  // what the word on the board is worth, by its last letter: yours as it
  // stands, else the last one laid
  const pointsAt = {
    ...(last.cells && !placed.length && { [last.cells.at(-1)]: before.points }),
    ...(makes?.lines && { [makes.lines[0].at(-1)]: makes.points }),
  };

  return (
    <>
      <div className="wt-middle" data-hint="" data-felt="">
        <div className={size > 13 ? "wt-board wt-big" : "wt-board"}>
          {board.map((tile, at) => {
            const mark = placed.find((p) => p.at === at);
            const lifted = drag && mark?.k === drag.k;
            const here = cursor?.at === at && !out;
            const face =
              tile ??
              (mark && !lifted && (mark.l ?? "") + (mark.joker ? JOKER : ""));
            return (
              <button
                key={at}
                data-at={at}
                className={[
                  "wt-square",
                  bonuses[at] && `b${bonuses[at]}`,
                  at === middle && "wt-star",
                  mark && "put",
                  last.cells?.includes(at) && "last",
                  here && "cursor",
                  drag?.at === at && free(at) && "drop",
                  wrong.some((line) => line.includes(at)) && "wrong",
                  fresh?.includes(at) && "fresh",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={fresh && { "--i": fresh.indexOf(at) }}
                aria-label={`${COLUMNS[at % size]}${Math.floor(at / size) + 1}${face ? ` ${shown(face[0], mode)}` : ""}`}
                onPointerDown={mark && ((e) => grab(e, mark.k))}
                onClick={click(() => tapSquare(at))}
              >
                {face ? (
                  <Tile tile={face} mode={mode} />
                ) : here ? (
                  <i className="wt-way">{cursor.down ? "↓" : "→"}</i>
                ) : at === middle ? (
                  "★"
                ) : (
                  t(bonuses[at])
                )}
                {pointsAt[at] !== undefined && !drag && (
                  // once the word's down
                  <em
                    className="wt-points"
                    style={{ "--i": mark ? 0 : (fresh?.length ?? 0) }}
                  >
                    {pointsAt[at]}
                  </em>
                )}
              </button>
            );
          })}
        </div>
        {!game && (
          <div className="wt-lobby">
            <div className="wt-languages">
              {LANGUAGES.map(([key, name]) => (
                <button
                  key={key}
                  className={key === table.mode ? "on" : undefined}
                  aria-current={key === table.mode}
                  disabled={!table.setMode}
                  onClick={() => table.setMode(key)}
                >
                  {t(name)}
                </button>
              ))}
            </div>
            {start ? (
              <button
                className="wt-start"
                aria-label={t("Start")}
                onClick={start}
              >
                {t("Start")}
                <kbd>N</kbd>
              </button>
            ) : (
              <p>{table.note}</p>
            )}
          </div>
        )}
      </div>
      {game && (
        <div className="wt-side" data-felt="">
          <div className="wt-said" data-felt="">
            <p>
              <b>{says}</b>
              {did && <span>{did}</span>}
            </p>
            {!over && <Bag left={state.bag.length} />}
            {yours && <TurnTime time={table.turnTime} />}
          </div>
          {/* where to ask, till you have */}
          {me === undefined &&
            !hand.length &&
            table.watch.players.length > 0 &&
            !table.watch.asked.length && (
              <small>{t("Ask to watch from ⋯")}</small>
            )}
          {over && (
            <>
              {/* what each had left, and what it cost or won them */}
              <ul className="wt-left">
                {state.hands.map(
                  (h, s) =>
                    h && (
                      <li key={s}>
                        <Face seat={s} name={nameAt(table, s)} />
                        {h.map((tile, k) => (
                          <Tile key={k} tile={tile} mode={mode} />
                        ))}
                        <b>
                          {state.ends[s] > 0
                            ? `+${state.ends[s]}`
                            : state.ends[s]}
                        </b>
                      </li>
                    ),
                )}
              </ul>
              {next && (
                <button
                  className="wt-next"
                  aria-label={t("Next game")}
                  aria-pressed={table.waits ? table.pressed : undefined}
                  onClick={next}
                >
                  <NextSign table={table} />
                </button>
              )}
            </>
          )}
          {!over && hand.length > 0 && (
            <>
              <div className="wt-rack" data-private="">
                {rack.map((k) => {
                  const tile = hand[k];
                  const gone = placed.some((p) => p.k === k) || drag?.k === k;
                  return (
                    <button
                      key={k}
                      className={[
                        gone && "gone",
                        (picked === k || out?.includes(k)) && "picked",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      data-tile={tile}
                      data-slot={k}
                      disabled={!on || placed.some((p) => p.k === k)}
                      aria-label={
                        tile === JOKER ? t("Joker") : shown(tile, mode)
                      }
                      aria-pressed={picked === k || !!out?.includes(k)}
                      onPointerDown={(e) => grab(e, k)}
                      onClick={click(() => tapTile(k))}
                    >
                      <Tile tile={tile} mode={mode} />
                    </button>
                  );
                })}
                {on && (
                  <button
                    className="wt-shuffle"
                    aria-label={t("Shuffle your tiles")}
                    title={t("Shuffle your tiles")}
                    onClick={() => setOrder(shuffle(hand))}
                  >
                    <Crossed />
                  </button>
                )}
              </div>
              {on && (
                <div className="wt-buttons">
                  <button className="wt-go" disabled={!go} onClick={go}>
                    {!out ? (
                      <>
                        {t("Play")} {makes?.points}
                      </>
                    ) : out.length ? (
                      `${t("Swap")} ${out.length}`
                    ) : (
                      t("Pass")
                    )}
                    {go && <kbd>↵</kbd>}
                  </button>
                  <button
                    disabled={!yours && !undo}
                    onClick={
                      undo ??
                      (() => set({ out: [], cursor: null, picked: null }))
                    }
                  >
                    {t(out ? "Cancel" : undo ? "Take back" : "Swap / Pass")}
                    {undo && <kbd>Esc</kbd>}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
      {/* not once the hand it came from is gone: a new game meanwhile */}
      {drag && hand[drag.k] && (
        <div className="wt-ghost" style={{ left: drag.x, top: drag.y }}>
          <Tile tile={hand[drag.k]} mode={mode} />
        </div>
      )}
      {ask !== null && (
        <Letters mode={mode} onPick={settle} onClose={() => back(ask)} />
      )}
    </>
  );
}
