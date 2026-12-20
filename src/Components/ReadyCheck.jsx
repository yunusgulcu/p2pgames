import { useEffect } from "react";
import { t } from "../i18n";
import Layer from "./Layer";
import "./ReadyCheck.css";
import "./ReadyPlate.css";
import "./ReadyCheck.float.css";

// While the check waits on this page and it's hidden (another tab or
// window), the tab's title turns to "Ready?" and back, once a second; its
// own again once the page shows or you've pressed.
function useBlink(on) {
  useEffect(() => {
    if (!on) return;
    const title = document.title;
    let timer;
    const turn = () =>
      (document.title = document.title === title ? t("Ready?") : title);
    const see = () => {
      clearInterval(timer);
      document.title = title;
      if (!document.hidden) return;
      turn();
      timer = setInterval(turn, 1000);
    };
    see();
    document.addEventListener("visibilitychange", see);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", see);
      document.title = title;
    };
  }, [on]);
}

// A ready check (useReadyCheck, hooks/useRoom.js), open: a plate on the
// table's middle (Layer) that says what it waits for. To a player who
// hasn't pressed, to press, over a big Ready that pulses; pressed, it's
// green with a tick and still, and the plate says it waits for the others.
// Under it everyone it waits for, `name(key)`, yours too: a tick by those
// who've pressed, a dot pulsing by those who haven't, and how many have;
// and an End for any player (⇧R).
export default function ReadyCheck({ check, name }) {
  useBlink(check.open && !!check.press && !check.pressed);
  if (!check.open) return null;
  const seats = check.players
    .map((key) => ({
      key,
      name: name(key),
      ready: check.ready.includes(key),
      mine: check.mine.includes(key),
    }))
    .filter((s) => s.name);
  const says = check.pressed
    ? "Waiting for the others"
    : "Press when you're ready";
  return (
    <Layer>
      <div className="ready-plate">
        {check.press ? (
          <>
            <p className="ready-says">{t(says)}</p>
            {/* End beside Ready, the plate no taller for it */}
            <div className="ready-moves">
              <button aria-pressed={check.pressed} onClick={check.press}>
                {check.pressed && <span aria-hidden="true">✓ </span>}
                {t("Ready")}
                <kbd aria-hidden="true">R</kbd>
              </button>
              {check.cancel && (
                <button className="ready-end" onClick={check.cancel}>
                  {t("End")}
                  <kbd aria-hidden="true">⇧R</kbd>
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="ready-title">{t("Ready check")}</p>
            {check.cancel && (
              <button className="ready-end" onClick={check.cancel}>
                {t("End")}
                <kbd aria-hidden="true">⇧R</kbd>
              </button>
            )}
          </>
        )}
        {seats.length > 0 && (
          <ul className="ready-seats">
            {seats.map((s) => (
              <li
                key={s.key}
                className={[
                  "ready-seat",
                  s.ready && "is-ready",
                  // the others it still waits for
                  !s.ready && !s.mine && "ready-waiting",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <i aria-hidden="true">{s.ready ? "✓" : ""}</i>
                <span>{s.name}</span>
              </li>
            ))}
            <li className="ready-count">
              {seats.filter((s) => s.ready).length}/{seats.length}
            </li>
          </ul>
        )}
      </div>
    </Layer>
  );
}
