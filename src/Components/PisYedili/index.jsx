import { useRef, useState } from "react";
import { useDismiss, useKey } from "../../hooks/useKey";
import { useBig, useMedia, useUpright } from "../Okey/constants";
import {
  Table,
  tell,
  useChangedAt,
  useHeard,
  useRoundEnd,
  useTable,
} from "../Table";
import Around, { SIX, brought, held, nameAt, saysOf } from "../Table/Around";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Spot, { useBoardKeys } from "../Table/Spot";
import Start from "../Table/Start";
import { Card, Suit } from "../Cards/Card";
import { Deck, Fan } from "../Cards/Deck";
import { usePick } from "../Cards/pick";
import { useCardSounds } from "../Cards/sounds";
import Layer from "../Layer";
import { t } from "../../i18n";
import bot from "./bot";
import {
  ROUNDS,
  closeSeat,
  dealNext,
  draw,
  faceOf,
  joinSeat,
  legal,
  names,
  newGame,
  play,
  whyNot,
} from "./rules";
import "../Cards/felt.css"; // its middle's inlaid line
import "./pisyedili.css";
import "./pisyedili.float.css";

// a hand's cards in rows of so many, each a finger's width showing, and on
// a big screen
const ACROSS = 7;
const WIDE = 13;
// at a big table, in one row, closer the more there are
const ROW = 24;

// The score sheet: a row a round, what each was left with
export function sheetOf({ players, rows, score }, best) {
  const seats = players.flatMap((id, s) => (id ? [s] : []));
  const totals = seats.map((s) => score[s]);
  return {
    seats,
    rows: rows.map(({ points }, i) => ({
      key: i,
      label: i + 1,
      cells: seats.map((s) => points[s] ?? ""),
    })),
    lead: totals.some((v) => v !== totals[0]) && best(...totals),
  };
}

// the suit a J names, picked as it's played
function Suits({ onPick, onClose }) {
  const box = useRef(null);
  useDismiss(box, onClose);
  return (
    <Layer>
      <div className="py-suits" ref={box}>
        {[0, 1, 2, 3].map((suit) => (
          <button
            key={suit}
            aria-label={t(["Spades", "Hearts", "Clubs", "Diamonds"][suit])}
            onClick={() => onPick(suit)}
          >
            <Suit suit={suit} />
          </button>
        ))}
      </div>
    </Layer>
  );
}

// The deck and the cards played, and your hand under them: a card tapped is
// played, or before your turn, picked to be; the deck tapped draws, or once
// you have, passes.
function Felt({ table }) {
  const { game, mine, act } = table;
  const { hands, pile, deck, suit, owed, dir, drew, turn, last } = game;
  const me = mine.find((s) => hands[s]);
  // yours, or one you watch by its player's leave, only to be seen
  const hand = hands[me ?? table.watch.seat] ?? [];
  const open = me !== undefined && game.phase === "play";
  const yours = open && turn === me;
  const ok = yours ? legal(game, me) : hand;
  const seen = useChangedAt(last.n, table.live) > 0;
  const upright = useUpright();
  // a J waiting for its suit, till anything's played
  const [asked, setAsked] = useState(null);
  const ask = yours && asked?.n === last.n ? asked.card : null;
  const put = (card) => {
    const why = whyNot(game, card);
    if (why) return tell(why);
    if (names(game, card)) return setAsked({ card, n: last.n });
    act(play(game, me, card));
  };
  const [picked, tap] = usePick({
    deal: `${game.id}/${game.round}`,
    turn: yours,
    open,
    wait: 500,
    held: table.check.open,
    n: last.n,
    play: put,
  });
  const take = () => yours && act(draw(game, me));
  useKey("d", yours && take);
  useBoardKeys(open, hand[0] ?? "deck");
  const small = useMedia("(max-width: 1100px)");
  const most = useBig()
    ? Math.min(Math.max(hand.length, 2), ROW)
    : small
      ? ACROSS
      : WIDE;
  const inIt = game.players.filter(Boolean).length;
  const top = pile.at(-1);
  // the way round: down the list of the players or up it, along it upright
  const way = (upright ? 0 : 90) + (dir < 0 ? 180 : 0);
  return (
    <div
      className="py-felt"
      data-felt=""
      style={{ "--rows": Math.ceil(hand.length / most) || 1, "--most": most }}
    >
      <div className="py-piles" data-felt="">
        <Spot
          id="deck"
          as={yours ? "button" : "span"}
          className="py-deck"
          title={`${deck.length}`}
          onClick={take}
        >
          <Deck
            word={
              yours &&
              t(owed ? `Draw ${owed} cards` : drew ? "Pass" : "Draw a card")
            }
          />
          {yours && <kbd>D</kbd>}
        </Spot>
        <span className="py-pile">
          {top === undefined ? (
            <Suit suit={suit} />
          ) : (
            <Card
              key={top}
              card={faceOf(top)}
              className={seen && last.kind === "play" ? "py-in" : ""}
            />
          )}
        </span>
        <span className="py-says">
          {/* the suit to follow, where the card on top doesn't say it */}
          {top !== undefined && names({ pile: [0] }, top) && (
            <Suit suit={suit} />
          )}
          {owed > 0 && <b>+{owed}</b>}
          {inIt > 2 && (
            <i style={{ rotate: `${way}deg` }} title={t("The way round")}>
              ➜
            </i>
          )}
        </span>
      </div>
      {/* your cards yours alone: no line drawn on them (Drawing.jsx) */}
      <div
        className="py-hand"
        data-private=""
        style={{ "--across": Math.min(hand.length, most) || 1 }}
      >
        {hand.map((card) => (
          <Spot
            key={card}
            id={card}
            as={Card}
            card={faceOf(card)}
            className={[
              yours && !ok.includes(card) && "no",
              card === picked && "picked",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-pressed={open && !yours ? card === picked : undefined}
            disabled={me === undefined}
            onClick={() => tap(card)}
          />
        ))}
      </div>
      {ask !== null && (
        <Suits
          onPick={(s) => act(play(game, me, ask, s))}
          onClose={() => setAsked(null)}
        />
      )}
    </div>
  );
}

// The room's Pis yedili table (Table: its own Yjs map, the seats, ⋯), the
// rules' state in rules.js: two to six players, from a player's Start.
// Everyone's hand is in the room's state, shown only to its player, as at
// the Okey table.
export default function PisYedili() {
  const table = useTable("pisyedili", newGame, SIX, "4", bot, {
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
  const sound = useCardSounds();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind, count, drawn }) => {
      if (kind === "new") return sound.shuffle();
      if (kind === "play") sound.put();
      if (count || drawn) setTimeout(sound.deal, drawn ? 250 : 0);
      if (game.phase === "over" && game.turn !== null) roundEnd(true);
    },
    sound.put,
  );
  const over = game?.phase === "over";
  const next = over && table.deal;
  useKey("n", next);
  const round = over && game.rows.at(-1);
  const playing = !!game && mine.some((s) => game.hands[s]);
  return (
    <Table
      table={table}
      draws={{ area: ".py-felt" }}
      tips={playing && !over ? ["ahead"] : []}
      mark={(s) => <Face seat={s} name={seats[s] && nameAt(table, s)} />}
      // how many cards each holds; a round over, what it cost them
      info={(s) =>
        game?.hands[s] &&
        (over
          ? brought(round.points[s] ?? 0)
          : held(game.hands[s].length, t("Cards in hand")))
      }
      sheet={game && sheetOf(game, Math.min)}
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
      {(plate) => (
        <Around
          table={table}
          plate={plate}
          playing={playing}
          counts
          ring={(s) =>
            !mine.includes(s) && <Fan n={game?.hands[s]?.length ?? 0} />
          }
        >
          <div className="tb-middle" data-hint="" data-felt="">
            {game ? (
              <Felt table={table} />
            ) : (
              <div className="tb-lobby">
                <Start table={table} />
              </div>
            )}
          </div>
          <div className="tb-side tb-says" data-felt="">
            <p>
              <b>
                {round && !game.winners
                  ? t(`${nameAt(table, round.by)} wins the round`)
                  : saysOf(table)}
              </b>
            </p>
            {next && (
              <NextTap className="tb-next-alone" table={table} onClick={next} />
            )}
          </div>
        </Around>
      )}
    </Table>
  );
}
