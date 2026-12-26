import { useRef, useState } from "react";
import { useDrag } from "../../hooks/useDrag";
import { useKey } from "../../hooks/useKey";
import { useUpright } from "../Okey/constants";
import {
  Table,
  tell,
  useChangedAt,
  useHeard,
  useRoundEnd,
  useTable,
  useTok,
} from "../Table";
import Around, { SIX, brought, held, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Spot, { useBoardKeys } from "../Table/Spot";
import Start from "../Table/Start";
import { sheetOf } from "../PisYedili";
import { t } from "../../i18n";
import bot from "./bot";
import { place } from "./layout";
import {
  TILES,
  TO,
  closeSeat,
  dealNext,
  draw,
  fits,
  joinSeat,
  newGame,
  play,
  whyNoDraw,
} from "./rules";
import { Alone, Tile } from "./Tile";
import "./dominoes.css";
import "./dominoes.float.css";

const FOUR = SIX.slice(0, 4);
// a place to put a tile's side, at least this much of the board's
const REACH = 1 / 6;

// The line on the board, the last tile laid ringed, and where one of yours
// picked or dragged (`tile`) could go: itself, faint, at each end
function Line({ game, tile, fresh, onPut }) {
  const { line, last } = game;
  const { size, tiles } = place(line);
  const ends = tile === null ? [] : fits(game, tile);
  const big = Math.max(size * REACH, 2);
  return (
    <svg
      className="dm-board"
      viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
    >
      {tiles.map(({ tile, halves, x, y, turn }) => (
        <g key={tile} transform={`translate(${x} ${y})`} data-laid={tile}>
          <Tile
            halves={halves}
            turn={turn}
            className={[
              tile === last.tile && "dm-last",
              tile === last.tile && fresh && "dm-in",
            ]
              .filter(Boolean)
              .join(" ")}
          />
        </g>
      ))}
      {ends.map((end) => {
        const next = place([...line, { tile, end: line.length ? end : null }]);
        const at = next.tiles.find((p) => p.tile === tile);
        // laid, it may take a bigger board: here, by the one there is
        const k = size / next.size;
        const side = line.length ? big : size;
        return (
          <g key={end}>
            <g
              className="dm-would"
              transform={`translate(${at.x * k} ${at.y * k}) scale(${k})`}
            >
              <Tile halves={at.halves} turn={at.turn} />
            </g>
            <Spot
              id={`end-${end}`}
              as="rect"
              className="dm-end"
              data-end={end}
              role="button"
              aria-label={t(
                end ? "The line's right end" : "The line's left end",
              )}
              x={at.x * k - side / 2}
              y={at.y * k - side / 2}
              width={side}
              height={side}
              onClick={() => onPut(tile, end)}
            />
          </g>
        );
      })}
    </svg>
  );
}

// The line, and beside it (under it upright) the yard and your tiles. One
// tapped goes where it fits, one that fits both ends where's tapped next, or
// dragged there.
function Play({ table }) {
  const { game, mine, act } = table;
  const { hands, yard, last } = game;
  const me = mine.find((s) => hands[s]);
  // yours, or one you watch by its player's leave, only to be seen
  const hand = hands[me ?? table.watch.seat] ?? [];
  const open = me !== undefined && game.phase === "play";
  const yours = open && game.turn === me;
  const upright = useUpright();
  const fresh = useChangedAt(last.n, table.live) > 0;
  // the tile waiting for its end, till anything's played
  const [picked, setPicked] = useState(null);
  const chosen = yours && picked?.n === last.n ? picked.tile : null;
  const put = (tile, end) => act(play(game, me, tile, end));
  const tap = (tile) => {
    if (!yours) return;
    const ends = fits(game, tile);
    if (!ends.length) return tell("It fits neither end");
    const same = game.ends && game.ends[0] === game.ends[1];
    if (ends.length < 2 || same) return put(tile, ends[0]);
    setPicked(tile === chosen ? null : { tile, n: last.n });
  };
  const scene = useRef(null);
  const { drag, down, dragged } = useDrag({
    scene,
    at: "end",
    lift: () => {},
    drop: (tile, end) => yours && end !== null && put(tile, end),
  });
  const take = () => {
    if (!yours) return;
    const why = whyNoDraw(game, me);
    if (why) return tell(why);
    act(draw(game, me));
  };
  useKey("d", yours && take);
  useBoardKeys(open, `tile-${hand[0]}`);

  const over = game.phase === "over";
  const next = over && table.deal;
  useKey("n", next);
  const round = over && game.rows.at(-1);
  const passed = (last.passed ?? []).map((s) => nameAt(table, s)).join(", ");
  return (
    <>
      <div
        className="tb-middle"
        data-hint=""
        data-felt=""
        ref={(el) => {
          scene.current = el?.closest(".tb-around");
        }}
      >
        <Line
          game={game}
          tile={yours ? (drag?.pos ?? chosen) : null}
          fresh={fresh}
          onPut={put}
        />
      </div>
      <div className="tb-side dm-side" data-felt="">
        <div className="dm-says" data-felt="">
          <p>
            <b>
              {round && !game.winners
                ? t(
                    round.by === null
                      ? "Nobody wins the round"
                      : `${nameAt(table, round.by)} wins the round`,
                  )
                : saysOf(table)}
            </b>
            {passed && <span>{t(`${passed} passed`)}</span>}
          </p>
          {!over && (
            <Spot
              id="yard"
              as={yours ? "button" : "span"}
              className="dm-yard"
              aria-label={t("Draw a tile")}
              title={t("Tiles left to draw")}
              onClick={take}
            >
              <Alone halves={[0, 0]} className="dm-back" />
              <b>{yard.length}</b>
              {yours && <kbd>D</kbd>}
            </Spot>
          )}
        </div>
        {over ? (
          <>
            {/* what each had left */}
            <ul className="dm-left">
              {hands.map(
                (h, s) =>
                  h && (
                    <li key={s}>
                      <Face seat={s} name={nameAt(table, s)} />
                      {h.map((tile) => (
                        <Alone key={tile} upright halves={TILES[tile]} />
                      ))}
                    </li>
                  ),
              )}
            </ul>
            {next && (
              <NextTap className="tb-next-alone" table={table} onClick={next} />
            )}
          </>
        ) : (
          <div className="dm-hand" data-private="">
            {hand.map((tile) => (
              <Spot
                key={tile}
                id={`tile-${tile}`}
                data-tile={tile}
                className={[
                  yours && !fits(game, tile).length && "no",
                  tile === chosen && "picked",
                  drag?.pos === tile && "gone",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-label={TILES[tile].join("–")}
                disabled={me === undefined}
                onPointerDown={(e) => yours && down(e, tile)}
                onClick={() => !dragged.current && tap(tile)}
              >
                <Alone upright={upright} halves={TILES[tile]} />
              </Spot>
            ))}
          </div>
        )}
      </div>
      {drag && hand.includes(drag.pos) && (
        <div className="dm-ghost" style={{ left: drag.x, top: drag.y }}>
          <Alone halves={TILES[drag.pos]} />
        </div>
      )}
    </>
  );
}

// The room's Dominoes table (Table: its own Yjs map, the seats, ⋯), the
// rules' state in rules.js: two to four players, from a player's Start.
// Everyone's hand is in the room's state, shown only to its player, as at
// the Okey table.
export default function Dominoes() {
  const table = useTable("dominoes", newGame, FOUR, "100", bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: dealNext,
    },
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
    holds: (game, seat) => !!game.hands[seat],
  });
  const { game, seats, mine } = table;
  const tok = useTok();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    () => {
      tok();
      if (game.phase === "over" && game.turn !== null)
        roundEnd(game.rows.at(-1).by !== null);
    },
    tok,
  );
  const over = game?.phase === "over";
  const playing = !!game && mine.some((s) => game.hands[s]);
  return (
    <Table
      table={table}
      draws={{ area: ".dm-board" }}
      mark={(s) => <Face seat={s} name={seats[s] && nameAt(table, s)} />}
      // how many tiles each holds; a round over, what it won them
      info={(s) =>
        game?.hands[s] &&
        (over
          ? brought(game.rows.at(-1).points[s] ?? 0)
          : held(game.hands[s].length, t("Tiles in hand")))
      }
      sheet={game && sheetOf(game, Math.max)}
      everyone={
        table.setMode && (
          <label>
            <span>{t("Played to")}</span>
            <select
              value={table.mode}
              onChange={(e) => table.setMode(e.target.value)}
            >
              {TO.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )
      }
    >
      {(plate) => (
        <Around table={table} plate={plate} playing={playing} counts railed>
          {game ? (
            <Play table={table} />
          ) : (
            <>
              <div className="tb-middle" data-hint="" data-felt="">
                <div className="tb-lobby">
                  <Start table={table} />
                </div>
              </div>
              <div className="tb-side" data-felt="" />
            </>
          )}
        </Around>
      )}
    </Table>
  );
}
