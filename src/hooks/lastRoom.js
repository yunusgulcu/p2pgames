import { createContext, useContext, useEffect, useState } from "react";
import * as Y from "yjs";
import { publicRoom } from "../publicRooms";
import { GONE_MS } from "./useGone";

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
      // off the network others still look connected for a while: that counts
      // once, for who came since the last look
      if (tabs || (peers && !(off && was))) seen = now;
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

// How this page stands with its room (root.jsx): "cut" off from it, or gone
// "on" without the others, by a tap
export const RoomCut = createContext(null);

// Whether what a table does by itself, a bot's move or a deal, waits: on a
// page cut off it'd be made on an old game, and could go over the others'
// once it's back. Seeing none of the players seated (`alone`) is that too, as
// on a phone just woken, till it's been so for a while: then they've left.
export function useHeld(alone) {
  const cut = useContext(RoomCut);
  const [left, setLeft] = useState(false);
  useEffect(() => {
    setLeft(false);
    if (!alone) return;
    const timer = setTimeout(() => setLeft(true), GONE_MS);
    return () => clearTimeout(timer);
  }, [alone]);
  return cut !== "on" && (cut === "cut" || (alone && !left));
}
