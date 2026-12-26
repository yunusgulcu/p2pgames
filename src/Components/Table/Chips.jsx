import "./chips.css";

// Chips, never money, as 21 and Poker play for
const nice = (n) => n.toLocaleString("en-US").replaceAll(",", " ");

// so many, a chip in small before them
export const Chips = ({ n }) => (
  <span className="ch-n">
    <i className="ch-chip" /> {nice(n)}
  </span>
);

// so many in a bet on a big table: piles of each worth, the largest first,
// what's under the smallest left to the number by them
const PILE = 5;
export function Stack({ n }) {
  let left = n;
  const piles = Object.keys(COLORS)
    .map(Number)
    .sort((a, b) => b - a)
    .flatMap((worth) => {
      const many = Math.floor(left / worth);
      left -= many * worth;
      return many ? [{ worth, many: Math.min(many, PILE) }] : [];
    });
  return (
    <span className="ch-stack">
      <span className="ch-piles">
        {(piles.length ? piles : [{ worth: 10, many: 1 }]).map((p) => (
          <span key={p.worth} className="ch-pile" style={{ "--n": p.many - 1 }}>
            {Array.from({ length: p.many }, (_, i) => (
              <i
                key={i}
                className="ch-disc"
                style={{ "--i": i, "--chip": COLORS[p.worth] }}
              />
            ))}
          </span>
        ))}
      </span>
      <b>{nice(n)}</b>
    </span>
  );
}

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
