import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "react-hot-toast";
import { PICTURE, PICTURES, WORDS } from "../cloudLimits";
import { t } from "../i18n";
import { Dialog } from "./Saves";
import "./feedback.css";

// The dialog of Send feedback (ReportItem.jsx), kept by the site itself
// (functions/api/feedback.js). On a root of its own: a page that broke has it
// too, and the menu it's opened from is gone by then. What's written stays
// till it's sent, the dialog closed or not.
let draft = { words: "", pictures: [] };
const SIZES = [
  [1600, 0.8],
  [1600, 0.6],
  [1200, 0.6],
  [800, 0.5],
];

// small enough to send, and drawn anew, so where and when it was taken is
// gone. Throws for a file that's no picture this browser can open
async function small(file) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  for (const [most, quality] of SIZES) {
    const by = Math.min(1, most / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * by));
    canvas.height = Math.max(1, Math.round(image.height * by));
    const page = canvas.getContext("2d");
    // white under what's see-through
    page.fillStyle = "#fff";
    page.fillRect(0, 0, canvas.width, canvas.height);
    page.drawImage(image, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL("image/jpeg", quality);
    if (src.length <= PICTURE) return src;
  }
  throw new Error("too big");
}

function Feedback({ who, about, onClose }) {
  const [{ words, pictures }, setDraft] = useState(draft);
  const [sending, setSending] = useState(false);
  const files = useRef();
  const change = (to) => setDraft((was) => (draft = { ...was, ...to }));
  const add = async (chosen) => {
    for (const file of chosen) {
      try {
        const src = await small(file);
        change({ pictures: [...draft.pictures, src].slice(0, PICTURES) });
      } catch {
        toast(t("That picture couldn't be opened"));
      }
    }
  };
  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const { ok } = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words, pictures, who, about }),
      });
      if (!ok) throw new Error("not kept");
      draft = { words: "", pictures: [] };
      toast(t("Thanks! It's on its way"));
      onClose();
    } catch {
      setSending(false);
      toast(t("Couldn't send it. What you wrote is still here"));
    }
  };
  return (
    <Dialog title={t("Send feedback")} className="feedback" onClose={onClose}>
      <form onSubmit={send}>
        <textarea
          rows={4}
          autoFocus
          maxLength={WORDS}
          aria-label={t("Send feedback")}
          placeholder={t("An idea, a wish, or something that went wrong")}
          value={words}
          onChange={(e) => change({ words: e.target.value })}
          onPaste={(e) => {
            const { files } = e.clipboardData;
            if (!files.length) return;
            e.preventDefault();
            add(files);
          }}
        />
        {pictures.length > 0 && (
          <div className="feedback-pictures">
            {pictures.map((src, i) => (
              <button
                key={src}
                type="button"
                aria-label={t("Remove the picture")}
                onClick={() =>
                  change({ pictures: pictures.filter((_, at) => at !== i) })
                }
              >
                <img src={src} alt="" />
                <span>✕</span>
              </button>
            ))}
          </div>
        )}
        <div className="feedback-moves">
          <button
            type="button"
            disabled={pictures.length >= PICTURES}
            onClick={() => files.current.click()}
          >
            {t("Add a picture")}
          </button>
          <input
            ref={files}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              add([...e.target.files]);
              e.target.value = ""; // the same one again, once it's out
            }}
          />
          <button disabled={sending || !(words.trim() || pictures.length)}>
            {t("Send")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

let root;
export function open({ who, about }) {
  if (root) return;
  const at = document.body.appendChild(document.createElement("div"));
  root = createRoot(at);
  root.render(
    <Feedback
      who={who}
      about={about}
      onClose={() => {
        root.unmount();
        root = null;
        at.remove();
      }}
    />,
  );
}
