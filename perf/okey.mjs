// What a move costs a frame at the Okey table:
// plays one alone with three bots and records a Chrome trace and a CPU
// profile while it drags along the rack, discards by a drag and takes a
// discard with Take, each a phase marked in the trace.
//
//   B=$(mktemp -d); bunx vite build --outDir $B; bunx vite preview --outDir $B
//   node perf/okey.mjs http://localhost:4173 [out-dir] [--headless]
//
// Built outside dist/, whose source maps the Sentry plugin deletes.
//
// A window by default; --headless measures the main thread the same, but
// has no GPU: it rasters in software and shows no GPU stall. ARGS
// passes Chromium flags (ARGS=--disable-gpu, software raster); SAMPLE sets
// the profile's interval in µs (default 50). A phone, roughly: SIZE=390x660
// DPR=3 CPU=4 (the viewport, its pixel ratio, the CPU slowed that many
// times while recording; the drags stay a mouse's, which the touch backend
// takes, and a phone's GPU can't be had). A real one, GPU and all: ANDROID=1
// plays in Chrome on an Android phone plugged in by USB (USB debugging on,
// Chrome open, adb installed), the build reaching it through adb reverse.
// PEER=3: no bots, three other pages (headless, a browser of their own)
// sit and play their turns, a table of four people, so what's measured is
// the others' moves arriving; the build in e2e mode, with its signaling
// server.
// TABLE=typical (or turn, waiting, drew: worst.js) deals that table first,
// melds and all, in a build in e2e mode.
// Muted everywhere (the site's own volume). Writes trace.json,
// profile.cpuprofile and frames.json to out-dir (a temp folder by default),
// then read them with phases.py, tasks.py and tree.cjs beside this.
import { execFileSync } from "child_process";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(new URL("../package.json", import.meta.url));
const { chromium, firefox } = require("playwright");

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const base = args[0] ?? "http://localhost:4173";
const out = args[1] ?? fs.mkdtempSync(path.join(os.tmpdir(), "okey-perf-"));
fs.mkdirSync(out, { recursive: true });
const headless = process.argv.includes("--headless");
const room = `perf-${Math.random().toString(36).slice(2, 10)}`;

const android = !!process.env.ANDROID;
const peer = Number(process.env.PEER ?? 0);
if (android) {
  const port = new URL(base).port;
  const adb = (...a) => execFileSync("adb", a);
  adb("forward", "tcp:9222", "localabstract:chrome_devtools_remote");
  adb("reverse", `tcp:${port}`, `tcp:${port}`);
}
// BROWSER=firefox: Gecko, its frames only as the page counts them (no
// trace, no profile); FPS=360 its frame rate, a fast monitor's
const gecko = process.env.BROWSER === "firefox";
// A forced frame rate (layout.frame_rate) runs off a timer, not the screen:
// the frames it misses are mostly that timer's, so compare main-thread busy
// time (bench.mjs), not frame counts
const fps = Number(process.env.FPS ?? 60);
const browser = android
  ? await chromium.connectOverCDP("http://localhost:9222")
  : gecko
    ? await firefox.launch({
        headless,
        firefoxUserPrefs: process.env.FPS ? { "layout.frame_rate": fps } : {},
      })
    : await chromium.launch({
        headless,
        args: ["--mute-audio", ...(process.env.ARGS?.split(" ") ?? [])],
      });
const [width, height] = (process.env.SIZE ?? "1348x870").split("x").map(Number);
const ctx = android
  ? browser.contexts()[0]
  : await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: Number(process.env.DPR ?? 1),
    });
const page = await ctx.newPage();
// each frame's time, and Chrome's long animation frames, by phase: the
// trace is the ground truth (this counter misses frames a long task drops)
await page.addInitScript(() => {
  // a new player each run, asked a name: a phone's Chrome keeps the last
  localStorage.removeItem("user");
  localStorage.setItem(
    "volume",
    JSON.stringify({ state: { volume: 0 }, version: 0 }),
  );
  window.__frames = [];
  window.__loaf = [];
  window.__phase = "load";
  const tick = (t) => {
    window.__frames.push([t, window.__phase]);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        window.__loaf.push({
          phase: window.__phase,
          dur: e.duration,
          scripts: e.scripts.map((s) => ({
            inv: s.invoker,
            fn: s.sourceFunctionName,
            dur: s.duration,
          })),
        });
    }).observe({ type: "long-animation-frame", buffered: true });
  } catch {
    // not this browser
  }
});
// COUNT=1: what a phase did that doesn't vary from run to run, for bench.mjs
// (its own run: walking React's tree after every commit takes time): React's
// commits and the components each rendered (through the hook React DevTools
// uses), hit tests (elementFromPoint) and pointer moves
if (process.env.COUNT)
  await page.addInitScript(() => {
    const counts = (window.__counts = {});
    const add = (k, n = 1) => {
      const by = (counts[window.__phase] ??= {});
      by[k] = (by[k] ?? 0) + n;
    };
    // a component rendered in a commit is a fiber that wasn't there in the
    // last one: a subtree React skipped keeps its old fibers, flags and all
    let last = new WeakSet();
    const walk = (fiber, now) => {
      let n = 0;
      for (let f = fiber; f; f = f.sibling) {
        now.add(f);
        if (!last.has(f) && f.flags & 1 && typeof f.type === "function") n++;
        if (f.child) n += walk(f.child, now);
      }
      return n;
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      renderers: new Map(),
      inject: () => 1,
      onScheduleFiberRoot() {},
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
      checkDCE() {},
      onCommitFiberRoot(id, root) {
        const now = new WeakSet();
        add("commits");
        add("renders", walk(root.current, now));
        last = now;
      },
    };
    const hit = Document.prototype.elementFromPoint;
    Document.prototype.elementFromPoint = function (...a) {
      add("hits");
      return hit.apply(this, a);
    };
    for (const type of ["mousemove", "touchmove"])
      addEventListener(type, () => add("moves"), true);
  });
const phase = (p) =>
  page.evaluate((p) => {
    window.__phase = p;
    performance.mark(`phase:${p}`);
  }, p);
// a mouse move a frame, as a mouse polled faster than the screen gives
const frame = () => new Promise((r) => setTimeout(r, 1000 / fps));

// a page's player before it loads, named, as the site makes one
// (useStore.js); `alone`, the room's first page, not waiting to hear from
// others (root.jsx), once
const named = (p, name, alone) =>
  p.addInitScript(
    ([name, alone]) => {
      if (!localStorage.getItem("user")) {
        const currentUser = {
          id: name.replace(/\W/g, ""),
          name,
          color: "blue",
        };
        localStorage.setItem(
          "user",
          JSON.stringify({ state: { currentUser, named: true }, version: 0 }),
        );
      }
      if (alone && !sessionStorage.getItem("player")) {
        sessionStorage.setItem("alone", alone);
      }
      sessionStorage.setItem("player", "1");
    },
    [name, alone],
  );

// in a new room, three bots or the peers, started
const cdp = gecko ? null : await ctx.newCDPSession(page);
await named(page, "Perf", !peer && room);
await page.goto(`${base}/${room}`);
// CSS: a style added to the page, to see what a rule costs by taking it away
if (process.env.CSS) await page.addStyleTag({ content: process.env.CSS });
await page
  .locator(".playerName", { hasText: /Player 1(?!\d)/ })
  .getByRole("button", { name: /^Sit$/ })
  .click();
const peers = peer && (await chromium.launch({ args: ["--mute-audio"] }));
// the others in seat order: each comes once the one before has sat
const others = [];
for (let seat = 2; seat < 2 + peer; seat++) {
  const other = await (await peers.newContext()).newPage();
  await other.addInitScript(() =>
    localStorage.setItem(
      "volume",
      JSON.stringify({ state: { volume: 0 }, version: 0 }),
    ),
  );
  await named(other, `Peer ${seat}`);
  await other.goto(`${base}/${room}`);
  // it sits down by itself once the game has come (DRIVING.md)
  await page.locator(".playerName", { hasText: `Peer ${seat}` }).waitFor();
  others.push(other);
}
if (!peer)
  for (let i = 0; i < 3; i++)
    await page
      .getByRole("button", { name: /^Add a bot$/ })
      .first()
      .click();
await page
  .getByRole("button", { name: /^Start Americano$/ })
  .first()
  .click();
const rack = page.locator(".rack:not(.mini)").first();
await rack.locator("[data-tile-id]").first().waitFor();
// the deal's flights landed
await page.waitForFunction(() => !document.querySelector(".flights > *"));
if (process.env.TABLE) {
  await page.evaluate((m) => window.okey.worst(m, 1), process.env.TABLE);
  await page.waitForTimeout(1500);
  await page.waitForFunction(() => !document.querySelector(".flights > *"));
  await page.screenshot({ path: `${out}/table.png` });
}

if (process.env.CPU && cdp)
  await cdp.send("Emulation.setCPUThrottlingRate", {
    rate: Number(process.env.CPU),
  });
if (!gecko) {
  await browser.startTracing(page, {
    path: `${out}/trace.json`,
    // never the invalidationTracking category: it inflates style and layout
    // two to three times
    categories: [
      "toplevel",
      "blink.user_timing",
      "devtools.timeline",
      "disabled-by-default-devtools.timeline",
      "disabled-by-default-devtools.timeline.frame",
      "v8",
      "blink",
      "cc",
      "gpu",
      "viz",
    ],
  });
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", {
    interval: Number(process.env.SAMPLE ?? 50),
  });
  await cdp.send("Profiler.start");
}

await phase("idle");
await page.waitForTimeout(1500);

// HANDS=40: a person plays for that many seconds instead, nothing
// scripted (on a phone: a finger's touches, at the screen's own rate)
const hands = Number(process.env.HANDS ?? 0);
if (hands) {
  await phase("hands");
  await page.waitForTimeout(hands * 1000);
} else {
  // a tile dragged along the rack and back, a mouse move a frame
  async function sweep(name) {
    await phase(name);
    const a = await rack.locator("[data-tile-id]").first().boundingBox();
    const r = await rack.boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    const y = a.y + a.height / 2;
    const steps = 90;
    for (let i = 0; i <= steps; i++) {
      const f = i <= steps / 2 ? i / (steps / 2) : 2 - i / (steps / 2);
      await page.mouse.move(
        r.x + 20 + f * (r.width - 40),
        y + Math.sin(i / 6) * 8,
      );
      await frame();
    }
    await page.mouse.up();
    await phase("after");
    await page.waitForTimeout(500);
  }
  await sweep("rackDrag");

  // seat 1 starts with 15 tiles; were it another's turn, the bots play till
  // it's ours and the discard is taken with Take, which flies
  // upright it hides (the tile is dragged to the rack), still there to press
  const take = page.locator("[data-pile] button.take");
  if ((await rack.locator("[data-tile-id]").count()) < 15) {
    await phase("bots");
    await take.waitFor({ state: "attached", timeout: 60000 });
    await page.waitForTimeout(800);
    await phase("takeFly");
    await take.dispatchEvent("click");
    await page.waitForTimeout(1200);
  }
  await sweep("rackDrag2");

  // a discard dragged from p's rack to its seat's pile, landing turned
  async function discard(p, seat) {
    const own = p.locator(".rack:not(.mini)").first();
    await drag(
      p,
      own.locator("[data-tile-id]").nth(3),
      p.locator(`[data-pile="${seat}"] .slot`),
    );
  }
  // a tile dragged from one place to another, a mouse move a frame
  // false, nothing pressed, if what's under the press point isn't inside
  // `still` by then (a bot took the offered discard: the press would land
  // on the felt and draw a box, Board.jsx)
  async function drag(p, from, to, steps = 30, still) {
    const a = await from.boundingBox();
    const b = await to.boundingBox();
    const [x0, y0] = [a.x + a.width / 2, a.y + a.height / 2];
    const [x1, y1] = [b.x + b.width / 2, b.y + b.height / 2];
    await p.mouse.move(x0, y0);
    const there = ([x, y, sel]) =>
      !!document.elementFromPoint(x, y)?.closest(sel);
    if (still && !(await p.evaluate(there, [x0, y0, still]))) return false;
    await p.mouse.down();
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      await p.mouse.move(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
      await frame();
    }
    await p.mouse.up();
    await p.waitForTimeout(1200);
    return true;
  }
  await phase("discardDrag");
  await discard(page, 1);
  // out of turn: another's discard on offer (Take shows while the turn bar
  // isn't on my rack) dragged from its pile onto a free slot of the rack,
  // a claim: its ghost, the rack making room; "turn" if my turn came
  // first, "gone" if the offer went before it was pressed or dropped
  async function claim() {
    await phase("offer");
    const now = await page
      .waitForFunction(
        () =>
          (document.querySelector(".rack:not(.mini) > .timer") && "turn") ||
          (/(Take|Al)T?$/.test(
            document.querySelector("[data-pile] button.take")?.textContent,
          ) &&
            // landed: the tile is hidden while its copy flies in (moves.js)
            [
              ...document.querySelectorAll(
                '.discardPile:not([data-pile="1"]) .latest [data-tile-id]',
              ),
            ].some((t) => getComputedStyle(t).visibility === "visible") &&
            "offer"),
        null,
        { polling: 100, timeout: 60000 },
      )
      .then((h) => h.jsonValue());
    if (now === "turn") return now;
    await phase("claimDrag");
    const offered = '.discardPile:not([data-pile="1"]) .latest';
    const pressed = await drag(
      page,
      page.locator(offered),
      rack.locator(".slot:not(:has([data-tile-id]))").first(),
      10,
      `${offered} [data-tile-id]`,
    );
    // 2 once it's claimed: the tile's and its penalty tile's
    const ghosts = pressed && (await page.locator(".rack .ghost").count());
    console.log("the claim's ghosts:", pressed ? ghosts : "none pressed");
    return ghosts ? "claimed" : "gone";
  }
  // with bots it lapses if the one whose turn it is takes it first: the
  // next is tried, till it's my turn; claimed, it comes through as they
  // discard
  if (!peer) {
    // my discard held out the others' time to catch it: the turn passed
    await page.waitForFunction(
      () => !document.querySelector(".rack:not(.mini) > .timer"),
      null,
      { polling: 100, timeout: 30000 },
    );
    for (let tries = 0; tries < 3; tries++) {
      const got = await claim();
      if (got === "turn") break;
      if (got === "gone") continue;
      await phase("claimWait");
      await page.waitForTimeout(3000);
      break;
    }
  }
  // the others' turns (their moves fly here), then the discard taken with
  // Take; the first one's discard claimed out of turn, and the next draws
  // from the pile instead, their discard bringing it here
  if (peer) {
    await phase("peers");
    let claimed = false;
    for (const [i, other] of others.entries()) {
      if (claimed) {
        await other.keyboard.press("d");
      } else {
        const taking = other.locator("[data-pile] button.take");
        await taking.waitFor({ state: "attached", timeout: 60000 });
        await taking.dispatchEvent("click");
      }
      await other.waitForTimeout(1200);
      if (claimed) await phase("claimLands");
      await discard(other, i + 2);
      if (claimed) {
        await page.waitForTimeout(1500);
        await phase("peers");
        claimed = false;
      }
      if (i === 0) claimed = (await claim()) === "claimed";
    }
    // their turns were played: the turn back to us, each pile one more
    const after = await page.evaluate(() => {
      const s = window.okey.get();
      return {
        turn: s.currentPlayer,
        piles: s.players.map((p) => p.discardPile.length),
      };
    });
    console.log("after the others' turns:", JSON.stringify(after));
  } else await phase("bots2");
  await take.waitFor({ state: "attached", timeout: 60000 });
  await page.waitForTimeout(500);
  await phase("takeFly2");
  await take.dispatchEvent("click");
  await page.waitForTimeout(1500);
}

if (!gecko) {
  const { profile } = await cdp.send("Profiler.stop");
  await browser.stopTracing();
  fs.writeFileSync(`${out}/profile.cpuprofile`, JSON.stringify(profile));
}
const data = await page.evaluate(() => ({
  frames: window.__frames,
  loaf: window.__loaf,
}));
fs.writeFileSync(`${out}/frames.json`, JSON.stringify(data));
if (process.env.COUNT)
  fs.writeFileSync(
    `${out}/counts.json`,
    JSON.stringify(await page.evaluate(() => window.__counts)),
  );
// on a phone only the tab is ours: it would go on playing the bots
if (android) await page.close();
await browser.close();
if (peer) await peers.close();

// a first look: each phase's frame intervals as the page counted them
const by = {};
for (let i = 1; i < data.frames.length; i++) {
  const [t, p] = data.frames[i];
  (by[p] ??= []).push(t - data.frames[i - 1][0]);
}
const q = (a, p) =>
  [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))];
// missed: longer than one and a half of the screen's frame, from the
// fastest frames (a twentieth faster: noise)
const screen = q(Object.values(by).flat(), 0.05);
console.log(`a frame ${screen.toFixed(1)} ms`);
console.log("phase        frames   p50   p95    max >20ms missed");
for (const [p, a] of Object.entries(by))
  console.log(
    p.padEnd(12),
    String(a.length).padStart(6),
    q(a, 0.5).toFixed(1).padStart(5),
    q(a, 0.95).toFixed(1).padStart(5),
    Math.max(...a)
      .toFixed(1)
      .padStart(6),
    String(a.filter((x) => x > 20).length).padStart(5),
    String(a.filter((x) => x > 1.5 * screen).length).padStart(6),
  );
console.log(`\n${out}`);
