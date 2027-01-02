import { useEffect, useRef, useState } from "react";

// A key that does what a button does, from anywhere but a text field: " "
// Space, else a letter or a key's name ("enter"), "mod+" before it with ⌘
// or Ctrl held (`MOD` names it on the keycap), "shift+" with ⇧ (a named
// key without it, not: a letter's the same either way); `press` null while
// there's nothing to press. Its
// keycap shows on the button (board.float.css, table.css) while the table menu's
// Key hints are on (useKeyHints).
export function useKey(key, press) {
  const latest = useRef();
  latest.current = press;
  useEffect(() => {
    const mod = key.startsWith("mod+");
    const shift = key.startsWith("shift+");
    const k = key.replace(/^(mod|shift)\+/, "");
    const onKey = (e) => {
      const go = latest.current;
      // a key's name, or where it lies (`Backquote`, left of 1, whatever
      // the layout prints on it)
      const hit =
        k === " "
          ? e.code === "Space"
          : e.key?.toLowerCase() === k || e.code === k;
      const held = e.ctrlKey || e.metaKey;
      // ⇧ with ⌘Z is redo, never undo
      if (!go || !hit || e.repeat || e.altKey || held !== mod) return;
      if (mod && e.shiftKey) return;
      if (shift ? !e.shiftKey : k.length > 1 && e.shiftKey) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) {
        return;
      }
      // in an open menu or dialog, the button Tab moved to is pressed
      const presses = e.key === "Enter" || e.code === "Space";
      if (presses && opened() && "tabbed" in document.documentElement.dataset) {
        return;
      }
      e.preventDefault(); // nor scrolls, nor presses a focused button
      go();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [key]);
}

// whether `key` is held down on its own, a moment (not on its way to
// another key: Ctrl with an arrow, or C)
const ALONE_MS = 200;
export function useHeld(key, on) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on) return;
    let timer;
    const up = () => {
      clearTimeout(timer);
      setHeld(false);
    };
    const down = (e) => {
      if (e.repeat && e.key === key) return;
      up();
      if (e.key === key && !opened()) {
        timer = setTimeout(() => setHeld(true), ALONE_MS);
      }
    };
    addEventListener("keydown", down);
    addEventListener("keyup", up);
    addEventListener("blur", up); // let go in another window
    return () => {
      up();
      removeEventListener("keydown", down);
      removeEventListener("keyup", up);
      removeEventListener("blur", up);
    };
  }, [key, on]);
  return held;
}

export const MOD = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform)
  ? "⌘"
  : "Ctrl ";

// Outlined as it takes the focus (index.css), only what Tab moved it to: a
// button pressed with the mouse keeps the focus, and the browser would
// outline it at the next key, whatever that's for
let tabbed = false;
globalThis.addEventListener?.("keydown", (e) => {
  tabbed = e.key === "Tab";
});
globalThis.addEventListener?.("focusin", () => {
  if (tabbed) document.documentElement.dataset.tabbed = "";
});
globalThis.addEventListener?.("pointerdown", () => {
  tabbed = false;
  delete document.documentElement.dataset.tabbed;
});

// Escape closes what opened last, a dialog before the menu it opened
// from: `close`, null while it's shut
const open = [];
globalThis.addEventListener?.("keydown", (e) => {
  if (e.key === "Escape") open.at(-1)?.current();
});
// whether anything that closes on Escape is open: a menu or dialog, which
// has the keys
export const opened = () => open.length > 0;
export function useEscape(close) {
  const latest = useRef(close);
  latest.current = close;
  const on = !!close;
  useEffect(() => {
    if (!on) return;
    open.push(latest);
    return () => open.splice(open.indexOf(latest), 1);
  }, [on]);
}

// A menu or sheet closing as everything that opens does: on Escape
// (useEscape) and on a press anywhere outside `ref`, which goes on to what
// it pressed (there's no backdrop to take it); `close` null while it's shut
export function useDismiss(ref, close) {
  useEscape(close);
  const latest = useRef(close);
  latest.current = close;
  const on = !!close;
  useEffect(() => {
    if (!on) return;
    const down = (e) => {
      if (!ref.current?.contains(e.target)) latest.current?.();
    };
    addEventListener("pointerdown", down, true);
    return () => removeEventListener("pointerdown", down, true);
  }, [on, ref]);
}
