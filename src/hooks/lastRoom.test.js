import { beforeEach, expect, test, vi } from "vitest";
import * as Y from "yjs";
import { WINDOW_MS, keepRoom, lastRoom, useCutOff } from "./lastRoom";

// the hook called as a plain function: its effect runs at once
const said = vi.hoisted(() => vi.fn());
vi.mock("react", async (real) => ({
  ...(await real()),
  useState: (first) => [first, said],
  useEffect: (run) => void run(),
}));

beforeEach(() => {
  const kept = {};
  vi.stubGlobal("localStorage", {
    getItem: (k) => kept[k] ?? null,
    setItem: (k, v) => (kept[k] = v),
    removeItem: (k) => delete kept[k],
  });
});

const doc = () => {
  const d = new Y.Doc();
  d.getMap("okey").set("turn", "Ayşe");
  return d;
};

test("a room's kept for its window, for that room alone", () => {
  keepRoom("a", 1000, doc());
  expect(lastRoom("a", 1000 + WINDOW_MS).at).toBe(1000);
  expect(lastRoom("a", 1001 + WINDOW_MS)).toBe(null);
  expect(lastRoom("b", 1000)).toBe(null);
});

test("a kept room put back never goes over what the others did since", () => {
  const theirs = doc();
  keepRoom("a", 1000, theirs);
  theirs.getMap("okey").set("turn", "Can");
  const back = new Y.Doc();
  Y.applyUpdate(back, lastRoom("a", 1000).state);
  expect(back.getMap("okey").get("turn")).toBe("Ayşe");
  // whichever of the two hears the other first
  Y.applyUpdate(back, Y.encodeStateAsUpdate(theirs));
  Y.applyUpdate(theirs, Y.encodeStateAsUpdate(back));
  expect(back.getMap("okey").get("turn")).toBe("Can");
  expect(theirs.getMap("okey").get("turn")).toBe("Can");
});

test("a page that loses the network right after someone came says so, and one that was alone doesn't", () => {
  vi.useFakeTimers();
  const on = {};
  vi.stubGlobal("addEventListener", (name, hear) => (on[name] = hear));
  const useLost = (...others) => {
    vi.stubGlobal("navigator", { onLine: true });
    const webrtcConns = new Map();
    const signalingConns = [{ connected: true }];
    useCutOff({ room: { webrtcConns }, signalingConns }, "a", doc(), true);
    for (const who of others) webrtcConns.set(who, { connected: true });
    vi.stubGlobal("navigator", { onLine: false });
    on.offline();
    return said.mock.lastCall[0];
  };
  expect(useLost()).toBe(false);
  expect(useLost("Ayşe")).toBe(true);
  vi.useRealTimers();
});
