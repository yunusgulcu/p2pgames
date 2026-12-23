import { useEffect, useState } from "react";
import * as Y from "yjs";
import { publicRoom } from "../publicRooms";

// The room this device was last in with someone else, for a page that loses
// it (a reload, a tab the phone dropped, no network): its whole shared state
// as it was, and when. Its own storage, the latest room only, never a public
// one, which starts afresh.
const KEY = "last-room";
export const WINDOW_MS = 10 * 60 * 1000; // how long a room's waited for
const KEEP_MS = 3000; // kept at most this often
const JUST_MS = 60 * 1000; // others here this lately were cut off, not gone

export function keepRoom(room, at, doc) {
  if (publicRoom(room)) return;
  const bytes = Y.encodeStateAsUpdate(doc);
  const state = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  try {
    localStorage.setItem(KEY, JSON.stringify({ room, at, state }));
  } catch {
    // storage full or blocked: an empty room, as before
  }
}
// `room`, if others were in it lately, `at` when: its `state`, a Yjs update
export function lastRoom(room, now = Date.now()) {
  try {
    const last = JSON.parse(localStorage.getItem(KEY));
    if (!last || last.room !== room || now - last.at > WINDOW_MS) return null;
    const state = Uint8Array.from(atob(last.state), (c) => c.charCodeAt(0));
    return { at: last.at, state };
  } catch {
    return null;
  }
}

// Keeps the room this page is in, once it's `known`, and says when the page
// is cut off from it: no network, or neither the signaling server nor any
// of the players who were just here. Everyone leaving isn't that: the
// server's still there.
export function useCutOff(provider, roomId, doc, known) {
  const [cut, setCut] = useState(false);
  useEffect(() => {
    if (!known) return;
    let changed = true;
    let kept = 0;
    // when others were last here, or were before this page came back to it
    let seen = lastRoom(roomId)?.at ?? 0;
    let was = false;
    const save = () => {
      if (!seen) return;
      changed = false;
      kept = Date.now();
      keepRoom(roomId, seen, doc);
    };
    const look = () => {
      const { webrtcConns, bcConns } = provider.room ?? {};
      const tabs = bcConns?.size > 0;
      const peers = [...(webrtcConns?.values() ?? [])].some((c) => c.connected);
      const now = Date.now();
      const off = !navigator.onLine;
      if (tabs || (peers && !off)) seen = now;
      const server = provider.signalingConns.some((c) => c.connected);
      const alone = !tabs && (off || (!server && !peers));
      was = alone && (was || now - seen < JUST_MS);
      setCut(was);
      // the time too, now and then, with nothing changed
      if (now - kept > (changed ? KEEP_MS : JUST_MS / 2)) save();
    };
    const change = () => (changed = true);
    doc.on("update", change);
    look();
    const timer = setInterval(look, 1000);
    addEventListener("online", look);
    addEventListener("offline", look);
    addEventListener("pagehide", save);
    return () => {
      doc.off("update", change);
      clearInterval(timer);
      removeEventListener("online", look);
      removeEventListener("offline", look);
      removeEventListener("pagehide", save);
    };
  }, [provider, roomId, doc, known]);
  return cut;
}
