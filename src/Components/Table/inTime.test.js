import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { inTime } from "./inTime";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("a page that slept waits once more before it plays, and can still be called off", () => {
  const go = vi.fn();
  inTime(900, go);
  vi.advanceTimersByTime(900);
  expect(go).toHaveBeenCalledTimes(1);
  const late = vi.fn();
  inTime(900, late);
  const off = inTime(900, go);
  vi.setSystemTime(Date.now() + 60000);
  vi.advanceTimersByTime(900);
  expect(late).not.toHaveBeenCalled();
  off();
  vi.advanceTimersByTime(900);
  expect(late).toHaveBeenCalledTimes(1);
  expect(go).toHaveBeenCalledTimes(1);
});
