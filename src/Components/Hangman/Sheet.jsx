import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { tell, useChangedAt } from "../Table";
import { winsOf } from "../Table/match";
import Paper from "../TicTacToe/Paper";
import { line, ring } from "../TicTacToe/ink";
import { shown } from "../WordTiles/letters";
import { opened, useKey } from "../../hooks/useKey";
import NextTap from "../Table/NextTap";
import {
  LONG,
  guess,
  isWord,
  letterOf,
  lettersOf,
  small,
  think,
  whyNot,
  wrong,
} from "./rules";
import "./hangman.css";

const INK_MS = 700;
// the gallows, then the man a line at a time: his head, body, arms and legs
const gallows = () => [
  line(18, 66, 52, 66),
  line(27, 66, 27, 10),
  line(27, 10, 62, 10),
  line(27, 20, 37, 10),
  line(62, 10, 62, 18, 0.4),
];
const man = () => [
  ring(62, 24, 6),
  line(62, 30.5, 62, 48),
  line(62, 35, 53, 42),
  line(62, 35, 71, 42),
  line(62, 48, 54, 60),
  line(62, 48, 70, 60),
];

// The word its thinker types, theirs alone to see
// `list`: at a public table, the words it can be (null till they've come)
function Think({ state, put, list }) {
  const [text, setText] = useState("");
  const { mode } = state;
  return (
    <form
      className="hm-think"
      data-private=""
      onSubmit={(e) => {
        e.preventDefault();
        const word = small(text, mode);
        if (list === null) return tell("The word list is still on its way");
        const why =
          whyNot(state, word) ??
          (list && !isWord({ mode, word }, list.has)
            ? `${shown(word, mode)} isn't in the word list`
            : null);
        if (why) tell(why);
        else put(text);
      }}
    >
      <input
        aria-label={t("Your word")}
        placeholder={t("Your word")}
        value={text}
        maxLength={LONG}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        spellCheck="false"
        lang={mode}
        onChange={(e) => setText(e.target.value)}
      />
      <button>{t("Ready")}</button>
    </form>
  );
}

export default function Sheet({ state, table, list }) {
  const { live, mine, names, note, act, deal } = table;
  const { word, tried, thinks, turn, winner, last, mode } = state;
  const me = mine.includes(turn) ? turn : null;
  const thinking = me !== null && !word;
  const guessing = me !== null && !!word;
  const missed = wrong(state);
  const fresh = useChangedAt(last.n, live) > Date.now() - INK_MS;
  const [drawn] = useState(() => ({ gallows: gallows(), man: man() }));
  const over = turn === null && !!winner;
  // the thinker sees it, and everyone once it's over
  const knows = over || mine.includes(thinks);
  const letters = [...(word ?? "")];
  const wide = Math.min(8, 88 / Math.max(letters.length, 1));
  const left = 50 - (wide * letters.length) / 2;
  // in the letters' place, the man left in sight
  const next = over && !note && deal;
  useKey("n", next);
  const put = (l) => {
    if (guessing && l && !tried.includes(l)) act(guess(state, turn, l));
  };
  useEffect(() => {
    if (!guessing) return;
    const onKey = (e) => {
      if (opened() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target.closest?.("input, textarea, select")) return;
      const l = [...e.key].length === 1 && letterOf(e.key, mode);
      if (!l) return;
      // before a letter's own key at every table (R, K, M)
      e.stopImmediatePropagation();
      put(l);
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  });
  const status =
    note ??
    (winner
      ? winsOf(state, names[winner.seat])
      : thinking
        ? t("Think of a word for the other")
        : guessing
          ? t("Find the word, a letter at a time")
          : mine.length || !word
            ? t(`Waiting for ${names[turn]}`)
            : null);
  return (
    <div className="hm-scene" data-felt="">
      <Paper
        table={table}
        sheet={state.sheet}
        fresh={fresh && last.kind === "new"}
        status={status}
        below={
          thinking && (
            <Think
              key={`think-${state.sheet}`}
              state={state}
              list={list}
              put={(text) => act(think(state, turn, text))}
            />
          )
        }
      >
        <g className="tt-ink x">
          {drawn.gallows.map((d) => (
            <path key={d} d={d} pathLength="1" />
          ))}
        </g>
        {drawn.man.slice(0, missed.length).map((d, i) => (
          <g
            key={d}
            className={`tt-ink o${fresh && !last.hit && i === missed.length - 1 ? " fresh" : ""}`}
          >
            <path d={d} pathLength="1" />
          </g>
        ))}
        {letters.map((l, i) => {
          const x = left + wide * (i + 0.5);
          const has = tried.includes(l);
          return (
            <g key={i}>
              <path
                className="hm-dash"
                d={`M${x - wide * 0.36} 85H${x + wide * 0.36}`}
              />
              {(has || knows) && (
                <text
                  className={`hm-letter${has ? "" : " kept"}`}
                  x={x}
                  y="82.5"
                  fontSize={wide * 1.05}
                  data-private={has || over ? undefined : ""}
                >
                  {shown(l, mode)}
                </text>
              )}
            </g>
          );
        })}
        <text className="hm-missed" x="50" y="96">
          {missed.map((l) => shown(l, mode)).join("  ")}
        </text>
      </Paper>
      <div className="hm-keys">
        {over
          ? next && (
              <NextTap
                table={table}
                onClick={next}
                className="tb-next-alone hm-next"
              />
            )
          : lettersOf(mode).map((l) => (
              <button
                key={l}
                className={
                  tried.includes(l) ? (word.includes(l) ? "hit" : "miss") : ""
                }
                disabled={!guessing || tried.includes(l)}
                onClick={() => put(l)}
              >
                {shown(l, mode)}
              </button>
            ))}
      </div>
    </div>
  );
}
