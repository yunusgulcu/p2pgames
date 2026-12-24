// where each number's pips are on a half, across it and along the tile, in
// halves of a tile from its middle
const P = 0.27;
const TWO = [
  [-P, -P],
  [P, P],
];
const FOUR = [...TWO, [-P, P], [P, -P]];
const PIPS = [
  [],
  [[0, 0]],
  TWO,
  [...TWO, [0, 0]],
  FOUR,
  [...FOUR, [0, 0]],
  [...FOUR, [0, -P], [0, P]],
];

// A domino, its middle at 0 0 of the drawing it's in and two units long,
// `halves` its numbers, the first on the left, turned `turn` degrees
export function Tile({ halves, turn = 0, className = "" }) {
  return (
    <g className={`dm-tile ${className}`} transform={`rotate(${turn})`}>
      <rect
        className="dm-body"
        x="-0.97"
        y="-0.47"
        width="1.94"
        height="0.94"
      />
      <path d="M0 -0.36V0.36" />
      {halves.map((n, side) =>
        PIPS[n].map(([across, along]) => (
          <circle
            key={`${side}${across}${along}`}
            cx={side - 0.5 + along}
            cy={across}
            r="0.085"
          />
        )),
      )}
    </g>
  );
}

// one on its own, in a hand or face down, `upright` or lying
export const Alone = ({ upright, ...tile }) => (
  <svg viewBox={upright ? "-0.5 -1 1 2" : "-1 -0.5 2 1"} aria-hidden="true">
    <Tile turn={upright ? 90 : 0} {...tile} />
  </svg>
);
