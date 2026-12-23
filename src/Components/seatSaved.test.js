import { assert, test } from "vitest";
import { seatSaved } from "./seatSaved";

const [ayse, bora, cem] = ["ayse", "bora", "cem"].map((id) => ({ id }));
const bot = { id: "bot-1", bot: true };
const other = { id: "bot-2", bot: true };
const nobody = { id: null };

test("a saved game's bots and players are back in their seats", () => {
  assert.deepEqual(seatSaved([ayse, bot, null], [ayse, null, null]), [
    ayse,
    bot,
    null,
  ]);
  // sat down elsewhere since
  assert.deepEqual(seatSaved([bot, ayse], [ayse, null]), [bot, ayse]);
  // both sides on one device
  assert.deepEqual(seatSaved([ayse, ayse], [ayse, null]), [ayse, ayse]);
  // nobody at the table yet
  assert.deepEqual(seatSaved([ayse, bot], [null, null]), [ayse, bot]);
});

test("an absent player's seat goes to someone new, or the bot in it, or waits", () => {
  assert.deepEqual(seatSaved([ayse, bora], [ayse, null]), [ayse, bora]);
  assert.deepEqual(seatSaved([ayse, bora], [ayse, cem]), [ayse, cem]);
  assert.deepEqual(seatSaved([ayse, bora], [ayse, other]), [ayse, other]);
  // you, on another browser, in the bot's seat
  assert.deepEqual(seatSaved([bot, ayse], [cem, null]), [bot, cem]);
  // a seat left in the middle of the game
  assert.deepEqual(seatSaved([ayse, bot, nobody], [ayse, cem, null]), [
    ayse,
    bot,
    cem,
  ]);
});

test("someone new with no player's seat to take: a bot's, else beside the game", () => {
  assert.deepEqual(seatSaved([ayse, bot], [ayse, cem]), [ayse, cem]);
  assert.deepEqual(seatSaved([ayse, bora, null], [ayse, bora, cem]), [
    ayse,
    bora,
    cem,
  ]);
  assert.deepEqual(seatSaved([ayse, bora], [cem, ayse, bora]), [ayse, bora]);
});
