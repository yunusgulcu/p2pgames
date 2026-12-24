import { useRef, useState } from "react";
import { holdTouch, letGo } from "../Components/holdTouch";

// how far the pointer goes before it counts as a drag
const SLOP = 6;

// A piece dragged from its place on a board (`scene`, its ref) and dropped on
// another, a place's number in its `data-<at>`: `lift(pos)` as it sets off,
// `drop(pos, to)`, `to` null off the board, both as they are by then: the
// turn may have come meanwhile. Returns `drag`, { pos, x, y } on the scene
// while one's dragged, `down(e, pos)`, for the place's pointerdown, and
// `dragged`, a ref true till past the click a drop sends.
export function useDrag({ scene, at, lift, drop }) {
  const [drag, setDrag] = useState(null);
  const dragged = useRef(false);
  const latest = useRef();
  latest.current = { lift, drop };
  const down = (e, pos) => {
    if (e.button > 0) return;
    const start = { x: e.clientX, y: e.clientY };
    dragged.current = false;
    const moveTo = (ev) => {
      const far = Math.hypot(ev.clientX - start.x, ev.clientY - start.y);
      if (!dragged.current && far < SLOP) return;
      if (!dragged.current) latest.current.lift(pos);
      dragged.current = true;
      const { left, top } = scene.current.getBoundingClientRect();
      setDrag({ pos, x: ev.clientX - left, y: ev.clientY - top });
    };
    const up = (ev) => {
      removeEventListener("pointermove", moveTo);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      letGo();
      setDrag(null);
      if (!dragged.current) return;
      setTimeout(() => (dragged.current = false));
      if (ev.type === "pointercancel") return;
      const el = document
        .elementFromPoint(ev.clientX, ev.clientY)
        ?.closest(`[data-${at}]`);
      const on = el && scene.current.contains(el);
      latest.current.drop(pos, on ? Number(el.dataset[at]) : null);
    };
    addEventListener("pointermove", moveTo);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    holdTouch();
  };
  return { drag, down, dragged };
}
