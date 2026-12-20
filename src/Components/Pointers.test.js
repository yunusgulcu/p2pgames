import { afterEach, expect, test, vi } from "vitest";
import { IDLE_MS, POINTER_MS, sender } from "./Pointers";

afterEach(() => vi.useRealTimers());

const fake = () =>
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });

test("a pointer goes out at once, then at most every POINTER_MS, its last place always", () => {
  fake();
  const sent = [];
  const send = sender((v) => sent.push(v));
  send(1);
  send(2);
  send(3);
  expect(sent).toEqual([1]);
  vi.advanceTimersByTime(POINTER_MS);
  expect(sent).toEqual([1, 3]);
  send(4);
  send.cancel();
  vi.advanceTimersByTime(IDLE_MS * 2);
  expect(sent).toEqual([1, 3]);
});

test("a pointer left still is taken away once, then nothing goes out till it moves", () => {
  fake();
  const sent = [];
  const send = sender((v) => sent.push(v));
  send(1);
  vi.advanceTimersByTime(IDLE_MS - 1);
  expect(sent).toEqual([1]);
  vi.advanceTimersByTime(1);
  expect(sent).toEqual([1, null]);
  // over a part of the page that's one player's: none, said once
  send(null);
  vi.advanceTimersByTime(IDLE_MS * 2);
  expect(sent).toEqual([1, null]);
  send(2);
  expect(sent).toEqual([1, null, 2]);
});
