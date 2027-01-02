import { useEffect, useRef, useState } from "react";
import { t } from "../../i18n";
import {
  useChangedAt,
  useHeard,
  useRoundEnd,
  useTable,
  useTok,
} from "../Table";
import { SIX, brought, nameAt, saysOf } from "../Table/Around";
import Round from "../Table/Round";
import { Level } from "../Table/Together";
import { TOGETHER } from "../Table/does";
import { useClock } from "../Table/useClock";
import { shown } from "../WordTiles/letters";
import {
  ASKED,
  REST_MS,
  ROUNDS,
  judge,
  marked,
  newGame,
  next,
  sumOf,
} from "./rules";
import "../Table/together.css";
import "./namecity.css";

// a page whose player's gone hands nothing in: on without it after this
const GRACE_MS = 4000;

// a seat's own sheet for the round, handed in, or nothing
const sheetAt = (map, game, s) => {
  const own = game && map.get(`does-${s}`);
  return own?.id === game?.id && own?.round === game?.round ? own : null;
};

// What you write, on this page alone till it's handed in: at your Done, or
// as the time's out
function Write({ game, left, hand }) {
  const [words, setWords] = useState(() => ASKED.map(() => ""));
  const form = useRef(null);
  const out = left === 0;
  useEffect(() => {
    if (out) hand(words);
  }, [out]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <form
      className="nc-form"
      ref={form}
      data-private=""
      onSubmit={(e) => {
        e.preventDefault();
        hand(words);
      }}
    >
      {ASKED.map((what, k) => (
        <label key={what}>
          <span>{t(what)}</span>
          <input
            value={words[k]}
            maxLength={24}
            autoFocus={k === 0}
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            lang={game.mode}
            enterKeyHint={k < ASKED.length - 1 ? "next" : "done"}
            onChange={(e) => setWords(words.with(k, e.target.value))}
            onKeyDown={(e) => {
              const all = form.current.querySelectorAll("input");
              if (e.key !== "Enter" || k === ASKED.length - 1) return;
              e.preventDefault();
              all[k + 1].focus();
            }}
          />
        </label>
      ))}
      <button>{t("Finished")}</button>
    </form>
  );
}

// everyone's words, what's asked down the side: a tap on another's strikes it
// out, or takes that back
function Words({ table, sheets, me, strike }) {
  const { game, seats } = table;
  const cells = marked(game, sheets);
  const cols = [...sheets.keys()].filter((s) => sheets[s]);
  return (
    <div className="nc-scroll">
      <table className="nc-words">
        <thead>
          <tr>
            <th />
            {cols.map((s) => (
              <th key={s}>{seats[s] ? nameAt(table, s) : "–"}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ASKED.map((what, k) => (
            <tr key={what}>
              <th>{t(what)}</th>
              {cols.map((s) => {
                const { word, struck, out, points } = cells[s][k];
                const mine = sheets[me]?.struck?.includes(`${s}/${k}`);
                return (
                  <td key={s}>
                    <button
                      className={out ? "out" : ""}
                      disabled={!sheets[me] || s === me || !word}
                      aria-pressed={!!mine}
                      title={s === me ? undefined : t("Strike it out")}
                      onClick={() => strike(`${s}/${k}`)}
                    >
                      <span>{word || "–"}</span>
                      <small>
                        {struck > 0 && !out && "✕".repeat(struck)} {points}
                      </small>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="nc-sum">
            <th />
            {cols.map((s) => (
              <td key={s}>+{sumOf(cells[s])}</td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// The room's İsim Şehir Hayvan: two to six, all writing at once
export default function NameCity() {
  // the sheets as they are when the round's closed (useTable reads the game
  // alone)
  const now = useRef({});
  const table = useTable("namecity", newGame, SIX, "tr", null, {
    ...TOGETHER,
    min: 2,
    hand: {
      over: (s) => s.turn !== null && s.phase === "judge",
      next: (s) => next(s, now.current.sheets, now.current.ids),
    },
  });
  const { game, map, seats, mine, live, check } = table;
  const sheets = seats.map((_, s) => sheetAt(map, game, s));
  now.current = { sheets, ids: seats.map((u) => u?.away ?? u?.id ?? null) };
  const me = mine[0];
  const writing = game?.turn === -1 && game.phase === "write";
  const own = me === undefined ? null : sheets[me];
  // the first one done starts the rest's minute
  const done = sheets.filter(Boolean).length;
  const first = useChangedAt(`${game?.id}/${game?.round}/${done > 0}`, live);
  const left = useClock(writing && done > 0, first, REST_MS, check.open);
  const all = seats.every((u, s) => !u || sheets[s]);
  const late =
    useClock(writing && done > 0, first, REST_MS + GRACE_MS, check.open) === 0;
  const over = writing && done > 0 && (all || late);
  useEffect(() => {
    if (!over || me === undefined) return;
    const g = map.get("game");
    if (g.id === game.id && g.phase === "write") map.set("game", judge(g));
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (sheet) =>
    map.set(`does-${me}`, { id: game.id, round: game.round, ...sheet });
  const strike = (at) => {
    const { words, struck } = own;
    put({
      words,
      struck: struck.includes(at)
        ? struck.filter((x) => x !== at)
        : [...struck, at],
    });
  };
  const tok = useTok();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind }) => (kind === "judge" ? roundEnd(true) : tok()),
    tok,
  );
  const points = game?.phase === "judge" && marked(game, sheets).map(sumOf);
  const last = game?.rows.at(-1);
  const listed = [...seats.keys()].filter((s) => seats[s] || game?.players[s]);
  return (
    <Round
      table={table}
      rest={game?.phase === "judge"}
      says={
        !game
          ? ""
          : game.turn === null
            ? saysOf(table)
            : game.phase === "judge"
              ? t("Strike out what's wrong")
              : left !== null
                ? t(`${left} seconds left`)
                : ""
      }
      info={(s) =>
        writing
          ? sheets[s] && { value: "✓", title: t("Finished") }
          : points && game.turn !== null
            ? brought(points[s])
            : game?.turn === null && brought(last.points[s])
      }
      sheet={
        game && {
          seats: listed,
          rows: game.rows.map(({ letter, points }, i) => ({
            key: i,
            label: shown(letter, game.mode),
            cells: listed.map((s) => points[s]),
          })),
          lead:
            game.score.some((v) => v !== game.score[0]) &&
            Math.max(...game.score),
        }
      }
      draws={{ area: ".nc-sheet" }}
      everyone={
        <Level
          table={table}
          label="Language"
          levels={{ tr: t("Turkish"), en: t("English") }}
        />
      }
    >
      <div className="pz" data-felt="">
        {game && (
          <div className="pz-paper nc-sheet">
            <header>
              <b className="nc-letter" key={game.round}>
                {shown(game.letter, game.mode)}
              </b>
              <small>
                {game.round}/{ROUNDS}
              </small>
            </header>
            {writing && !own ? (
              me === undefined ? (
                <p>{t("Everyone's writing")}</p>
              ) : (
                <Write
                  key={`${game.id}/${game.round}`}
                  game={game}
                  left={left}
                  hand={(words) => put({ words, struck: [] })}
                />
              )
            ) : writing ? (
              <p>{t("Waiting for the others")}</p>
            ) : (
              <Words table={table} sheets={sheets} me={me} strike={strike} />
            )}
          </div>
        )}
      </div>
    </Round>
  );
}
