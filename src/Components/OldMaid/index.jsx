import { useHeard, useRoundEnd, useTable } from "../Table";
import { SIX, brought, held, nameAt, saysOf } from "../Table/Around";
import Round from "../Table/Round";
import Spot, { useBoardKeys } from "../Table/Spot";
import { useCardSounds } from "../Cards/sounds";
import { Fan } from "../Cards/Deck";
import Felt, { Row } from "../Cards/Felt";
import { sheetOf } from "../PisYedili";
import { t } from "../../i18n";
import bot from "./bot";
import { ENDS, closeSeat, dealNext, isKing, newGame, take } from "./rules";
import "./oldmaid.css";

// The hand held out, face down, for the turn's player to take a card from;
// the last pair laid; and your own hand
function Middle({ table }) {
  const { game, mine, act, watch } = table;
  const { hands, from, turn, laid, phase, last, rows } = game;
  const me = mine.find((s) => hands[s]);
  const yours = phase === "play" && turn === me;
  useBoardKeys(yours, "out-0");
  const over = phase === "over";
  const got = last.kind === "take" && last.seat === me ? last.card : null;
  return (
    <Felt cards={hands[me ?? watch.seat] ?? []} picked={got}>
      {over ? (
        <Row cards={hands.find((h) => h?.length)} lit>
          {t(`${nameAt(table, rows.at(-1).by)} is left with the king`)}
        </Row>
      ) : (
        <div className="om-out">
          <span className="cd-word">
            {yours
              ? t(`Take a card from ${nameAt(table, from)}`)
              : t(`${nameAt(table, turn)} takes from ${nameAt(table, from)}`)}
          </span>
          <span className={`om-hand${yours ? " open" : ""}`}>
            {hands[from].map((_, i) => (
              <Spot
                key={`${last.n}-${i}`}
                id={`out-${i}`}
                as={yours ? "button" : "span"}
                className="cd-card back"
                data-out={i}
                aria-label={t("Card face down")}
                onClick={() => yours && act(take(game, me, i))}
              />
            ))}
          </span>
        </div>
      )}
      {!over && (
        <span className="om-laid">
          {laid ? (
            <Row small key={laid.cards.join()} cards={laid.cards}>
              {nameAt(table, laid.seat)}
            </Row>
          ) : null}
        </span>
      )}
    </Felt>
  );
}

// The room's Papaz kaçtı table, two to six players, from a player's Start.
// Everyone's hand is in the room's state, shown only to its player.
export default function OldMaid() {
  const table = useTable("oldmaid", newGame, SIX, "3", bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: dealNext,
    },
    lobby: true,
    min: 2,
    closeSeat,
    holds: (game, seat) => !!game.hands[seat]?.length,
  });
  const { game, mine } = table;
  const sound = useCardSounds();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind, pair }) => {
      if (kind === "new") return sound.shuffle();
      if (kind !== "take") return;
      sound.deal();
      if (pair) setTimeout(sound.put, 300);
      if (game.phase === "over" && game.turn !== null)
        roundEnd(!mine.some((s) => game.hands[s]?.some(isKing)));
    },
    sound.put,
  );
  const round = game?.phase === "over" && game.rows.at(-1);
  return (
    <Round
      table={table}
      counts
      // the hand held out is in the middle
      ring={(s) =>
        game?.hands[s] &&
        !mine.includes(s) &&
        (round || s !== game.from) && <Fan n={game.hands[s].length} />
      }
      draws={{ area: ".cd-felt" }}
      says={
        round && !game.winners
          ? t(`${nameAt(table, round.by)} is left with the king`)
          : saysOf(table)
      }
      info={(s) =>
        game?.hands[s] &&
        (round
          ? brought(round.points[s] ?? 0)
          : held(game.hands[s].length, t("Cards in hand")))
      }
      sheet={game && sheetOf(game, Math.min)}
      everyone={
        table.setMode && (
          <label>
            <span>{t("Kings till it's over")}</span>
            <select
              value={table.mode}
              onChange={(e) => table.setMode(e.target.value)}
            >
              {ENDS.map((n) => (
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
