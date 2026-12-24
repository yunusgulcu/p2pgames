import assert from "node:assert/strict";
import { test } from "vitest";
import { MOST, isPicture, middle } from "./own";

test("only a small picture as this page makes them is one", () => {
  const src = "data:image/jpeg;base64,/9j/4AAQ==";
  assert.ok(isPicture({ src }));
  assert.ok(!isPicture(undefined));
  assert.ok(!isPicture({ src: "https://example.com/a.jpg" }));
  assert.ok(!isPicture({ src: "data:image/svg+xml;base64,PHN2Zz4=" }));
  assert.ok(!isPicture({ src: `${src}"><script>` }));
  assert.ok(!isPicture({ src: src.padEnd(MOST + 1, "A") }));
});

test("the middle of a picture fills the frame, wide or tall", () => {
  assert.deepEqual(middle(800, 600), [0, 0, 800, 600]);
  assert.deepEqual(middle(1600, 600), [400, 0, 800, 600]);
  assert.deepEqual(middle(600, 1600), [0, 575, 600, 450]);
});
