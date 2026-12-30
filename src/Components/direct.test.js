import { assert, test, vi } from "vitest";
import { checkPresence } from "../presence";
import { direct, joining, letting, piecesOf } from "./direct";

const through = (pieces) => {
  const got = [];
  const take = joining((text) => got.push(text));
  pieces.forEach(take);
  return got;
};

test("a long message comes whole from its pieces, its letters and emoji too", () => {
  const long = { a: "👍ğ".repeat(9000) };
  const pieces = piecesOf(JSON.stringify(long));
  assert.isAbove(pieces.length, 2);
  const [text, ...rest] = through([...pieces, ...piecesOf('"b"')]);
  assert.deepEqual(JSON.parse(text), long);
  assert.deepEqual(rest, ['"b"']);
});

test("one that never ends is dropped, the next one heard", () => {
  const endless = Array(40).fill(`+${"x".repeat(16000)}`);
  assert.deepEqual(through([...endless, ".x", ".next"]), ["next"]);
});

// a room this page (peer "me") is in with `users`, each { peer: user's id },
// connected straight to `peers`; `got`: what went down each one's channel
function roomOf(users, peers) {
  const got = Object.fromEntries(peers.map((p) => [p, []]));
  const lines = {};
  const states = new Map(
    Object.entries(users).map(([peer, id], i) => [i, { peer, user: { id } }]),
  );
  const conn = (p) => ({
    connected: true,
    peer: {
      connected: true,
      _pc: {
        createDataChannel: () =>
          (lines[p] = {
            readyState: "open",
            send: (piece) => got[p].push(piece),
            close() {},
          }),
      },
    },
  });
  const awareness = {
    states,
    meta: new Map(),
    getStates: () => states,
    getLocalState: () => ({ peer: "me" }),
  };
  checkPresence(awareness);
  const provider = {
    roomName: "unit",
    room: {
      peerId: "me",
      webrtcConns: new Map(peers.map((p) => [p, conn(p)])),
      bcConns: new Set(),
    },
    awareness,
    on() {},
    off() {},
  };
  const heard = [];
  const line = direct(provider, (...said) => heard.push(said));
  // what another page sends down its channel to this one
  const hears = (p, message) =>
    piecesOf(JSON.stringify(message)).forEach((data) =>
      lines[p].onmessage({ data }),
    );
  return { got, heard, hears, line, awareness, room: provider.room };
}

test("what's for one player goes to their pages alone, or not at all", () => {
  const users = { a: "bora", b: "can", c: "bora", d: "ece" };
  const { got, line } = roomOf(users, ["a", "b", "c"]);
  assert.isTrue(line.send("hush", "bora"));
  assert.deepEqual(
    Object.values(got).map((pieces) => pieces.length),
    [1, 0, 1],
  );
  // Ece's here, but this page has no way straight to her
  assert.isFalse(line.send("hush", "ece"));
  assert.lengthOf(got.b, 0);
  line.send("all");
  assert.lengthOf(got.b, 1);
  line.close();
});

test("so many a second are let through, and as many the next", () => {
  const lets = letting(2);
  assert.deepEqual([0, 5, 9, 999].map(lets), [true, true, false, false]);
  assert.deepEqual([1000, 1001, 1002].map(lets), [true, true, false]);
  assert.isTrue(letting(Infinity)(0));
});

test("at a public table what's heard is the player's whose connection it came over, or nobody's, and goes no further", () => {
  vi.stubGlobal("location", { pathname: "/yacht" });
  const { got, heard, hears, line, awareness, room } = roomOf(
    { a: "bora", b: "can" },
    ["a", "b"],
  );
  const say = (id) => hears("a", { id, reached: ["a"], said: "hi" });
  say("m1");
  awareness.takes(room, "a", 0, { peer: "a", user: { id: "bora" } });
  say("m2");
  assert.deepEqual(heard, [
    ["hi", null],
    ["hi", "bora"],
  ]);
  assert.lengthOf(got.b, 0);
  line.close();
  vi.unstubAllGlobals();
});

test("a long message, or one of a flood, isn't heard at a public table", () => {
  const flood = (pathname) => {
    vi.stubGlobal("location", { pathname });
    const { got, heard, hears, line } = roomOf({ a: "bora", b: "can" }, [
      "a",
      "b",
    ]);
    const send = (id, said) => hears("a", { id, reached: ["a"], said });
    send("long", "x".repeat(5000));
    send("x".repeat(200), "hi");
    for (let i = 0; i < 1000; i++) send(`m${i}`, "hi");
    line.close();
    return [heard.length, got.b.length];
  };
  const [heard, passed] = flood("/yacht");
  assert.equal(passed, 0);
  // (the busiest second of it, or two)
  assert.isAtMost(heard, 400);
  assert.isAtLeast(heard, 190);
  // a room by a link takes what its players send
  assert.deepEqual(flood("/k7qp"), [1001, 1001]);
  vi.unstubAllGlobals();
});
