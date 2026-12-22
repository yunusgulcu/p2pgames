// The Okey table's benchmark: what each phase of
// okey.mjs costs, against the numbers recorded in perf/baseline.json.
//   bun run bench               measure, compare with the baseline
//   bun run bench --save        and record these as the new baseline
// RUNS=7 (default) timing runs. It builds the site in e2e mode, serves it
// and a signaling server, and plays four people at a table in its third
// round, melds and all (PEER=3 TABLE=typical): first once in headless
// Chrome counting what doesn't vary (React's commits and renders, hit tests
// a pointer move), then RUNS times in a Firefox window at 360 Hz with its
// profiler on, timing each phase's main thread (gecko.py), the medians
// kept. Firefox's window takes the screen a few minutes: leave the computer
// be, anything else running shows in the times.
import { execFileSync, spawn } from "child_process";
import { createRequire } from "module";
import fs from "fs";
import net from "net";
import os from "os";
import path from "path";

const root = path.join(import.meta.dirname, "..");
const require = createRequire(path.join(root, "package.json"));
const { firefox } = require("playwright");
const runs = Number(process.env.RUNS ?? 7);
const save = process.argv.includes("--save");
const baseFile = path.join(root, "perf/baseline.json");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "okey-bench-"));
const started = Date.now();
const since = () => `${Math.round((Date.now() - started) / 1000)}s`;
const log = (...a) => console.log(`[${since()}]`, ...a);

const children = [];
// each server in a process group of its own, stopped whole (bunx starts vite
// as a child of its own)
const stop = () =>
  children.splice(0).forEach((c) => {
    try {
      process.kill(-c.pid);
    } catch {
      // gone already
    }
  });
process.on("exit", stop);
process.on("SIGINT", () => process.exit(130));

const free = () =>
  new Promise((ok) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });
const taken = (port) =>
  new Promise((ok) => {
    const c = net.connect(port, "127.0.0.1");
    c.on("connect", () => ok(!!c.end()));
    c.on("error", () => ok(false));
  });
const serve = (cmd, args) =>
  children.push(
    spawn(cmd, args, { cwd: root, stdio: "ignore", detached: true }),
  );

log("building in e2e mode");
const build = path.join(tmp, "build");
execFileSync("bunx", ["vite", "build", "--mode", "e2e", "--outDir", build], {
  cwd: root,
  stdio: "pipe",
});
const port = await free();
serve("bunx", [
  "vite",
  "preview",
  "--outDir",
  build,
  "--port",
  port,
  "--strictPort",
  "--host",
  "127.0.0.1",
]);
// the e2e build finds its peers through a signaling server on 4444
// (src/constants.js): one already running there is used
if (!(await taken(4444)))
  serve("node", ["node_modules/y-webrtc/bin/server.js"]);
const base = `http://127.0.0.1:${port}`;
for (let i = 0; !(await taken(port)); i++) {
  if (i > 100) throw new Error("the preview didn't start");
  await new Promise((r) => setTimeout(r, 200));
}

// one play of okey.mjs; its output to a log, shown if it fails
async function play(name, env) {
  const out = path.join(tmp, name);
  fs.mkdirSync(out, { recursive: true });
  const logFile = fs.openSync(`${out}/log.txt`, "w");
  const tick = setInterval(() => log(`  ${name} still playing`), 60000);
  const child = spawn(
    "node",
    ["perf/okey.mjs", base, out, ...(env.COUNT ? ["--headless"] : [])],
    {
      cwd: root,
      env: { ...process.env, PEER: "3", TABLE: "typical", ...env },
      stdio: ["ignore", logFile, logFile],
    },
  );
  const code = await new Promise((ok) => child.on("exit", ok));
  clearInterval(tick);
  if (code) {
    console.log(fs.readFileSync(`${out}/log.txt`, "utf8").slice(-3000));
    throw new Error(`${name} failed (${out})`);
  }
  return out;
}

log("counting, in headless Chrome");
const countDir = await play("count", { COUNT: "1" });
const counts = JSON.parse(fs.readFileSync(`${countDir}/counts.json`));
// Chrome's trace and profile of it, unread here, a hundred MB and more
for (const f of ["trace.json", "profile.cpuprofile"])
  fs.rmSync(`${countDir}/${f}`, { force: true });
// The profiler slows frames: compare each phase's main-thread busy time, never
// frame counts. Runs vary between sittings: record a baseline in the same
// sitting as the run compared against it.
const timings = [];
for (let i = 1; i <= runs; i++) {
  log(`timing ${i} of ${runs}, in Firefox at 360 Hz`);
  const out = path.join(tmp, `run${i}`);
  await play(`run${i}`, {
    BROWSER: "firefox",
    FPS: "360",
    DPR: "2",
    MOZ_PROFILER_STARTUP: "1",
    MOZ_PROFILER_SHUTDOWN: `${out}/gecko.json`,
    MOZ_PROFILER_STARTUP_INTERVAL: "0.5",
    MOZ_PROFILER_STARTUP_ENTRIES: "50000000",
    MOZ_PROFILER_STARTUP_FEATURES: "js,stackwalk,cpu",
    MOZ_PROFILER_STARTUP_FILTERS: "GeckoMain",
  });
  timings.push(
    JSON.parse(
      execFileSync("python3", ["-I", "perf/gecko.py", `${out}/gecko.json`], {
        cwd: root,
      }),
    ),
  );
  fs.rmSync(`${out}/gecko.json`);
}
stop();

// per phase: the median of the timing runs (and their spread), and the counts
const median = (a) =>
  [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];
const r1 = (x) => Math.round(x * 10) / 10;
const phases = {};
for (const ph of Object.keys(timings[0])) {
  const of = (f) => timings.map((t) => f(t[ph] ?? { cats: {} }));
  const m = (f) => ({
    median: r1(median(of(f))),
    min: r1(Math.min(...of(f))),
    max: r1(Math.max(...of(f))),
    runs: of(f).map(r1),
  });
  const c = counts[ph] ?? {};
  phases[ph] = {
    busy: m((t) => t.busy ?? 0),
    script: m((t) => t.cats.JavaScript ?? 0),
    paint: m((t) => t.cats.Graphics ?? 0),
    layout: m((t) => t.cats.Layout ?? 0),
    longest: m((t) => t.longest ?? 0),
    long: m((t) => t.long ?? 0),
    commits: c.commits ?? 0,
    renders: c.renders ?? 0,
    hitsPerMove: c.moves ? r1(c.hits / c.moves) : 0,
  };
}
const ffBrowser = await firefox.launch();
const meta = {
  date: new Date().toISOString().slice(0, 10),
  commit:
    execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root })
      .toString()
      .trim() +
    (execFileSync("git", ["status", "--porcelain"], { cwd: root }).length
      ? "+changes"
      : ""),
  machine: `${os.cpus()[0].model}, ${os.cpus().length} cores, ${Math.round(os.totalmem() / 2 ** 30)} GB`,
  firefox: ffBrowser.version(),
  setup: `PEER=3 TABLE=typical, Firefox at 360 Hz, DPR 2, 1348x870, ${runs} runs`,
};
await ffBrowser.close();
const result = { meta, phases };
fs.writeFileSync(path.join(tmp, "bench.json"), JSON.stringify(result, null, 2));

// against the baseline: a change past the noise marked (▲ worse, ▼ better).
// A time is marked when its median moved past its threshold (a tenth and
// 10 ms: anything less too small to matter) and its runs rank apart from
// the baseline's (Mann-Whitney, exact, two-sided p under 1%), as some
// phases (a take's) vary two or three times over from run to run and a run
// now and then lands far out. A count doesn't vary: any change past its
// threshold is marked.
const baseline =
  fs.existsSync(baseFile) && JSON.parse(fs.readFileSync(baseFile));
if (baseline)
  for (const k of ["machine", "firefox", "setup"])
    if (baseline.meta[k] !== meta[k])
      console.log(`! the baseline's ${k} differs: ${baseline.meta[k]}`);
// how many of the orderings of n and m runs give each U, counted exactly
const ways = (n, m, u, memo = {}) => {
  if (u < 0) return 0;
  if (!n || !m) return u === 0 ? 1 : 0;
  const k = `${n},${m},${u}`;
  return (memo[k] ??= ways(n - 1, m, u - m, memo) + ways(n, m - 1, u, memo));
};
const pMannWhitney = (a, b) => {
  let u = 0;
  for (const x of a) for (const y of b) u += x > y ? 1 : x === y ? 0.5 : 0;
  const n = a.length * b.length;
  const tail = Math.floor(Math.min(u, n - u));
  let count = 0;
  for (let i = 0; i <= tail; i++) count += ways(a.length, b.length, i);
  return Math.min(1, (2 * count) / binom(a.length + b.length, a.length));
};
const binom = (n, k) => (k ? (binom(n - 1, k - 1) * n) / k : 1);
// apart, five runs a side: 2 orderings of 252; one swap, 4 of 252
console.assert(
  pMannWhitney([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]).toFixed(4) === "0.0079" &&
    pMannWhitney([1, 2, 3, 4, 6], [5, 7, 8, 9, 10]).toFixed(4) === "0.0159",
);
// too few runs a side can't reach 1% even wholly apart: say so
const n = baseline && Object.values(baseline.phases)[0].busy.runs?.length;
const range = (k, from = 0) => Array.from({ length: k }, (_, i) => from + i);
if (n && pMannWhitney(range(runs), range(n, runs)) >= 0.01)
  console.log(
    `! ${runs} runs against the baseline's ${n}: no time can be marked`,
  );
const cell = (now, was, { pct, abs }) => {
  const at = (v) => (typeof v === "object" ? v.median : v);
  if (was === undefined) return String(at(now));
  const d = at(now) - at(was);
  const apart =
    typeof now !== "object" ||
    (was.runs && pMannWhitney(now.runs, was.runs) < 0.01);
  const past =
    apart && Math.abs(d) > abs && Math.abs(d) > (Math.abs(at(was)) * pct) / 100;
  // a time's change in percent, to read beside the marks
  const by =
    typeof now === "object" && at(was) >= 10
      ? ` ${d > 0 ? "+" : ""}${Math.round((d / at(was)) * 100)}%`
      : "";
  return `${at(was)}→${at(now)}${by}${past ? (d > 0 ? " ▲" : " ▼") : ""}`;
};
const cols = [
  ["busy ms", (p) => p.busy, { pct: 10, abs: 10 }],
  ["script", (p) => p.script, { pct: 10, abs: 10 }],
  ["paint", (p) => p.paint, { pct: 10, abs: 10 }],
  ["layout", (p) => p.layout, { pct: 10, abs: 10 }],
  ["longest ms", (p) => p.longest, { pct: 20, abs: 4 }],
  ["commits", (p) => p.commits, { pct: 5, abs: 0 }],
  ["renders", (p) => p.renders, { pct: 5, abs: 0 }],
  ["hits/move", (p) => p.hitsPerMove, { pct: 5, abs: 0.2 }],
];
console.log(
  `\n${meta.commit}, ${meta.date}${baseline ? ` against the baseline (${baseline.meta.commit}, ${baseline.meta.date})` : ""}`,
);
const rows = [["phase", ...cols.map((c) => c[0])]];
for (const [ph, p] of Object.entries(phases)) {
  if (!p.busy.max && !p.commits) continue;
  const was = baseline && baseline.phases[ph];
  rows.push([ph, ...cols.map(([, f, t]) => cell(f(p), was && f(was), t))]);
}
const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
for (const r of rows)
  console.log(r.map((c, i) => c.padEnd(widths[i])).join("  "));
if (save) {
  fs.writeFileSync(baseFile, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`\nrecorded as the baseline: ${path.relative(root, baseFile)}`);
}
console.log(`\n${tmp} (${since()})`);
