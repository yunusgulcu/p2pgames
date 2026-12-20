# What a move costs a frame

Measured November 2026 on an M-series MacBook at 60 Hz, in a production build in a headed Chrome, with the scripts in `perf/` (below). Nothing at the table misses a frame there. A rack drag and the flights hold 60 fps. A discard, yours or anyone's, and a discard taken, cost one task of 9–12 ms, a bot's 5–9, inside a frame. A phone or an old laptop pays two to four times that and would miss one.

## Where a discard's 12 ms go

From a CPU profile at 50 µs inside the discard's task, mapped to source through the build's source maps:

- **3.6 ms, a bot's claim check:** `bots.claim` in OkeyContext's out-of-turn effect, its `bestMelds` search, on the page that plays the bots. It runs in the same task, as React runs effects at once after a tap.
- **About 3 ms, React rendering and committing the table.** The whole table re-renders on every state change, as `OkeyContext`'s value is one object every consumer reads.
- **1.4 ms, the drop and its write:** react-dnd, `writeState`, Yjs.
- **1.4 ms, the page's layout,** forced early by `usePileAside`'s layout effect (`Board.jsx`). After every render it reads `clientHeight`, and it makes a new ResizeObserver each time. The frame needs the layout anyway, so moving that read alone saves nothing. The flights (`fly` in `moves.js`) also read rects after writing.

What would cut it, biggest first:

1. The bot's claim check after the frame (a timeout).
2. Re-render less: split the context, or memo the racks and seats, so a discard renders only what changed.
3. The flights' reads before their writes.

Worth doing once a slower device shows a hitch.

## On a phone, roughly

December 2026, the same production build headless at 390×660, three device pixels to one, the CPU slowed four times (`SIZE`, `DPR`, `CPU` below). The main thread still draws 60 frames a second through a rack drag, but each frame of it costs a 5–10 ms task: inside 60 Hz's 16.7 ms, past a 120 Hz phone's 8.3. A discard costs one task of 37 ms, a bot's move 22–31 and a Take 28, each dropping a frame or two. The wide table at the same speed costs the same (a discard 45 ms, a bot's move 35): it's the slower CPU, not the upright layout. How much slower a Samsung S24 runs this than the M1 these were measured on: the phone itself, in the next section; 4× and 6× (below) are what was tried before it. Its screen draws 120 frames a second, half the time a frame. In those:

- **The bot's claim check** (above): 2–8 ms.
- **`usePileAside`'s check** (`Board.jsx`): 5–12 ms, the layout it forces. Upright its answer went unused; it's skipped there now (below).
- **The melds' shrink** (`shrink` in `AmericanoTable.jsx`): 7 ms. It sets `--fit` a twentieth smaller and measures again, a layout each step.
- **The stats' snapshot** (`Stats/store.js`): 2 ms, on every render; now only when the game changed (below).

While a tile is dragged along the rack the whole page repaints each time it crosses a slot, about 12 times a second. Headless rasters in software, so what that costs a phone's GPU doesn't show here: only a recording on the phone itself does (Safari's Web Inspector for an iPhone, `chrome://inspect` for Android).

Four people and no bots (`PEER=3`, below), on one Mac. At a round's start: no frame missed at 60 Hz, another's move one task of 4.6–6.4 ms, your discard 7.8; with the CPU slowed twice, 9–10.5 and 10.7, and two frames missed at 60 Hz. On a table in its third round with melds down (`TABLE=typical`) it grows: a move up to 7.6 ms, and two gaps between frames over 20 ms at full speed with no task over 7.6 ms behind them, so not the main thread's (headless's software raster, or the recording); slowed twice, a move up to 14.4 (one of them a 14 ms garbage collection) and a drag's frames up to 8.6. So at 120 Hz every move misses a frame on anything slower than the Mac, more as the table fills. A move arriving: `usePileAside`'s check 3.8 ms, React drawing the whole table about 3, the flight 1.5 (its `getBoundingClientRect`), the stats 0.8.

## On a Samsung S24

December 2026, the production build in Chrome 150 and 159 on the phone (`ANDROID=1`, below), upright, three bots.

- **Chrome gives the page 60 frames a second**, a finger on the screen and Motion smoothness on Adaptive too (Chrome 150; 159 only scripted): the screen's 120 isn't what's missed. Power saving on or off changed nothing measured.
- **The first discard after Chrome starts stalls the GPU**: one raster flush of 226–376 ms in the GPU process, nearly all of it Vulkan pipelines created (225 of 254 ms; 70–75 of them through that discard), the main thread idle meanwhile. Each of three scripted runs that stalled was the first discard in a Chrome just started (opened, relaunched, updated); a run again in the same Chrome created none, and neither did two discards by hand. So shaders compiled once a launch, which Chrome's disk cache didn't spare it. Whether every launch pays it isn't checked (Chrome stopped and opened again, then a run). A desktop Chrome from Playwright, a new profile each time, pays the same (288 ms in a window here).
- **A scripted drag costs a task every move**, whichever drag: along the rack, a discard's way, an out-of-turn take (its ghost, the rack making room), 15–20 ms a move, past 60 Hz's 16.7; the take coming through one task of 42 ms, a garbage collection. A finger's drag by hand had no task over 10 ms between pick-up and drop, so the script's moves (a round trip over USB each) aren't what a finger gets. Where the tasks go isn't settled: the 1 ms CPU profile samples about half their time in JavaScript, the bots' thinking (`bot.js`, on this page) among it.
- **By hand, a minute** (`HANDS=60`): 85 frames dropped, 10–14 a second around each move; your discard one task of about 25 ms (React's commit about 10, the bots' claim check 3.4, `useSideFit`'s rect 3). Of the 85, 36 came after a main-thread task over 8 ms (your pick-ups and drops, each bot's move), 7 after the GPU's, 5 after the compositor's, 37 after none over 8 ms.
- **A move is three tasks back to back**, each past a frame, so two or three frames lost; a bot's move 46 ms in all: the move worked out (`bot.step`, most of it lodash's `cloneDeep` in `openHand`'s `takeFromHand`) and written (Yjs) 12.8; React drawing it, its layout effects the most (the flights measuring, `fly`, 7.1; the melds shrinking a layout a step, `shrink` in `AmericanoTable.jsx`, 6.9) 21.3; the effects after (the bots' claim check 2.5, the stats' snapshot and `encodeSave` 4.2, a garbage collection 5.5) 12. On the Mac the same move is about 10 ms in all and drops nothing at 60 Hz. React commits about 1.3 times a pointer move through any drag (counted through DevTools' hook), the slots and the dragged tile only: no bot or rule shows in a drag's profile.

## In Firefox at 360 Hz

December 2026, a player's case: choppy in desktop Firefox on a 360 Hz screen, worst taking a discard out of turn. The e2e build in a Firefox window (`BROWSER=firefox FPS=360 DPR=2`), four people at a table in its third round (`PEER=3 TABLE=typical`), Firefox's own profiler on (`npm run bench` does all of it, below). At 360 Hz a frame has 2.8 ms.

- **The turn ring's mask** (`.avatar .timer`): Firefox painted the whole page again on every frame the ring turned, anything moving under a CSS mask kept on the main thread. The ring turns while the one whose turn it is may still have their discard taken, so through every take. Over a take's 3 s wait the main thread was busy 742 ms, 130 with only the mask taken away, 48 with no ring (one run each, far past any run's spread); turning it by `transform` instead of `rotate` changed nothing (622). Drawn with borders now (`timer.float.css`): 108–163 ms, its painting 403 ms to 8. The bar along your own rack (`scale`, no mask) costs nothing measurable, on or off.
- **A hit test for every drop target on every pointer move:** react-dnd's touch backend gives each drop target its own listener, and each asks the page what's under the pointer (`elementFromPoint`), 39 times a move at this table, each in Firefox a display list built. Now it gets a document that answers once a move (`dndContext`, `index.jsx`). A rack drag's main thread 628 ms to 516.

Busy, in ms, before and after both (`npm run bench`, seven runs each, the medians; every change here ranks apart, p 0.0006, each run's spread a few percent in the drags and up to a half in a take's phases):

| phase                      | before | after      | of it painting |
| -------------------------- | ------ | ---------- | -------------- |
| a rack drag                | 532    | 469 (−12%) | 206 → 151      |
| a discard dragged          | 535    | 351 (−34%) | 309 → 153      |
| the others' moves          | 1424   | 559 (−61%) | 924 → 246      |
| a take dragged out of turn | 682    | 175 (−74%) | 472 → 22       |
| the take coming through    | 839    | 83 (−90%)  | 603 → 1        |
| the next take              | 436    | 100 (−77%) | 310 → 3        |

The longest stretch busy without a break didn't move past its noise in any of them (±15–45% from run to run): the fixes took away work every frame, not the heaviest one.

What's left are the moves' own frames: a move arriving or dropped is one stretch of 15–30 ms here, spread thin, the longest (30 ms): React rendering the table 6, setting the DOM 4.5, its layout effects 8 (`usePileAside`'s check 3, the layout it forces; the flights measuring, `fly`, 4), Yjs reading the update 3, the rest Firefox's layout and paint. On players' machines Sentry has Firefox frames of 53–150 ms while a move flies (Windows at 2347×1320, Linux at 2560×1440, a Mac), from before both fixes; every move starts the next player's ring.

A discard still flying in can't be grabbed: the tile is hidden while its copy flies (`moves.js`), so a press on it lands on its slot, and a drag from there draws a box (`useTablePick`, `Board.jsx`). Not changed: whether a flying discard should take a press is the table's call.

## Fixed already

- **A move's task, December 2026,** four people, a table in its third round (`PEER=3 TABLE=typical`), the median over 2 ms in three runs a side (`tasks.py`). Upright at 390×660: another's move from 4.7 ms to 3.45, your discard's task from 7.6–9.4 to 6.6–7.0. Wide at 844×390 (a phone on its side): no change past the noise (each run's median 3.8–5.0 before, 3.5–4.6 after). Two changes, each measured alone too:
  - `usePileAside` measures nothing upright, where the pile never goes aside: 4.7 to 3.9.
  - The stats snapshot only once the game's objects change (`sameObjects` in `Stats/history.js`): one move draws the table more than once, and each draw took a snapshot. 3.9 to 3.45.

  Slowed four and six times, nothing measurable changed: the longest task while the others play stays 26–30 ms at 4× and about 40 at 6×, and at 4× the longest is a garbage collection alone (26 ms), the moves' own tasks 13–21 ms. In those, from a CPU profile at 4×, per move: style recalculated after React commits, about 5 ms, paid by `useSideFit`'s first rect (it clears and sets its margin again on every upright render, so whether the frame needs all of it isn't tested: the next to look at); React setting the DOM's props, about 2.5; the flights and the tea glass's slide setting off, about 3; react-dnd 1; the tiles' render under 1. Nothing left is one big piece. A rack drag's frames at 4× are tasks of 6–7 ms, up to 17–22: untouched.

- **Firefox's turn ring and react-dnd's hit tests,** December 2026: above.
- **The bots' claim check in a task of its own,** December 2026 (`OkeyContext.jsx`, a `setTimeout` in its effect): your discard's task 8.8–9.4 ms to 6.4–6.5 (three runs a side, headless Chrome, three bots), the longest of a bot's move 9–11.4 to 5.5–6.6. A player's Firefox at 360 Hz showed `keydown` handlers up to 35 ms, late frames beside key presses; those are the move's whole task (the discard's render and write), still over 2.8 ms.
- **A flight that read as lag, every frame on time,** December 2026. A take by T, across the table at 1348×870 at 60 Hz, moved 208 px (three tiles) in its first frame and 80% of the way in its first 100 ms, then crept the rest: `EASE`, `cubic-bezier(.2,.8,.2,1)`, starts at four times its mean speed. `ease-out` at the same 360 ms moved 84 px (1.2 tiles) the first frame, a draw by D 58 against 145, and at 450 ms 67 and 47; the user disliked both. Kept: the same curve, 450 ms instead of 360, then a length that follows the way (`flightTime` in `moves.js`, 150 ms × √ of the tile widths it goes, 200–600): a draw 7–11 tiles, about 400–500 ms; a take across the table, 16, 600; a discard onto the pile beside a seat along the top, 2, about 220, out of reach for less than the 360 every flight took before; but the discard of the player before you flies 10–12 tiles to the pile at your rack's left, the one your turn takes from, about 480 ms at 1348×870 and 510 at 1024×768, a third longer than before (T takes it all the same; a drag waits for it to land). And no bounce once it lands (`land`, gone): the copy came to rest, then the tile showed 5 px up and 6% bigger in one frame, which read as a hop. Measured by sampling the flying copy's rect each frame (`getAnimations()`), frame times all 16.7 ms throughout.
- **The tea glass** was made at the next seat and taken down at the last every turn, 80 SVG elements. Every seat now keeps one and only the turn's shows (`TeaGlass.jsx`); it slides itself to the next seat (`slide` in `moves.js`). A discard went from 11–13 ms to 9–10, and the one frame a run missed is gone.
- **The dragged tile** moved by `left` and `top`, so the felt under it was painted again each frame. It now moves by `transform`, on a layer of its own (`DragPreview` in `index.jsx`, `tile.css`). That's 15% less raster work with the GPU, 30% less without it.

## Mistakes not to make again

- **Measuring a flight's tile every frame** (December 2026: `follow` in `moves.js`, there so a flight lands where its tile has moved to) made a take cost five times as much in Firefox, busy 49.5 to 251.5 ms, nearly all of it paint (2.5 to 161.5), though in Chrome its tile never moved and nothing was re-aimed: the cost was the measuring itself, not the aiming (why Firefox paints for it wasn't looked into). Without the loop a take measured 43 ms. A flight now measures its tile after each render instead, when a tile moves: a take 51.5 ms (seven runs), and laid tiles still land within 2 px with the pile put aside under them (the copy against its tile 20 ms before landing, at 1348×870).
- **Chrome's invalidation tracking** (`disabled-by-default-devtools.timeline.invalidationTracking`) inflates style and layout two to three times, worst where many elements change. With it on, a discard read 33–39 ms before the glass fix and 22 after. Leave it out of a trace; `okey.mjs` does.
- **The repo's `dist` has no source maps.** The Sentry plugin deletes `./dist/**/*.map` after every build, uploaded or not. Build to another folder (`--outDir`), as below.
- **A requestAnimationFrame counter in the page** misses the frames a long task drops. Count the gaps between the trace's `FireAnimationFrame`s instead, as `tasks.py` does. On a phone those kept 60 a second while frames were lost after the main thread (the GPU, the compositor): `tasks.py` counts the trace's `DroppedFrame`s too. Frames drawn a second say only how often something changed.
- **Scripted drags on a phone arrive about 15 a second**: each mouse move is a round trip over USB. A move's task and a GPU stall read true; a frame rate through a drag doesn't. Play by hand for that (`HANDS`).
- **A render taken away can be one something leaned on.** Upright, `usePileAside`'s state set redrew the table each time, and with it the round's end measured the hands again after the side column had moved (`Hands` in `Rack.jsx`, a child's layout effect, runs before `Board`'s). Skipping it left the hands a size too small until something else redrew; the column now tells them (`useSideFit`). After taking one away, run the e2e a few times over (`--repeat-each`).
- **A frame rate forced on Firefox** (`layout.frame_rate`, how `FPS` gets 360 Hz) runs its frames off a timer of its own, not the screen: the gaps over one and a half frames it leaves (`missed`) are mostly that timer's, 54 one run and 78 the next with nothing changed, unmoved when the main thread's work fell by nine tenths. Compare the main thread's busy time and its longest stretch, from the profiler (`gecko.py`), and a profiled run's frames not at all: the profiler slows them (137 missed in a stretch with none without it).
- **A take tried while the discard flies in is a box drawn,** not a take (above): the press lands on the slot. The script waits for the tile to land; it once read the box's cost as the take's.
- **A build served here reported to Sentry** as the site, from `127.0.0.1` (only `localhost` was left out): a hundred hitches from these runs among the players'. `main.jsx` leaves out every name this computer goes by.
- **The recording's own tasks** are DevTools starting and stopping the profiler: 20–50 ms at either end, not the page's. The scripts leave them out.

## Tried, not kept

- **The React Compiler** (December 2026, `babel-plugin-react-compiler` 1.0 through `@rolldown/plugin-babel`, measured with `npm run bench`): React rendered half the components in a drag (2286 to 1053) and the rack drags' script fell 15–17%, their main thread 7–9%; nothing else measurably, the longest frames unchanged (layout, paint and the commit, not rendering). It compiled every Okey component but the context's. But 64 desktop e2e tests failed with it, at every table, all passing without it: picking a game in the menu left the room at Okey (every backgammon test), and Okey's menu, names, titles and knock (none of its drags or claims). Likely why, not tested: hooks re-render through `useMap` and then read the Yjs map, the same object changed in place, and the compiler keeps what it read from an object that hasn't changed. If so, taking it up means `vendor/y-react` handing out something new on each change (a version or a snapshot) for its readers to go by.
- **Drawing tiles only when they change** (December 2026: a context of their own and `memo` on `Tile`, compared field by field): another's move 3.4–4.2 ms with it, 3.4–3.6 without, at full speed only, where a small gain hides in the noise. Whether the memo held wasn't checked (tiles' renders not counted). Worth trying again with React's prop-setting in mind, second only to garbage collection at 4×.

## Ruled out

- **The resize observers made again every render** (`useTileSize`, `usePileAside`, `useHangRise`, `useSideFit`, `refit`): a whole run's 1,222 deliveries total 4.9 ms. After the claim check moved out, a discard's task is React's render 1.2–1.8 ms and its layout effects (`usePileAside`'s `check` 0.9–2, `shrink` 1.4 when melds change), the layout the frame needs anyway.
- **`:has()` selectors:** all 18 rules dropped changed little.
- **`removeChild`** can show several ms in a profile. That's the profiler's attribution: removals timed directly take under 0.5 ms.
- **Sentry's tracing** can't see this: it (the loader in `main.jsx`) covers page loads and how fast taps are answered, never frames during play. Hitches during play reach it through `src/hitches.js` instead, and a summary of the frame rate while things move, tagged by rate, so Sentry breaks it down by phone model. Its long frames are all at load, the worst Cloudflare's Rocket Loader (a zone setting, up to 400 ms).
- **What was felt on the deployed site** (choppy discards) isn't the main thread's on the Mac it was measured on. When it's felt again, record DevTools' Performance panel in that browser while it happens; meanwhile `src/hitches.js` sends players' hitches to Sentry, with what held each up where Chrome can say. Candidates:
  - GPU stalls: shaders compiled into an empty cache, 100–260 ms in a fresh browser.
  - A browser capping the frame rate: Opera GX's GX Control, or Chrome's Energy Saver at 30 fps.

## Measuring again

```sh
npm run bench                # the benchmark: each phase against perf/baseline.json
npm run bench -- --save      # and record these as the new baseline
```

`npm run bench` (`perf/bench.mjs`) builds the e2e build, serves it and a signaling server, and plays four people at a table in its third round: once in headless Chrome counting what doesn't vary from run to run (React's commits, the components rendered, hit tests a pointer move), then seven times in a Firefox window at 360 Hz with its profiler on, keeping the median of each phase's main thread busy (script, paint, layout) and its longest stretch busy without a break, the harness's own calls left out (`gecko.py`). A time is marked when its median moved a tenth and 10 ms and its runs rank apart from the baseline's (Mann-Whitney, p under 1%: some phases, a take's, vary two or three times over from run to run, and a run now and then lands far out); a count, which doesn't vary, whenever it changes, so read the counts first. Taking the hit-test fix away again, it marked both rack drags (+13%, their painting +33%) and every drag's hit tests; a change of a few percent passes unmarked, under what seven runs can tell from noise, so read the times' percentages too; an unmarked one, even of a half in a take's phases, is noise (one run with nothing changed: none marked, the take's coming through 83 ms to 47). Its window takes the screen some five minutes, so leave the computer be; a baseline from another machine, Firefox or setup is said to be one. Record a new one after a change meant to speed something up, once it's in. The runs' spread is measured within a sitting, not from one day to the next: for a change of a few percent, record the baseline without it in the same sitting, then run with it.

By hand:

```sh
B=$(mktemp -d)
npx vite build --outDir $B                   # keeps its source maps
npx vite preview --outDir $B                 # http://localhost:4173
node perf/okey.mjs http://localhost:4173     # prints where it wrote
python3 -I perf/tasks.py <out>/trace.json    # long tasks and dropped frames, by phase
python3 -I perf/tasks.py <out>/trace.json 2  # every move's task and their median: compare a change by this
python3 -I perf/phases.py <out>/trace.json   # paints, raster, the busy threads
node perf/tree.cjs <out> $B 8                # the call tree of each task over 8 ms
SIZE=390x660 DPR=3 CPU=4 node perf/okey.mjs http://localhost:4173 <out> --headless   # a phone, roughly
ANDROID=1 node perf/okey.mjs http://localhost:4173 <out>   # on an Android phone by USB, its GPU too: USB debugging on, Chrome open
ANDROID=1 HANDS=60 node perf/okey.mjs http://localhost:4173 <out>   # the same, played by hand for 60 s
# four players, no bots: the build in e2e mode finds the other page through
# a signaling server here
npx vite build --mode e2e --outDir $B; node node_modules/y-webrtc/bin/server.js &
PEER=3 TABLE=typical node perf/okey.mjs http://localhost:4173 <out> --headless
BROWSER=firefox FPS=360 node perf/okey.mjs http://localhost:4173 <out>   # Firefox at 360 Hz: frames only, no trace
MOZ_PROFILER_STARTUP=1 MOZ_PROFILER_SHUTDOWN=<out>/gecko.json BROWSER=firefox node perf/okey.mjs ...   # and its profiler (bench.mjs sets the rest)
python3 -I perf/gecko.py <out>/gecko.json      # each phase's main thread from it, as JSON
CSS='.timer * { animation: none !important }' node perf/okey.mjs ...   # a style added to the page, to see what a rule costs
COUNT=1 node perf/okey.mjs ...                 # React's commits and renders and hit tests by phase, to counts.json
```

`okey.mjs` plays alone with three bots: an idle stretch, drags along the rack, a discard by a drag, the bots' turns, a bot's discard claimed out of turn by a drag once it has landed (retried on the next while one lapses; with `PEER`, the first one's discard, the next drawing from the pile so it comes through) and a discard taken with Take, each marked as a phase. It opens a window by default. `--headless` gives the same main thread (JavaScript, style, layout: a discard's task within noise), so it's enough for that. But headless has no GPU: it rasters on the CPU in software, about ten times the time, as `ARGS=--disable-gpu` does, and a GPU stall can't show. Use a window for repaints and the GPU.
