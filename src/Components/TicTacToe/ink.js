import useSound from "use-sound";
import { useVolume } from "../../hooks/useStore";
import pen from "./assets/pen.mp3";

// What's drawn by hand on the paper (Paper.jsx), and how it sounds

// a hand's wobble, up to `by` either way
export const wob = (by) => (Math.random() - 0.5) * 2 * by;
const f = (n) => n.toFixed(1);

// a line drawn by hand: its ends a little off, bowed a little
export function line(x1, y1, x2, y2, by = 0.8) {
  const [mx, my] = [(x1 + x2) / 2 + wob(by), (y1 + y2) / 2 + wob(by)];
  return `M${f(x1 + wob(by))} ${f(y1 + wob(by))}Q${f(mx)} ${f(my)} ${f(x2 + wob(by))} ${f(y2 + wob(by))}`;
}

// a ring drawn by hand: round once and a little past where it began
export function ring(cx, cy, size) {
  const r = size * (1 + wob(0.06));
  const a0 = Math.random() * 2 * Math.PI;
  const k = Math.random() * 6;
  const points = Array.from({ length: 29 }, (_, i) => {
    const a = a0 + (i / 28) * 2.15 * Math.PI;
    const rr = r * (1 + 0.05 * Math.sin(2 * a + k)) * (1 - i * 0.002);
    return `${f(cx + rr * Math.cos(a))} ${f(cy + 0.92 * rr * Math.sin(a))}`;
  });
  return `M${points.join("L")}`;
}

// a felt-tip on paper (made with ffmpeg, from noise): an X's two strokes,
// an O's round one, three of each, and the long one through a win; where
// each starts in pen.mp3, and how long it lasts, in ms
const PEN = {
  x0: [0, 330],
  x1: [600, 340],
  x2: [1200, 350],
  o0: [1800, 260],
  o1: [2400, 280],
  o2: [3000, 210],
  line: [3600, 420],
};

// the pen heard: `scratch("x")`, `scratch("o")`, one of its three, or
// `scratch("line")`
export function usePen() {
  const { volume } = useVolume();
  const [play] = useSound(pen, { volume: 0.6 * volume, sprite: PEN });
  return (of) =>
    play({
      id: of === "line" ? of : `${of}${Math.floor(Math.random() * 3)}`,
    });
}
