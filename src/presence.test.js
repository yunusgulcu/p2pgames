import { afterEach, expect, test, vi } from "vitest";
import * as Y from "yjs";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
} from "y-protocols/awareness";
import { nameFor } from "./Components/botName";
import { checkPresence, present } from "./presence";

afterEach(() => vi.unstubAllGlobals());

const said = {
  user: { id: "k3j2", name: nameFor("k3j2"), color: "red" },
  build: 1767000000000,
  deal: "x1y2",
  peer: "p-1",
  call: false,
  watch: { asks: ["u2"], sees: null, lets: [] },
  knock: { x: 0.1, y: -0.2, by: 0, at: 1 },
  turn: { key: "x1y2.4", left: 12.5, runs: true },
  holds: { at: 0, play: "x1y2/4" },
  hand: { at: "slot", n: 3, holds: "red7-0" },
  aims: {
    play: "x1y2",
    angle: 1,
    power: 0.5,
    spin: [0, 0],
    at: { x: 1, y: 2 },
  },
  crank: { deg: 90, pick: null },
};

test("what a page says of itself is taken as it is", () => {
  expect(present(said)).toEqual(said);
  // a move's own objects stay the same ones, so nothing's drawn again
  expect(present(said).turn).toBe(said.turn);
  expect(present({ watch: { asks: [] }, holds: null, aims: null })).toEqual({
    watch: { asks: [] },
  });
});

test("anything else a page says is left out, field by field", () => {
  const image = 'url("data:image/png;base64,AAAA")';
  expect(present({ user: { id: "u1", name: "words", color: image } })).toEqual({
    user: { id: "u1", name: nameFor("u1"), color: "gray" },
  });
  for (const id of [{ toString: 1 }, 5, "", null, "x".repeat(101)])
    expect(present({ user: { id, name: "words" } })).toEqual({});
  const wrong = {
    build: "9",
    deal: {},
    peer: 5,
    call: "yes",
    watch: { asks: 5 },
    knock: { x: "words", y: 0, at: 1 },
    turn: { key: "a", left: "words" },
    holds: { at: {}, play: "a" },
    hand: { at: 5, n: 3, holds: "a" },
    aims: { ...said.aims, spin: 5 },
    crank: { deg: "words" },
    words: "words of my own",
  };
  expect(present(wrong)).toEqual({});
  for (const lets of [5, [{}], Array(101).fill("a")])
    expect(present({ watch: { lets } })).toEqual({});
  for (const state of [null, 5, "words", [1]])
    expect(present(state)).toEqual({});
});

test("only a public room's presence is checked, and before anyone reads it", () => {
  const theirs = new Awareness(new Y.Doc());
  theirs.setLocalState({
    user: { id: "u1", name: "words" },
    watch: { asks: 5 },
  });
  const come = (pathname) => {
    vi.stubGlobal("location", { pathname });
    const mine = new Awareness(new Y.Doc());
    checkPresence(mine);
    const read = [];
    mine.on("change", () => read.push(mine.getStates().get(theirs.clientID)));
    const update = encodeAwarenessUpdate(theirs, [theirs.clientID]);
    applyAwarenessUpdate(mine, update, null);
    const heard = [...read];
    mine.destroy();
    return heard;
  };
  expect(come("/yacht")).toEqual([
    { user: { id: "u1", name: nameFor("u1"), color: "gray" } },
  ]);
  expect(come("/k7qp")).toEqual([theirs.getLocalState()]);
  theirs.destroy();
});
