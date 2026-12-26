import { useEffect, useRef, useState } from "react";
import { made } from "../../hooks/useStore";
import { opened, useKey } from "../../hooks/useKey";

// Looking closer at the jigsaw, each page for itself: the wheel or two
// fingers, or + and −, 0 back to all of it; the bare table dragged to look
// round. The view is { x, y, zoom }: the corner of the drawing's viewBox and
// how much closer than `least`, the viewBox that shows it all.

const STEP = 1.4; // a key's
const PIECE = 110; // px, a piece's width at the closest

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// what the table shows of itself at a view, never past its edges
export const shown = ({ box }, least, { x, y, zoom }) => [
  x + (box[0] - least[0]) / zoom,
  y + (box[1] - least[1]) / zoom,
  box[2] / zoom,
  box[3] / zoom,
];
export function bounded(room, least, view) {
  const [a, b, w, h] = shown(room, least, view);
  const [x, y, wide, high] = room.box;
  return {
    ...view,
    x: view.x + clamp(a, x, x + wide - w) - a,
    y: view.y + clamp(b, y, y + high - h) - b,
  };
}
// `by` times closer, the point `at` staying where it is
export function closer(room, least, view, by, [x, y]) {
  const zoom = clamp(view.zoom * by, 1, Math.max(2, PIECE / room.scale));
  const k = view.zoom / zoom;
  return bounded(room, least, {
    x: x - (x - view.x) * k,
    y: y - (y - view.y) * k,
    zoom,
  });
}
// moved as little as shows all of the piece at x, y and one more beside it
export function showing(room, least, view, [x, y]) {
  const [a, b, w, h] = shown(room, least, view);
  const off = (v, from, size) =>
    size < 3
      ? v + 0.5 - from - size / 2
      : v - clamp(v, from + 1, from + size - 2);
  return bounded(room, least, {
    ...view,
    x: view.x + off(x, a, w),
    y: view.y + off(y, b, h),
  });
}

// `focus()`: the piece the keys are on, to look closer at; `onPinch`: two
// fingers down, whatever one of them had begun is off
export function useLook(scene, room, least, { focus, onPinch }) {
  const box = least.join(" ");
  const whole = { x: least[0], y: least[1], zoom: 1 };
  const [kept, setKept] = useState(null);
  // the whole again once the page is laid out another way
  const view = kept?.box === box ? kept : whole;
  const latest = useRef();
  latest.current = { room, least, box, focus, onPinch, view };
  const fingers = useRef(new Map());
  const [look] = useState(() => {
    const change = (next) => {
      const { room, least, box, view } = latest.current;
      if (!room.scale) return;
      latest.current.view = { ...next(room, least, view), box };
      setKept(latest.current.view);
    };
    return {
      fingers: fingers.current,
      closer: (by, at) => {
        made("look");
        change((...now) => closer(...now, by, at));
      },
      // px the view goes over the table
      pan: (dx, dy) =>
        change((room, least, view) => {
          const px = room.scale * view.zoom;
          const to = { ...view, x: view.x + dx / px, y: view.y + dy / px };
          return bounded(room, least, to);
        }),
      show: (at) => change((...now) => showing(...now, at)),
      whole: () => setKept(null),
    };
  });

  const byKey = (by) => () => {
    const { room, least, focus, view } = latest.current;
    const [a, b, w, h] = shown(room, least, view);
    const piece = focus();
    const [x, y] = piece ?? [a + w / 2 - 0.5, b + h / 2 - 0.5];
    look.closer(by, [x + 0.5, y + 0.5]);
    // larger now, and by the screen's edge a part of it off it
    if (piece) look.show(piece);
  };
  useKey("+", byKey(STEP));
  useKey("=", byKey(STEP));
  useKey("-", byKey(1 / STEP));
  useKey("0", look.whole);

  useEffect(() => {
    const table = scene.current.closest(".tb-around");
    const down = fingers.current;
    let pans = false;
    const pointAt = (x, y) => {
      const m = scene.current.getScreenCTM().inverse();
      const p = new DOMPoint(x, y).matrixTransform(m);
      return [p.x, p.y];
    };
    const onWheel = (e) => {
      if (opened()) return;
      e.preventDefault();
      // lines in some browsers; a touchpad's pinch, which comes as Ctrl
      // and the wheel, in small steps
      const far = e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? 5 : 1);
      const by = Math.exp(-clamp(far, -200, 200) / 500);
      look.closer(by, pointAt(e.clientX, e.clientY));
    };
    const onDown = (e) => {
      if (e.button > 0 || e.target.closest("button, a, input, .tb-seat"))
        return;
      down.set(e.pointerId, [e.clientX, e.clientY]);
      pans = !e.target.closest(".jg-piece:not(.placed)");
      if (down.size === 2) latest.current.onPinch();
    };
    const middle = () => {
      const [[a, b], [c, d]] = [...down.values()];
      return [(a + c) / 2, (b + d) / 2, Math.hypot(a - c, b - d)];
    };
    const onMove = (e) => {
      const was = down.get(e.pointerId);
      if (!was || down.size > 2) return;
      const to = [e.clientX, e.clientY];
      if (down.size === 1) {
        down.set(e.pointerId, to);
        if (pans) look.pan(was[0] - to[0], was[1] - to[1]);
        return;
      }
      const [x, y, apart] = middle();
      down.set(e.pointerId, to);
      const [u, v, now] = middle();
      look.closer(now / Math.max(apart, 1), pointAt(x, y));
      look.pan(x - u, y - v);
    };
    // the finger left after two is off till it's down again
    const onUp = (e) => {
      if (down.delete(e.pointerId)) pans = false;
    };
    table.addEventListener("wheel", onWheel, { passive: false });
    table.addEventListener("pointerdown", onDown);
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    return () => {
      table.removeEventListener("wheel", onWheel);
      table.removeEventListener("pointerdown", onDown);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      down.clear();
    };
  }, [scene, look]);
  return [view, look];
}
