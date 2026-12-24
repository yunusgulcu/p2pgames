import { useCallback, useEffect, useMemo } from "react";
import { groupBy, sortBy } from "lodash-es";
import { inPublic } from "../publicRooms";
import { botPace } from "../utils/botPace";

// The roll for who starts, before the first deal: everyone in turn, round
// the table, throws a die, the highest starts, a tie at the top thrown again
// by those in it. One value in the table's map, `roll`, written by whoever's
// up: { who, seats, dice, ranked }, `who` naming everyone in it (a seat
// changing hands ends it), `seats` their keys clockwise, `dice` each one's
// throws. `ranked` (useRollOrder, where more than two can play): it's for
// everyone's place in the order, the highest to the lowest, so any tie's
// thrown again.

// off in the e2e's, but for the tests of it (sessionStorage `roll`)
const ROLLS =
  import.meta.env.MODE !== "e2e" || !!globalThis.sessionStorage?.roll;
const BOT_MS = 2000;
// a player's, thrown by itself in a public room, where no one's waited for
const PLAYER_MS = 10000;
// the last throw's flight, and how long who starts is up before the deal
const SHOWN_MS = 3000;

const d6 = () => 1 + Math.floor(Math.random() * 6);

// `seats` by their throws, the `n`th on: whose next is still to come, or
// null once no two are level
function level(seats, dice, n = 0) {
  if (seats.length < 2) return null;
  const up = seats.find((k) => !dice[k]?.[n]);
  if (up !== undefined) return up;
  const tied = sortBy(
    groupBy(seats, (k) => dice[k][n]),
    (g) => -dice[g[0]][n],
  );
  return tied.map((g) => level(g, dice, n + 1)).find((k) => k !== null) ?? null;
}

// who's to throw (`up`), or once it's settled who starts (`starter`)
export function standing({ seats, dice, ranked }) {
  if (ranked) {
    const up = level(seats, dice);
    const [starter] = up === null ? order({ seats, dice, ranked }) : [null];
    return { up, starter };
  }
  let left = seats;
  for (let n = 0; ; n++) {
    const up = left.find((k) => !dice[k]?.[n]);
    if (up !== undefined) return { up, starter: null };
    const top = Math.max(...left.map((k) => dice[k][n]));
    left = left.filter((k) => dice[k][n] === top);
    if (left.length === 1) return { up: null, starter: left[0] };
  }
}

// the seats as they'd play: the highest so far first, then clockwise, or
// `ranked` each by their own
export function order({ seats, dice, ranked }) {
  const beats = (a = [], b = []) => {
    const n = a.findIndex((d, i) => d !== b[i]);
    return n >= 0 && a[n] > (b[n] ?? 0);
  };
  if (ranked) {
    const by = (a, b) => beats(dice[b], dice[a]) - beats(dice[a], dice[b]);
    return seats.toSorted(by);
  }
  const lead = seats.reduce((x, k) => (beats(dice[k], dice[x]) ? k : x));
  const at = seats.indexOf(lead);
  return [...seats.slice(at), ...seats.slice(0, at)];
}

export function cast(roll, n = d6()) {
  const { up } = standing(roll);
  if (up === null) return roll;
  const dice = { ...roll.dice, [up]: [...(roll.dice[up] ?? []), n] };
  return { ...roll, dice };
}

// `who`: everyone at the table now, null while nobody could roll; `mine`,
// `bots`: the keys this page throws for, its bots' by themselves; `starts`:
// whether this page, the one page, deals (`go`, given the roll and who
// starts) once it's settled; not while `hold`.
// Returns null while there's none, else { seats, dice, up, starter, press },
// `press` null when it isn't this page's throw; and `begin(seats, ranked)`.
export function useRoll({ map, who, mine, bots, starts, hold, go }) {
  const kept = map.get("roll");
  const roll = who && kept?.who === who ? kept : null;
  const { up, starter } = roll ? standing(roll) : {};
  const press = useCallback(() => map.set("roll", cast(roll)), [map, roll]);

  const botUp = !!roll && !hold && bots.includes(up);
  useEffect(() => {
    if (!botUp) return;
    const timer = setTimeout(press, Number(botPace() ?? BOT_MS));
    return () => clearTimeout(timer);
  }, [botUp, press]);

  const settled = !!roll && up === null && starts && !hold;
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => go(roll, starter), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [settled]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = useCallback(
    (seats, ranked = false) =>
      map.set("roll", { who, seats, dice: {}, ranked }),
    [map, who],
  );
  const canPress = !hold && mine.includes(up);
  const late = canPress && !!inPublic();
  useEffect(() => {
    if (!late) return;
    const timer = setTimeout(press, PLAYER_MS);
    return () => clearTimeout(timer);
  }, [late, press]);
  const rolling = useMemo(
    () =>
      roll && {
        seats: order(roll),
        dice: roll.dice,
        ranked: roll.ranked,
        up,
        starter,
        press: canPress ? press : null,
      },
    [roll, up, starter, canPress, press],
  );
  return [rolling, ROLLS ? begin : null];
}
