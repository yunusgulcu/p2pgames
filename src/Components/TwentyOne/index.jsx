import { useState } from "react";
import { useKey } from "../../hooks/useKey";
import { useHeard, useRoundEnd, useTable } from "../Table";
import { SIX, saysOf } from "../Table/Around";
import Round from "../Table/Round";
import { Chip, Chips, Stack } from "../Table/Chips";
import { useCardSounds } from "../Cards/sounds";
import { useBig } from "../Okey/constants";
import Felt, { Row } from "../Cards/Felt";
import { sheetOf } from "../PisYedili";
import { t } from "../../i18n";
import bot from "./bot";
import House from "./House";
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
function Hand({ hand, over, plain, ...props }) {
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
        <span>
          {isBlackjack(hand)
            ? t("Blackjack")
            : total > 21
              ? t("Over 21")
              : said(cards)}{" "}
          {word ? (
            <b className={good}>{word}</b>
          ) : (
            !plain && <Chips n={chips} />
          )}
        </span>
      </span>
    </Row>
  );
}

// your bet in its circle, chip by chip, last round's to begin with
function Bet({ game, seat, act, children }) {
  const big = useBig();
  const most = game.score[seat];
  const [chips, setChips] = useState(() =>
    Math.min(most, game.was[seat] ?? 50),
  );
  const go = () => act(bet(game, seat, chips));
  useKey("enter", chips >= LEAST && go);
  return (
    <Felt
      acts={
        <>
          <button disabled={!chips} onClick={() => setChips(0)}>
            {t("Clear")}
          </button>
          <button className="main" disabled={chips < LEAST} onClick={go}>
            {t(`Bet ${chips}`)}
            <kbd>⏎</kbd>
          </button>
        </>
      }
    >
      {children}
      <span className="to-circle">
        {big ? <Stack n={chips} /> : <Chips n={chips} />}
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
    </Felt>
  );
}

function Middle({ table }) {
  const { game, mine, act } = table;
  const { phase, dealer, turn, players } = game;
  const me = mine.find((s) => players[s]);
  const yours = me !== undefined && turn === me;
  const playing = yours && phase === "play";
  const over = phase === "over";
  const go = (move) => () => act(move(game, me));
  useKey("h", playing && go(hit));
  useKey("s", playing && go(stand));
  useKey("d", playing && canDouble(game, me) && go(double));
  useKey("p", playing && canSplit(game, me) && go(split));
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
  if (phase === "bet") {
    const round = (
      <span className="cd-pill">
        {t(`Round ${game.round} of ${game.rounds}`)}
      </span>
    );
    return yours ? (
      <Bet key={game.round} game={game} seat={me} act={act}>
        {round}
      </Bet>
    ) : (
      <Felt>{round}</Felt>
    );
  }
  return (
    <Felt acts={acts}>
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
    </Felt>
  );
}

// what's on the table before a seat: their hand, two once split, or the bet
// they've put down; on a big one that's in its circle over the hand
function Before({ table, seat }) {
  const { phase, hands, bets, turn } = table.game;
  const big = useBig();
  const over = phase === "over";
  if (big) {
    const all = hands[seat]?.reduce((n, hand) => n + hand.bet, 0);
    const chips = phase === "bet" ? bets[seat] : over ? 0 : all;
    return (
      <>
        {!over && (
          <span className={`to-spot${turn === seat ? " now" : ""}`}>
            {chips > 0 && <Stack n={chips} />}
          </span>
        )}
        {phase !== "bet" && <Hands table={table} seat={seat} plain />}
      </>
    );
  }
  if (phase === "bet")
    return (
      bets[seat] && (
        <span className="cd-word to-bet">
          <Chips n={bets[seat]} />
        </span>
      )
    );
  return <Hands table={table} seat={seat} />;
}

function Hands({ table, seat, plain }) {
  const { phase, hands, turn, at } = table.game;
  const over = phase === "over";
  const own = table.mine.includes(seat);
  return (
    hands[seat] && (
      <div className={`to-hands${own ? " own" : ""}`}>
        {hands[seat].map((hand, i) => (
          <Hand
            key={i}
            small={!own}
            hand={hand}
            plain={plain}
            over={over}
            lit={!over && turn === seat && at === i}
          />
        ))}
      </div>
    )
  );
}

// The room's 21 table: one to six players against its dealer, from a
// player's Start
export default function TwentyOne() {
  const table = useTable("twentyone", newGame, SIX, "10", bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: betNext,
      after: () => 6000,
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
  const big = useBig();
  return (
    <Round
      table={table}
      draws={{ area: ".cd-felt" }}
      arc={(s) => game && <Before table={table} seat={s} />}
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
      {big && <House />}
      {game && <Middle table={table} />}
    </Round>
  );
}
