import { useEffect, useRef, useState } from "react";
import { useCursor } from "../../hooks/useCursor";
import { muted } from "../../hooks/useStore";
import { seatColors } from "../Okey/constants";
import { straight } from "../Talk";
import { nameAt } from "./Around";
import { tint } from "./Face";
import "./pointers.css";
import "./pointers.float.css";

const SEND_MS = 60;
// a finger's gone from the glass as soon as it's tapped: seen a while after
const FINGER_MS = 1500;
// one that's stopped, or whose page is gone
const STILL_MS = 10000;

const round = (v) => Math.round(v * 1e4) / 1e4;
const isPlace = (at) =>
  Array.isArray(at) && at.length === 2 && at.every(Number.isFinite);

// Where the others at a puzzle for everyone at once (Together.jsx) point on
// its board, the element this is put in (`pz-board`), and a ring where they
// press: by mouse, finger or the keys' cursor. Sent straight to the pages
// here now (direct.js), as presence would redraw the whole table each time,
// and kept nowhere. A board laid out differently from screen to screen (the
// jigsaw's) says where a point is: `read(clientX, clientY)`, sent as it is,
// and `show(at, holds)`, that on this screen, in the board's width and height.
// `holds`: what this page's player has in hand, sent along as it moves;
// `onHolds(user, holds)`, what another has, nothing once it's put down.
export default function Pointers({ table, read, show, holds, onHolds }) {
  const { game, seats, mine } = table;
  const el = useRef(null);
  const [theirs, setTheirs] = useState({});
  const user = seats[mine[0]]?.id;
  const play = game?.id;
  const latest = useRef();
  latest.current = {
    seats,
    read:
      read ??
      ((x, y) => {
        const r = el.current.getBoundingClientRect();
        return [(x - r.left) / r.width, (y - r.top) / r.height];
      }),
    show: show ?? ((at) => at),
    holds,
    onHolds,
  };

  const byKeys = useRef(() => {});
  const again = useRef(() => {});
  useEffect(() => {
    if (!play || user === undefined) return;
    const board = el.current.parentElement;
    let next;
    let sent = 0;
    let wait = null;
    let beat;
    let lifted;
    let keys = false;
    const send = () => {
      clearTimeout(wait);
      wait = null;
      sent = Date.now();
      clearTimeout(beat);
      const { read, holds } = latest.current;
      const at = next.at && read(...next.at).map(round);
      straight.send({ point: { user, play, at, press: next.press, holds } });
      next = { at: next.at, press: false };
      // held still, it's still in hand
      if (holds && at) beat = setTimeout(send, STILL_MS / 2);
    };
    const soon = () => {
      wait ??= setTimeout(send, Math.max(sent + SEND_MS - Date.now(), 0));
    };
    const tell = (at, press = false) => {
      clearTimeout(lifted);
      next = { at, press };
      if (press || !at) send();
      else soon();
    };
    // what's in hand can be carried past the board's edge
    const onPoint = (e) => {
      if (!latest.current.holds && !board.contains(e.target)) return away(e);
      keys = false;
      tell([e.clientX, e.clientY], e.type === "pointerdown");
    };
    const away = (e) => {
      if (e.pointerType === "mouse" && next?.at && !keys) tell(null);
    };
    const onLeave = (e) => {
      if (e.pointerType === "mouse") return latest.current.holds || away(e);
      clearTimeout(lifted);
      lifted = setTimeout(tell, FINGER_MS, null);
    };
    byKeys.current = (press) => {
      const on = board.querySelector(".spot-on, .held");
      const r = (
        on?.querySelector("[data-spot]") ?? on
      )?.getBoundingClientRect();
      if (r) tell([r.left + r.width / 2, r.top + r.height / 2], press);
      else if (keys) tell(null);
      keys = !!r;
    };
    again.current = () => {
      if (keys || !next?.at) byKeys.current(false);
      else soon();
    };
    const onKey = (e) => {
      if (e.code === "Space" && !e.repeat && keys) byKeys.current(true);
    };
    addEventListener("pointermove", onPoint);
    board.addEventListener("pointerdown", onPoint);
    board.addEventListener("pointerleave", onLeave);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointermove", onPoint);
      board.removeEventListener("pointerdown", onPoint);
      board.removeEventListener("pointerleave", onLeave);
      removeEventListener("keydown", onKey);
      byKeys.current = () => {};
      again.current = () => {};
      clearTimeout(wait);
      if (next?.at) tell(null);
      clearTimeout(beat);
      clearTimeout(lifted);
    };
  }, [user, play]);
  const cursor = useCursor((s) => (s.on ? s.at : null));
  useEffect(() => void byKeys.current(false), [cursor]);
  useEffect(() => void again.current(), [holds]);

  useEffect(() => {
    const timers = {};
    const drop = (id) => {
      latest.current.onHolds?.(id);
      setTheirs((old) => {
        const rest = { ...old };
        delete rest[id];
        return rest;
      });
    };
    straight.hear.point = ({ user: id, play: theirPlay, at, press, holds }) => {
      const { seats, onHolds } = latest.current;
      if (theirPlay !== play || id === user || muted(id)) return;
      if (!seats.some((u) => u && u.id === id)) return;
      clearTimeout(timers[id]);
      if (!isPlace(at)) return drop(id);
      timers[id] = setTimeout(drop, STILL_MS, id);
      onHolds?.(id, holds);
      setTheirs((old) => ({
        ...old,
        [id]: { at, holds, presses: (old[id]?.presses ?? 0) + Number(!!press) },
      }));
    };
    return () => {
      delete straight.hear.point;
      Object.values(timers).forEach(clearTimeout);
    };
  }, [user, play]);

  return (
    <div className="pz-pointers" ref={el} aria-hidden="true">
      {seats.map((u, s) => {
        const their = u && theirs[u.id];
        if (!their) return null;
        const [x, y] = latest.current.show(their.at, their.holds);
        return (
          <div
            key={u.id}
            className={`pz-pointer${x > 0.75 ? " left" : ""}${y > 0.85 ? " up" : ""}`}
            style={{
              left: `${x * 100}%`,
              top: `${y * 100}%`,
              "--seat": seatColors[tint(s)],
            }}
          >
            {their.presses > 0 && (
              <i key={their.presses} className="pz-press" />
            )}
            <svg viewBox="0 0 20 20">
              <path d="M1 1L7 18L10 11L17 8Z" />
            </svg>
            <b>{nameAt(table, s)}</b>
          </div>
        );
      })}
    </div>
  );
}
