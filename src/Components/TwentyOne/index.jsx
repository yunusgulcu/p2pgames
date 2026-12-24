import { useState } from "react";
import { useKey } from "../../hooks/useKey";
import { useHeard, useRoundEnd, useTable } from "../Table";
import { SIX, nameAt, saysOf } from "../Table/Around";
import Round from "../Table/Round";
import { Chip, Chips } from "../Table/Chips";
import { useCardSounds } from "../Cards/sounds";
import Felt, { Row } from "../Cards/Felt";
import { sheetOf } from "../PisYedili";
import { t } from "../../i18n";
import bot from "./bot";
import {
  LEAST,
  ROUNDS,
  bet,
  betNext,
  canDouble,
  canSplit,
  closeSeat,
  countOf,
  double,
  faceOf,
  hit,
  isBlackjack,
  joinSeat,
  newGame,
  split,
  stand,
} from "./rules";
import "./twentyone.css";

const BETS = [10, 50, 100, 500];
// what one counts, an ace both ways while it can be
const said = (cards) => {
  const { total, soft } = countOf(cards);
  return soft && total < 21 ? `${total - 10}/${total}` : total;
};

// a hand on the table, its bet and count, and once the round's over what
// came of it
function Hand({ hand, name, over, ...props }) {
  const { cards, bet: chips, pays } = hand;
  const { total } = countOf(cards);
  const [good, word] = !over
    ? []
    : pays > chips
      ? ["good", `+${pays - chips}`]
      : pays === chips
        ? ["", t("Level")]
        : ["bad", `−${chips}`];
  return (
    <Row cards={cards} face={faceOf} {...props}>
      <span className="to-word">
        {name && <span className="to-name">{name}</span>}
        <span>
          {isBlackjack(hand)
            ? t("Blackjack")
            : total > 21
              ? t("Over 21")
              : said(cards)}{" "}
          {word ? <b className={good}>{word}</b> : <Chips n={chips} />}
        </span>
      </span>
    </Row>
  );
}

// your bet in its circle, chip by chip, last round's to begin with
function Bet({ game, seat, act }) {
  const most = game.score[seat];
  const [chips, setChips] = useState(() =>
    Math.min(most, game.was[seat] ?? 50),
  );
  const go = () => act(bet(game, seat, chips));
  useKey("enter", chips >= LEAST && go);
  return (
    <>
      <span className="to-circle">
        <Chips n={chips} />
      </span>
      <div className="cd-acts">
        {BETS.map((n) => (
          <Chip
            key={n}
            n={n}
            disabled={chips + n > most}
            onClick={() => setChips(chips + n)}
          />
        ))}
      </div>
      <div className="cd-acts">
        <button disabled={!chips} onClick={() => setChips(0)}>
          {t("Clear")}
        </button>
        <button className="main" disabled={chips < LEAST} onClick={go}>
          {t(`Bet ${chips}`)}
          <kbd>⏎</kbd>
        </button>
      </div>
    </>
  );
}

function Middle({ table }) {
  const { game, mine, act } = table;
  const { phase, hands, dealer, turn, at, bets, players } = game;
  const me = mine.find((s) => players[s]);
  const yours = me !== undefined && turn === me;
  const playing = yours && phase === "play";
  const over = phase === "over";
  const go = (move) => () => act(move(game, me));
  useKey("h", playing && go(hit));
  useKey("s", playing && go(stand));
  useKey("d", playing && canDouble(game, me) && go(double));
  useKey("p", playing && canSplit(game, me) && go(split));
  const others = hands.flatMap((h, s) => (h && s !== me ? [s] : []));
  const acts = playing ? (
    <>
      <button className="main" onClick={go(hit)}>
        {t("Hit")}
        <kbd>H</kbd>
      </button>
      <button onClick={go(stand)}>
        {t("Stay")}
        <kbd>S</kbd>
      </button>
      <button disabled={!canDouble(game, me)} onClick={go(double)}>
        {t("Double")}
        <kbd>D</kbd>
      </button>
      {canSplit(game, me) && (
        <button onClick={go(split)}>
          {t("Split")}
          <kbd>P</kbd>
        </button>
      )}
    </>
  ) : null;
  return (
    <Felt acts={acts}>
      {phase === "bet" ? (
        <>
          <span className="cd-pill">
            {t(`Round ${game.round} of ${game.rounds}`)}
          </span>
          <span className="cd-word to-bets">
            {players.map(
              (id, s) =>
                id &&
                bets[s] && (
                  <span key={s}>
                    {nameAt(table, s)} <Chips n={bets[s]} />
                  </span>
                ),
            )}
          </span>
          {yours && <Bet key={game.round} game={game} seat={me} act={act} />}
        </>
      ) : (
        <>
          <Row
            className="to-row"
            small
            face={faceOf}
            cards={over ? dealer : dealer.slice(0, 1)}
            down={over ? 0 : 1}
          >
            {t("The dealer")}{" "}
            {isBlackjack({ cards: dealer }) && over
              ? t("Blackjack")
              : said(over ? dealer : dealer.slice(0, 1))}
          </Row>
          {others.length > 0 && (
            <div className="cd-line to-others">
              {others.flatMap((s) =>
                hands[s].map((hand, i) => (
                  <Hand
                    key={`${s}-${i}`}
                    small
                    hand={hand}
                    over={over}
                    name={nameAt(table, s)}
                    lit={!over && turn === s && at === i}
                  />
                )),
              )}
            </div>
          )}
          {me !== undefined && hands[me] && (
            <div className="cd-line to-own">
              {hands[me].map((hand, i) => (
                <Hand
                  key={i}
                  hand={hand}
                  over={over}
                  lit={playing && at === i}
                />
              ))}
            </div>
          )}
        </>
      )}
    </Felt>
  );
}

// The room's 21 table: one to six players against its dealer, from a
// player's Start
export default function TwentyOne() {
  const table = useTable("twentyone", newGame, SIX, "10", bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: betNext,
    },
    lobby: true,
    min: 1,
    closeSeat,
    joinSeat,
    timeOut: (game, seat) =>
      game.phase === "play" ? stand(game, seat) : bot.play(game, seat),
  });
  const { game, mine } = table;
  const sound = useCardSounds();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind }) => {
      if (kind === "deal") sound.shuffle();
      if (["hit", "double", "split"].includes(kind)) sound.deal();
      if (kind === "bet") sound.put();
      if (game.phase === "over" && game.turn !== null) {
        const { points } = game.rows.at(-1);
        const own = mine.filter((s) => points[s]);
        if (own.length) roundEnd(own.some((s) => points[s] > 0));
      }
    },
    sound.put,
  );
  const lost = game?.winners?.length === 0;
  return (
    <Round
      table={table}
      draws={{ area: ".cd-felt" }}
      says={
        lost
          ? t("The dealer wins!")
          : game?.phase === "over" && !game.winners
            ? t("The round's over")
            : saysOf(table)
      }
      sheet={game && sheetOf(game, Math.max)}
      everyone={
        table.setMode && (
          <label>
            <span>{t("Rounds")}</span>
            <select
              value={table.mode}
              onChange={(e) => table.setMode(e.target.value)}
            >
              {ROUNDS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )
      }
    >
      {game && <Middle table={table} />}
    </Round>
  );
}
