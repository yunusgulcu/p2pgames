import { useChangedAt, useHeard, useRoundEnd, useTable } from "../Table";
import { SIX, brought, held, nameAt, saysOf } from "../Table/Around";
import Round from "../Table/Round";
import { useBoardKeys } from "../Table/Spot";
import { Card } from "../Cards/Card";
import { usePick } from "../Cards/pick";
import { useCardSounds } from "../Cards/sounds";
import { Fan } from "../Cards/Deck";
import Felt, { Row } from "../Cards/Felt";
import { sheetOf } from "../PisYedili";
import { useWake } from "../../hooks/useWake";
import { t } from "../../i18n";
import bot from "./bot";
import {
  GOALS,
  closeSeat,
  dealNext,
  madeBy,
  modeOf,
  newGame,
  play,
} from "./rules";
import "./pisti.css";

const FOUR = SIX.slice(0, 4);
// how long a pile taken is shown, and by whom
const TOOK_MS = 1800;

function Middle({ table }) {
  const { game, mine, act, live, watch } = table;
  const { hands, pile, hidden, deck, swept, last, turn, phase } = game;
  const me = mine.find((s) => hands[s]);
  const open = me !== undefined && phase === "play";
  const yours = open && turn === me;
  const [picked, tap] = usePick({
    deal: `${game.id}/${game.rows.length}/${deck.length}`,
    turn: yours,
    open,
    wait: 500,
    held: table.check.open,
    n: last.n,
    play: (card) => act(play(game, me, card)),
  });
  const hand = hands[me ?? watch.seat] ?? [];
  useBoardKeys(open, hand[0]);
  const at = useChangedAt(last.n, live);
  const until = at && last.took ? at + TOOK_MS : 0;
  useWake(until);
  const took = Date.now() < until;
  const top = pile.at(-1);
  return (
    <Felt
      cards={hand}
      picked={picked}
      tap={open ? tap : undefined}
      pressable={open && !yours}
    >
      <div className="ps-table">
        {/* the deck, the card under it seen by all */}
        <span className="ps-deck" title={t("Cards left to deal")}>
          {deck.length > 0 && (
            <>
              <Card card={deck[0]} className="ps-under" />
              <span className="cd-card back" />
              <b>{deck.length}</b>
            </>
          )}
        </span>
        <span className="ps-pile">
          {took ? (
            <Card key={last.card} card={last.card} className="cd-in ps-took" />
          ) : top === undefined ? (
            <span className="cd-slot" />
          ) : (
            <Card
              key={top}
              card={top}
              className={at && last.kind === "play" ? "cd-in" : ""}
            />
          )}
          <span className="cd-word">
            {took
              ? last.bonus
                ? t(`Pişti! +${last.bonus}`)
                : t(`${nameAt(table, swept.seat)} takes ${last.took}`)
              : pile.length > 0 &&
                t(
                  hidden
                    ? `${pile.length}, ${hidden} face down`
                    : `${pile.length} cards`,
                )}
          </span>
        </span>
        <span className="cd-word ps-made">
          {me !== undefined && phase === "play" && (
            <>
              {t("This deal")}
              <b>{madeBy(game, me)}</b>
            </>
          )}
        </span>
      </div>
      {phase === "over" && swept && (
        <Row small cards={swept.cards.slice(-5)}>
          {t(`${nameAt(table, swept.seat)} took last`)}
        </Row>
      )}
    </Felt>
  );
}

// The room's Pişti table, two to four players, from a player's Start
export default function Pisti() {
  const table = useTable("pisti", newGame, FOUR, "151p", bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: dealNext,
    },
    lobby: true,
    min: 2,
    closeSeat,
    holds: (game, seat) => !!game.hands[seat],
  });
  const { game, mine } = table;
  const sound = useCardSounds();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind, took, dealt }) => {
      if (kind === "new") return sound.shuffle();
      if (kind !== "play") return;
      sound.put();
      if (took) setTimeout(sound.slide, 450);
      if (dealt) setTimeout(sound.deal, 700);
      if (game.phase === "over" && game.turn !== null) {
        const { points } = game.rows.at(-1);
        const best = Math.max(...points);
        roundEnd(!mine.length || mine.some((s) => points[s] === best));
      }
    },
    sound.put,
  );
  const round = game?.phase === "over" && game.rows.at(-1);
  const { goal, pairs } = modeOf(table.mode);
  return (
    <Round
      table={table}
      counts
      ring={(s) => !mine.includes(s) && <Fan n={game?.hands[s]?.length ?? 0} />}
      draws={{ area: ".cd-felt" }}
      tips={game?.phase === "play" ? ["ahead"] : []}
      says={round && !game.winners ? t("The deal's over") : saysOf(table)}
      info={(s) =>
        game?.hands[s] &&
        (round
          ? brought(round.points[s] ?? 0)
          : held(game.hands[s].length, t("Cards in hand")))
      }
      sheet={game && sheetOf(game, Math.max)}
      everyone={
        table.setMode && (
          <>
            <label>
              <span>{t("Played to")}</span>
              <select
                value={goal}
                onChange={(e) =>
                  table.setMode(`${e.target.value}${pairs ? "p" : ""}`)
                }
              >
                {GOALS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t("Four play as partners")}</span>
              <input
                type="checkbox"
                checked={pairs}
                onChange={(e) =>
                  table.setMode(`${goal}${e.target.checked ? "p" : ""}`)
                }
              />
            </label>
          </>
        )
      }
    >
      {game && <Middle table={table} />}
    </Round>
  );
}
