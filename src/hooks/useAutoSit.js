import { createContext, useEffect, useRef } from "react";

// Whether this page knows all there is in the room (root.jsx): it's come
// from everyone in it, or there's no one. A seat taken then goes over
// nobody's.
export const RoomHeard = createContext(false);

const watches = () => {
  try {
    return !!sessionStorage.getItem("watch");
  } catch {
    return false;
  }
};

// Joining a table, sit down by yourself in its first empty seat, the room's
// first page too, and again if another page took it first or a reset
// emptied them all; not once you've stood up or someone's freed your seat
// (`table`, the same till another deal or reset, and your seat not `kept`:
// nobody's in it, nor is it waiting for you). `seat`: yours, or null;
// `ready`: the table's state has reached this page (RoomHeard, or something
// of it has), as an empty one of its own would go over everyone's;
// `pick()`: the seat to take, null for none. sessionStorage watch: only
// watch (the e2e's).
export function useAutoSit({ seat, table, ready, kept, pick, sit }) {
  const seen = useRef(null);
  const out = useRef(false);
  useEffect(() => {
    const was = seen.current;
    seen.current = seat === null ? null : { table, seat };
    if (was && seat === null && was.table === table && !kept(was.seat)) {
      out.current = true;
    }
    if (seat !== null || out.current || !ready || watches()) return;
    const free = pick() ?? null;
    if (free !== null) sit(free);
  });
}
