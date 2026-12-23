import { useRef, useState } from "react";
import { t } from "../../i18n";
import { tell } from "../Table";
import { holdTouch, letGo } from "../holdTouch";
import { SHIPS, SIDE, fits } from "./rules";
import Sea, { listed } from "./Sea";

// how far a ship's dragged before it's a drag, not a tap, in px
const SLOP = 6;
const NONE = Array(SIDE * SIDE).fill(null);

// `at` in reach of the sea for a ship so long
const within = (x, y, down, length) => {
  const most = (long) => SIDE - (long ? length : 1);
  const to = (v, max) => Math.min(Math.max(v, 0), max);
  return to(x, most(!down)) + SIDE * to(y, most(down));
};

const ARROWS = {
  arrowleft: [-1, 0],
  arrowright: [1, 0],
  arrowup: [0, -1],
  arrowdown: [0, 1],
};

// Your ships laid out, seen by you alone: one dragged goes where it's let
// go, a tap turns it, back where it was if another's in the way. By the
// keys, Tab comes to a ship, the arrows move it, past any in its way, and
// Space turns it
export default function Lay({ fleet, setFleet, ready }) {
  const sea = useRef(null);
  const [drag, setDrag] = useState(null);
  const lay = (i, ship) => {
    const next = fleet.with(i, ship);
    if (fits(next)) setFleet(next);
    else tell("Another ship's in the way");
  };
  const grab = (e, i) => {
    if (ready || e.button > 0) return;
    const ship = fleet[i];
    const [x, y] = [ship.at % SIDE, Math.floor(ship.at / SIDE)];
    const one = sea.current.getBoundingClientRect().width / SIDE;
    const by = (ev) => [
      (ev.clientX - e.clientX) / one,
      (ev.clientY - e.clientY) / one,
    ];
    let moved = false;
    const at = (ev) => {
      const [dx, dy] = by(ev).map(Math.round);
      return within(x + dx, y + dy, ship.down, SHIPS[i]);
    };
    const onMove = (ev) => {
      moved ||= Math.hypot(...by(ev)) * one >= SLOP;
      if (moved) setDrag({ i, ship: { ...ship, at: at(ev) } });
    };
    const onUp = (ev) => {
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      letGo();
      setDrag(null);
      if (ev.type === "pointercancel") return;
      if (moved) return lay(i, { ...ship, at: at(ev) });
      turn(i);
    };
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    holdTouch();
  };
  const turn = (i) => {
    const { at, down } = fleet[i];
    const to = within(at % SIDE, Math.floor(at / SIDE), !down, SHIPS[i]);
    lay(i, { at: to, down: !down });
  };
  const onKey = (e, i) => {
    const by = ARROWS[e.key.toLowerCase()];
    if (ready || (!by && e.code !== "Space")) return;
    e.preventDefault();
    e.stopPropagation();
    if (!by) return e.repeat || turn(i);
    const ship = fleet[i];
    const [x, y] = [ship.at % SIDE, Math.floor(ship.at / SIDE)];
    for (let k = 1; k < SIDE; k++) {
      const at = within(x + k * by[0], y + k * by[1], ship.down, SHIPS[i]);
      const next = fleet.with(i, { ...ship, at });
      if (fits(next)) return setFleet(next);
    }
  };
  const seen = drag ? fleet.with(drag.i, drag.ship) : fleet;
  return (
    <Sea
      ref={sea}
      className={`bs-sea lay${ready ? " ready" : ""}`}
      data-private=""
      ships={listed(seen)}
      shots={NONE}
      ship={(i) => ({
        role: "button",
        tabIndex: ready ? -1 : 0,
        "aria-label": t(`Ship of ${SHIPS[i]}`),
        onPointerDown: (e) => grab(e, i),
        onKeyDown: (e) => onKey(e, i),
        style: { opacity: drag?.i === i && !fits(seen) ? 0.5 : undefined },
      })}
    />
  );
}
