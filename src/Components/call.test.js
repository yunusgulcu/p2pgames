import { afterEach, expect, test, vi } from "vitest";

// a browser that can call: a microphone, and connections to count
const asked = vi.fn(async () => ({ getTracks: () => [] }));
const made = vi.fn();
vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: asked } });
vi.stubGlobal(
  "RTCPeerConnection",
  class {
    constructor() {
      made();
    }
  },
);
const at = (pathname) => (globalThis.location = { pathname });
const { callIn, canCall, heardCall, joinCall, leaveCall, useCall } =
  await import("./call");

// a room where another page says it's in a call, or doesn't
const room = (call = true) => {
  const theirs = { call, peer: "p2", user: { id: "u2", name: "Bora" } };
  const awareness = {
    getStates: () => new Map([[2, theirs]]),
    setLocalStateField: vi.fn(),
    on() {},
    off() {},
  };
  // its id after theirs: theirs to offer the line
  return { awareness, room: { peerId: "p9" } };
};
const offer = { from: "p2", to: "p9", sdp: { type: "offer", sdp: "" } };

afterEach(() => {
  leaveCall();
  vi.clearAllMocks();
});

test("a room by a link has a voice call to join", async () => {
  at("/k7qp");
  expect(canCall()).toBe(true);
  const hangUp = callIn(room(), () => true);
  expect(useCall.getState().who).toEqual([{ id: "u2", name: "Bora" }]);
  await joinCall();
  expect(asked).toHaveBeenCalled();
  expect(useCall.getState().on).toBe(true);
  hangUp();
});

test("a public room has none: not started, not joined, and another page's offer isn't taken", async () => {
  at("/yacht");
  expect(canCall()).toBe(false);
  const here = room();
  const hangUp = callIn(here, () => true);
  // nobody's said to be in one
  expect(useCall.getState().who).toEqual([]);
  await joinCall();
  expect(asked).not.toHaveBeenCalled();
  expect(useCall.getState().on).toBe(false);
  expect(here.awareness.setLocalStateField).not.toHaveBeenCalled();
  await heardCall(offer);
  expect(made).not.toHaveBeenCalled();
  hangUp();
});

test("one who isn't said to be in the call isn't let hear it", async () => {
  at("/k7qp");
  for (const call of [false, true]) {
    const hangUp = callIn(room(call), () => true);
    await joinCall();
    await heardCall(offer).catch(() => {}); // (no page to play it in here)
    expect(made).toHaveBeenCalledTimes(call ? 1 : 0);
    hangUp();
  }
});
