import { useEffect } from "react";
import { useHeard, useRoundEnd, useTok } from ".";
import Round from "./Round";
import { finish } from "./does";
import { t } from "../../i18n";
import "./together.css";

// a page that made the last move gone before it said so: another says it
const GONE_MS = 1500;

// The table of a puzzle everyone solves at once (does.js), `children`
// its board: `board` as its rules read it from what's been done (`does`,
// useDoes), { did, done, hit: it's lost }, the end written once it is.
// `lost`: what's said then. The rest is Round's.
export default function Together({
  table,
  does,
  board,
  lost = "",
  children,
  ...props
}) {
  const { game, map, seats } = table;
  const { moves, open, me } = does;
  const tok = useTok();
  const ended = open && (board.done || !!board.hit);
  const last = moves.at(-1)?.seat === me;
  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(
      () => {
        const now = map.get("game");
        if (now?.id !== game.id || now.turn === null) return;
        const ids = seats.map((u) => u?.away ?? u?.id ?? null);
        map.set("game", finish(now, ids, board.did, board.done));
      },
      last ? 0 : GONE_MS,
    );
    return () => clearTimeout(timer);
  }, [ended, last]); // eslint-disable-line react-hooks/exhaustive-deps
  // everyone's moves heard, as they come
  const n = `${game?.id}/${moves.at(-1)?.n ?? 0}`;
  useHeard(game && { n }, () => tok(), tok);
  const roundEnd = useRoundEnd();
  useHeard(game?.last, ({ kind }) => kind === "lost" && roundEnd(false), tok);
  return (
    <Round
      table={table}
      colours
      says={
        !game || game.turn !== null
          ? ""
          : game.winners.length
            ? t("Solved!")
            : lost
      }
      info={(s) =>
        board.did[s] > 0 && { value: board.did[s], title: t("In this one") }
      }
      {...props}
    >
      {children}
    </Round>
  );
}

// the table's one setting for a puzzle, how hard or how big
export function Level({ table, label, levels }) {
  if (!table.setMode) return null;
  return (
    <label>
      <span>{t(label)}</span>
      <select
        value={table.mode}
        onChange={(e) => table.setMode(e.target.value)}
      >
        {Object.entries(levels).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
