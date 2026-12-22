import process from "node:process";
import { test as base } from "@playwright/test";

export { expect } from "@playwright/test";

// SLOW=1 draws every change of a page 150 ms late (React's scheduler goes by
// setImmediate where there is one), as a loaded CI machine does now and
// then: a test that acts before the page has drawn fails every time there
const slow = !!process.env.SLOW;
const late = () => {
  window.setImmediate = (draw) => setTimeout(draw, 150);
};

// Whatever a test does or reads in the page, the page has drawn the game as
// it then is (hooks/useTestGame.js) before the test goes on: a key or a tap
// next finds the table as the test knows it
async function prepare(page) {
  const evaluate = page.evaluate.bind(page);
  page.evaluate = async (...args) => {
    const result = await evaluate(...args);
    // (a page on its way elsewhere has nothing to wait for)
    await evaluate(() => window.drawn?.()).catch(() => {});
    return result;
  };
}

export const test = base.extend({
  // every page a test opens, in Playwright's own context or one of the
  // test's (each player's, in seats.js, a guest's), prepared
  browser: [
    async ({ browser }, use) => {
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        if (slow) await context.addInitScript(late);
        const newPage = context.newPage.bind(context);
        context.newPage = async () => {
          const page = await newPage();
          await prepare(page);
          return page;
        };
        return context;
      };
      await use(browser);
    },
    { scope: "worker" },
  ],
  // and closed once it's over: the contexts a test opens on the worker's
  // browser outlive it otherwise, their bots and syncing running on through
  // the worker's later tests, a few more each test, till the late ones time
  // out. Torn down last, after Playwright's own page.
  closeContexts: [
    async ({ browser }, use) => {
      await use();
      await Promise.all(browser.contexts().map((c) => c.close()));
    },
    { auto: true },
  ],
});
