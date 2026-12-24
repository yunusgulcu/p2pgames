import { rest, shaken } from "../Table/discs";
import { FAST, R, RED, against, shoot } from "./rules";

// A bot (Table's): it tries shots on the table as it lies, most of them off
// one of the two balls, till it's found a few that score, and plays whichever
// still does with a hand not quite steady, as its own isn't
const SHAKE = 0.02;
const TRIES = 260;
const FOUND = 4;
const AGAIN = 6;
// tried so many at a time (rest)
const SLICE = 3;

const any = (a, b) => a + Math.random() * (b - a);

function guess({ balls, opening }, seat) {
  const c = balls[seat];
  const at = opening ? RED : Math.random() < 0.5 ? RED : 1 - seat;
  let a = any(0, 2 * Math.PI);
  if (opening || Math.random() < 0.8) {
    // anywhere across the ball it's sent at
    const [dx, dy] = [balls[at].x - c.x, balls[at].y - c.y];
    const wide = Math.min((2 * R) / Math.hypot(dx, dy), 1);
    a = Math.atan2(dy, dx) + Math.asin(wide) * any(-1, 1);
  }
  const v = any(0.4, 0.85) * FAST;
  const spin = [any(-0.45, 0.45), any(-0.2, 0.4)];
  return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin };
}

const plays = (state, seat, { vx, vy, spin }) =>
  shoot(state, seat, vx, vy, spin);
const shook = (shot) => {
  const [vx, vy] = shaken([shot.vx, shot.vy], SHAKE);
  return { ...shot, vx, vy };
};

async function act(state, seat) {
  const found = [];
  // the nearest to one, where none does: the most cushions with a ball met
  let near = null;
  for (let i = 0; i < TRIES && found.length < FOUND; i++) {
    if (i % SLICE === SLICE - 1) await rest();
    const shot = guess(state, seat);
    if (against(state.balls[seat], shot.vx, shot.vy)) continue;
    const { made, rails, met } = plays(state, seat, shot).last;
    if (made) {
      let sure = 0;
      for (let n = 0; n < AGAIN; n++)
        sure += Number(plays(state, seat, shook(shot)).last.made);
      found.push({ shot, sure });
    } else if (!near || met * 4 + rails > near.worth)
      near = { shot, worth: met * 4 + rails };
  }
  const best = found.sort((a, b) => b.sure - a.sure)[0] ?? near;
  return plays(state, seat, shook(best.shot));
}

export default {
  play: act, // once the shot before it has stopped
  wait: ({ last }) => (last.ms ?? 0) + 1000,
};
