import { useMedia } from "../Okey/constants";
import Spot from "../Table/Spot";
import { Card } from "./Card";
import "./felt.css";
import "./felt.float.css";

// A card table's middle (Round.jsx): what's on it, `children`, and under it
// a hand in rows, `cards`, yours or one you watch: `no(card)` one that can't
// be played now, `picked` one played ahead (pick.js), `tap(card)`, none
// where it's only seen. `face(card)`: the card it shows, where there's more
// than one deck; `piece`: what else than a card it's drawn as, `wide` how
// many to a row on a big screen. `acts`: the buttons under it.
export default function Felt({
  cards = [],
  no,
  picked,
  tap,
  face = (c) => c,
  piece = Card,
  wide = 13,
  pressable,
  acts,
  children,
}) {
  // on a small screen in rows of seven, a finger's width of each showing
  const narrow = useMedia("(max-width: 1100px)");
  const across = Math.min(narrow ? 7 : wide, cards.length) || 1;
  return (
    <div
      className="cd-felt"
      data-felt=""
      style={{ "--across": across, "--rows": Math.ceil(cards.length / across) }}
    >
      <div className="cd-top" data-felt="">
        {children}
      </div>
      {/* a hand is its player's alone: no line drawn on it (Drawing.jsx) */}
      {cards.length > 0 && (
        <div className="cd-hand" data-private="">
          {cards.map((card) => (
            <Spot
              key={card}
              id={card}
              as={piece}
              card={face(card)}
              className={[no?.(card) && "no", card === picked && "picked"]
                .filter(Boolean)
                .join(" ")}
              aria-pressed={pressable ? card === picked : undefined}
              disabled={!tap}
              onClick={() => tap?.(card)}
            />
          ))}
        </div>
      )}
      {acts && <div className="cd-acts">{acts}</div>}
    </div>
  );
}

// cards side by side on the table, small (`small`) or as large as a hand's,
// with a word under them; `down`: how many more lie face down after them
export function Row({
  cards,
  down = 0,
  small,
  face = (c) => c,
  lit,
  className = "",
  children,
}) {
  return (
    <span
      className={`cd-row${small ? " small" : ""}${lit ? " lit" : ""} ${className}`}
    >
      <span className="cd-cards">
        {cards.map((c, i) => (
          <Card key={`${c}-${i}`} card={face(c)} className="cd-in" />
        ))}
        {Array.from({ length: down }, (_, i) => (
          <span key={i} className="cd-card back" />
        ))}
      </span>
      {children && <span className="cd-word">{children}</span>}
    </span>
  );
}
