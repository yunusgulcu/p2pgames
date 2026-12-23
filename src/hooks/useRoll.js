import { useCallback, useEffect, useMemo } from "react";
import { botPace } from "../utils/botPace";

// The roll for who starts, before the first deal: everyone in turn, round
// the table, throws a die, the highest starts, a tie at the top thrown again
// by those in it. One value in the table's map, `roll`, written by whoever's
// up: { who, seats, dice }, `who` naming everyone in it (a seat changing
// hands ends it), `seats` their keys clockwise, `dice` each one's throws.

// off in the e2e's, but for the tests of it (sessionStorage `roll`)
const ROLLS =
  import.meta.env.MODE !== "e2e" || !!globalThis.sessionStorage?.roll;
const BOT_MS = 2000;
// the last throw's flight, and how long who starts is up before the deal
const SHOWN_MS = 3000;

const d6 = () => 1 + Math.floor(Math.random() * 6);

// who's to throw (`up`), or once it's settled who starts (`starter`)
export function standing({ seats, dice }) {
  let left = seats;
  for (let n = 0; ; n++) {
    const up = left.find((k) => !dice[k]?.[n]);
    if (up !== undefined) return { up, starter: null };
    const top = Math.max(...left.map((k) => dice[k][n]));
    left = left.filter((k) => dice[k][n] === top);
    if (left.length === 1) return { up: null, starter: left[0] };
  }
}

// the seats as they'd play: the highest so far first, then clockwise
export function order({ seats, dice }) {
  const beats = (a = [], b = []) => {
    const n = a.findIndex((d, i) => d !== b[i]);
    return n >= 0 && a[n] > (b[n] ?? 0);
  };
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
// `press` null when it isn't this page's throw; and `begin(seats)`.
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
    (seats) => map.set("roll", { who, seats, dice: {} }),
    [map, who],
  );
  const canPress = !hold && mine.includes(up);
  const rolling = useMemo(
    () =>
      roll && {
        seats: order(roll),
        dice: roll.dice,
        up,
        starter,
        press: canPress ? press : null,
      },
    [roll, up, starter, canPress, press],
  );
  return [rolling, ROLLS ? begin : null];
}
