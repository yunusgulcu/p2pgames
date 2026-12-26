import { shuffle } from "lodash-es";
import { newPuzzle } from "../Table/does";

// A jigsaw puzzle put together by everyone at the table at once
// (Table/does.js): a picture (pictures.js) cut in interlocking pieces
// (cut.js), strewn round its frame; one let go near its own place stays
// there. Our own choices: pieces don't turn, and only fit the frame, not
// each other away from it.
//
// Places are in pieces: the frame is `wide` by `high`, its corner at 0, 0,
// and the table goes on round it as far as each screen has it (room.js).
// The state beside does.js's: `picture`, `seed` (the cut's), `strewn`, where each piece
// starts. A move: { p: the piece, x, y: its corner let go, up: on a screen
// where the pieces lie over and under the frame (`turned`) }.

export const SIZES = {
  24: { wide: 6, high: 4 },
  48: { wide: 8, high: 6 },
  96: { wide: 12, high: 8 },
  150: { wide: 15, high: 10 },
  300: { wide: 20, high: 15 },
  500: { wide: 25, high: 20 },
  1000: { wide: 40, high: 25 },
};
export const sizeOf = (mode) => SIZES[mode] ?? SIZES[24];
// how near its place a piece stays there
const NEAR = 0.35;
// the table there is at the least beside the frame and over it, of the
// frame's own size
export const ASIDE = 0.36;
export const OVER = 0.06;

export const homeOf = ({ wide }, p) => [p % wide, Math.floor(p / wide)];
export const isHome = (size, { p, x, y }) => {
  const [a, b] = homeOf(size, p);
  return Math.hypot(x - a, y - b) < NEAR;
};
// a place as it's kept: short, there are up to a thousand
export const short = (v) => Math.round(v * 100) / 100;

// the pieces in columns at both sides of the frame, in no order
function strew(size) {
  const { wide, high } = size;
  const n = wide * high;
  const aside = wide * ASIDE;
  const across = Math.max(1, Math.floor(aside / 1.05));
  const down = Math.ceil(n / 2 / across);
  const step = (high * (1 + 2 * OVER) - 1) / Math.max(down - 1, 1);
  const places = Array.from({ length: n }, (_, i) => {
    const k = Math.floor(i / 2);
    const col = k % across;
    const inset = ((aside - across) / (across + 1)) * (col + 1) + col;
    const jog = () => (Math.random() - 0.5) * 0.12;
    return [
      short((i % 2 ? wide + inset : inset - aside) + jog()),
      short(Math.floor(k / across) * step - high * OVER + jog()),
    ];
  });
  return shuffle(places);
}

export const newGame = (prev, players, mode = "24", pictures = 1) =>
  newPuzzle(prev, players, mode, {
    // never the one just done
    picture:
      prev?.picture === undefined
        ? Math.floor(Math.random() * pictures)
        : (prev.picture + 1) % pictures,
    seed: Math.floor(Math.random() * 1e9),
    strewn: strew(sizeOf(mode)),
  });

// `at`: where each piece is, [x, y, up]; `moved`: those let go somewhere;
// `placed`: Map of those in their place, who put each there; `top`: the loose ones, the last moved last; `did`: how many
// each seat placed
export function boardOf({ mode, strewn, players }, moves) {
  const size = sizeOf(mode);
  const at = [...strewn];
  const placed = new Map();
  const moved = new Set();
  const did = players.map(() => 0);
  const top = new Set(at.keys());
  for (const { p, x, y, up, seat } of moves) {
    if (placed.has(p) || !at[p]) continue;
    moved.add(p);
    if (isHome(size, { p, x, y })) {
      at[p] = homeOf(size, p);
      placed.set(p, seat);
      did[seat]++;
    } else at[p] = [x, y, !!up];
    top.delete(p);
    top.add(p);
  }
  return {
    size,
    at,
    moved,
    placed,
    top: [...top],
    did,
    done: placed.size === at.length,
  };
}

// Where a loose piece is on a screen, `upright` or not, with the table `box`
// round the frame (room.js): where it was let go, turned if that was on the
// other kind, or if there's no table there; not moved yet, down all of the
// height there is
export function lieOf({ size, at, moved }, p, upright, box) {
  const [x, y, up = false] = at[p];
  if (up !== upright) return (upright ? turned : unturned)(size, [x, y]);
  if (upright && (x < box[0] - 0.5 || x > box[0] + box[2] - 0.5))
    return turned(size, [x, y]);
  if (upright || moved.has(p)) return [x, y];
  const tall = size.high * (1 + 2 * OVER) - 1;
  const down = (y + size.high * OVER) / tall;
  return [x, box[1] + down * Math.max(box[3] - 1, tall)];
}

// On a screen held upright the pieces lie over and under the frame, not at
// its sides: a loose piece's place there, and back (`up`: how much over)
export const upOf = ({ high }) => high * 0.55;
export function turned(size, [x, y]) {
  const { wide, high } = size;
  const left = x + 0.5 < 0;
  if (!left && x + 0.5 < wide) return [x, y];
  const [aside, up] = [wide * ASIDE, upOf(size)];
  const along = (y + high * OVER) / (high * (1 + 2 * OVER) - 1);
  const out = (left ? x + aside : x - wide) / (aside - 1);
  return [
    along * (wide * (1 + 2 * OVER) - 1) - wide * OVER,
    (left ? -up : high) + out * (up - 1),
  ];
}
export function unturned(size, [x, y]) {
  const { wide, high } = size;
  const over = y + 0.5 < 0;
  if (!over && y + 0.5 < high) return [x, y];
  const [aside, up] = [wide * ASIDE, upOf(size)];
  const along = (x + wide * OVER) / (wide * (1 + 2 * OVER) - 1);
  const out = (over ? y + up : y - high) / (up - 1);
  return [
    (over ? -aside : wide) + out * (aside - 1),
    along * (high * (1 + 2 * OVER) - 1) - high * OVER,
  ];
}
