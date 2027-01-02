import { expect, test } from "vitest";
import { stood } from "./useClock";

test("a clock stands through a break and goes on from there, and a new one begins afresh", () => {
  let s = stood(null, 1000, false, 1500);
  expect(s.all).toBe(0);
  s = stood(s, 1000, true, 2000);
  s = stood(s, 1000, true, 9000);
  expect(s.all).toBe(7000);
  s = stood(s, 1000, false, 10000);
  s = stood(s, 1000, false, 50000);
  expect(s.all).toBe(8000);
  s = stood(stood(s, 1000, true, 60000), 1000, false, 61000);
  expect(s.all).toBe(9000);
  expect(stood(s, 70000, false, 70000).all).toBe(0);
});
