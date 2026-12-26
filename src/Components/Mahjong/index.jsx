import { useState } from "react";
import { useKey } from "../../hooks/useKey";
import { t } from "../../i18n";
import { useCardSounds } from "../Cards/sounds";
import Felt from "../Cards/Felt";
import { seatColors, useBig } from "../Okey/constants";
import { useHeard, useRoundEnd, useTable, useTok } from "../Table";
import { SIX, brought, nameAt } from "../Table/Around";
import { tint } from "../Table/Face";
import Round from "../Table/Round";
import { useBoardKeys } from "../Table/Spot";
import { sheetOf } from "../PisYedili";
import Tile from "./Tile";
import bot from "./bot";
import {
  LEAST,
  ROUNDS,
  canClaim,
  claim,
  dealNext,
  discard,
  kong,
  kongs,
  newGame,
  pass,
  win,
  windOf,
  worth,
} from "./rules";
import "./mahjong.css";

const WINDS = ["East", "South", "West", "North"];
const FOUR = SIX.slice(0, 4);

const Tiles = ({ tiles, down, lit }) => (
  <span className="mj-set">
    {tiles.map((tile, i) => (
      <Tile
        key={tile}
        card={tile}
        // a hidden kong's outer two lie face down
        down={down && (i === 0 || i === 3)}
        className={tile === lit ? "lit" : ""}
      />
    ))}
  </span>
);

// a button of those under your hand, its number a key
function Act({ k, children, ...props }) {
  useKey(String(k), props.onClick);
  return (
    <button {...props}>
      {children}
      <kbd>{k}</kbd>
    </button>
  );
}

// a hand won: whose, all of it, and what it's worth
function Won({ table, row }) {
  const { game } = table;
  if (row.by === undefined)
    return <b className="cd-word">{t("No one won: the tiles ran out")}</b>;
  const held = game.hands[row.by].filter((tile) => tile !== row.tile);
  return (
    <div className="mj-won">
      <b className="cd-word">{t(`${nameAt(table, row.by)} wins the hand`)}</b>
      <div className="mj-line">
        <Tiles tiles={held} />
        <Tiles tiles={[row.tile]} lit={row.tile} />
        {game.melds[row.by].map((m) => (
          <Tiles key={m.at} tiles={m.tiles} />
        ))}
      </div>
      <p>
        {row.what.map(([what, faan]) => (
          <span key={what} className="cd-pill">
            {t(what)} <b>{faan}</b>
          </span>
        ))}
        <span className="cd-pill good">{t(`${row.faan} faan`)}</span>
      </p>
    </div>
  );
}

// what a seat has laid down
const Laid = ({ table, seat }) =>
  table.game.melds[seat].length > 0 && (
    <span
      className="mj-laid"
      style={{ "--seat": seatColors[tint(seat)] }}
      title={table.seats[seat] && nameAt(table, seat)}
    >
      {table.game.melds[seat].map((m) => (
        <Tiles key={m.at} tiles={m.tiles} down={m.hidden} />
      ))}
    </span>
  );

// The middle: what each has laid down (on a big table, before them), the tiles thrown in the order they
// were, the last one, which may be claimed, larger; your hand under them
function Board({ table }) {
  const { game, mine, act, check } = table;
  const { hands, river, phase, turn, wall, asked, drawn } = game;
  const me = mine[0];
  const viewer = me ?? table.watch.seat;
  const hand = hands[viewer] ?? [];
  const yours = me !== undefined && turn === me && !check.open;
  const throws = yours && phase === "play";
  const can = yours ? canClaim(game, me) : [];
  const ends = throws && worth(game, me);
  const fours = throws ? kongs(game, me) : [];
  // the tile just drawn at the end, apart from the rest
  const fresh = throws && drawn !== null ? drawn : null;
  const held =
    fresh === null ? hand : [...hand.filter((x) => x !== fresh), fresh];
  useBoardKeys(throws, fresh ?? hand[0]);
  const [picked, setPicked] = useState(null);
  // a finger's first tap lifts a tile, the second throws it: they're small
  const tap = (tile) => {
    if (!throws) return;
    if (matchMedia("(pointer: coarse)").matches && picked !== tile)
      return setPicked(tile);
    setPicked(null);
    act(discard(game, me, tile));
  };
  const names = { win: "Win", kong: "Kong", pung: "Pung", chow: "Chow" };
  const buttons = [
    ends && {
      key: "win",
      className: "main",
      onClick: () => act(win(game, me)),
      children: t("Win"),
    },
    ...fours.map((at) => ({
      key: `kong-${at}`,
      onClick: () => act(kong(game, me, at)),
      children: (
        <>
          {t("Kong")} <Tile card={at * 4} />
        </>
      ),
    })),
    ...can.map((c) => ({
      key: `${c.kind}-${c.at}`,
      className: c.kind === "win" ? "main" : "",
      onClick: () => act(claim(game, me, c)),
      children: (
        <>
          {t(names[c.kind])}
          {c.kind === "chow" && <Tiles tiles={c.tiles} />}
        </>
      ),
    })),
    can.length > 0 && {
      key: "pass",
      onClick: () => act(pass(game, me)),
      children: t("Pass"),
    },
  ].filter(Boolean);
  const over = phase === "over";
  const big = useBig();
  // those with something laid down, from whoever's after you
  const order = [1, 2, 3, 0].map((k) => ((viewer ?? 0) + k) % 4);
  const last = asked?.tile ?? river.at(-1)?.tile;
  return (
    <Felt
      cards={over ? [] : held}
      piece={Tile}
      wide={14}
      picked={throws ? picked : null}
      tap={throws ? tap : undefined}
      acts={
        !over &&
        me !== undefined && (
          <>
            {buttons.map(({ key, ...props }, i) => (
              <Act key={key} k={i + 1} {...props} />
            ))}
          </>
        )
      }
    >
      {!over && !big && (
        <div className="mj-line">
          {order.map((s) => (
            <Laid key={s} table={table} seat={s} />
          ))}
        </div>
      )}
      {over ? (
        <Won table={table} row={game.rows.at(-1)} />
      ) : (
        <div className="mj-river" data-felt="">
          {river.map(({ tile, seat }) => (
            <Tile
              key={tile}
              card={tile}
              className={!asked && tile === last ? "lit" : ""}
              style={{ "--seat": seatColors[tint(seat)] }}
            />
          ))}
          {asked && (
            <Tile
              card={asked.tile}
              className="asked"
              style={{ "--seat": seatColors[tint(asked.from)] }}
            />
          )}
          <span className="cd-pill mj-wall" title={t("Tiles left")}>
            <Tile down /> {wall.length}
          </span>
        </div>
      )}
    </Felt>
  );
}

// Mahjong at the table, for four (rules.js)
export default function Mahjong() {
  const table = useTable("mahjong", newGame, FOUR, "0.1", bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: dealNext,
    },
    lobby: true,
    holds: () => true,
  });
  const { game, mine } = table;
  const tok = useTok();
  const sound = useCardSounds();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind }) => {
      if (kind === "new") return sound.shuffle();
      if (["win", "none"].includes(kind))
        return game.turn !== null && roundEnd(kind === "win");
      if (kind !== "pass") tok();
    },
    tok,
  );
  const over = game?.phase === "over";
  const [least, rounds] = (table.mode ?? "0.1").split(".").map(Number);
  const pick = (label, value, values, set) => (
    <label>
      <span>{t(label)}</span>
      <select
        value={value}
        onChange={(e) => table.setMode(set(Number(e.target.value)))}
      >
        {values.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Round
      table={table}
      colours
      ring={(s) => game && !over && <Laid table={table} seat={s} />}
      acts
      draws={{ area: ".cd-felt" }}
      says={
        over && game.turn !== null
          ? ""
          : game?.phase === "ask" && mine.includes(game.turn)
            ? t("Claim it, or pass")
            : undefined
      }
      info={(s) =>
        game &&
        (over
          ? game.rows.at(-1).points[s] !== 0 &&
            brought(game.rows.at(-1).points[s])
          : {
              value: t(WINDS[windOf(game, s)]),
              title: t(windOf(game, s) ? "Their wind" : "Deals this hand"),
            })
      }
      sheet={game && sheetOf(game, Math.max)}
      everyone={
        table.setMode && (
          <>
            {pick("Least faan to win", least, LEAST, (n) => `${n}.${rounds}`)}
            {pick("Rounds", rounds, ROUNDS, (n) => `${least}.${n}`)}
          </>
        )
      }
      playing={mine.length > 0 && !!game}
    >
      {game && <Board table={table} />}
    </Round>
  );
}
