import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { t } from "../../i18n";
import { holdTouch, letGo } from "../holdTouch";
import { useTok } from ".";
import { useChangedAt } from "../../hooks/useChangedAt";
import { useWake } from "../../hooks/useWake";
import { OFF, hit, keeps, play, sight, softest } from "./discs";
import { LAID, turned } from "./ball";
import "./shot.css";

// A table of discs.js drawn and played on (Pool, Three-cushion, Carrom): the
// last shot rolling on every page, and for whoever's to play an aim, turned
// by a drag anywhere on the table or a tap where it's to go, where a ball's
// hit (`Spin`), and a strength (`Strength`), let go to shoot. By keys: ← →
// turn it, `,` and `.` finely, W A S D move where it's hit, ↑ ↓ the
// strength, Space shoots, ⇧ and the arrows move the one shot. Everyone else
// sees it lined up as it is (`useAims`).

// drawn in centimetres: a browser rounds what's as small as a metre's
// hundredths
export const CM = 100;
const FINGER = 26;
// the least strength that's a shot, the bar let go under it none
const LEAST = 0.05;
// in a ball's radius, as `hit` has it
const HITS = {
  KeyA: [-0.05, 0],
  KeyD: [0.05, 0],
  KeyW: [0, 0.05],
  KeyS: [0, -0.05],
};
const MIDDLE = [0, 0];
const SEND_MS = 70;
const KEYS = { ArrowLeft: -1, ArrowRight: 1, ",": -0.1, ".": 0.1 };

// What this page lines up, `mine` ({ angle, power, spin, at }, null for
// nothing yet), told the others as its presence (awareness), never in the
// game, so a watcher joining has none of it kept. Returns what the player to
// play lines up on their page, or null.
function useAims({ awareness, states, seats, game }, mine) {
  const said = JSON.stringify(mine && { play: game?.id, ...mine });
  const sent = useRef(0);
  useEffect(() => {
    const send = () => {
      sent.current = Date.now();
      awareness.setLocalStateField("aims", JSON.parse(said));
    };
    // never far below 0: a browser's timers wrap round to days
    const wait = Math.max(sent.current + SEND_MS - Date.now(), 0);
    const timer = setTimeout(send, wait);
    return () => clearTimeout(timer);
  }, [awareness, said]);
  useEffect(
    () => () => awareness.setLocalStateField("aims", null),
    [awareness],
  );
  const by = seats[game?.turn]?.id;
  const theirs = [...states].find(
    ([id, s]) =>
      id !== awareness.clientID &&
      by !== undefined &&
      s?.user?.id === by &&
      s.aims?.play === game.id,
  );
  return theirs?.[1].aims ?? null;
}

// The shot in hand, at `room` (Table's useTable): `discs` as they lie, `last`
// the state's, disc `k` played by this page if `can`, aimed first at `to`;
// `fast`: its speed at full strength; `spins`: whether it's a ball, hit off
// its middle too; `onShoot(vx, vy, spin)`; `put(x, y)`: the state's discs
// with it moved there, or nothing, and `onPut(x, y)` to leave it there
export function useShot({
  room,
  table,
  discs,
  last,
  live,
  k = 0,
  can,
  to,
  fast,
  spins = false,
  onShoot,
  put,
  onPut,
}) {
  const seenAt = useChangedAt(last.n, live);
  const [aim, setAim] = useState(null);
  const [power, setPower] = useState(0);
  const [moved, setMoved] = useState(null);
  const [struck, setStruck] = useState(null);
  // the shot it's lined up for: the one shot put elsewhere is no new one
  const shotAt = useRef(last.n);
  if (last.kind !== "place") shotAt.current = last.n;
  const of = shotAt.current;
  const at = moved?.of === last.n ? { x: moved.x, y: moved.y } : null;
  const lie = (at && put?.(at.x, at.y)) || discs;
  const c = lie[k];
  // aimed at a place, not along an angle: it stays aimed there as the one
  // shot is moved
  const target = aim?.of === of ? aim : to;
  const angle = c && target ? Math.atan2(target.y - c.y, target.x - c.x) : 0;
  const turnTo = (a) => {
    const [ux, uy] = [Math.cos(a), Math.sin(a)];
    const met = sight(table, lie, k, ux, uy);
    // abreast of what it meets, never so near that a move would swing it
    const { x, y } = lie[met.at] ?? met;
    const far = Math.max((x - c.x) * ux + (y - c.y) * uy, c.r);
    setAim({ of, x: c.x + ux * far, y: c.y + uy * far });
  };
  const keepAim = () => target && setAim({ of, x: target.x, y: target.y });
  // each shot's hit in the middle till it's moved
  const spin = struck?.of === of ? struck.spin : MIDDLE;
  const setSpin = (to) => setStruck({ of, spin: hit(to) });
  const shoot = (p) => {
    setPower(0);
    if (!can || p < LEAST) return;
    const soft = softest(table) / keeps(spin);
    const v = soft + (fast - soft) * p ** 1.5;
    onShoot(Math.cos(angle) * v, Math.sin(angle) * v, spin);
  };
  const move = (x, y) => {
    if (!put?.(x, y)) return;
    keepAim();
    setMoved({ of: last.n, x, y });
  };
  const lined = aim?.of === of || power > 0 || struck?.of === of || at;
  const theirs = useAims(
    room,
    can && lined ? { angle, power, spin, at } : null,
  );
  const latest = useRef();
  latest.current = (e) => {
    if (!can || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest?.("input, textarea, select, .menu, .dialog")) return;
    const [dx, dy] =
      {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[e.key] ?? [];
    if (e.shiftKey && dx !== undefined && put) {
      const [x, y] = [c.x + dx / CM, c.y + dy / CM];
      if (put(x, y)) {
        keepAim();
        onPut(x, y);
      }
    } else if (spins && HITS[e.code]) {
      const [x, y] = HITS[e.code];
      setSpin([spin[0] + x, spin[1] + y]);
    } else if (KEYS[e.key]) turnTo(angle + (KEYS[e.key] * Math.PI) / 180);
    else if (dy)
      setPower((p) => Math.min(Math.max((p || 0.5) - dy * 0.05, LEAST), 1));
    else if (e.code === "Space" && !e.repeat) shoot(power || 0.5);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e) => latest.current(e);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => setPower(0), [of]);
  return {
    ...{ table, k, last, seenAt, can, lie, angle, turnTo, power, setPower },
    ...{
      spin,
      setSpin,
      spins,
      shoot,
      move,
      put,
      onPut,
      moved: at,
    },
    // someone else's to play: theirs, as they line it up
    ...(!can &&
      theirs && {
        theirs: true,
        angle: theirs.angle,
        power: theirs.power,
        spin: theirs.spin,
        lie: (theirs.at && put?.(theirs.at.x, theirs.at.y)) || discs,
      }),
  };
}

// a ball's own turning (discs.js, `turns`) on the page, the table `turn`ed
function onPage([ux, uy, w], turn) {
  const a = (turn * Math.PI) / 180;
  const [c, s] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
  return [ux * c - uy * s, ux * s + uy * c, w];
}

// The table: `disc(i, face)` how each is drawn, round 0, 0, in centimetres,
// a ball turned as `face` says (ball.js), and `paint(el, face, r)` turns it
// on as it rolls; `turn` how the table's turned to this page, `edge` its
// frame round it; `tool` what's drawn behind the one played (a cue), given
// the strength and the spin; `trail(k)`: the colour of the line disc `k`
// leaves, `counts(path)` what's marked along it, [{ x, y, f, n }], a number
// from frame f; `children` the table itself
export default function Shot({
  shot,
  disc,
  paint,
  turn = 0,
  edge,
  tool,
  trail,
  counts,
  children,
}) {
  const { table, k, last, seenAt, can, lie, angle, power, moved } = shot;
  // the one the last shot was played with
  const by = last.k ?? k;
  const [W, H] = [table.wide * CM, table.high * CM];
  const field = useRef(null);
  const els = useRef([]);
  const tok = useTok();
  // the shot seen made, till it's over
  const rolls = last.kind === "shot" && Date.now() - seenAt < last.ms;
  // the table's own (`shows`) can end a moment sooner, seen a moment before
  useWake(rolls ? seenAt + last.ms : null);
  const rolled = useMemo(
    () => rolls && play(table, last.from, by, last.vx, last.vy, last.spin),
    [rolls, seenAt], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const line = useRef(null);
  const marks = useRef(null);
  // how each ball's turned, `now`, and was as the shot of `at` began: they
  // lie as they stopped, till laid anew
  const faces = useRef({ now: [] });
  if (last.kind === "new" && faces.current.at !== last.n)
    faces.current = { at: last.n, now: [] };
  const latest = useRef();
  latest.current = { last, tok };
  // stopped as the discs are drawn anew, or its last frame would move those
  useLayoutEffect(() => {
    if (!rolls) return;
    const { from } = latest.current.last;
    const { frames, turns, knocks } = rolled;
    const face = faces.current;
    if (face.at !== seenAt)
      faces.current = { at: seenAt, was: face.now, now: face.now };
    let now = [...faces.current.was];
    let drawn = 0;
    let way = "";
    let heard = 0;
    let at = -9;
    let id;
    const draw = () => {
      const f = Math.floor(((Date.now() - seenAt) * 60) / 1000);
      const upTo = Math.min(f, frames.length - 1);
      const lies = frames[upTo];
      const went = drawn;
      for (; drawn < upTo; drawn++) {
        const [x, y] = frames[drawn].slice(by * 2);
        if (trail && x !== null)
          way += `${way ? "L" : "M"}${(x * CM).toFixed(2)} ${(y * CM).toFixed(2)}`;
        if (!paint) continue;
        const turning = turns[drawn];
        now = from.map((c, i) => {
          const own = now[i] ?? LAID;
          const [ux, uy, w] = turning.slice(i * 3, i * 3 + 3);
          if (!c || (!ux && !uy && !w)) return own;
          return turned(own, ...onPage([ux, uy, w], turn), c.r, 1 / 60);
        });
      }
      faces.current.now = now;
      if (way) line.current?.setAttribute("d", way);
      for (const m of marks.current?.children ?? [])
        m.classList.toggle("on", f >= m.dataset.f);
      els.current.forEach((el, i) => {
        if (!el || !from[i]) return;
        if (paint && drawn > went) paint(el, now[i], from[i].r * CM);
        const x = lies[i * 2];
        el.classList.toggle("in", x === null);
        if (x !== null)
          el.setAttribute(
            "transform",
            `translate(${x * CM} ${lies[i * 2 + 1] * CM})`,
          );
      });
      // those far enough apart to be told apart
      while (heard < knocks.length && knocks[heard] <= f) {
        if (knocks[heard] - at > 5) {
          at = knocks[heard];
          latest.current.tok();
        }
        heard++;
      }
      if (f < frames.length) id = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, [rolls, seenAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = rolls ? last.from : lie;
  const c = lie[k];
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  const aims = can && !rolls && c;
  // lined up here, or by whoever's to play
  const shows = !rolls && c && (can || shot.theirs);
  const seen = shows && sight(table, lie, k, ux, uy);
  // the way of the one it meets, as far as it goes free
  const sent = seen && seen.at !== null && lie[seen.at];
  const free = sent && sight(table, lie, seen.at, seen.nx, seen.ny);
  const long =
    sent &&
    Math.min(
      Math.hypot(free.x - sent.x, free.y - sent.y) + sent.r,
      table.wide / 10,
    ) * CM;
  const down = (e) => {
    if (!aims || e.button > 0) return;
    const box = field.current.getScreenCTM();
    const back = box.inverse();
    const at = (ev) => {
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(back);
      return [p.x / CM, p.y / CM];
    };
    const angleTo = ([x, y]) => Math.atan2(y - c.y, x - c.x);
    const start = at(e);
    const reach = FINGER / Math.hypot(box.a, box.b) / CM;
    const near = Math.hypot(start[0] - c.x, start[1] - c.y);
    const holds = shot.put && near < Math.max(reach, c.r);
    let far = false;
    let left = null;
    const go = (ev) => {
      if (
        !far &&
        Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5
      )
        return;
      far = true;
      const [x, y] = at(ev);
      if (holds) {
        const to = [c.x + x - start[0], c.y + y - start[1]];
        if (!shot.put(...to)) return;
        left = to;
        shot.move(...to);
      } else shot.turnTo(angle + angleTo([x, y]) - angleTo(start));
    };
    const end = (ev) => {
      removeEventListener("pointermove", go);
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      letGo();
      if (left) shot.onPut(...left);
      else if (!far && !holds && ev.type === "pointerup")
        shot.turnTo(angleTo(start));
    };
    addEventListener("pointermove", go);
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    holdTouch();
  };
  const tall = turn % 180 !== 0;
  const [w, h] = tall ? [H, W] : [W, H];
  return (
    <svg
      className={`sh-table${aims ? " aims" : ""}`}
      viewBox={`${-edge} ${-edge} ${w + edge * 2} ${h + edge * 2}`}
      onPointerDown={down}
    >
      <g
        ref={field}
        transform={`translate(${w / 2} ${h / 2}) rotate(${turn}) translate(${-W / 2} ${-H / 2})`}
      >
        {children}
        {seen && (
          <g className="sh-sight" pointerEvents="none">
            <path
              d={`M${c.x * CM} ${c.y * CM}L${seen.x * CM} ${seen.y * CM}`}
            />
            <circle cx={seen.x * CM} cy={seen.y * CM} r={c.r * CM} />
            {sent && (
              <path
                d={`M${sent.x * CM} ${sent.y * CM}l${seen.nx * long} ${seen.ny * long}`}
              />
            )}
          </g>
        )}
        {rolled && trail && (
          <g className="sh-way" pointerEvents="none">
            <path ref={line} className="sh-trail" stroke={trail(by)} />
            <g ref={marks}>
              {counts?.(rolled.path).map(({ x, y, f, n }) => (
                <g
                  key={n}
                  className="sh-count"
                  data-f={f}
                  transform={`translate(${x * CM} ${y * CM}) rotate(${-turn})`}
                >
                  <g>
                    <circle r="4.600" />
                    <text y="1.900">{n}</text>
                  </g>
                </g>
              ))}
            </g>
          </g>
        )}
        <g key={`${rolls}/${seenAt}`}>
          {shown.map(
            (d, i) =>
              d && (
                <g
                  key={i}
                  ref={(el) => {
                    els.current[i] = el;
                  }}
                  className="sh-disc"
                  transform={`translate(${d.x * CM} ${d.y * CM})`}
                >
                  <g>
                    <g transform={`rotate(${-turn})`}>
                      {disc(i, faces.current.now[i])}
                    </g>
                  </g>
                </g>
              ),
          )}
        </g>
        {aims && shot.put && !moved && (
          <circle
            className="sh-free"
            cx={c.x * CM}
            cy={c.y * CM}
            r={c.r * CM * 1.5}
          />
        )}
        {shows && tool && (
          <g
            className="sh-tool"
            transform={`translate(${c.x * CM} ${c.y * CM}) rotate(${(angle * 180) / Math.PI})`}
          >
            {tool(power, shot.spin)}
          </g>
        )}
      </g>
    </svg>
  );
}

// Where the ball's hit, a small one beside the word with a dot on it: dragged,
// it's held up bigger and the dot moves as the finger does, wherever it is;
// a tap puts the dot back in the middle
const HELD = 2.6;
export function Spin({ shot }) {
  const { spin, setSpin } = shot;
  const [held, setHeld] = useState(false);
  const el = useRef(null);
  const down = (e) => {
    if (e.button > 0) return;
    const wide = (el.current.getBoundingClientRect().width / 2) * HELD;
    const way = el.current.closest(".over") ? -1 : 1;
    const [x, y] = spin;
    let far = false;
    setHeld(true);
    const move = (ev) => {
      const [dx, dy] = [ev.clientX - e.clientX, ev.clientY - e.clientY];
      far ||= Math.hypot(dx, dy) > 4;
      if (far) setSpin([x + (way * dx) / wide, y - (way * dy) / wide]);
    };
    const up = (ev) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      letGo();
      setHeld(false);
      if (!far && ev.type === "pointerup") setSpin(MIDDLE);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    holdTouch();
  };
  return (
    <div
      ref={el}
      className={`sh-spin${held ? " held" : ""}`}
      role="img"
      aria-label={t("Spin")}
      title={t("Spin")}
      onPointerDown={down}
    >
      <svg viewBox="-1 -1 2 2">
        <circle r="0.960" className="sh-ball" />
        <circle r={OFF} className="sh-reach" />
        <path d="M0 -0.960V0.960M-0.960 0H0.960" className="sh-cross" />
        <circle
          className="sh-tip"
          cx={spin[0]}
          cy={-spin[1]}
          r={held ? 0.13 : 0.2}
        />
      </svg>
    </div>
  );
}

// How hard, a bar beside the word: dragged along, the shot let go with it
export function Strength({ shot }) {
  const { power, setPower, shoot } = shot;
  const bar = useRef(null);
  const down = (e) => {
    if (e.button > 0) return;
    const r = bar.current.getBoundingClientRect();
    // its left end is the player's own, over the table too
    const over = !!bar.current.closest(".over");
    const at = (ev) => {
      const x = (ev.clientX - r.left) / r.width;
      return Math.min(Math.max(over ? 1 - x : x, 0), 1);
    };
    let p = at(e);
    setPower(p);
    const move = (ev) => setPower((p = at(ev)));
    const up = (ev) => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      letGo();
      shoot(ev.type === "pointerup" ? p : 0);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    holdTouch();
  };
  return (
    <div
      ref={bar}
      className="sh-power"
      role="slider"
      aria-label={t("Strength")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(power * 100)}
      onPointerDown={down}
    >
      <i style={{ width: `${power * 100}%` }} />
      {!power && <span>{t("Strength")}</span>}
    </div>
  );
}
