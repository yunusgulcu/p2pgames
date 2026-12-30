import { useCallback, useEffect, useMemo, useRef } from "react";
import { groupBy, isEqual } from "lodash-es";
import { botPace } from "../utils/botPace";

// The roll for who starts, before the first deal: everyone throws a die, all
// at once, the highest starts, a tie at the top thrown again by those in it.
// In the table's map: `roll`, { id, who, seats, ranked }, `who` naming
// everyone in it (a seat changing hands ends it), `seats` their keys
// clockwise; and each one's throws by themselves, `roll-<key>`, { id, dice },
// so two at the same moment both count. `ranked` (useRollOrder, where more
// than two can play): it's for everyone's place in the order, the highest to
// the lowest, so any tie's thrown again.

// off in the e2e's, but for the tests of it (sessionStorage `roll`)
const ROLLS =
  import.meta.env.MODE !== "e2e" || !!globalThis.sessionStorage?.roll;
const BOT_MS = 2000;
// how long a throw's waited for, then thrown by the page that deals
const WAIT_MS = 10000;
// the last throw's flight, and how long who starts is up before the deal
const SHOWN_MS = 3000;

const d6 = () => 1 + Math.floor(Math.random() * 6);

const count = (dice, k) => dice[k]?.length ?? 0;

// those of `seats` still to make their `n`th throw, or a later one where
// two are level
function level(seats, dice, n = 0) {
  if (seats.length < 2) return [];
  const up = seats.filter((k) => count(dice, k) <= n);
  if (up.length) return up;
  return Object.values(groupBy(seats, (k) => dice[k][n])).flatMap((g) =>
    level(g, dice, n + 1),
  );
}

// who's to throw (`up`), and once no one is, who starts (`starter`)
export function standing({ seats, dice, ranked }) {
  if (ranked) {
    const up = level(seats, dice);
    return {
      up,
      starter: up.length ? null : order({ seats, dice, ranked })[0],
    };
  }
  let left = seats;
  for (let n = 0; ; n++) {
    const up = left.filter((k) => count(dice, k) <= n);
    if (up.length) return { up, starter: null };
    const top = Math.max(...left.map((k) => dice[k][n]));
    left = left.filter((k) => dice[k][n] === top);
    if (left.length === 1) return { up, starter: left[0] };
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

// Another page's roll could be anything (publicRooms.js), and one of nobody,
// or a throw that's no number, would be worked out for ever: a roll's of
// those at the table, `keys`, each once, and a throw's a die's
export const isRoll = ({ seats }, keys) =>
  Array.isArray(seats) &&
  seats.length > 1 &&
  isEqual(seats.toSorted(), keys.toSorted());
export const diceOf = ({ dice }) =>
  Array.isArray(dice) && dice.every((d) => [1, 2, 3, 4, 5, 6].includes(d))
    ? dice
    : [];

// `who`: everyone at the table now, null while nobody could roll, `keys` their
// seats'; `mine`,
// `bots`: the keys this page throws for, its bots' by themselves; `starts`:
// whether this page, the one page, throws for whoever hasn't in time, and
// deals (`go`, given the roll and who starts) once it's settled; not while
// `hold`.
// Returns null while there's none, else { seats, dice, ranked, up, starter,
// next, press, time }: `next` the one of this page's to throw, by `press`,
// null when none is, `time` what's left to throw in (TurnTime.jsx); and
// `begin(seats, ranked)`.
export function useRoll({ map, who, keys, mine, bots, starts, hold, go }) {
  const kept = map.get("roll");
  const on = !!who && kept?.who === who && isRoll(kept, keys);
  const throws =
    on &&
    JSON.stringify(
      kept.seats.map((k) => {
        const its = map.get(`roll-${k}`);
        return [k, its?.id === kept.id ? diceOf(its) : []];
      }),
    );
  const roll = useMemo(
    () => throws && { ...kept, dice: Object.fromEntries(JSON.parse(throws)) },
    [kept, throws],
  );
  const { up, starter } = useMemo(
    () => (roll ? standing(roll) : { up: [], starter: null }),
    [roll],
  );
  // which throw is waited for, the first nobody's behind on
  const round = Math.min(...up.map((k) => count(roll.dice, k)));

  const cast = useCallback(
    (keys) =>
      map.doc.transact(() => {
        for (const k of keys) {
          const its = map.get(`roll-${k}`);
          const dice = roll.dice[k];
          // thrown since this page last drew
          if (its?.id === roll.id && diceOf(its).length > dice.length) continue;
          map.set(`roll-${k}`, { id: roll.id, dice: [...dice, d6()] });
        }
      }),
    [map, roll],
  );
  // the timers' throws, of those up as they run out
  const latest = useRef();
  latest.current = { cast, up, roll, bots };

  // each with its throws so far: one level again is up anew
  const botsUp = hold
    ? ""
    : up
        .flatMap((k) =>
          bots.includes(k) ? [`${k}:${count(roll.dice, k)}`] : [],
        )
        .join();
  useEffect(() => {
    if (!botsUp) return;
    const timer = setTimeout(
      () => {
        const { cast, up, bots } = latest.current;
        cast(up.filter((k) => bots.includes(k)));
      },
      Number(botPace() ?? BOT_MS),
    );
    return () => clearTimeout(timer);
  }, [botsUp, roll?.id]);

  const waits = starts && !hold && up.length > 0;
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => {
      const { cast, up, roll } = latest.current;
      cast(up.filter((k) => count(roll.dice, k) === round));
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [waits, roll?.id, round]);

  const settled = !!roll && !up.length && starts && !hold;
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => go(roll, starter), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [settled, roll]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = useCallback(
    (seats, ranked = false) =>
      map.set("roll", { id: Math.random(), who, seats, ranked }),
    [map, who],
  );
  const next = hold ? undefined : mine.find((k) => up.includes(k));
  const rolling = useMemo(
    () =>
      roll && {
        seats: order(roll),
        dice: roll.dice,
        ranked: roll.ranked,
        up,
        starter,
        next,
        press: next === undefined ? null : () => cast([next]),
        time: up.length
          ? {
              key: `${roll.id}/${round}`,
              total: WAIT_MS / 1000,
              left: WAIT_MS / 1000,
              runs: !hold,
            }
          : null,
      },
    [roll, up, starter, next, cast, round, hold],
  );
  return [rolling || null, ROLLS ? begin : null];
}
