import { useContext, useEffect, useReducer, useRef } from "react";
import { useDragDropManager } from "react-dnd";
import { useAuthStore } from "../../hooks/useStore";
import { PointerMarks, sender } from "../Pointers";
import { OkeyContext } from "./OkeyContext";
import { TileFace } from "./Tile";

// A player's hand over their own rack, shown to those they let watch
// (useWatch), and the tile it holds: sent as presence only while someone
// watches, and only as it goes from one place to another: a slot of the rack,
// a meld or a pile, never the pixels, so it's right on a rack laid out
// another way.
const SLOTS = ".rack:not(.mini) .slot";
const NAMED = ["meld", "pile"]; // by its data-
const elementAt = ({ at, n }) =>
  at === "slot"
    ? document.querySelectorAll(SLOTS)[n]
    : NAMED.includes(at) &&
      document.querySelector(`[data-${at}="${CSS.escape(n)}"]`);

const placeAt = (x, y) => {
  const under = document.elementFromPoint(x, y);
  const slot = under?.closest(SLOTS);
  if (slot) {
    const n = [...document.querySelectorAll(SLOTS)].indexOf(slot);
    return { at: "slot", n };
  }
  for (const at of NAMED) {
    const el = under?.closest(`[data-${at}]`);
    if (el) return { at, n: el.dataset[at] };
  }
  return null;
};

export default function Watched() {
  const { awareness, me, myHand, watch } = useContext(OkeyContext);
  const user = useAuthStore((s) => s.currentUser);
  const monitor = useDragDropManager().getMonitor();
  const watched = !!me && watch.watchers(user.id).length > 0;
  // read as the pointer moves; a tile not in your hand (the middle pile's)
  // is no one's to see yet
  const mine = useRef();
  mine.current = (id) => myHand(me).some((t) => t?.id === id);
  useEffect(() => {
    if (!watched) return;
    let last = "null";
    const send = sender((hand) => {
      if (!hand) last = "null";
      awareness.setLocalStateField("hand", hand);
    });
    const look = (e) => {
      const place = placeAt(e.clientX, e.clientY);
      const held = monitor.isDragging() ? monitor.getItem().tile.id : null;
      const hand = place && {
        ...place,
        holds: held && mine.current(held) ? held : null,
      };
      const now = JSON.stringify(hand);
      if (now === last) return;
      last = now;
      send(hand);
    };
    // once the drag's ended
    const up = (e) => setTimeout(look, 0, e);
    addEventListener("pointermove", look);
    addEventListener("pointerup", up);
    return () => {
      removeEventListener("pointermove", look);
      removeEventListener("pointerup", up);
      send.cancel();
      awareness.setLocalStateField("hand", null);
    };
  }, [watched, awareness, monitor]);

  const [, redraw] = useReducer((n) => n + 1, 0);
  const { sees } = watch;
  useEffect(() => {
    if (!sees) return;
    awareness.on("change", redraw);
    return () => awareness.off("change", redraw);
  }, [awareness, sees]);
  if (!sees) return null;
  const theirs = [...awareness.getStates().values()].find(
    (s) => s?.user?.id === sees && s.hand,
  );
  const el = theirs && elementAt(theirs.hand);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
  const { holds } = theirs.hand;
  return (
    <>
      {holds && (
        <div
          className="dragPreview"
          style={{
            transform: `translate(${x}px, ${y}px) translate(-50%, -80%)`,
          }}
        >
          <TileFace id={holds} />
        </div>
      )}
      <PointerMarks marks={[{ id: sees, x, y, ...theirs.user }]} />
    </>
  );
}
