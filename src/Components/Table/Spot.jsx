import { useRef } from "react";
import { useCursorKeys, usePlace } from "../../hooks/useCursor";
import "./spot.css";

const none = () => {};
const named = (id) => `spot-${id}`;

// The arrows over a board's Spots, while `on` (its player has a game in
// play): they show first at the place `start`
export const useBoardKeys = (on, start) =>
  useCursorKeys(on, { start: () => named(start), select: none, clear: none });

// A place on a board, tapped, or come to by the arrows and pressed with
// Space (hooks/useCursor.js), a board's places all in one group. `as`: what
// it's drawn as, a button when not given; `foot`: a place as tall as the
// board, read with the ones along its foot.
export default function Spot({
  id,
  as: Tag = "button",
  className,
  foot,
  ...props
}) {
  const el = useRef(null);
  const on = usePlace(named(id), {
    // its middle half: a board that lies askew (Tic-tac-toe's sheet) has
    // its rows' edges overlap
    rect: () => {
      const r = el.current?.getBoundingClientRect();
      if (!r) return null;
      const tall = foot ? r.width : r.height;
      const top = r.bottom - tall * 0.75;
      return new DOMRect(r.left + r.width / 4, top, r.width / 2, tall / 2);
    },
    group: "board",
    // pressed, nothing carried
    lift: () => void props.onClick(),
  });
  return (
    <Tag
      ref={el}
      className={on ? `${className} spot-on` : className}
      {...props}
    />
  );
}
