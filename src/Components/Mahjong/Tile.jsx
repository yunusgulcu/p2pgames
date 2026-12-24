import { t } from "../../i18n";
import { kindOf } from "./hand";

// where a number's circles or bamboos lie on its face, in tenths of it
const AT = {
  1: [[5, 5]],
  2: [
    [5, 2.6],
    [5, 7.4],
  ],
  3: [
    [2.6, 2.3],
    [5, 5],
    [7.4, 7.7],
  ],
  4: [
    [3, 2.6],
    [7, 2.6],
    [3, 7.4],
    [7, 7.4],
  ],
  5: [
    [2.7, 2.3],
    [7.3, 2.3],
    [5, 5],
    [2.7, 7.7],
    [7.3, 7.7],
  ],
  6: [
    [3, 2.1],
    [7, 2.1],
    [3, 5],
    [7, 5],
    [3, 7.9],
    [7, 7.9],
  ],
  7: [
    [2.4, 1.6],
    [5, 2.4],
    [7.6, 3.2],
    [3, 5.8],
    [7, 5.8],
    [3, 8.4],
    [7, 8.4],
  ],
  8: [
    [3, 1.5],
    [7, 1.5],
    [3, 3.8],
    [7, 3.8],
    [3, 6.2],
    [7, 6.2],
    [3, 8.5],
    [7, 8.5],
  ],
  9: [1.9, 5, 8.1].flatMap((y) => [2.3, 5, 7.7].map((x) => [x, y])),
};
const RED = "#c62828";
const GREEN = "#1b7a3d";
const BLUE = "#1b3f8f";
const CHARACTERS = "一二三四五六七八九";
const HONOURS = [
  ["東", BLUE, "E"],
  ["南", BLUE, "S"],
  ["西", BLUE, "W"],
  ["北", BLUE, "N"],
  ["中", RED, ""],
  ["發", GREEN, ""],
];

const Circle = ({ x, y, r, color }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r} fill={color} />
    <circle r={r * 0.66} fill="none" stroke="#fffdf5" strokeWidth={r * 0.16} />
    <circle r={r * 0.26} fill="#fffdf5" />
  </g>
);
const Bamboo = ({ x, y, h, color }) => (
  <g transform={`translate(${x} ${y})`} fill={color}>
    <rect x="-1.900" y={-h / 2} width="3.800" height={h} rx="1.900" />
    <rect x="-2.700" y={-h / 2} width="5.400" height="1.800" rx="0.900" />
    <rect x="-2.700" y="-0.900" width="5.400" height="1.800" rx="0.900" />
    <rect x="-2.700" y={h / 2 - 1.8} width="5.400" height="1.800" rx="0.900" />
  </g>
);

// a tile's face, 30 by 40: its number small in the corner too, for whoever
// doesn't read the characters
function Face({ kind }) {
  if (kind === 33)
    return (
      <rect
        x="6"
        y="7"
        width="18"
        height="26"
        rx="2"
        fill="none"
        stroke={BLUE}
        strokeWidth="2.200"
      />
    );
  if (kind > 26) {
    const [sign, color, name] = HONOURS[kind - 27];
    return (
      <>
        <text className="mj-sign big" x="15" y="29.500" fill={color}>
          {sign}
        </text>
        <text className="mj-index" x="3" y="8.500" fill={color}>
          {name}
        </text>
      </>
    );
  }
  const n = (kind % 9) + 1;
  const suit = Math.floor(kind / 9);
  if (suit === 0)
    return (
      <>
        <text className="mj-sign" x="16" y="19" fill={BLUE}>
          {CHARACTERS[n - 1]}
        </text>
        <text className="mj-sign" x="16" y="36" fill={RED}>
          萬
        </text>
        <text className="mj-index" x="3" y="8.500" fill={BLUE}>
          {n}
        </text>
      </>
    );
  const few = n < 4;
  return (
    <>
      <text
        className="mj-index"
        x="3"
        y="8.500"
        fill={suit === 1 ? BLUE : GREEN}
      >
        {n}
      </text>
      <g transform="translate(3 6)">
        {AT[n].map(([x, y], i) => {
          const at = { x: x * 2.4, y: y * 3.2 };
          if (suit === 1)
            return (
              <Circle
                key={i}
                {...at}
                r={n === 1 ? 8.5 : few ? 4.6 : n > 6 ? 3 : 3.8}
                color={[BLUE, GREEN, RED][(i + (n === 1 ? 2 : 0)) % 3]}
              />
            );
          return (
            <Bamboo
              key={i}
              {...at}
              h={n === 1 ? 20 : few ? 11 : n > 6 ? 7 : 8.8}
              color={x === 5 && n > 4 ? RED : GREEN}
            />
          );
        })}
      </g>
    </>
  );
}

const NAMES = [
  ...["East", "South", "West", "North"],
  ...["Red dragon", "Green dragon", "White dragon"],
];
const SUITS = ["characters", "circles", "bamboos"];
const nameOf = (kind) =>
  kind > 26
    ? NAMES[kind - 27]
    : `${(kind % 9) + 1} of ${SUITS[Math.floor(kind / 9)]}`;

// A tile, face up, or `down`; a button where it's tapped (Cards/Felt.jsx)
const Tile = ({ card, down, className = "", ref, ...props }) => {
  const Tag = props.onClick ? "button" : "span";
  return (
    <Tag
      ref={ref}
      className={`mj-tile${down ? " down" : ""} ${className}`}
      aria-label={down ? undefined : t(nameOf(kindOf(card)))}
      {...props}
    >
      {!down && (
        <svg viewBox="0 0 30 40" aria-hidden="true">
          <Face kind={kindOf(card)} />
        </svg>
      )}
    </Tag>
  );
};
export default Tile;
