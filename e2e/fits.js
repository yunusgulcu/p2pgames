import { expect } from "@playwright/test";

// every box of `selector` on the screen, none over another but by a pixel
export async function fits(page, selector) {
  const { width, height } = page.viewportSize();
  const boxes = [];
  for (const el of await page.locator(selector).all())
    boxes.push(await el.boundingBox());
  boxes.forEach((a, k) => {
    expect(a.x).toBeGreaterThanOrEqual(-1);
    expect(a.y).toBeGreaterThanOrEqual(-1);
    expect(a.x + a.width).toBeLessThanOrEqual(width + 1);
    expect(a.y + a.height).toBeLessThanOrEqual(height + 1);
    for (const b of boxes.slice(k + 1))
      expect(
        a.x + a.width <= b.x + 1 ||
          b.x + b.width <= a.x + 1 ||
          a.y + a.height <= b.y + 1 ||
          b.y + b.height <= a.y + 1,
      ).toBe(true);
  });
}
