import { assert, test } from "vitest";
import { CAGE, HOLDER, RADIUS } from "./drum";
import { BIG, CUP, wayOut } from "./wayOut";

test("the ball drawn goes out through the holder's ring, then never touches the cage", () => {
  for (const angle of [-0.5, 0, 0.5])
    for (let k = 0; k <= 100; k++) {
      const { up, front, size } = wayOut(angle, k / 100);
      const far = Math.hypot(up, front);
      const wide = RADIUS * size;
      if (far - wide > CAGE + 0.03) continue;
      // still in the opening, and it fits
      const aside = far * Math.abs(Math.atan2(front, up) - angle);
      assert.isBelow(k, 40);
      assert.isBelow(aside + wide, HOLDER.ring, `at ${k}`);
    }
  const { up, front, size } = wayOut(0, 1);
  assert.closeTo(up, CUP[0], 1e-9);
  assert.closeTo(front, CUP[1], 1e-9);
  assert.equal(size, BIG);
});
