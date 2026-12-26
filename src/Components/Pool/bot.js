import { free, lines, rest, shaken } from "../Table/discs";
import { FAST, R, TABLE, eightTo, kindOf, leftOf, place, shoot } from "./rules";

// A bot (Table's): it lines each of its balls up with each pocket, tries the
// likeliest on the table as it lies, and plays the best of them, its hand
// not quite steady
const SHAKE = 0.006;
const TRIES = 14;
// tried so many at a time (rest)
const SLICE = 3;

function aims(state, seat) {
  const { balls, kinds } = state;
  const last = kinds && leftOf(state, seat) === 0;
  const own = balls.flatMap((b, n) =>
    b &&
    n &&
    (last ? n === 8 : n !== 8 && (!kinds || kindOf(n) === kinds[seat]))
      ? [n]
      : [],
  );
  const to = eightTo(state, seat);
  const pockets = TABLE.pockets.filter((_, i) => to === null || i === to);
  return lines({ ...TABLE, pockets }, balls, 0, own, FAST);
}

async function best(state, seat) {
  if (!state.broken) return [FAST, FAST * 0.004 * (Math.random() - 0.5)];
  const white = state.balls[0];
  const tries = aims(state, seat)
    .slice(0, TRIES)
    .map(({ vx, vy }) => [vx, vy]);
  // nothing lined up: any ball met may do, or a cushion first
  state.balls.forEach((b, n) => {
    if (!b || !n) return;
    const far = Math.hypot(b.x - white.x, b.y - white.y) / 2;
    tries.push([(b.x - white.x) / far, (b.y - white.y) / far]);
  });
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * 2 * Math.PI;
    tries.push([Math.cos(a) * 2.2, Math.sin(a) * 2.2]);
  }
  let top = null;
  for (const [i, shot] of tries.entries()) {
    if (i % SLICE === SLICE - 1) await rest();
    const next = shoot(state, seat, ...shot);
    const { foul, potted } = next.last;
    const own = potted.filter((n) => n && kindOf(n) === next.kinds?.[seat]);
    const worth = next.winner
      ? next.winner.seat === seat
        ? 100
        : -100
      : (next.turn === seat ? 10 : 0) - (foul ? 8 : 0) + own.length;
    if (!top || worth > top.worth) top = { shot, worth };
    if (worth >= 11) break;
  }
  return top.shot;
}

export async function act(state, seat) {
  if (state.hand && state.last.kind !== "place") {
    // from where one of its balls is easy
    let put;
    for (let i = 0; i < 60; i++) {
      const x = R + Math.random() * (TABLE.wide - 2 * R);
      const y = R + Math.random() * (TABLE.high - 2 * R);
      if (!free(TABLE, state.balls, x, y, R, 0)) continue;
      put = place(state, seat, x, y);
      if (aims(put, seat)[0]?.worth > 2.6) break;
    }
    if (put) return put;
  }
  return shoot(state, seat, ...shaken(await best(state, seat), SHAKE));
}

export default {
  play: act, // once the shot before it has stopped
  wait: ({ last }) => (last.ms ?? 0) + 1000,
};
