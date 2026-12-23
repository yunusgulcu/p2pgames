import { assert, test } from "vitest";
import { joining, piecesOf } from "./direct";

const through = (pieces) => {
  const got = [];
  const take = joining((text) => got.push(text));
  pieces.forEach(take);
  return got;
};

test("a long message comes whole from its pieces, its letters and emoji too", () => {
  const long = { a: "👍ğ".repeat(9000) };
  const pieces = piecesOf(JSON.stringify(long));
  assert.isAbove(pieces.length, 2);
  const [text, ...rest] = through([...pieces, ...piecesOf('"b"')]);
  assert.deepEqual(JSON.parse(text), long);
  assert.deepEqual(rest, ['"b"']);
});

test("one that never ends is dropped, the next one heard", () => {
  const endless = Array(40).fill(`+${"x".repeat(16000)}`);
  assert.deepEqual(through([...endless, ".x", ".next"]), ["next"]);
});
