import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import { dropAll, keyOf, readKey, takeKey, turn, useCloud } from "../cloud";
import { t } from "../i18n";
import { Confirm } from "./Confirm";
import { ScanKey, ShowKey } from "./KeyQr";
import { Dialog } from "./Saves";
import { exportAll, importAll, useKeepAll } from "./Stats/store";

// Another device's key, pasted, scanned or come by a link (linkedKey), taken
// only once what it does here is read and said yes to
function AskKey({ value, onClose }) {
  const take = async () => {
    onClose();
    const why = await takeKey(value);
    if (why) return toast(t(why), { id: "key" });
    // a new room, as that player: this one's seats are who you were's
    location.assign("/");
  };
  return (
    <div className="key-ask" role="alert">
      <b>{t("Be that key's player on this device?")}</b>
      <ul>
        <li>{t("This device's games and stats go to them")}</li>
        <li>
          {t(
            "Saved games here may be lost: each game keeps only the two latest",
          )}
        </li>
        <li>
          {t(
            "This device's own key is replaced: copy it first if you may want it back",
          )}
        </li>
        <li>{t("Only ever use a key of your own")}</li>
      </ul>
      <div>
        <button onClick={onClose}>{t("Cancel")}</button>
        <button onClick={take}>{t("Use")}</button>
      </div>
    </div>
  );
}
export const offerKey = (key) =>
  toast(({ id }) => <AskKey value={key} onClose={() => toast.dismiss(id)} />, {
    id: "key",
    duration: Infinity,
  });

// Where this player's games, saves and stats are kept, all in one place,
// opened from ⋯ → Settings and from the stats: on the site for their other
// devices (cloud.js), by a key to copy or show as a QR code, another
// device's to put in or scan; on this device, how much of each; and as a
// file, a backup or for who has the site's off (Stats/store.js)
function YourGames({ onClose }) {
  const on = useCloud((s) => s.on);
  const { all, setAll } = useKeepAll();
  const [key, setKey] = useState("");
  const [asked, setAsked] = useState(null); // a key read, to say yes to
  const [qr, setQr] = useState(null); // "show" or "scan"
  const flip = (what) => setQr(qr === what ? null : what);
  const file = useRef(null);
  const copy = () =>
    navigator.clipboard
      ?.writeText(keyOf())
      .then(() => toast.success(t("Copied!")))
      .catch(() => toast(t("Couldn't copy")));
  const ask = (key) => {
    setQr(null);
    if (readKey(key)) setAsked(key);
    else toast(t("That isn't a key"), { id: "key" });
  };
  const drop = async () =>
    toast(
      t(
        (await dropAll())
          ? "Deleted from the site; this device keeps its own"
          : "Couldn't reach the site: try again",
      ),
    );

  const save = async () => {
    const all = await exportAll().catch(() => null);
    if (!all) {
      return toast(
        t(
          "This browser isn't keeping data for this site, so no stats are kept.",
        ),
      );
    }
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(all)], { type: "application/json" }),
    );
    Object.assign(document.createElement("a"), {
      href: url,
      download: `p2pgames-stats-${new Date().toISOString().slice(0, 10)}.json`,
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const bring = async (file) => {
    let added = null;
    try {
      added = await importAll(JSON.parse(await file.text()));
    } catch {
      // not JSON, or not ours
    }
    toast(
      added === null
        ? t("That's not a stats file")
        : t(`Games added: ${added}`),
    );
  };

  return (
    <Dialog title={t("Your games")} className="prefs where" onClose={onClose}>
      <h4>{t("On every device")}</h4>
      <div className="group">
        <label>
          <span>{t("Keep games, saves and stats on the site")}</span>
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => turn(e.target.checked)}
          />
        </label>
        {on && (
          <div className="line">
            <span>
              {t("Your key: whoever has it is you")}
              <br />
              <small>
                {t(
                  "Save it somewhere: without it, a cleared browser can't get your games back",
                )}
              </small>
            </span>
            <button type="button" onClick={copy}>
              {t("Copy")}
            </button>
            <button
              type="button"
              aria-expanded={qr === "show"}
              onClick={() => flip("show")}
            >
              {t("Show QR")}
            </button>
          </div>
        )}
        {on && qr === "show" && <ShowKey />}
        <form
          className="line"
          onSubmit={(e) => {
            e.preventDefault();
            ask(key);
          }}
        >
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            autoComplete="off"
            aria-label={t("Key from your other device")}
            placeholder={t("Key from your other device")}
          />
          <button disabled={!key.trim()}>{t("Use")}</button>
          {navigator.mediaDevices?.getUserMedia && (
            <button
              type="button"
              aria-expanded={qr === "scan"}
              onClick={() => flip("scan")}
            >
              {t("Scan QR")}
            </button>
          )}
        </form>
        {qr === "scan" && <ScanKey onKey={ask} onClose={() => setQr(null)} />}
        {asked && <AskKey value={asked} onClose={() => setAsked(null)} />}
      </div>
      <h4>{t("On this device")}</h4>
      <div className="group">
        <label>
          <span>
            {t("Keep every game's recording")}
            <br />
            <small>
              {t(
                "Off: only the last 100 games' recordings; every game's stats stay",
              )}
            </small>
          </span>
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => setAll(e.target.checked)}
          />
        </label>
      </div>
      <h4>{t("As a file")}</h4>
      <div className="group">
        <div className="line">
          <span>
            {t("A copy of your finished games")}
            <br />
            <small>
              {t("Saved games aren't in it; everything here stays")}
            </small>
          </span>
          <button onClick={save}>{t("Export")}</button>
        </div>
        <div className="line">
          <span>
            {t("Add a file's games to these")}
            <br />
            <small>
              {t(
                "None here is lost, but they can't be taken out again: only your own file",
              )}
            </small>
          </span>
          <button onClick={() => file.current.click()}>{t("Import")}</button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            // Bootstrap shows file inputs, hidden or not
            style={{ display: "none" }}
            onChange={(e) => {
              const [chosen] = e.target.files;
              e.target.value = ""; // the same file again is a change too
              if (chosen) bring(chosen);
            }}
          />
        </div>
      </div>
      <h4>{t("Delete")}</h4>
      <div className="group">
        <div className="line">
          <Confirm label={t("Delete what's on the site")} onConfirm={drop} />
        </div>
      </div>
    </Dialog>
  );
}

// the way there, the page itself on the body, out of the line it's in: `onClose`, once it's closed again
export default function YourGamesButton({ onClose }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>
        {t("Where your games are kept")}
      </button>
      {open &&
        createPortal(
          <YourGames
            onClose={() => {
              setOpen(false);
              onClose?.();
            }}
          />,
          document.body,
        )}
    </>
  );
}
