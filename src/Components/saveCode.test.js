import { expect, test } from "vitest";
import { withSave } from "./saveCode";

test("another device's save goes in by when it was played, the latest two kept", () => {
  const save = (game, at) => ({ game, at, code: "x" });
  const here = [save("a", 5), save("b", 3)];
  expect(withSave(here, save("c", 4)).map((s) => s.game)).toEqual(["a", "c"]);
  expect(withSave(here, save("b", 9))[0]).toEqual(save("b", 9));
  expect(withSave(here, save("a", 4))).toBe(here);
  expect(withSave(here, save("d", 1)).map((s) => s.game)).toEqual(["a", "b"]);
});
