// What a Mahjong hand is made of, and what it's worth (rules.js). A tile is
// a number, 0 to 135, four of each kind: characters 1 to 9 (kinds 0 to 8),
// circles (9 to 17), bamboos (18 to 26), the winds E S W N (27 to 30), the
// dragons red, green and white (31 to 33).
export const kindOf = (tile) => Math.floor(tile / 4);
export const KINDS = 34;
export const EAST = 27;
export const RED = 31;
const suit = (k) => (k < 27 ? Math.floor(k / 9) : 3);
const rank = (k) => k % 9;
const honour = (k) => k >= EAST;
const end = (k) => honour(k) || rank(k) === 0 || rank(k) === 8;
// whether three in a row may start at a kind
export const runs = (k) => k < 27 && rank(k) < 7;

export function countsOf(kinds) {
  const counts = Array(KINDS).fill(0);
  for (const k of kinds) counts[k]++;
  return counts;
}

// every way `counts` splits into threes: [{ kind: "pung" | "chow", at }…],
// `at` a chow's lowest
function threes(counts) {
  const k = counts.findIndex(Boolean);
  if (k < 0) return [[]];
  const out = [];
  const take = (kinds, set) => {
    for (const j of kinds) counts[j]--;
    for (const more of threes(counts)) out.push([set, ...more]);
    for (const j of kinds) counts[j]++;
  };
  if (counts[k] >= 3) take([k, k, k], { kind: "pung", at: k });
  if (runs(k) && counts[k + 1] && counts[k + 2])
    take([k, k + 1, k + 2], { kind: "chow", at: k });
  return out;
}

const ORPHANS = [...Array(KINDS).keys()].filter(end);
const orphans = (counts) =>
  ORPHANS.every((k) => counts[k]) &&
  counts.reduce((n, c) => n + c, 0) === 14 &&
  counts.every((c, k) => !c || end(k));

// every way a hand's a winning one: [{ pair, sets }], none if it isn't
export function waysOf(kinds) {
  const counts = countsOf(kinds);
  const out = [];
  counts.forEach((n, pair) => {
    if (n < 2) return;
    counts[pair] -= 2;
    for (const sets of threes(counts)) out.push({ pair, sets });
    counts[pair] += 2;
  });
  return out;
}

const NINE = [3, 1, 1, 1, 1, 1, 1, 1, 3];
const nineGates = (counts) => {
  const s = Math.floor(counts.findIndex(Boolean) / 9);
  return s < 3 && NINE.every((n, i) => counts[s * 9 + i] >= n);
};

// The faan of the hand `kinds` (those not laid down, the winning one last)
// with `melds` laid down ({ kind, at, hidden }): the best way to count it,
// { faan, what: [[name, faan]…] }, or null if it isn't a winning one.
// `how`: { self (drawn, not thrown), seat and round (their winds' kinds),
// rob, last, spare (a kong's extra tile), first }
export function faanOf(kinds, melds, how) {
  const won = kinds.at(-1);
  const counts = countsOf(kinds);
  const closed = melds.every((m) => m.hidden);
  const luck = [
    how.first && ["Won at once", 13],
    how.self && ["Self-drawn", 1],
    how.spare && ["On a kong's extra tile", 1],
    how.rob && ["Robbing a kong", 1],
    how.last && ["The last tile", 1],
  ].filter(Boolean);
  const total = (what) => ({
    faan: Math.min(
      13,
      what.reduce((n, [, f]) => n + f, 0),
    ),
    what,
  });
  if (!melds.length && orphans(counts))
    return total([["Thirteen orphans", 13], ...luck]);
  let best = null;
  for (const { pair, sets } of waysOf(kinds)) {
    const all = [...melds, ...sets];
    if (all.length !== 4) continue;
    const three = all.filter((s) => s.kind !== "chow");
    const has = (k) => three.some((s) => s.at === k);
    const used = [pair, ...all.map((s) => s.at)];
    const suits = new Set(used.filter((k) => !honour(k)).map(suit));
    const honours = used.some(honour);
    const pungs = three.length === 4;
    const winds = [27, 28, 29, 30].filter(has).length;
    const dragons = [31, 32, 33].filter(has).length;
    // three of a kind the thrown tile made isn't a hidden one
    const hidden =
      pungs && closed && (how.self || pair === won || counts[won] > 3);
    const limit = [
      winds === 4 && ["Great winds", 13],
      melds.length === 4 &&
        melds.every((m) => m.kind === "kong") && ["All kongs", 13],
      !suits.size && ["All honours", 10],
      pungs && !honours && used.every(end) && ["All ones and nines", 10],
      hidden && ["Four hidden pungs", 10],
      !melds.length &&
        suits.size === 1 &&
        !honours &&
        nineGates(counts) && ["Nine gates", 10],
    ].find(Boolean);
    let what;
    if (limit) what = [limit];
    else {
      const smallWinds = winds === 3 && pair >= 27 && pair < 31;
      const smallDragons = dragons === 2 && pair >= RED;
      what = [
        !three.length && ["All chows", 1],
        pungs && ["All pungs", 3],
        suits.size === 1 && !honours && ["All one suit", 7],
        smallWinds && ["Small winds", 6],
        suits.size === 1 && honours && !smallWinds && ["Mixed one suit", 3],
        pungs && used.every(end) && ["Ones, nines and honours", 1],
        dragons === 3 && ["Great dragons", 8],
        smallDragons && ["Small dragons", 5],
        dragons < 3 && !smallDragons && dragons > 0 && ["Dragons", dragons],
        has(how.seat) && ["Your own wind", 1],
        has(how.round) && ["The round's wind", 1],
      ].filter(Boolean);
      if (closed) what.push(["Nothing laid down", 1]);
    }
    const now = total([...what, ...luck]);
    if (!best || now.faan > best.faan) best = now;
  }
  return best;
}

// How many tiles a hand is from ready, -1 a winning one, with `melds` laid
// down already
export function away(kinds, melds = 0) {
  const counts = countsOf(kinds);
  let best = 8;
  const go = (k, sets, parts, pair) => {
    while (k < KINDS && !counts[k]) k++;
    const room = Math.min(parts, 4 - sets);
    best = Math.min(best, 8 - 2 * sets - room - (pair ? 1 : 0));
    if (k >= KINDS) return;
    const take = (tiles, ...next) => {
      for (const j of tiles) counts[j]--;
      go(k, ...next);
      for (const j of tiles) counts[j]++;
    };
    if (sets < 4) {
      if (counts[k] >= 3) take([k, k, k], sets + 1, parts, pair);
      if (runs(k) && counts[k + 1] && counts[k + 2])
        take([k, k + 1, k + 2], sets + 1, parts, pair);
    }
    if (counts[k] >= 2) {
      if (!pair) take([k, k], sets, parts, true);
      if (sets + parts < 4) take([k, k], sets, parts + 1, pair);
    }
    if (sets + parts < 4 && k < 27) {
      if (rank(k) < 8 && counts[k + 1]) take([k, k + 1], sets, parts + 1, pair);
      if (rank(k) < 7 && counts[k + 2]) take([k, k + 2], sets, parts + 1, pair);
    }
    // the rest of this kind left alone
    const n = counts[k];
    counts[k] = 0;
    go(k + 1, sets, parts, pair);
    counts[k] = n;
  };
  go(0, melds, 0, false);
  if (!melds && kinds.length >= 13) {
    const held = ORPHANS.filter((k) => counts[k]);
    const two = held.some((k) => counts[k] > 1);
    best = Math.min(best, 13 - held.length - (two ? 1 : 0));
  }
  return best;
}
