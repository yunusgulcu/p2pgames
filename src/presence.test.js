import { afterEach, expect, test, vi } from "vitest";
import * as Y from "yjs";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
} from "y-protocols/awareness";
import { nameFor } from "./Components/botName";
import { checkPresence, isDirect, playerOf, present, takes } from "./presence";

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

// this page in a public room, connected to `peers`; `says(from, client, state)`,
// what one of them tells of a page, applied where it's taken
function meeting(peers) {
  vi.stubGlobal("location", { pathname: "/yacht" });
  const mine = new Awareness(new Y.Doc());
  checkPresence(mine);
  const room = {
    peerId: "me",
    webrtcConns: new Map(peers.map((p) => [p, { connected: true }])),
    bcConns: new Set(),
  };
  const says = (from, client, state, clock = 1) => {
    if (!takes(mine, room, from, client, state)) return false;
    if (clock <= (mine.meta.get(client)?.clock ?? 0)) return false;
    if (state) mine.states.set(client, state);
    else mine.states.delete(client);
    mine.meta.set(client, { clock, lastUpdated: 0 });
    return true;
  };
  return { mine, room, says };
}
const page = (peer, id, more) => ({ peer, user: { id }, ...more });

test("a page at a public table speaks for itself alone, as one player", () => {
  const { mine, room, says } = meeting(["a", "b"]);
  // hearsay of one not met yet, made out to be the newest there is
  expect(says("b", 1, { user: { id: "x" } }, 1e9)).toBe(true);
  expect(isDirect(mine, 1)).toBe(false);
  expect(says("a", 1, page("a", "ayse"))).toBe(true);
  expect(isDirect(mine, 1)).toBe(true);
  expect(says("b", 2, page("b", "bora"))).toBe(true);
  // nor of one who's here: that it's another, or gone; nor as its page
  for (const state of [page("a", "x"), page("b", "x"), { user: {} }, null])
    expect(says("b", 1, state, 9)).toBe(false);
  expect(says("b", 3, page("a", "ayse"))).toBe(false);
  expect(says("b", 3, page("me", "x"))).toBe(false);
  // nor as two pages, or another player than it came as
  expect(says("b", 3, page("b", "bora"))).toBe(false);
  expect(says("b", 2, page("b", "can"), 9)).toBe(false);
  expect(says("b", 2, { user: { id: "can" } }, 9)).toBe(false);
  expect(says("b", 2, page("b", "bora", { deal: "x1" }), 9)).toBe(true);
  expect(says("b", mine.clientID, page("b", "x"), 9)).toBe(false);
  expect(playerOf(mine, "a")).toBe("ayse");
  expect(playerOf(mine, "b")).toBe("bora");
  // one it isn't connected to, by the others
  expect(says("b", 4, page("d", "deniz"))).toBe(true);
  expect(playerOf(mine, "d")).toBeNull();
  // gone, by itself; and once its connection is, by anyone
  expect(says("a", 1, null, 9)).toBe(true);
  room.webrtcConns.delete("b");
  expect(says("a", 2, null, 99)).toBe(true);
  mine.destroy();
});

test("one who comes as somebody already here is nobody, till they've gone", () => {
  const { mine, room, says } = meeting(["a", "b"]);
  says("a", 1, page("a", "ayse"));
  says("b", 2, page("b", "ayse"));
  expect(playerOf(mine, "a")).toBe("ayse");
  expect(playerOf(mine, "b")).toBeNull();
  expect(playerOf(mine, "c")).toBeNull();
  room.webrtcConns.delete("a");
  expect(playerOf(mine, "b")).toBe("ayse");
  mine.destroy();
});
