import { useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { t } from "../../i18n";
import { PUBLIC_SECONDS } from "../../publicRooms";
import { seatColors } from "../Okey/constants";
import { holdTouch, letGo } from "../holdTouch";
import { useChangedAt, useHeard, useRoundEnd, useTable } from "../Table";
import { SIX, brought, nameAt, saysOf } from "../Table/Around";
import { tint } from "../Table/Face";
import Round from "../Table/Round";
import { Level } from "../Table/Together";
import { TOGETHER, inOrder } from "../Table/does";
import { useClock } from "../Table/useClock";
import { shown } from "../WordTiles/letters";
import { usePen } from "../TicTacToe/ink";
import { sheetOf } from "../PisYedili";
import {
  DRAW_MS,
  choose,
  close,
  foundBy,
  isIt,
  isWord,
  newGame,
  next,
  seenAs,
  skips,
} from "./rules";
import "../Table/together.css";
import "./drawguess.css";
import "./drawguess.float.css";

const INKS = ["#26221c", "#c62828", "#1565c0", "#2e7d32", "#f9a825", "#8d5a2b"];
const RUBBER = "#fffdf8";
// the paper, in hundredths of its height
const [W, H] = [133, 100];
// a line still being drawn is sent to the others this often at most
const SEND_MS = 70;
// the drawer's page gone as the time's out: another closes it after this
const GRACE_MS = 3000;
const WORDS_KEPT = 40;

const pathOf = (points) =>
  points.length > 2
    ? `M${points[0]} ${points[1]}L${points.slice(2).join(" ")}`
    : `M${points[0]} ${points[1]}l0.01 0`;
const Line = ({ line: { ink, points } }) => (
  <path
    d={pathOf(points)}
    stroke={ink}
    strokeWidth={ink === RUBBER ? 7 : 1.5}
  />
);

// What's drawn, a line a key in the table's map (`ink-<k>`: { of: the turn's,
// ink, points }), `ink` how many there are, `wet` the one being drawn: a line
// more never sends the rest again
function useInk(map, of) {
  const head = map.get("ink");
  const count = head?.of === of ? head.count : 0;
  const lines = Array.from({ length: count }, (_, k) => map.get(`ink-${k}`));
  const wet = map.get("wet");
  return {
    lines: lines.filter((l) => l?.of === of),
    wet: wet?.of === of && wet.points ? wet : null,
    add: (line) =>
      map.doc.transact(() => {
        map.set(`ink-${count}`, { of, ...line });
        map.set("ink", { of, count: count + 1 });
        map.set("wet", { of });
      }),
    send: (line) => map.set("wet", { of, ...line }),
    back: () => count && map.set("ink", { of, count: count - 1 }),
    clear: () => map.set("ink", { of, count: 0 }),
  };
}

function Sheet({ ink, draws, guess, children }) {
  const paper = useRef(null);
  const [own, setOwn] = useState(null);
  const [pen, setPen] = useState(INKS[0]);
  const down = (e) => {
    if (!draws || e.button > 0) return;
    const at = (ev) => {
      const r = paper.current.getBoundingClientRect();
      const n = (v, most) =>
        Math.round(Math.min(Math.max(v, 0), most) * 10) / 10;
      return [
        n(((ev.clientX - r.left) / r.width) * W, W),
        n(((ev.clientY - r.top) / r.height) * H, H),
      ];
    };
    let points = at(e);
    let sent = 0;
    setOwn({ ink: pen, points });
    const move = (ev) => {
      const [x, y] = at(ev);
      if (Math.hypot(x - points.at(-2), y - points.at(-1)) < 0.6) return;
      points = [...points, x, y];
      setOwn({ ink: pen, points });
      if (Date.now() - sent < SEND_MS) return;
      sent = Date.now();
      ink.send({ ink: pen, points });
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      letGo();
      ink.add({ ink: pen, points });
      setOwn(null);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    holdTouch();
  };
  return (
    <div className={`dg-side${guess ? " guesses" : ""}`}>
      <div className="pz-paper dg-paper">
        <svg
          ref={paper}
          className={draws ? "draws" : ""}
          viewBox={`0 0 ${W} ${H}`}
          onPointerDown={down}
        >
          {ink.lines.map((line, k) => (
            <Line key={k} line={line} />
          ))}
          {(own ?? (!draws && ink.wet)) && <Line line={own ?? ink.wet} />}
        </svg>
        {children}
      </div>
      {guess}
      {draws && (
        <div className="dg-pens">
          {[...INKS, RUBBER].map((c) => (
            <button
              key={c}
              className={c === RUBBER ? "rubber" : ""}
              style={{ "--ink": c }}
              aria-label={c === RUBBER ? t("Rub out") : t("Pencil")}
              aria-pressed={c === pen}
              onClick={() => setPen(c)}
            />
          ))}
          <button
            className="word"
            aria-label={t("Undo")}
            title={t("Undo")}
            disabled={!ink.lines.length}
            onClick={ink.back}
          >
            ↶
          </button>
          <button
            className="word"
            aria-label={t("Clear")}
            title={t("Clear")}
            disabled={!ink.lines.length}
            onClick={ink.clear}
          >
            🗑
          </button>
        </div>
      )}
    </div>
  );
}

function Guess({ onGuess }) {
  const [text, setText] = useState("");
  return (
    <form
      className="dg-guess"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onGuess(text.trim());
        setText("");
      }}
    >
      <input
        value={text}
        maxLength={24}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        spellCheck="false"
        enterKeyHint="send"
        aria-label={t("What is it?")}
        placeholder={t("What is it?")}
        onChange={(e) => setText(e.target.value)}
      />
    </form>
  );
}

// The room's Draw and guess, two to six
export default function DrawGuess() {
  const ids = useRef([]);
  const table = useTable("drawguess", newGame, SIX, "tr", null, {
    ...TOGETHER,
    min: 2,
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: (s) => next(s, ids.current),
    },
  });
  const { game, map, seats, mine, live, act, check } = table;
  ids.current = seats.map((u) => u?.away ?? u?.id ?? null);
  const of = `${game?.id}/${game?.drawn}`;
  const ink = useInk(map, of);
  const me = mine[0];
  const drawer = me !== undefined && game?.turn === me;
  const drawing = game?.phase === "draw";
  const began = useChangedAt(drawing ? of : null, live);
  // what each has written this turn, on their own page's word
  const guesses = inOrder(
    seats.map((_, s) => {
      const own = map.get(`does-${s}`);
      return own?.id === of ? own.list : [];
    }),
  );
  const found = drawing ? foundBy(game, guesses) : [];
  const guessers = seats.filter((u, s) => u && s !== game?.turn).length;
  const all = guessers > 0 && found.length >= guessers;
  const left = useClock(drawing && !check.open, began, DRAW_MS);
  const late = useClock(drawing, began, DRAW_MS + GRACE_MS) === 0;
  const ended = drawing && (drawer ? all || left === 0 : late);
  useEffect(() => {
    if (ended && me !== undefined) act(close(map.get("game"), guesses));
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps
  const skip = skips(game, ids.current, me);
  useEffect(() => {
    if (skip) act(next(map.get("game"), ids.current));
  }, [skip]); // eslint-disable-line react-hooks/exhaustive-deps
  // at a public table nobody waits long for a word to be picked
  const picking = table.open && game?.phase === "pick" && drawer;
  const asked = useChangedAt(picking ? of : null, live);
  useClock(picking && !check.open, asked, PUBLIC_SECONDS * 1000, () => {
    table.stand();
    toast(t("Your time ran out: sit down to play on"), { id: "idle" });
  });
  const guess = (text) => {
    const own = map.get(`does-${me}`);
    const list = own?.id === of ? own.list : [];
    const n = (guesses.at(-1)?.n ?? 0) + 1;
    const more = [...list, { n, text }].slice(-WORDS_KEPT);
    map.set(`does-${me}`, { id: of, list: more });
  };
  const scratch = usePen();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind }) =>
      kind === "over"
        ? roundEnd(game.rows.at(-1).points.some(Boolean))
        : scratch("x"),
    () => scratch("o"),
  );
  useHeard({ n: `${of}/${found.length}` }, () => found.length && scratch("o"));
  const knows = !game?.word || drawer || !drawing || found.includes(me);
  const round = game?.phase === "over" && game.rows.at(-1);
  // yours found it: seen by all, but not the word
  const seen = guesses.slice(-6);
  return (
    <Round
      table={table}
      colours
      says={
        !game || game.turn === null
          ? saysOf(table)
          : round
            ? t(`It was ${shown(round.word, game.mode)}`)
            : game.phase === "pick"
              ? drawer
                ? ""
                : t(`${nameAt(table, game.turn)} is picking a word`)
              : drawer
                ? t("Draw it, no letters")
                : t(`${nameAt(table, game.turn)} draws`)
      }
      info={(s) =>
        round && game.turn !== null
          ? brought(round.points[s])
          : found.includes(s) && { value: "✓", title: t("Found it") }
      }
      sheet={game && sheetOf(game, Math.max)}
      draws={{ area: ".dg-paper" }}
      everyone={
        <Level
          table={table}
          label="Language"
          levels={{ tr: t("Turkish"), en: t("English") }}
        />
      }
      beside={
        game &&
        game.turn !== null && (
          <>
            {left !== null && <b className="dg-left">{left}</b>}
            <ul className="dg-said">
              {seen.map(({ seat, text, n }) => {
                const right = isIt(game, text);
                return (
                  <li key={`${n}/${seat}`} className={right ? "right" : ""}>
                    <b style={{ background: seatColors[tint(seat)] }}>
                      {nameAt(table, seat)}
                    </b>{" "}
                    {/* a stranger's only if it's a word there is to draw */}
                    {right
                      ? "✓"
                      : !table.open || isWord(game, text)
                        ? text
                        : "…"}
                  </li>
                );
              })}
            </ul>
          </>
        )
      }
    >
      <div className="pz" data-felt="">
        {game && (
          <Sheet
            key={of}
            ink={ink}
            draws={drawer && drawing}
            guess={
              drawing &&
              me !== undefined &&
              !drawer &&
              !found.includes(me) && <Guess onGuess={guess} />
            }
          >
            {game.word && (
              <p className={`dg-word${knows ? "" : " hidden-word"}`}>
                {knows
                  ? shown(game.word, game.mode)
                  : seenAs(game, DRAW_MS - (left ?? DRAW_MS / 1000) * 1000)
                      .map((l) => shown(l, game.mode))
                      .join(" ")}
              </p>
            )}
            {game.phase === "pick" && drawer && (
              <div className="dg-pick">
                <p>{t("Pick one to draw")}</p>
                {game.words.map((w) => (
                  <button key={w} onClick={() => act(choose(game, me, w))}>
                    {shown(w, game.mode)}
                  </button>
                ))}
              </div>
            )}
          </Sheet>
        )}
      </div>
    </Round>
  );
}
