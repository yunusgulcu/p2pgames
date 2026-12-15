import { describe, expect, it } from "vitest";
import { causeOf, summarize } from "./hitches";

describe("causeOf", () => {
  const frame = (startTime, duration, scripts = []) => ({
    startTime,
    duration,
    scripts,
  });

  it("is the main thread when a long animation frame covers the hitch", () => {
    const scripts = [
      { duration: 20, invoker: "a", sourceURL: "x.js" },
      {
        duration: 90,
        invoker: "TimerHandler",
        sourceURL: "okey.js",
        sourceCharPosition: 4321,
      },
    ];
    expect(causeOf(1000, 1120, [frame(990, 130, scripts)])).toEqual({
      cause: "main thread",
      script: {
        ms: 90,
        invoker: "TimerHandler",
        source: "okey.js",
        function: undefined,
        position: 4321,
      },
    });
  });

  it("is the GPU or the browser when none does", () => {
    expect(causeOf(1000, 1120, [frame(500, 80), frame(1200, 60)])).toEqual({
      cause: "gpu or browser",
    });
  });

  it("is unknown where the browser has no long animation frames", () => {
    expect(causeOf(1000, 1120, [], false)).toEqual({ cause: "unknown" });
  });
});

describe("summarize", () => {
  it("is a 120 Hz screen keeping up", () => {
    const s = summarize(Array(600).fill(8.33));
    expect(s).toMatchObject({ refresh: 120, fps: 120, missedPct: 0 });
    expect(s.seconds).toBe(5);
  });

  it("is a 120 Hz screen held at 60: half its frames missed", () => {
    const times = [...Array(100).fill(8.33), ...Array(500).fill(16.7)];
    expect(summarize(times)).toMatchObject({
      refresh: 120,
      fps: 60,
      missedPct: 83,
    });
  });

  it("is a browser's limiter: a screen of 30", () => {
    expect(summarize(Array(100).fill(33.4))).toMatchObject({
      refresh: 30,
      fps: 30,
    });
  });

  it("doesn't take a few fast frames for the screen's rate", () => {
    const times = [2, 3, ...Array(98).fill(16.7)];
    expect(summarize(times)).toMatchObject({ refresh: 60, missedPct: 0 });
  });
});
