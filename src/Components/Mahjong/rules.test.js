import { assert, test } from "vitest";
import bot from "./bot";
import { away, faanOf } from "./hand";
import {
  canClaim,
  claim,
  discard,
  kong,
  kongs,
  newGame,
  pass,
  win,
  worth,
} from "./rules";

const IDS = ["a", "b", "c", "d"];
// kinds by name: "123m 55p EEE", m characters, p circles, s bamboos, the
// winds E S W N, the dragons R G H
const FROM = { m: 0, p: 9, s: 18 };
const HONOURS = "ESWNRGH";
const kinds = (text) =>
  text
    .split(" ")
    .flatMap((w) =>
      w.at(-1) in FROM
        ? [...w.slice(0, -1)].map((n) => FROM[w.at(-1)] + Number(n) - 1)
        : [...w].map((l) => 27 + HONOURS.indexOf(l)),
    );
// tiles of those kinds, none twice
const tiles = (text, used = new Set()) =>
  kinds(text).map((k) => {
    const t = [0, 1, 2, 3].map((i) => k * 4 + i).find((t) => !used.has(t));
    used.add(t);
    return t;
  });
const HOW = { self: false, seat: 28, round: 27 };
const faan = (text, how, melds = []) =>
  faanOf(kinds(text), melds, { ...HOW, ...how });

test("what a hand's worth", () => {
  assert.isNull(faan("123m 456m 789m 12p 55s"));
  const open = [{ kind: "chow", at: 0 }];
  assert.equal(faan("456m 789p 111s 55s", {}, open).faan, 0);
  // all chows, nothing laid down, self-drawn
  assert.equal(faan("123m 456m 789p 234s 55s").faan, 2);
  assert.equal(faan("123m 456m 789p 234s 55s", { self: true }).faan, 3);
  // the round's wind, not the seat's
  assert.equal(faan("456m 789p EEE 55s", {}, open).faan, 1);
  assert.equal(faan("456m 789p EEE 55s", { seat: 27 }, open).faan, 2);
  const pung = [{ kind: "pung", at: 9 }];
  assert.equal(faan("222m 333s 444s 55p", {}, pung).faan, 3);
  assert.equal(faan("123m 456m 789m EE", {}, open).faan, 4);
  assert.equal(faan("234m 456m 789m 99m", {}, open).faan, 8);
  assert.equal(faan("RRR GGG HH 234m", {}, open).faan, 8);
  assert.equal(faan("RRR GGG HHH 55m", {}, open).faan, 11);
  assert.equal(faan("EEE SSS WWW NN", {}, open).faan, 8);
  // limits
  assert.equal(faan("EEE SSS WWW NNN 55m").faan, 13);
  assert.equal(faan("19m 19p 19s ESWNRGH E").faan, 13);
  assert.equal(faan("1112345678999m 5m").faan, 10);
  // hidden pungs: the thrown tile finishing the pair, not a pung
  assert.equal(faan("222m 333p 444s 777s 55p").faan, 10);
  assert.equal(faan("222m 333p 444s 55p 777s").faan, 4);
  assert.equal(faan("222m 333p 444s 55p 777s", { self: true }).faan, 11);
});

test("how far a hand is from ready", () => {
  assert.equal(away(kinds("123m 456m 789p 234s 55s")), -1);
  assert.equal(away(kinds("123m 456m 789p 234s 5s")), 0);
  assert.equal(away(kinds("123m 456m 789p 23s 5s E")), 1);
  assert.equal(away(kinds("19m 19p 19s ESWNRGH")), 0);
  assert.equal(away(kinds("456m 789p 23s 55s"), 1), 0);
});

// seat 0 to throw a 5 of circles, with these other hands
const table = (hands, more) => {
  const used = new Set();
  const s = newGame(null, IDS);
  return {
    ...s,
    dealer: 0,
    first: 0,
    turn: 0,
    hands: ["5p 1s 2s 9s 9m 1m 4p 8s 7m 3m E S W N", ...hands].map((h) =>
      tiles(h, used),
    ),
    drawn: null,
    thrown: 9,
    ...more,
  };
};
const FAR = "1m 4m 7m 1p 9p 1s 4s 7s E S W N R";

test("a win goes before a pung, a pung before a chow", () => {
  const s = table([
    "46p 1m 4m 7m 1s 4s 7s E S W N",
    "55p 1m 4m 7m 9p 1s 4s 7s E S W",
    "123m 456m 789s 46p RR",
  ]);
  const five = s.hands[0][0];
  let g = discard(s, 0, five);
  assert.equal(g.phase, "ask");
  assert.deepEqual(
    g.asks.map((a) => [a.seat, a.can.map((c) => c.kind).join()]),
    [
      [3, "win"],
      [2, "pung"],
      [1, "chow"],
    ],
  );
  assert.isUndefined(claim(g, 2, g.asks[1].can[0]), "not asked yet");
  const won = claim(g, 3, { kind: "win" });
  assert.equal(won.phase, "over");
  assert.deepEqual(won.score, [-4, 0, 0, 4]);
  assert.equal(won.then.dealer, 1);
  g = pass(g, 3);
  const taken = claim(g, 2, canClaim(g, 2)[0]);
  assert.equal(taken.turn, 2);
  assert.lengthOf(taken.hands[2], g.hands[2].length - 2);
  assert.isEmpty(taken.river);
  g = pass(g, 2);
  assert.equal(claim(g, 1, canClaim(g, 1)[0]).melds[1][0].kind, "chow");
  g = pass(g, 1);
  assert.equal(g.turn, 1);
  assert.equal(g.phase, "play");
  assert.lengthOf(g.river, 1);
});

test("a kong draws another tile, one added to a pung may be robbed", () => {
  const s = table([FAR, FAR.replace("1m", "2m"), "123m 456m 789s 46p RR"]);
  const five = s.hands[0][0];
  const rest = s.hands[0].filter((t) => t !== five);
  const pung = {
    kind: "pung",
    at: 13,
    tiles: [0, 1, 2, 3].map((i) => 52 + i).filter((t) => t !== five),
  };
  const g = {
    ...s,
    drawn: five,
    hands: s.hands.with(0, [...rest.slice(3), five]),
    melds: s.melds.with(0, [pung]),
  };
  assert.deepEqual(kongs(g, 0), [13]);
  const asked = kong(g, 0, 13);
  assert.equal(asked.turn, 3);
  assert.isTrue(asked.asked.rob);
  const robbed = win(asked, 3);
  assert.include(
    robbed.rows[0].what.map(([w]) => w),
    "Robbing a kong",
  );
  const made = pass(asked, 3);
  assert.equal(made.turn, 0);
  assert.isTrue(made.spare);
  assert.lengthOf(made.melds[0][0].tiles, 4);
});

test("too few faan can't win", () => {
  const hands = [FAR, FAR.replace("1m", "2m"), "123m 456m 789s 46p RR"];
  const s = discard(table(hands, { least: 3 }), 0, 52);
  assert.isNull(worth({ ...s, phase: "ask", asked: { tile: 52, from: 0 } }, 3));
});

test("four bots play games to their end, every tile accounted for", () => {
  let won = 0;
  for (const mode of ["0.1", "1.1", "3.1"]) {
    let s = newGame(null, IDS, mode);
    for (let i = 0; i < 40000 && s.turn !== null; i++) {
      s = bot.play(s, s.turn);
      assert.isObject(s);
      if (s.phase === "play") {
        const all = [
          ...s.wall,
          ...s.hands.flat(),
          ...s.melds.flat().flatMap((m) => m.tiles),
          ...s.river.map((r) => r.tile),
        ];
        assert.equal(new Set(all).size, 136);
        assert.equal(all.length, 136);
      }
    }
    assert.isNull(s.turn, mode);
    assert.equal(
      s.score.reduce((a, b) => a + b),
      0,
    );
    won += s.rows.filter((r) => r.by !== undefined).length;
  }
  assert.isAbove(won, 6);
}, 60000);
