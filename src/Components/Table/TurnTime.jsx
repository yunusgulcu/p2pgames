import "./turntime.css";
import "./turntime.float.css";

// The time left to a turn (useTurnTimer), along the bottom of what holds
// it: a bar emptying, standing still while its player's page is away
export default function TurnTime({ time }) {
  if (!time) return null;
  const { key, total, left, runs } = time;
  return (
    <i
      key={key}
      className={runs ? "tb-time" : "tb-time stands"}
      style={{ "--wait": `${total}s`, "--gone": `${left - total}s` }}
    />
  );
}
