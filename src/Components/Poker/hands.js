import { groupBy, sortBy } from "lodash-es";
import { ACE, rankOf, suitOf } from "../Cards/cards";

// The hands of poker (https://www.pagat.com/poker/rules/ranking.html), the
// highest last
export const HANDS = [
  "High card",
  "A pair",
  "Two pairs",
  "Three of a kind",
  "Straight",
  "Flush",
  "Full house",
  "Four of a kind",
  "Straight flush",
];

// the top rank of a straight in ranks from the highest, or 0: the ace also
// goes under the two
function straight(ranks) {
  const all = new Set(ranks.includes(ACE) ? [...ranks, 1] : ranks);
  for (let top = ACE; top > 4; top--)
    if ([0, 1, 2, 3, 4].every((i) => all.has(top - i))) return top;
  return 0;
}

// the best five of up to seven cards: a number, the higher the better, as
// much for as good a hand; `kindOf` which of HANDS it is
export function valueOf(cards) {
  const ranks = cards.map(rankOf).sort((a, b) => b - a);
  const flush = Object.values(groupBy(cards, suitOf)).find((c) => c.length > 4);
  const flushed = flush?.map(rankOf).sort((a, b) => b - a);
  const value = (kind, order) =>
    [0, 1, 2, 3, 4].reduce((v, i) => v * 15 + (order[i] ?? 0), kind);
  const run = flush && straight(flushed);
  if (run) return value(8, [run]);
  const sets = sortBy(Object.values(groupBy(ranks)), [
    (s) => -s.length,
    (s) => -s[0],
  ]);
  const [a, b] = sets;
  const rest = (...used) => ranks.filter((r) => !used.includes(r));
  if (a.length === 4) return value(7, [a[0], rest(a[0])[0]]);
  if (a.length === 3 && b?.length > 1) return value(6, [a[0], b[0]]);
  if (flush) return value(5, flushed);
  const top = straight(ranks);
  if (top) return value(4, [top]);
  if (a.length === 3) return value(3, [a[0], ...rest(a[0]).slice(0, 2)]);
  if (a.length === 2 && b?.length === 2)
    return value(2, [a[0], b[0], rest(a[0], b[0])[0]]);
  if (a.length === 2) return value(1, [a[0], ...rest(a[0]).slice(0, 3)]);
  return value(0, ranks);
}
export const kindOf = (value) => Math.floor(value / 15 ** 5);
