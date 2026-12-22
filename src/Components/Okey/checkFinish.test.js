import { assert, test } from "vitest";
import { checkFinished } from "./checkFinish";
import { createTile } from "./utils";

const maxHandSize = 26; // a classic rack: two rows of 13

function makeHand(hand) {
  const paddedHand = hand.concat(Array(maxHandSize - hand.length));
  assert.equal(paddedHand.length, maxHandSize);
  assert.equal(paddedHand.filter((h) => h !== null).length, 14);
  return paddedHand;
}

const indicator = createTile("black", 13, 1);
const okey = createTile("black", 1, 1);

// a hand in short: r5 is red 5 (k black, b blue, y yellow), ok the okey
// (black 1 here), fake a fake okey, | a gap; a tile written twice is its
// second copy
function hand(text) {
  const seen = {};
  const colors = { r: "red", k: "black", b: "blue", y: "yellow" };
  const tiles = text.split(" ").map((x) => {
    if (x === "|") return null;
    if (x === "ok") return okey;
    if (x === "fake") return createTile("yellow", "👌");
    seen[x] = (seen[x] ?? -1) + 1;
    return createTile(colors[x[0]], Number(x.slice(1)), seen[x]);
  });
  return makeHand(tiles);
}

// valid groups to make up 14 with the one under test
const fill9 = "| y1 y2 y3 | b10 r10 y10 | b2 b3 b4";
const fill10 = "| y1 y2 y3 | b10 r10 y10 | r2 r3 r4 r5";
const fill11 = "| y1 y2 y3 y4 | b10 r10 y10 k10 | r2 r3 r4";

const refused = (h) => assert.isFalse(checkFinished(hand(h), indicator), h);
const finishes = (h) => assert.isTrue(checkFinished(hand(h), indicator), h);

test("a hand finishes when every group on the rack is sets and runs", () => {
  finishes("r9 b9 y9 k9 | r12 r13 r1 | r5 r6 r7 r8 | b13 k13 y13");
  finishes("y6 b6 r6 | fake k2 k3 | b1 b2 b3 b4 b5 | r12 y12 k12"); // as black 1
  finishes("y1 y2 y3 y4 | b10 k10 y10 r10 | r11 r12 r13 r1 r2 r3"); // two runs, no gap
  finishes("r12 r13 r1 r2 r3 r4 | y1 y2 y3 y4 | b10 k10 y10 r10");
  finishes("r1 ok r3 k4 b4 y4 r4 k1 k2 k3 k4 r3 y3 b3"); // no gaps at all
  finishes("r5 r6 r7 b7 k7 y7 | y1 y2 y3 y4 | b2 b3 b4 b5"); // a run, then a set
  finishes(`r7 r6 r5 ${fill11}`); // a run downwards
  finishes(`r5 ok r7 ${fill11}`); // the okey as the 6

  refused(`k8 k9 r9 ${fill11}`);
  refused(`r5 r6 r7 b7 ${fill10}`); // a run turning into a set
  refused(`k6 b6 r6 r7 ${fill10}`); // a set turning into a run
  refused(`r5 r6 r7 b7 k7 ${fill9}`);
  refused(`r5 b5 r5 ${fill11}`); // a set with a colour twice
  refused(`r5 b5 k5 y5 r5 ${fill9}`);
  refused(`r5 r6 r5 ${fill11}`); // a run going back
  refused(`r13 r1 r2 ${fill11}`);
  refused(`r2 r1 r13 ${fill11}`);
  refused(`r5 ok b9 ${fill11}`); // the okey doesn't join anything to anything
  refused(`r5 fake b9 ${fill11}`); // a fake okey is the okey's face value, not wild
  refused(`r5 r6 ok k9 b9 ${fill9}`);
  refused(`r7 r5 r6 ${fill11}`); // a run as it lies on the rack
  // two tiles alone, on their own or run on into the rest, and one, in the rack's last slot too
  refused("r1 r2 b3 b4 b5 b6 b7 b8 k2 k3 k4 y4 y5 y6");
  refused("r1 r2 | b3 b4 b5 b6 b7 b8 | k2 k3 k4 | y4 y5 y6");
  refused("r1 r2 r3 | b5 b6 b7 | k9 k10 k11 k12 | r8 k8 b8 | y2");
  const last = hand("r1 r2 r3 | b5 b6 b7 | k9 k10 k11 k12 | r8 k8 b8 | y2");
  while (!last.at(-1)) last.pop();
  assert.isFalse(checkFinished(last, indicator));
});

test("seven pairs finish, never six and a run", () => {
  const six = "r1 r1 y5 y5 y13 y13 b4 b4 k3 k3 r3 r3";
  finishes(`${six} b11 b11`);
  refused(`${six} r5 r6`);
  refused(`${six} r5 ok`);
});

test("12-13-1 finishes only where runs wrap (classic, not Americano)", () => {
  const hand = makeHand([
    ...[createTile("red", 12), createTile("red", 13), createTile("red", 1)],
    null,
    ...[createTile("blue", 5), createTile("blue", 6), createTile("blue", 7)],
    null,
    ...[createTile("yellow", 2), createTile("yellow", 3)],
    createTile("yellow", 4),
    createTile("yellow", 5),
    null,
    ...[createTile("red", 9), createTile("blue", 9), createTile("yellow", 9)],
    createTile("red", 2),
  ]);
  hand[hand.findIndex((t) => t?.id.startsWith("red2-"))] = null; // thrown
  assert.isTrue(checkFinished(hand, indicator));
  assert.isFalse(checkFinished(hand, indicator, false));
});
