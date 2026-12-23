import { useEffect, useRef } from "react";
import { create } from "zustand";
import { MOD, opened } from "./useKey";

// Playing by keys, the way text is moved around a document: a cursor over
// the places a table registers (usePlace), each in a group (a rack, the
// melds) read in lines as the screen shows them. Left and right step along
// the group, on from a line's end to the next; up and down go to the
// nearest line that way, any group's, at the column the cursor came along;
// ⌥ (Ctrl off a Mac) jumps a word, places side by side with none empty
// between, to its end going right and its start going left; ⌘ (Home, End
// off a Mac) to the line's ends. Shift with any of them adds to the
// selection from where it started, growing and shrinking; a move without it
// keeps the selection, so one can be made of places far apart (the table's
// own key picks the one under the cursor). Space lifts what's under the
// cursor and puts it down where the cursor goes; Escape puts it back, then
// clears the selection. It shows from the first arrow (or a table's own
// key, `show`), goes at the first touch or click and at Tab, and does
// nothing while a menu or dialog is open, which has the keys.
export const useCursor = create(() => ({ on: false, at: null, lifted: null }));
const places = new Map();
const MAC = MOD === "⌘";

// A place the cursor stops at, `id` (null: none), while mounted. `spec`:
// `el()` its element, or `rect()` where it stops if not all of it; `group`
// the places it's read along with; `filled` whether something's there
// (words are runs of filled places) and `alone` a word on its own; `stop
// (lifted)` whether the cursor stops there, carrying `lifted` (null:
// nothing; default yes); `lift(x)` what
// Space picks up there (null: nothing) and `drop(item, x)` what putting it
// down there does, `x` the column the cursor came along, false if it won't
// take it; anything else the
// table reads back from the place under the cursor (`here`, `findNext`).
// Whether the cursor's on it.
export function usePlace(id, spec) {
  const latest = useRef(spec);
  latest.current = spec;
  useEffect(() => {
    if (id == null) return;
    places.set(id, latest);
    return () => {
      if (places.get(id) === latest) places.delete(id);
    };
  }, [id]);
  return useCursor((s) => s.on && s.at === id);
}

// a carry that ended with nothing put down (Escape, or a place that won't
// take it), `s` the state it was carried in: the cursor back where it was
// picked up, if where it is now is no stop with nothing carried
function back(s) {
  const p = places.get(s.at)?.current;
  if ((p?.stop?.(null) ?? true) || !places.has(s.lifted.from)) return;
  column = null;
  useCursor.setState({ at: s.lifted.from });
}

// what's carried is no longer there to carry (another player has it now): the
// cursor on the nearest stop, along the places it was lifted from
export function lower() {
  const { at, lifted } = useCursor.getState();
  if (!lifted) return;
  useCursor.setState({ lifted: null });
  const flat = lines(places.get(lifted.from)?.current.group).flat();
  const index = (id) => flat.findIndex((e) => e.id === id);
  const i = index(at) < 0 ? index(lifted.from) : index(at);
  const near = flat
    .map((e, j) => ({ id: e.id, p: e.p, far: Math.abs(j - i) }))
    .filter((e) => e.p.stop?.(null) ?? true)
    .reduce((m, e) => (!m || e.far < m.far ? e : m), null);
  if (near) show(near.id);
}

// the place under the cursor while it shows, its spec
export function here() {
  const { on, at } = useCursor.getState();
  return (on && places.get(at)?.current) || null;
}

const rectOf = (p) =>
  p.current.rect?.() ?? p.current.el?.()?.getBoundingClientRect();
const centre = (r) => r.left + r.width / 2;
// the column up and down keep to, from the last move another way; the
// place a Shift selection started from, till another key
let column = null;
let anchor = null;
const MODIFIERS = ["Shift", "Alt", "Meta", "Control", "CapsLock"];

// `group`'s places in lines as they show, top to bottom, each left to right
function lines(group) {
  const all = [...places]
    .filter(([, p]) => p.current.group === group)
    .map(([id, p]) => ({ id, p: p.current, r: rectOf(p) }))
    .filter((x) => x.r?.width)
    .sort((a, b) => a.r.top - b.r.top);
  const out = [];
  let bottom = -Infinity;
  for (const x of all) {
    if (x.r.top >= bottom - 1) {
      out.push([]);
      bottom = x.r.bottom;
    } else bottom = Math.max(bottom, x.r.bottom);
    out.at(-1).push(x);
  }
  return out.map((l) => l.sort((a, b) => a.r.left - b.r.left));
}

// where a move from `at` goes: `dx` along its group (`by` "step", "word",
// "edge"), or `dy` to the nearest line that way at the column `x`
function target(at, { dx, dy, by, x, carrying }) {
  const p = places.get(at)?.current;
  const ls = p && lines(p.group);
  const line = ls?.findIndex((l) => l.some((e) => e.id === at));
  if (line == null || line < 0) return null;
  const stops = (e) => e.p.stop?.(carrying) ?? true;
  if (dy) return across(ls[line].find((e) => e.id === at).r, dy, x, stops);
  if (by === "edge") {
    const l = ls[line].filter(stops);
    return (dx < 0 ? l[0] : l.at(-1))?.id ?? null;
  }
  const flat = ls.flat();
  const i = flat.findIndex((e) => e.id === at);
  if (by === "step") {
    for (let j = i + dx; j >= 0 && j < flat.length; j += dx) {
      if (stops(flat[j])) return flat[j].id;
    }
    return null;
  }
  // a word: filled places side by side on a line; right goes to the end
  // of the one it's in, or the next one's end, left to a start the same
  const word = flat.map(() => null);
  let n = 0;
  ls.forEach((l, k) => {
    const from = ls.slice(0, k).flat().length;
    l.forEach((e, j) => {
      const joined =
        j > 0 && word[from + j - 1] != null && !e.p.alone && !l[j - 1].p.alone;
      if (e.p.filled ?? true) word[from + j] = joined ? n : ++n;
    });
  });
  for (let j = i + dx; j >= 0 && j < flat.length; j += dx) {
    const next = flat[j + dx];
    if (word[j] != null && (!next || word[j + dx] !== word[j])) {
      return flat[j].id;
    }
  }
  return null;
}

// the nearest line `dy` of the rect `a`, any group's, and on it the place
// nearest the column `x`
function across(a, dy, x, stops) {
  const off = (lo, hi, v) => Math.max(0, lo - v, v - hi);
  const ahead = [...places]
    .map(([id, p]) => ({ id, p: p.current, r: rectOf(p) }))
    .filter((e) => e.r?.width && stops(e))
    .filter((e) =>
      dy > 0 ? e.r.top >= a.bottom - 1 : e.r.bottom <= a.top + 1,
    );
  const gap = (e) => (dy > 0 ? e.r.top - a.bottom : a.top - e.r.bottom);
  const near = ahead.reduce((m, e) => (!m || gap(e) < gap(m) ? e : m), null);
  if (!near) return null;
  const line = ahead.filter(
    (e) => e.r.top < near.r.bottom - 1 && e.r.bottom > near.r.top + 1,
  );
  const by = (e) =>
    off(e.r.left, e.r.right, x) * 1e4 + Math.abs(centre(e.r) - x);
  return line.reduce((m, e) => (by(e) < by(m) ? e : m)).id;
}

// the places from `a` to `b` along their group, both in, as their specs;
// null if they're in different groups
function range(a, b) {
  const group = places.get(a)?.current.group;
  if (group == null || places.get(b)?.current.group !== group) return null;
  const flat = lines(group).flat();
  const [i, j] = [a, b].map((id) => flat.findIndex((e) => e.id === id));
  if (i < 0 || j < 0) return null;
  return flat.slice(Math.min(i, j), Math.max(i, j) + 1).map((e) => e.p);
}

// the cursor shown on `id`, a fresh start: no column kept, no selection
// growing from anywhere; Space and Enter are the cursor's then
export function show(id) {
  column = null;
  anchor = null;
  document.activeElement?.blur?.();
  useCursor.setState({ on: true, at: id });
}

// the column the cursor came along, or the middle of the place it's on
export function cursorX() {
  const p = places.get(useCursor.getState().at);
  const r = p && rectOf(p);
  return column ?? (r ? centre(r) : 0);
}

// the next place in `group` after the cursor's, round again from the
// first, whose spec passes `test`; from the group's start if the cursor's
// elsewhere
export function findNext(group, test) {
  const flat = lines(group).flat();
  const { on, at } = useCursor.getState();
  const i = on ? flat.findIndex((e) => e.id === at) : -1;
  for (let k = 1; k <= flat.length; k++) {
    const e = flat[(i + k) % flat.length];
    if (test(e.p)) return e.id;
  }
  return null;
}

const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
// off a Mac, Home and End are a line's ends
const ENDS = MAC ? {} : { Home: -1, End: 1 };

// The keys that move and lift, while `on` (a table being played):
// `start()` the place the cursor first shows at, `select(specs, fresh)` the
// places a Shift selection covers now, added to what was selected as it
// started (`fresh`: it starts now), `clear()` no selection
export function useCursorKeys(on, { start, select, clear }) {
  const table = useRef();
  table.current = { start, select, clear };
  useEffect(() => {
    if (!on) return;
    const off = () => useCursor.setState({ on: false, lifted: null });
    const onKey = (e) => {
      if (e.key === "Tab") return off();
      if (opened() || (MAC && e.ctrlKey)) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) {
        return;
      }
      const s = useCursor.getState();
      const end = ENDS[e.key];
      const [dx, dy] = ARROWS[e.key] ?? (end ? [end, 0] : [0, 0]);
      // a Shift selection grows while Shift moves, and starts again after
      // any other key
      if (!MODIFIERS.includes(e.key) && !(e.shiftKey && (dx || dy))) {
        anchor = null;
      }
      if (e.key === "Escape") {
        if (!s.lifted) return table.current.clear();
        useCursor.setState({ lifted: null });
        back(s);
        return;
      }
      const space = e.code === "Space";
      if (!dx && !dy && !space) return;
      if (!s.on || !places.has(s.at)) {
        if (space) return; // Space presses what's focused
        // every arrow's the table's while it's played, ⌘← too, which
        // would leave it (Back)
        e.preventDefault();
        const at = table.current.start();
        if (places.has(at)) show(at);
        return;
      }
      e.preventDefault(); // nor scrolls, nor presses a focused button
      const carrying = s.lifted;
      if (space) {
        if (e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
        const p = places.get(s.at).current;
        const x = column ?? centre(rectOf(places.get(s.at)));
        if (carrying) {
          useCursor.setState({ lifted: null });
          if (p.drop?.(s.lifted, x) === false) back(s);
        } else {
          const item = p.lift?.(x);
          // `at`: where what's lifted starts from (a group: its first
          // tile), Escape still going back to where the cursor was
          if (item) {
            useCursor.setState({
              lifted: { ...item, from: s.at },
              at: places.has(item.at) ? item.at : s.at,
            });
          }
        }
        return;
      }
      const word = MAC ? e.altKey : e.ctrlKey;
      const by = end || (MAC && e.metaKey) ? "edge" : word ? "word" : "step";
      // off a Mac, Alt with an arrow is Back, and ⊞ the window's: no move
      if (!MAC && (e.altKey || e.metaKey)) return;
      if (dy && (word || e.metaKey)) return;
      // carried over a place with two ends it could go on (a meld, an
      // okey): the arrow the other way goes to the other end first
      const here = places.get(s.at).current;
      const side =
        carrying && dx && by === "step" ? here.side?.(carrying) : null;
      if (side != null && side !== dx > 0) {
        return useCursor.setState({ end: dx > 0 });
      }
      if (dy) column ??= centre(rectOf(places.get(s.at)));
      else column = null;
      const to = target(s.at, { dx, dy, by, x: column, carrying });
      if (!to) return;
      if (!carrying && e.shiftKey) {
        // from the rack onto the melds or back: no range, and the next
        // Shift move starts one afresh
        const fresh = anchor == null;
        const specs = range(anchor ?? s.at, to);
        anchor = specs ? (anchor ?? s.at) : null;
        if (specs) table.current.select(specs, fresh);
      }
      // come along a line, a place is entered at its near end
      useCursor.setState({ at: to, end: dx ? dx < 0 : null });
    };
    addEventListener("keydown", onKey);
    addEventListener("pointerdown", off);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("pointerdown", off);
      off();
    };
  }, [on]);
}
