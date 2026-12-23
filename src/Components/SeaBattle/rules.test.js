import { assert, test } from "vitest";
import {
  SHIPS,
  anyFleet,
  fire,
  fits,
  laying,
  newGame,
  place,
  resign,
  squaresOf,
} from "./rules";
import bot from "./bot";

// each ship in a row of its own, from the left
const ROWS = SHIPS.map((_, i) => ({ at: i * 10, down: false }));
const laid = () => {
  const s = newGame(null, ["a", "b"]);
  return place(place(s, 0, ROWS), 1, ROWS);
};

test("ships lie on the sea, none over another", () => {
  assert.isTrue(fits(ROWS));
  assert.isNull(squaresOf({ at: 6, down: false }, 5), "off the side");
  assert.isNull(squaresOf({ at: 60, down: true }, 5), "off the foot");
  assert.isFalse(fits(ROWS.with(1, { at: 4, down: true })));
  for (let i = 0; i < 50; i++) assert.isTrue(fits(anyFleet()));
});

test("both lay their ships, then a shot each: a miss, a hit, one sunk", () => {
  let s = newGame(null, ["a", "b"]);
  assert.isUndefined(fire(s, 0, 0), "before they're laid");
  s = place(s, 0, ROWS);
  assert.deepEqual([s.turn, laying(s)], [1, true]);
  s = place(s, 1, ROWS);
  assert.deepEqual([s.turn, laying(s)], [0, false]);
  s = fire(s, 0, 99);
  assert.deepEqual([s.last.hit, s.turn], [false, 1]);
  assert.isUndefined(fire(s, 0, 98), "out of turn");
  s = fire({ ...s, turn: 0 }, 0, 40);
  assert.deepEqual([s.last.hit, s.last.sunk], [true, null]);
  assert.isUndefined(fire({ ...s, turn: 0 }, 0, 40), "twice");
  s = fire({ ...s, turn: 0 }, 0, 41);
  assert.equal(s.last.sunk, 4);
});

test("the last ship sunk wins; the other shoots first next", () => {
  let s = laid();
  const all = ROWS.flatMap((ship, i) => squaresOf(ship, SHIPS[i]));
  for (const at of all) s = fire({ ...s, turn: 0 }, 0, at);
  assert.deepEqual([s.turn, s.winner, s.score], [null, { seat: 0 }, [1, 0]]);
  assert.equal(newGame(s, ["a", "b"]).start, 1);
  assert.deepEqual(resign(laid(), 0).winner, { seat: 1 });
});

test("the bot sinks a fleet in far fewer shots than the sea's squares", () => {
  let shots = 0;
  for (let k = 0; k < 30; k++) {
    let s = place(place(newGame(null, ["a", "b"]), 0, ROWS), 1, anyFleet());
    for (; s.turn !== null; shots++) s = bot.play({ ...s, turn: 0 }, 0);
  }
  assert.isBelow(shots / 30, 55);
});
