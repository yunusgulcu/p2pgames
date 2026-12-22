import { useEffect } from "react";
import { useNotify } from "./useStore";
import { t } from "../i18n";

// The browser's own notification, once asked for (⋯ → Settings, a
// computer's), while you're on another tab or in another app; a tap on it
// comes back to the page. One of each kind (`tag`) at a time.
export function notify(says, tag) {
  if (!useNotify.getState().notify) return null;
  if (!document.hidden && document.hasFocus()) return null;
  if (globalThis.Notification?.permission !== "granted") return null;
  const note = new Notification(says, { tag });
  note.onclick = () => {
    window.focus();
    note.close();
  };
  return note;
}

// your turn come (`mine`), at every table; gone once you're back or it passes
export function useTurnNotice(mine) {
  useEffect(() => {
    const note = mine && notify(t("Your turn"), "turn");
    if (!note) return;
    const close = () => note.close();
    addEventListener("focus", close);
    return () => {
      removeEventListener("focus", close);
      close();
    };
  }, [mine]);
}
