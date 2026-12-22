import { expect, test } from "vitest";
import { inside, nearest } from "./Drawing";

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

test("a line off the edge of a narrower table is moved onto it, no other", () => {
  const felt = { left: 10, top: 20, right: 110, bottom: 220 };
  const line = (x, y) => [
    [x, y],
    [x + 20, y + 5],
  ];
  expect(inside(line(-70, 100), felt)).toEqual(line(10, 100));
  expect(inside(line(400, 300), felt)).toEqual(line(90, 215));
  expect(inside(line(50, 100), felt)).toEqual(line(50, 100));
});
