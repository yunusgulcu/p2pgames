import { expect, test } from "vitest";
import { nearest } from "./Drawing";

test("a right click rubs out the line nearest it, or none far from any", () => {
  const drawn = [
    [
      "a",
      [
        [0, 0],
        [100, 0],
      ],
    ],
    [
      "b",
      [
        [0, 20],
        [100, 20],
      ],
    ],
    ["dot", [[300, 300]]],
  ];
  expect(nearest(drawn, [50, 4])).toBe("a");
  expect(nearest(drawn, [50, 13])).toBe("b");
  expect(nearest(drawn, [305, 303])).toBe("dot");
  expect(nearest(drawn, [50, 60])).toBe(null);
  expect(nearest([], [0, 0])).toBe(null);
});
