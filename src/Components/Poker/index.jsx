import { useEffect, useState } from "react";
import { useKey } from "../../hooks/useKey";
import { useHeard, useTable } from "../Table";
import { SIX, nameAt, saysOf } from "../Table/Around";
import Round from "../Table/Round";
import { Chips } from "../Table/Chips";
import { useCardSounds } from "../Cards/sounds";
import Felt, { Row } from "../Cards/Felt";
import { sheetOf } from "../PisYedili";
import { t } from "../../i18n";
import bot from "./bot";
import { HANDS, kindOf, valueOf } from "./hands";
import {
  call,
  closeSeat,
  dealNext,
  fold,
  joinSeat,
  newGame,
  potOf,
  raise,
  raiseOf,
  toCall,
} from "./rules";
import "./poker.css";

const nameOf = (cards) => t(HANDS[kindOf(valueOf(cards))]);

// Fold, check or call, and how much to raise to: slid, or the pot's half, all
// of it, or everything
function Acts({ game, seat, act }) {
  const range = raiseOf(game, seat);
  const due = Math.min(toCall(game, seat), game.score[seat]);
  const top = Math.max(...game.bets);
  const [to, setTo] = useState(range?.[0] ?? 0);
  useEffect(() => setTo(range?.[0] ?? 0), [game.last.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const clamp = (n) => Math.min(Math.max(Math.round(n), range[0]), range[1]);
  const pot = potOf(game) + due;
  const goes = {
    f: () => act(fold(game, seat)),
    c: () => act(call(game, seat)),
    b: () => act(raise(game, seat, to)),
  };
  useKey("f", goes.f);
  useKey("c", goes.c);
  useKey("b", range && goes.b);
  return (
    <>
      <button className="bad" onClick={goes.f}>
        {t("Fold")}
        <kbd>F</kbd>
      </button>
      <button className="main" onClick={goes.c}>
        {due ? t(`Call ${due}`) : t("Check")}
        <kbd>C</kbd>
      </button>
      {range && (
        <>
          <button onClick={goes.b}>
            {to === range[1]
              ? t("All in")
              : t(top ? `Raise to ${to}` : `Bet ${to}`)}
            <kbd>B</kbd>
          </button>
          {range[0] < range[1] && (
            <span className="pk-raise">
              <input
                type="range"
                aria-label={t("Raise to")}
                min={range[0]}
                max={range[1]}
                step="1"
                value={to}
                onChange={(e) => {
                  // by tens, but for all of it
                  const n = Number(e.target.value);
                  setTo(n === range[1] ? n : clamp(Math.round(n / 10) * 10));
                }}
              />
              <button onClick={() => setTo(clamp(top + pot / 2))}>
                {t("½ pot")}
              </button>
              <button onClick={() => setTo(clamp(top + pot))}>
                {t("Pot")}
              </button>
              <button onClick={() => setTo(range[1])}>{t("Max")}</button>
            </span>
          )}
        </>
      )}
    </>
  );
}

function Middle({ table }) {
  const { game, mine, act, watch } = table;
  const { hands, board, phase, turn, result, folded, blinds } = game;
  const me = mine.find((s) => hands[s]);
  const own = hands[me ?? watch.seat];
  const yours = phase === "play" && turn === me && me !== undefined;
  const over = phase === "over";
  const shown = over ? result.shown : [];
  const pot = over ? result.won.reduce((a, b) => a + b, 0) : potOf(game);
  return (
    <Felt
      cards={own && !shown.includes(me) ? own : []}
      no={() => folded[me] ?? false}
      acts={yours && <Acts game={game} seat={me} act={act} />}
    >
      <span className="cd-pill">
        {t("Pot")} <Chips n={pot} />
        {!over && own && board.length > 0
          ? ` · ${nameOf([...own, ...board])}`
          : ` · ${t("Blinds")} ${blinds.join("/")}`}
      </span>
      <div className="pk-board">
        {[0, 1, 2, 3, 4].map((i) =>
          board[i] === undefined ? (
            <span key={i} className="cd-slot" />
          ) : (
            <Row key={i} cards={[board[i]]} />
          ),
        )}
      </div>
      {over ? (
        <div className="cd-line">
          {shown.length
            ? shown.map((s) => (
                <Row key={s} small cards={hands[s]} lit={result.won[s] > 0}>
                  <span className="pk-shown">
                    <span>{nameAt(table, s)}</span>
                    <span>{nameOf([...hands[s], ...board])}</span>
                    {result.won[s] > 0 && (
                      <b className="good">+{result.won[s]}</b>
                    )}
                  </span>
                </Row>
              ))
            : result.won.map(
                (n, s) =>
                  n > 0 && (
                    <span key={s} className="cd-pill good">
                      {t(`${nameAt(table, s)} wins the pot`)}
                    </span>
                  ),
              )}
        </div>
      ) : (
        <span className="cd-word pk-bets">
          {game.bets.map(
            (n, s) =>
              n > 0 && (
                <span key={s} className={turn === s ? "now" : ""}>
                  {nameAt(table, s)} <Chips n={n} />
                </span>
              ),
          )}
        </span>
      )}
    </Felt>
  );
}

// The room's poker table, two to six players, from a player's Start.
// Everyone's hand is in the room's state, shown only to its player.
export default function Poker() {
  const table = useTable("poker", newGame, SIX, null, bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: dealNext,
    },
    lobby: true,
    min: 2,
    closeSeat,
    joinSeat,
    holds: (game, seat) => !!game.hands[seat],
    // out of time: a check, or a fold where there's something to call
    timeOut: (game, seat) =>
      game.phase === "over"
        ? dealNext(game)
        : toCall(game, seat)
          ? fold(game, seat)
          : call(game, seat),
  });
  const { game } = table;
  const sound = useCardSounds();
  useHeard(
    game?.last,
    ({ kind, street }) => {
      if (kind === "new") return sound.shuffle();
      if (kind === "fold") sound.slide();
      else sound.put();
      if (street) setTimeout(sound.deal, 400);
    },
    sound.put,
  );
  const over = game?.phase === "over" && !game.winners;
  return (
    <Round
      table={table}
      draws={{ area: ".cd-felt" }}
      says={over ? t("The hand's over") : saysOf(table)}
      info={(s) =>
        game?.hands[s] && {
          value: (
            <span className={game.folded[s] ? "pk-out" : ""}>
              {game.dealer === s && <i className="pk-dealer">D</i>}
            </span>
          ),
          title: game.folded[s] ? t("Folded") : undefined,
        }
      }
      sheet={game && sheetOf(game, Math.max)}
    >
      {game && <Middle table={table} />}
    </Round>
  );
}
