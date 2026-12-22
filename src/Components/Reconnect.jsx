import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Awareness } from "y-protocols/awareness";
import { WebrtcProvider } from "y-webrtc";
import * as Y from "yjs";
import { DocumentContext } from "../vendor/y-react";
import { t } from "../i18n";
import Layer from "./Layer";
import "./reconnect.css";

const LONG_MS = 10000; // then the plate says no one's answered

// Over the table while this page has lost its room, at every table: what's
// under it is only looked at, by hand (reconnect.css) or by keys. After a
// while it offers to play on without the others; they're still waited for.
export function Reconnecting({ onCarry }) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG_MS);
    const block = (e) => {
      if (e.target.closest?.(".reconnecting")) return;
      e.stopImmediatePropagation();
      if (e.key === "Enter" || e.key === " ") e.preventDefault();
    };
    addEventListener("keydown", block, true);
    return () => {
      clearTimeout(timer);
      removeEventListener("keydown", block, true);
    };
  }, []);
  return (
    <Layer>
      <div className="ready-plate reconnecting" role="status">
        <p className="ready-title">{t("Reconnecting…")}</p>
        {long && (
          <>
            <p className="ready-says">{t("No one has answered yet")}</p>
            <div className="ready-moves">
              <button className="ready-end" onClick={onCarry}>
                {t("Play on without them")}
              </button>
            </div>
          </>
        )}
      </div>
    </Layer>
  );
}

// The room as this device last had it (`state`, lastRoom.js), to look at
// while its players are waited for: a copy no one's connected to, that takes
// no writes, so nothing a table does by itself (a seat sat back down in, a
// bot's move) is made on an old game.
export function LastSeen({ state, children }) {
  const { roomId } = useParams();
  const room = useMemo(() => {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, state);
    const { getMap } = doc;
    doc.getMap = (name) =>
      Object.assign(getMap.call(doc, name), {
        set: () => {},
        delete: () => {},
        clear: () => {},
      });
    const provider = { awareness: new Awareness(doc), signalingConns: [] };
    const providers = new Map([
      [WebrtcProvider, new Map([[roomId, provider]])],
    ]);
    return { doc, providers };
  }, [state, roomId]);
  useEffect(() => () => room.doc.destroy(), [room]);
  return (
    <DocumentContext.Provider value={room}>{children}</DocumentContext.Provider>
  );
}
