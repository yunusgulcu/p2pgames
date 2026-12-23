import { useEffect, useState } from "react";
import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { Table, useHeard, useTable, useTok } from "../Table";
import Around, { SIX, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import { useBoardKeys } from "../Table/Spot";
import { winsOf } from "../Table/match";
import Lay from "./Lay";
import Sea, { listed, nameOf } from "./Sea";
import bot from "./bot";
import {
  SIDE,
  anyFleet,
  fire,
  laying,
  newGame,
  place,
  resign,
  sunkOf,
} from "./rules";
import "./seabattle.css";
import "./seabattle.float.css";

const TWO = SIX.slice(0, 2);
const EMPTY = {
  fleets: [null, null],
  shots: TWO.map(() => Array(SIDE * SIDE).fill(null)),
  last: { n: 0, kind: "new" },
  turn: null,
};

// What happened last, in a few words: a shot, where, and what it did
function did({ last }, table) {
  if (last.kind !== "shot") return null;
  const what = last.sunk !== null ? "sunk" : last.hit ? "hit" : "miss";
  return `${nameAt(table, last.seat)}: ${nameOf(last.at)}, ${t(what)}`;
}

// The room's Amiral battı table: the other's sea in the middle to shoot at,
// your own beside it. Your fleet's laid on your page alone till you're
// ready; then it's in the room's state as a hand is at the Okey table, and
// drawn only on your page. Someone watching sees both seas, no ships.
export default function SeaBattle() {
  const [fleet, setFleet] = useState(anyFleet);
  const table = useTable("seabattle", newGame, TWO, null, bot, {
    // out of time laying them: they go in as they lie
    timeOut: (game, seat) =>
      laying(game) ? place(game, seat, fleet) : bot.play(game, seat),
  });
  const { game, seats, mine, act } = table;
  const state = game ?? EMPTY;
  const me = mine[0];
  const [ready, setReady] = useState(null); // the game it's ready for
  const [aimed, setAim] = useState(null);
  const tok = useTok();
  useHeard(
    game?.last,
    ({ kind, hit, sunk }) => {
      if (kind !== "shot") return;
      tok();
      if (hit) setTimeout(tok, 140);
      if (sunk !== null) setTimeout(tok, 280);
    },
    tok,
  );
  const over = !!game && game.turn === null;
  const lays = !!game && !over && me !== undefined && !game.fleets[me];
  const yours = !!game && game.turn === me;
  // ready before the other: laid once it's this one's turn to
  const isReady = lays && ready === game.id;
  useEffect(() => {
    if (isReady && yours) act(place(game, me, fleet));
  });
  const shoots = yours && !laying(game);
  // not one the turn's clock has shot at meanwhile
  const aim =
    shoots && aimed !== null && !state.shots[1 - me][aimed] ? aimed : null;
  const shoot = (at) => {
    setAim(null);
    act(fire(game, me, at));
  };
  // a finger covers a square and more: its tap aims, the same square again
  // or Fire shoots; a mouse shows its square first
  const onShot = (at, touched) =>
    touched && aim !== at ? setAim(at) : shoot(at);
  const plays = !!game && !over && me !== undefined && !laying(game);
  useBoardKeys(plays, 44);
  const next = over && table.deal;
  const say = lays && !isReady ? () => setReady(game.id) : null;
  const mix = lays && !isReady ? () => setFleet(anyFleet()) : null;
  useKey("n", next);
  useKey("Enter", say);
  useKey("s", mix);
  // the sea in the middle: the other's; to someone watching, the second's
  const there = me === undefined ? 1 : 1 - me;
  const sea = (seat) => {
    const { last } = state;
    const all = listed(state.fleets[seat]);
    const sunk = game ? sunkOf(game, seat) : [];
    const seen = seat === me || over;
    return {
      ships: seen ? all : all.filter(([, i]) => sunk.includes(i)),
      sunk,
      shots: state.shots[seat],
      last: last.kind === "shot" && last.seat !== seat ? last.at : null,
    };
  };
  const says = !game
    ? table.note
    : over
      ? winsOf(game, table.names[game.winner.seat])
      : lays
        ? isReady
          ? t(`Waiting for ${nameAt(table, 1 - me)}`)
          : t("Lay your ships")
        : saysOf(table);
  return (
    <Table
      table={table}
      secret
      end={mine.length > 0 && !!game && !over && (() => act(resign(game, me)))}
      ending="Resign"
      draws={{ area: ".bs-sea" }}
      mark={(s) => <Face seat={s} name={seats[s] && nameAt(table, s)} />}
      info={(s) => ({
        value: game ? sunkOf(game, 1 - s).length : 0,
        title: t("Ships sunk"),
      })}
    >
      {(plate) => (
        <Around table={table} plate={plate} playing={!!game && !!mine.length}>
          <div className="tb-middle" data-hint="" data-felt="">
            {lays ? (
              <Lay fleet={fleet} setFleet={setFleet} ready={isReady} />
            ) : (
              <Sea
                className={`bs-sea${shoots ? " open" : ""}`}
                {...sea(there)}
                aim={aim}
                open={shoots}
                onShot={plays ? onShot : null}
              />
            )}
          </div>
          <div className="tb-side tb-says bs-side" data-felt="">
            <div className="bs-words">
              <p>
                <b>{says}</b>
              </p>
              {game && <p>{did(game, table)}</p>}
              {lays && (
                <div className="bs-buttons">
                  <button disabled={!mix} onClick={mix}>
                    {t("Shuffle")}
                    <kbd>S</kbd>
                  </button>
                  <button
                    className="go"
                    disabled={!say}
                    aria-label={t("Ready")}
                    onClick={say}
                  >
                    {t("Ready")}
                    <kbd>↵</kbd>
                  </button>
                </div>
              )}
              {aim !== null && (
                <div className="bs-buttons">
                  <button className="go" onClick={() => shoot(aim)}>
                    {t("Fire")} {nameOf(aim)}
                  </button>
                </div>
              )}
              {next && (
                <NextTap
                  className="tb-next-alone"
                  table={table}
                  onClick={next}
                />
              )}
            </div>
            {!lays && (
              <Sea
                className="bs-sea own"
                data-private={me === undefined ? undefined : ""}
                {...sea(1 - there)}
              />
            )}
          </div>
        </Around>
      )}
    </Table>
  );
}
