import { seatColors } from "../Okey/constants";
import { tint } from "./Face";
import "./pawn.css";

// A player's piece on a board drawn as SVG, in its seat's colour, at `x`
// and `y` in squares: it slides from square to square. `children`, or the
// piece alone.
export function Pawn({ seat, x, y, children = <PawnShape />, ...props }) {
  return (
    <g
      className="tb-pawn"
      style={{
        "--seat": seatColors[tint(seat)],
        transform: `translate(${x}px, ${y}px)`,
      }}
      {...props}
    >
      {children}
    </g>
  );
}

export const PawnShape = () => (
  <>
    <ellipse className="tb-pawn-shadow" cy="0.3" rx="0.36" ry="0.16" />
    <path
      className="tb-pawn-body"
      d="M-0.33 0.28C-0.3 0 -0.14 -0.05 -0.13 -0.2H0.13C0.14 -0.05 0.3 0 0.33 0.28Q0 0.44 -0.33 0.28Z"
    />
    <circle className="tb-pawn-body" cy="-0.32" r="0.21" />
  </>
);
