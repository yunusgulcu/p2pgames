import { beforeEach, expect, test, vi } from "vitest";
import * as Y from "yjs";
import { WINDOW_MS, keepRoom, lastRoom } from "./lastRoom";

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
