import { assert, test } from "vitest";

test("no test reaches the network", async () => {
  const error = await fetch("http://127.0.0.1:8123").catch((e) => e);
  assert.match(String(error.cause ?? error), /tried to go to the network/);
});
