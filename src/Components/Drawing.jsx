import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { useDoc, useMap } from "../vendor/y-react";
import { useAuthStore } from "../hooks/useStore";
import { useEscape } from "../hooks/useKey";
import { t } from "../i18n";
import { inPublic } from "../publicRooms";
import "./drawing.css";
import "./drawing.float.css";

// Drawing on the table, at every table: a mode turned on in ⋯ (DrawItems)
// that makes the whole table paper till Done, Escape or ⋯ again. A drag
// draws in your colour, a right click rubs a line out, anyone's. The lines
// are the room's (its map `drawings`, one key a line, set once it's drawn),
// never the game's: no save or stat has them. Each is `on` a deal, and goes
// with it.
const useDrawing = create(() => ({ on: false }));

// a player's colour (useStore.js), clear on the felt, wood and paper
const INK = {
  red: "#ff5252",
  green: "#b2ff59",
  blue: "#40c4ff",
  orange: "#ffab40",
  yellow: "#ffeb3b",
};
const GAP = 3; // px between two points kept
const MOST = 400; // points in a line
const NEAR = 14; // px from a line a right click still rubs out

function useLines(deal) {
  useMap("drawings"); // re-render on every change
  const map = useDoc().getMap("drawings");
  const lines = [...map].filter(([, l]) => l?.on === deal);
  const add = (line) =>
    map.doc.transact(() => {
      // those of the deals before
      for (const [id, l] of [...map]) if (l?.on !== deal) map.delete(id);
      map.set(Math.random().toString(36).slice(2), { ...line, on: deal });
    });
  const clear = () => map.doc.transact(() => map.clear());
  return { lines, add, clear, erase: (id) => map.delete(id) };
}

// ⋯'s own items: drawing on or off, and every line gone
export function DrawItems({ deal, then }) {
  const { lines, clear } = useLines(deal);
  const { on } = useDrawing();
  if (inPublic()) return null;
  return (
    <>
      <button onClick={then(() => useDrawing.setState({ on: !on }))}>
        {t(on ? "Stop drawing" : "Draw on the table")}
      </button>
      {lines.length > 0 && (
        <button onClick={then(clear)}>{t("Clear drawings")}</button>
      )}
    </>
  );
}

// how far a point is from the stretch between two others
function away([px, py], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const k = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1);
  const at = Math.max(0, Math.min(1, k));
  return Math.hypot(px - ax - at * dx, py - ay - at * dy);
}
// the line nearest a point on screen, of [[id, points]], or none near it
export function nearest(drawn, point) {
  let best = [NEAR, null];
  for (const [id, points] of drawn) {
    points.forEach((p, i) => {
      const d = away(point, p, points[i + 1] ?? p);
      if (d < best[0]) best = [d, id];
    });
  }
  return best[1];
}

// Where a line is, the same on every screen. A table laid out alike for
// everyone, or turned to each seat: on its `area`, x to the right and y up,
// -1 … 1 each way, with what `sent` adds (whose side it's drawn from) for
// `turn` to put it where this page sees it. Okey's, each screen
// its own way: on what's under the line's middle (`pins`, selectors, each
// with the attribute that names it), in that thing's heights from its
// corner; or with none there, in tiles from the area's middle.
const round = (n) => Math.round(n * 1000) / 1000;
const rectOf = (q) => document.querySelector(q)?.getBoundingClientRect();
const tile = () =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--t"),
  );

function toTable(points, { area, sent, pins }) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const mid = [xs, ys].map((v) => (Math.min(...v) + Math.max(...v)) / 2);
  if (pins) {
    const under = document.elementsFromPoint(...mid);
    for (const [q, name] of pins) {
      const el = under.map((e) => e.closest(q)).find(Boolean);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const at = { pin: name, id: el.getAttribute(name) };
      return {
        at,
        points: points.map(([x, y]) => [
          round((x - r.left) / r.height),
          round((y - r.top) / r.height),
        ]),
      };
    }
  }
  const r = rectOf(area);
  if (!r) return null;
  const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
  const [ux, uy] = pins ? [tile(), -tile()] : [r.width / 2, r.height / 2];
  return {
    ...sent,
    points: points.map(([x, y]) => [
      round((x - cx) / ux),
      round((cy - y) / uy),
    ]),
  };
}

function toScreen({ at, points, ...sent }, { area, turn, pins }) {
  const pin = at && pins?.find(([, name]) => name === at.pin);
  if (at && !pin) return null;
  const r = rectOf(at ? `${pin[0]}[${pin[1]}="${CSS.escape(at.id)}"]` : area);
  if (!r?.height) return null;
  if (at) {
    return points.map(([x, y]) => [
      r.left + x * r.height,
      r.top + y * r.height,
    ]);
  }
  const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
  const [ux, uy] = pins ? [tile(), -tile()] : [r.width / 2, r.height / 2];
  const line = points.map(([x, y]) => {
    const p = turn ? turn({ ...sent, x, y }) : { x, y };
    return [cx + p.x * ux, cy - p.y * uy];
  });
  return pins ? inside(line, r) : line;
}

// a line on a wide table's felt, moved as little as brings it onto a
// narrower one's (from its start, if it's longer than that)
export function inside(line, { left, top, right, bottom }) {
  const [dx, dy] = [
    [left, right],
    [top, bottom],
  ].map(([from, to], i) => {
    const at = line.map((p) => p[i]);
    const [low, high] = [Math.min(...at), Math.max(...at)];
    return Math.max(from - low, Math.min(0, to - high));
  });
  return line.map(([x, y]) => [x + dx, y + dy]);
}

const path = (points) =>
  points.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("") +
  // a tap: a dot
  (points.length === 1 ? "h0" : "");

function Line({ points, color }) {
  const d = path(points);
  return (
    <g style={{ "--ink": INK[color] ?? INK.yellow }}>
      <path className="edge" d={d} />
      <path d={d} />
    </g>
  );
}

// what still takes a press while drawing: the table's buttons and menus,
// never its squares
const PRESSED =
  "button:not([data-at], [data-col]), a, input, select, .menu, .dialog, .how-to, .site-menu";
const BLOCKED = [
  "pointerdown",
  "mousedown",
  "touchstart",
  "click",
  "dblclick",
  "contextmenu",
];

// The lines, and while drawing, the bar that says so. `deal`: what they go
// with; `draws`: { area, sent, turn, pins }, where they are (above).
export default function Drawing({ deal, draws }) {
  const { lines, add, erase } = useLines(deal);
  const { on } = useDrawing();
  const color = useAuthStore((s) => s.currentUser?.color);
  const [mine, setMine] = useState(null); // the one being drawn
  const latest = useRef();
  latest.current = { draws, add, erase, lines };
  const off = useCallback(() => useDrawing.setState({ on: false }), []);
  useEscape(on && off);
  // off with its table
  useEffect(() => off, [off]);

  useEffect(() => {
    if (!on) return;
    let points = null;
    let id;
    let right = false;
    const stop = () => {
      points = null;
      setMine(null);
    };
    const block = (e) => {
      if (e.target.closest?.(PRESSED)) return;
      e.stopPropagation();
      e.preventDefault();
      if (e.type === "contextmenu") {
        // (a long press asks for a menu too)
        if (!right) return;
        const { lines, draws, erase } = latest.current;
        const drawn = lines.map(([id, l]) => [id, toScreen(l, draws) ?? []]);
        const hit = nearest(drawn, [e.clientX, e.clientY]);
        if (hit) erase(hit);
      }
      if (e.type !== "pointerdown") return;
      right = e.button === 2 || e.ctrlKey;
      // a part of the page one player's alone (Tombala's card, your rack at
      // Okey, your hand at Batak) takes no line; and one finger draws
      const own = e.target.closest?.("[data-private]");
      if (right || e.button || points || own) return;
      id = e.pointerId;
      points = [[e.clientX, e.clientY]];
      setMine(points);
    };
    const move = (e) => {
      if (!points || e.pointerId !== id || points.length >= MOST) return;
      const [x, y] = points.at(-1);
      if (Math.hypot(e.clientX - x, e.clientY - y) < GAP) return;
      points = [...points, [e.clientX, e.clientY]];
      setMine(points);
    };
    const up = (e) => {
      if (!points || e.pointerId !== id) return;
      const { draws, add } = latest.current;
      const line = e.type === "pointerup" && toTable(points, draws);
      if (line) add({ ...line, color });
      stop();
    };
    const active = { capture: true, passive: false };
    BLOCKED.forEach((type) => addEventListener(type, block, active));
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return () => {
      BLOCKED.forEach((type) => removeEventListener(type, block, active));
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      setMine(null);
    };
  }, [on, color]);

  // the lines go where the table does: laid out again as it moves, looked
  // at twice a second while there are any
  const [, look] = useReducer((n) => n + 1, 0);
  const any = lines.length > 0;
  useEffect(() => {
    if (!any) return;
    look(); // once the table's laid out
    const timer = setInterval(look, 500);
    addEventListener("resize", look);
    return () => {
      clearInterval(timer);
      removeEventListener("resize", look);
    };
  }, [any]);

  // nor is one drawn by a page that doesn't keep to it shown
  if ((!on && !any) || inPublic()) return null;
  return createPortal(
    <>
      <svg className="drawing" aria-hidden="true">
        {lines.map(([id, line]) => {
          const points = toScreen(line, draws);
          return points && <Line key={id} points={points} color={line.color} />;
        })}
        {mine && <Line points={mine} color={color} />}
      </svg>
      {on && (
        <div className="draw-bar">
          <span aria-hidden="true">✏️</span>
          <button onClick={off}>{t("Done")}</button>
        </div>
      )}
    </>,
    document.body,
  );
}
