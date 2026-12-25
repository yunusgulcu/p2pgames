import { afterEach, expect, test, vi } from "vitest";
import { sendError } from "./reported";

// Sentry's, answering each event with `answer`, or never
const sentry = (answer) => {
  let heard;
  const Sentry = {
    onLoad: (go) => go(),
    forceLoad: () => {},
    getClient: () => ({ on: (_, hear) => (heard = hear) }),
    captureException: vi.fn(() => {
      if (answer) setTimeout(() => heard({ event_id: "e1" }, answer));
      return "e1";
    }),
  };
  vi.stubGlobal("window", { Sentry });
  return Sentry;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("an error is told once it's got there, and sent once", async () => {
  const { captureException } = sentry({ statusCode: 200 });
  const error = new Error("one");
  expect(await sendError(error)).toBe(true);
  expect(await sendError(error)).toBe(true);
  expect(captureException).toHaveBeenCalledTimes(1);
});

test("an error the browser or the server kept back isn't told", async () => {
  sentry({});
  expect(await sendError(new Error("blocked on its way"))).toBe(false);
  sentry({ statusCode: 429 });
  expect(await sendError(new Error("refused"))).toBe(false);
  vi.stubGlobal("window", {});
  expect(await sendError(new Error("no script"))).toBe(false);
  vi.useFakeTimers();
  sentry();
  const never = sendError(new Error("no answer"));
  vi.runAllTimers();
  expect(await never).toBe(false);
});
