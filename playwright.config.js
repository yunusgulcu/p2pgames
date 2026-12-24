import { defineConfig } from "@playwright/test";

// The Okey table in a real browser: phones in Turkish, desktop in English.
// Runs against the dev server, because the tests set up positions with the
// dev-only window.okey. The screenshots are taken only by `bun run look`
// (e2e/look.sh), before and after a change; the tests alone skip them.
export default defineConfig({
  testDir: "e2e",
  testMatch: "*.e2e.js",
  fullyParallel: true,
  // Playwright's default, half the cores: at 75% the suite kept every core
  // busy, and what waits on time (a drag inside the others' wait) failed now
  // and then
  workers: "50%",
  ignoreSnapshots: true,
  use: {
    baseURL: "http://localhost:5174",
    // no test goes to the network: a page finds no address but this
    // machine's (*.local: how two pages here name themselves to each other)
    launchOptions: {
      args: [
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE *.local",
      ],
    },
  },
  // the dev server in e2e mode, which finds pages through a signaling
  // server here (src/constants.js), on a port of its own so a plain
  // `bun run dev` is never taken for it
  webServer: [
    {
      command: "node node_modules/y-webrtc/bin/server.js",
      url: "http://localhost:4444",
      reuseExistingServer: true,
    },
    {
      command:
        "node node_modules/vite/bin/vite.js --port 5174 --strictPort --mode e2e",
      url: "http://localhost:5174",
      reuseExistingServer: true,
    },
  ],
  // Where a test runs, by its title: once, on the desktop, unless it's about
  // the layout or a play-through of a game, whose buttons nothing may cover at
  // any size (@sizes, @look: bun run look), or a finger's (@phone); a phone
  // held upright has its own ("upright: …") beside those
  projects: [
    {
      name: "phone",
      grep: /@(sizes|look|phone)\b/,
      testIgnore: "okey-upright.e2e.js",
      use: {
        viewport: { width: 844, height: 390 },
        hasTouch: true,
        locale: "tr-TR",
      },
    },
    {
      name: "small-phone",
      grep: /@(sizes|look)\b/,
      testIgnore: "okey-upright.e2e.js",
      use: {
        viewport: { width: 667, height: 320 },
        hasTouch: true,
        locale: "tr-TR",
      },
    },
    // a phone held upright, as most are, the browser's bars taking their
    // share of the screen: Batak, Dominoes, Okey, Pis yedili, Word tiles,
    // Yacht and the games added after them, laid out for it, and a key's QR
    // code
    {
      name: "upright",
      grep: /@sizes\b|upright: /,
      testMatch: [
        "batak.e2e.js",
        "boards.e2e.js",
        "cards.e2e.js",
        "dominoes.e2e.js",
        "okey-upright.e2e.js",
        "pisyedili.e2e.js",
        "qr.e2e.js",
        "shots.e2e.js",
        "together.e2e.js",
        "wordtiles.e2e.js",
        "yacht.e2e.js",
      ],
      use: {
        viewport: { width: 390, height: 660 },
        hasTouch: true,
        locale: "tr-TR",
      },
    },
    {
      name: "desktop",
      grepInvert: /@phone\b|upright: /,
      use: { viewport: { width: 1348, height: 870 }, locale: "en-US" },
    },
  ],
});
