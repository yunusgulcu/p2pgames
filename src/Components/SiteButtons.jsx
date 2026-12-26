import { useState } from "react";
import { createPortal } from "react-dom";
import { useAuthStore, useKeyHints, useSiteButtons } from "../hooks/useStore";
import { t } from "../i18n";
import { inPublic } from "../publicRooms";
import "./SiteButtons.css";
import "./corner.float.css";
import "./nudge.float.css";
import HowToPlay, { RULES, usePlaying } from "./HowToPlay";
import { useRoomGame } from "./Menu";
import { Dialog } from "./Saves";

// iPhone Safari has no fullscreen for pages, only from the Home Screen: said
// by the same button, where the page isn't opened from there already
const ADDS = !document.fullscreenEnabled && navigator.standalone === false;

// The site's buttons: ☰, the menu (root.jsx draws it), and fullscreen. In a
// table's top row (TopRow.jsx), or root's corner where there's none.
export function SiteButtons() {
  const open = useSiteButtons((s) => s.menu);
  const named = useAuthStore((s) => s.named);
  const [adding, setAdding] = useState(false);
  return (
    <>
      <button
        // a dot till the name picked for you is changed (useStore.js), where
        // it can be
        className={named || inPublic() ? "menu-toggle" : "menu-toggle nudge"}
        aria-label={t("Menu")}
        aria-expanded={open}
        onClick={() => useSiteButtons.setState({ menu: !open })}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M3 6h18M3 12h18M3 18h18" />
        </svg>
      </button>
      {(document.fullscreenEnabled || ADDS) && (
        <button
          className="fullscreen-toggle"
          aria-label={t("Fullscreen")}
          title={t("Fullscreen")}
          onClick={() => {
            if (ADDS) setAdding(true);
            else if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen();
          }}
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6" />
          </svg>
        </button>
      )}
      {adding &&
        createPortal(
          <Dialog title={t("Fullscreen")} onClose={() => setAdding(false)}>
            <p>
              {t(
                "In Safari, tap Share, then Add to Home Screen: opened from there, this room has the whole screen.",
              )}
            </p>
            <p>
              {t("It keeps its own name, saved games and stats, not Safari's.")}
            </p>
          </Dialog>,
          document.body,
        )}
    </>
  );
}

// ?: the room's game's How to play, first of a table's own buttons. The
// card goes on the page itself, clear of the table's own styles and of the
// row it's pressed in.
export function Help() {
  const [game] = useRoomGame();
  const playing = usePlaying((s) => s.mode);
  const [open, setOpen] = useState(false);
  const { hints } = useKeyHints();
  if (!(game in RULES)) return null;
  return (
    <>
      <button
        className="help-toggle"
        aria-label={t("How to play")}
        title={t("How to play")}
        onClick={() => setOpen((o) => !o)}
      >
        ?
      </button>
      {open &&
        createPortal(
          <HowToPlay
            game={game}
            mode={playing}
            hints={hints}
            onClose={() => setOpen(false)}
          />,
          document.body,
        )}
    </>
  );
}
