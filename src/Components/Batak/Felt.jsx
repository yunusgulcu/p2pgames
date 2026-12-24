import { Suit } from "../Cards/Card";
import { Dealer, Fan } from "../Cards/Deck";
import { Face, Ring } from "../Table/Face";
import { Trophy } from "../Table/Trophy";
import { t } from "../../i18n";
import { BURIED, bidsOpen, highest, onBid, tricksOf, wayOf } from "./rules";

// What lies on the Batak table round the cards (index.jsx): each seat's
// face, the bidder's chip and trumps, the others' hands, the frame round
// the middle with the trumps printed in it, the bids and the trumps to name.

// A seat's face on its plate (Table's mark): its tricks a ring round it,
// the bidder's cut in as many arcs as the bid, the count on its edge; a
// seat still on none once tricks are being taken ringed salmon, going down
const playing = (phase) => ["trump", "bury", "play"].includes(phase);
export function SeatFace({ state, s, name }) {
  const { phase, contract, taken, dealer } = state;
  // with a partner's, as they're counted
  const n = phase === "none" ? 0 : tricksOf(state, s);
  const bid = onBid(state, s);
  const least = phase === "none" ? 1 : wayOf(state).least;
  const warn = phase === "play" && !bid && !n && taken.some(Boolean);
  return (
    <Face seat={s} name={name}>
      {playing(phase) && state.players[s] && (
        <>
          <Ring n={n} of={bid ? contract : least} warn={warn} />
          <span className="bk-count">{bid ? `${n}/${contract}` : n}</span>
        </>
      )}
      {phase !== "none" && s === dealer && <Dealer />}
    </Face>
  );
}

// By a seat's plate on the felt: the hand it holds face down (`fan`, not
// your own, which you hold), while bidding what it's bid, the most in gold,
// then the bidder's gold chip still there with the trumps face up by it, beside your last bid's undo (`undo`), and once the match
// is won, its trophy or the tea glass
export function SeatFelt({ state, s, fan, undo }) {
  const { phase, bids, bidder, contract, trump, hands, score, turn } = state;
  const bidding = s === bidder && playing(phase);
  const said = phase === "bid" ? bids[s] : null;
  return (
    <>
      {fan && <Fan n={hands[s]?.length ?? 0} />}
      {(undo || bidding || said !== null) && (
        <span className="bk-by">
          {undo}
          {said === 0 && <span className="bk-chip pass">{t("Pass")}</span>}
          {said > 0 && (
            <span className={`bk-chip${said === highest(bids) ? " gold" : ""}`}>
              {said}
            </span>
          )}
          {bidding && (
            <>
              <span className="bk-chip gold">{contract}</span>
              <span className="bk-trumps">
                {trump === null ? "?" : <Suit suit={trump} />}
              </span>
            </>
          )}
        </span>
      )}
      {phase === "over" && turn === null && state.players[s] && (
        <Trophy score={score} seat={s} />
      )}
    </>
  );
}

// The frame round the middle once the trumps are named, printed in it, and at
// a deal's end what it was worth to each seat on its border by them, the
// bidder's gold if made, red if not; gone once the match is won
export function Frame({ state, place }) {
  const { phase, trump, points, turn, players } = state;
  if (
    ["none", "bid", "trump"].includes(phase) ||
    (phase === "over" && turn === null)
  )
    return null;
  return (
    <div className="bk-frame">
      <span className="bk-print">
        <Suit suit={trump} />
      </span>
      {phase === "over" &&
        points.map(
          (p, s) =>
            players[s] &&
            p !== 0 && (
              <span
                key={s}
                className={`bk-points at-${place(s)} ${p > 0 ? "made" : "down"}${onBid(state, s) ? " bidder" : ""}`}
              >
                {p > 0 ? `+${p}` : p}
              </span>
            ),
        )}
    </div>
  );
}

// The bids you may make (`onBid`), on your turn alone, so there's no taking
// them for the table's: five to a row, Pass the width that's left of the last
const PER = 5;
export function Bids({ state, onBid }) {
  const open = bidsOpen(state).filter(Boolean);
  const chip = (n, label, props) => (
    <button key={n} {...props} onClick={() => onBid(n)}>
      {label}
    </button>
  );
  return (
    <Ask what="How many tricks will you take?">
      <div className="bk-bids">
        {open.map((n) => chip(n, n, { className: "bk-chip" }))}
        {chip(0, t("Pass"), {
          className: "bk-pass",
          style: { "--span": PER - (open.length % PER) },
        })}
      </div>
    </Ask>
  );
}

// what's asked of you, over what there is to pick from
function Ask({ what, children }) {
  return (
    <div className="bk-ask" role="group" aria-label={t(what)}>
      <b>{t(what)}</b>
      {children}
    </div>
  );
}

// whose bid, or trumps, the table waits for: theirs to pick, so nothing's
// here to tap
export function Speaks({ seat, name }) {
  return (
    <p className="bk-speaks">
      <Face seat={seat} name={name} />
      <span>{t(`${name}'s turn`)}</span>
    </p>
  );
}

// the four cards the bidder of three buries, picked in their hand
export function Bury({ picked, onBury }) {
  return (
    <Ask what="Pick four cards to bury">
      <button className="bk-bury" disabled={picked !== BURIED} onClick={onBury}>
        {t("Bury")} {picked}/{BURIED}
      </button>
    </Ask>
  );
}

// trumps named from four big suit cards, shown to the bidder alone
export function Trumps({ onPick }) {
  return (
    <Ask what="Select a trump">
      <div className="bk-suits">
        {[0, 1, 2, 3].map((s) => (
          <button key={s} onClick={() => onPick(s)}>
            <Suit suit={s} />
          </button>
        ))}
      </div>
    </Ask>
  );
}
