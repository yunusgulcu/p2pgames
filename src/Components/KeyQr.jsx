import { useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { keyLink, readKey } from "../cloud";
import { t } from "../i18n";
import "./keyqr.css";

// This player's key from one device to another as a QR code (YourGames.jsx):
// shown on the one, read by the other's camera. The code's own code
// (the qr package) is loaded only here.

export function ShowKey() {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    import("qr").then(({ encodeQR }) => setRows(encodeQR(keyLink(), "raw")));
  }, []);
  return (
    <div className="key-qr">
      {rows && (
        <svg
          viewBox={`0 0 ${rows.length} ${rows.length}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={t("QR code")}
        >
          <path
            d={rows
              .flatMap((row, y) =>
                row.map((on, x) => on && `M${x} ${y}h1v1h-1z`),
              )
              .filter(Boolean)
              .join("")}
          />
        </svg>
      )}
      <p>{t("Scan it with your other device; let no one else see it")}</p>
    </div>
  );
}

const EVERY = 200; // ms between looks
const WIDE = 640; // as much of the picture as is looked at, across

// `onKey`: given what a code with a key in it says; `onClose`: no camera
export function ScanKey({ onKey, onClose }) {
  const video = useRef(null);
  const calls = useRef(null);
  calls.current = { onKey, onClose };
  useEffect(() => {
    let [stream, timer, over] = [null, null, false];
    const stop = () => {
      over = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    const start = async () => {
      const { decodeQR } = await import("qr/decode.js");
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      if (over) return stop();
      const el = video.current;
      el.srcObject = stream;
      await el.play();
      const canvas = document.createElement("canvas");
      const pen = canvas.getContext("2d", { willReadFrequently: true });
      const look = () => {
        if (over) return;
        timer = setTimeout(look, EVERY);
        if (!el.videoWidth) return;
        const scale = Math.min(1, WIDE / el.videoWidth);
        canvas.width = Math.round(el.videoWidth * scale);
        canvas.height = Math.round(el.videoHeight * scale);
        pen.drawImage(el, 0, 0, canvas.width, canvas.height);
        let said = "";
        try {
          said = decodeQR(pen.getImageData(0, 0, canvas.width, canvas.height));
        } catch {
          return; // none in sight
        }
        if (!readKey(said)) return;
        stop();
        calls.current.onKey(said);
      };
      look();
    };
    start().catch(() => {
      if (over) return;
      stop();
      toast(t("The camera is blocked"), { id: "key" });
      calls.current.onClose();
    });
    return stop;
  }, []);
  return (
    <div className="key-qr">
      <video ref={video} muted playsInline />
      <p>{t("Point it at the QR code in your other device's Settings")}</p>
    </div>
  );
}
