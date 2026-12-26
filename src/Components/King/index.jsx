import { tell, useHeard, useRoundEnd, useTable } from "../Table";
import { SIX, brought, held, nameAt, saysOf } from "../Table/Around";
import Round from "../Table/Round";
import { useBoardKeys } from "../Table/Spot";
import { Card, Suit } from "../Cards/Card";
import { useBig } from "../Okey/constants";
import { usePick } from "../Cards/pick";
import { useCardSounds } from "../Cards/sounds";
import { Fan } from "../Cards/Deck";
import Felt from "../Cards/Felt";
import { t } from "../../i18n";
import bot from "./bot";
import {
  HANDS,
  PENALTIES,
  dealNext,
  isTrumps,
  leftOf,
  legal,
  name,
  newGame,
  play,
  whyNot,
} from "./rules";
import "./king.css";

const FOUR = SIX.slice(0, 4);
const TRICK_MS = 1300;
const CALLED = {
  tricks: "No tricks",
  hearts: "No hearts",
  men: "No men",
  queens: "No queens",
  rifki: "Rıfkı",
  last: "Last two",
};
const COST = {
  tricks: "−50 a trick",
  hearts: "−30 a heart",
  men: "−60 a king or jack",
  queens: "−100 a queen",
  rifki: "−320 the king of hearts",
  last: "−180 each of the last two",
};
const SUIT = ["Spades", "Hearts", "Clubs", "Diamonds"];

const Called = ({ call }) =>
  isTrumps(call) ? (
    <>
      {t("Trumps")} <Suit suit={call} />
    </>
  ) : (
    t(CALLED[call])
  );

// what the hand is played at, picked by whoever names it: the penalties, and
// trumps by their suit, those used up dim; where the trick will be, so the
// hand it's for is in sight
function Calls({ game, seat, onPick }) {
  const left = (call) => leftOf(game, seat, call);
  const key = (call) => ({
    key: call,
    disabled: !left(call),
    onClick: () => onPick(call),
  });
  return (
    <div className="kg-calls">
      {PENALTIES.map((call) => (
        <button {...key(call)} key={call} className="penalty">
          <b>{t(CALLED[call])}</b>
          <small>{t(COST[call])}</small>
        </button>
      ))}
      {[0, 1, 2, 3].map((suit) => (
        <button
          {...key(suit)}
          key={suit}
          aria-label={`${t("Trumps")} ${t(SUIT[suit])}`}
          title={t(`Trumps left ${left(suit)}`)}
        >
          <Suit suit={suit} />
          <small>{t("+50 a trick")}</small>
        </button>
      ))}
    </div>
  );
}

// the trick as it's seen: the one just taken stays up a moment, its taker's
// card lit
const trickOf = ({ game, showing }) => {
  const done = (showing && game.last.kind === "trick") || game.phase === "over";
  return {
    cards: done ? (game.lastTrick?.cards ?? []) : game.trick,
    by: done ? game.lastTrick?.by : undefined,
  };
};

// what's on a big table before a seat: their hand held, the card they've
// played
function Before({ table, seat }) {
  const { game, mine } = table;
  // the hands to name take the middle
  if (game.phase === "call") return null;
  const { cards, by } = trickOf(table);
  const played = cards.find((p) => p.seat === seat);
  return (
    <>
      {!mine.includes(seat) && <Fan n={game.hands[seat]?.length ?? 0} />}
      <span className={`cd-row small${by === seat ? " lit" : ""}`}>
        {played ? (
          <Card card={played.card} className="cd-in" />
        ) : (
          <span className="cd-slot" />
        )}
      </span>
    </>
  );
}

function Middle({ table }) {
  const { game, mine, act, showing, watch } = table;
  const { hands, last, turn, phase, call, taken } = game;
  const big = useBig();
  const me = mine[0];
  const open = me !== undefined && phase === "play";
  const yours = open && turn === me && !showing;
  const ok = yours ? legal(game, me) : null;
  const [picked, tap] = usePick({
    deal: `${game.id}/${game.hand}`,
    turn: yours,
    open,
    wait: 400,
    held: table.check.open,
    n: last.n,
    play: (card) => {
      const why = whyNot(game, me, card);
      if (why) tell(why);
      else act(play(game, me, card));
    },
  });
  const hand = hands[me ?? watch.seat] ?? [];
  useBoardKeys(open, hand[0]);
  const { cards, by } = trickOf(table);
  // round the table from your own seat, yours the first
  const from = me ?? 0;
  const naming = phase === "call" && turn === me;
  return (
    <Felt
      cards={hand}
      no={(c) => !!ok && !ok.includes(c)}
      picked={picked}
      tap={open ? tap : undefined}
      pressable={open && !yours}
    >
      <span className="cd-pill">
        {game.hand}/{HANDS} ·{" "}
        {phase === "call" ? (
          t(`${nameAt(table, turn)} names the hand`)
        ) : (
          <Called call={call} />
        )}
      </span>
      {naming ? (
        <Calls game={game} seat={me} onPick={(c) => act(name(game, me, c))} />
      ) : big ? null : (
        <div className="kg-trick">
          {[0, 1, 2, 3].map((i) => {
            const seat = (from + i) % 4;
            const played = cards.find((p) => p.seat === seat);
            return (
              <span key={seat} className={`cd-row${by === seat ? " lit" : ""}`}>
                {played ? (
                  <Card card={played.card} className="cd-in" />
                ) : (
                  <span className="cd-slot" />
                )}
                <span className="cd-word">
                  <span className="kg-name">{nameAt(table, seat)}</span>
                  {phase !== "call" && <b>{taken[seat]}</b>}
                </span>
              </span>
            );
          })}
        </div>
      )}
    </Felt>
  );
}

// The room's King table: four players, from a player's Start
export default function King() {
  const table = useTable("king", newGame, FOUR, null, bot, {
    hand: {
      over: (s) => s.phase === "over" && s.turn !== null,
      next: dealNext,
    },
    lobby: true,
    holds: (game, seat) => !!game.hands[seat],
    shows: (last) => (last.kind === "trick" ? TRICK_MS : 0),
  });
  const { game, mine } = table;
  const big = useBig();
  const sound = useCardSounds();
  const roundEnd = useRoundEnd();
  useHeard(
    game?.last,
    ({ kind }) => {
      if (kind === "new") return sound.shuffle();
      if (kind === "call") return;
      sound.put();
      if (kind === "trick") setTimeout(sound.slide, TRICK_MS - 300);
      if (game.phase === "over" && game.turn !== null) {
        const { points } = game.rows.at(-1);
        const best = Math.max(...points);
        roundEnd(!mine.length || mine.some((s) => points[s] === best));
      }
    },
    sound.put,
  );
  const round = game?.phase === "over" && game.rows.at(-1);
  return (
    <Round
      table={table}
      draws={{ area: ".cd-felt" }}
      tips={game?.phase === "play" ? ["ahead"] : []}
      says={round && !game.winners ? t("The hand's over") : saysOf(table)}
      ring={(s) => game && <Before table={table} seat={s} />}
      info={(s) =>
        round
          ? brought(round.points[s])
          : big &&
            game &&
            game.phase !== "call" &&
            held(game.taken[s], t("Tricks taken"))
      }
      sheet={
        game && {
          rows: game.rows.map(({ call, points }, i) => ({
            key: i,
            label: (
              <span className="kg-row">
                {i + 1} <Called call={call} />
              </span>
            ),
            cells: points,
          })),
          lead:
            game.score.some((v) => v !== game.score[0]) &&
            Math.max(...game.score),
        }
      }
    >
      {game && <Middle table={table} />}
    </Round>
  );
}
