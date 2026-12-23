import { assert, test } from "vitest";
import { direct, joining, piecesOf } from "./direct";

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
  const states = new Map(
    Object.entries(users).map(([peer, id], i) => [i, { peer, user: { id } }]),
  );
  const conn = (p) => ({
    peer: {
      connected: true,
      _pc: {
        createDataChannel: () => ({
          readyState: "open",
          send: (piece) => got[p].push(piece),
          close() {},
        }),
      },
    },
  });
  const provider = {
    roomName: "unit",
    room: {
      peerId: "me",
      webrtcConns: new Map(peers.map((p) => [p, conn(p)])),
      bcConns: new Set(),
    },
    awareness: {
      getStates: () => states,
      getLocalState: () => ({ peer: "me" }),
    },
    on() {},
    off() {},
  };
  return { got, line: direct(provider, () => {}) };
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
