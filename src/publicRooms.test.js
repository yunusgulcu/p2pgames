import { expect, test } from "vitest";
import { publicRoom } from "./publicRooms";

test("a public room by any of its names, and its next tables", () => {
  const yacht = { game: "yacht", n: 1, id: "yacht" };
  for (const code of ["yacht", "yat", "Yat", "yacht-1"])
    expect(publicRoom(code)).toEqual(yacht);
  expect(publicRoom("yat-2")).toEqual({ game: "yacht", n: 2, id: "yacht-2" });
  for (const code of ["", "k7qp", "mangala", "yachts", "yacht-0", "yacht-100"])
    expect(publicRoom(code)).toBeNull();
});
