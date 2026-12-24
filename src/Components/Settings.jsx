import { toast } from "react-hot-toast";
import { t, turkish } from "../i18n";
import {
  computer,
  useHints,
  useKeyHints,
  useLanguage,
  useNotify,
  useVolume,
} from "../hooks/useStore";
import { useWaitAll } from "../hooks/useRoom";
import { Dialog } from "./Saves";
import YourGames from "./YourGames";
import { inPublic } from "../publicRooms";

// Every table's settings (its ⋯ → Settings), by whom they change things
// for: this device's, kept on it for every game, and the room's, everyone's
// in it (hooks/useRoom.js). A table adds its own to each: `device`,
// `everyone`, a setting a line, `<label><span>what</span><input/></label>`.
// `watching`: a page with no seat while players are here changes only its
// own device.
export default function Settings({ device, everyone, watching, onClose }) {
  const { volume, setVolume } = useVolume();
  const { hints, setHints } = useKeyHints();
  const tips = useHints();
  const setLang = useLanguage((s) => s.setLang);
  const { notify, setNotify } = useNotify();
  // the browser asks whether it may, once
  const askNotify = async (on) => {
    if (on && (await Notification.requestPermission()) !== "granted") {
      return toast(t("Your browser blocks notifications from here"));
    }
    setNotify(on);
  };
  const [wait, setWait] = useWaitAll();
  return (
    <Dialog title={t("Settings")} className="prefs" onClose={onClose}>
      <h4>{t("This device")}</h4>
      <div className="group">
        <label className="volume">
          <span>{t("Sound")}</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.1"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
          />
        </label>
        {/* each language named in its own: the device's till one's picked */}
        <label>
          <span>{t("Language")}</span>
          <select
            value={turkish ? "tr" : "en"}
            onChange={(e) => setLang(e.target.value)}
          >
            <option value="en">English</option>
            <option value="tr">Türkçe</option>
          </select>
        </label>
        {/* the keycaps on the tables' buttons: on at first on a computer */}
        <label>
          <span>{t("Key hints")}</span>
          <input
            type="checkbox"
            checked={hints}
            onChange={(e) => setHints(e.target.checked)}
          />
        </label>
        {/* a game's hidden gestures, a line at a time (Hint.jsx) */}
        <label>
          <span>{t("Hints")}</span>
          <input
            type="checkbox"
            checked={tips.on}
            onChange={(e) => tips.set(e.target.checked)}
          />
        </label>
        {computer && "Notification" in window && (
          <label>
            <span>{t("Desktop notifications")}</span>
            <input
              type="checkbox"
              checked={notify}
              onChange={(e) => askNotify(e.target.checked)}
            />
          </label>
        )}
        {device}
        <div className="line">
          <YourGames />
        </div>
      </div>
      {/* a public room plays by its own */}
      {!watching && !inPublic() && (
        <>
          <h4>{t("Everyone here")}</h4>
          <div className="group">
            {/* whose presses start the next round (hooks/useRoom.js) */}
            <label>
              <span>{t("Next round waits for")}</span>
              <select value={wait} onChange={(e) => setWait(e.target.value)}>
                <option value="all">{t("Everyone")}</option>
                <option value="half">{t("Half")}</option>
                <option value="off">{t("No one")}</option>
              </select>
            </label>
            {everyone}
          </div>
        </>
      )}
    </Dialog>
  );
}
