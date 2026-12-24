import "./chips.css";

// Chips, never money, as 21 and Poker play for
const nice = (n) => n.toLocaleString("en-US").replaceAll(",", " ");

// so many, a chip in small before them
export const Chips = ({ n }) => (
  <span className="ch-n">
    <i className="ch-chip" /> {nice(n)}
  </span>
);

// one to tap, worth `n`
export const Chip = ({ n, ...props }) => (
  <button className="ch-big" style={{ "--chip": COLORS[n] }} {...props}>
    {n}
  </button>
);
const COLORS = {
  10: "#1565c0",
  50: "#c62828",
  100: "#1c1c1c",
  500: "#6a1b9a",
};
