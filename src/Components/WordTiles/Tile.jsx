import { useRef } from "react";
import { useDismiss } from "../../hooks/useKey";
import Layer from "../Layer";
import { t } from "../../i18n";
import { JOKER, alphabet, shown } from "./letters";
import { worth } from "./rules";

// a letter tile's face: a letter, a joker, or a joker as a letter ("a?")
export function Tile({ tile, mode }) {
  const joker = tile.endsWith(JOKER);
  return (
    <span className={`wt-tile${joker ? " joker" : ""}`}>
      <b>{tile === JOKER ? "★" : shown(tile[0], mode)}</b>
      {!joker && <small>{worth(tile, mode)}</small>}
    </span>
  );
}

// the letter a joker stands for, picked as it's put down (or typed)
export function Letters({ mode, onPick, onClose }) {
  const box = useRef(null);
  useDismiss(box, onClose);
  return (
    <Layer>
      <div className="wt-letters" ref={box}>
        {alphabet(mode).map((l) => (
          <button key={l} onClick={() => onPick(l)}>
            {shown(l, mode)}
          </button>
        ))}
      </div>
    </Layer>
  );
}

// how many tiles the bag has left
export const Bag = ({ left }) => (
  <span className="wt-bag" title={t("Tiles left in the bag")}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 3h8l-1.6 4h-4.8zM9 8.5h6c4 3 5.5 6 5.5 8.5 0 3-2.5 4-8.5 4s-8.5-1-8.5-4c0-2.5 1.5-5.5 5.5-8.5z" />
    </svg>
    {left}
  </span>
);

export const Crossed = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 7h3.5c5 0 5.5 10 10.5 10h4M3 17h3.5c5 0 5.5-10 10.5-10h4M18 4l3 3-3 3M18 14l3 3-3 3" />
  </svg>
);
