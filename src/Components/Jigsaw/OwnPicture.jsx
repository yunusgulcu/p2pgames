import { useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { useAuthStore } from "../../hooks/useStore";
import { t } from "../../i18n";
import { share, small, takeOut } from "./own";

// A line of the table's settings: a picture of your own for everyone's
// jigsaw, seen, and who else will see it, before it's sent; or the one
// that's in, taken out
export default function OwnPicture({ table }) {
  const { map, setMode } = table;
  const name = useAuthStore((s) => s.currentUser.name);
  const [src, setSrc] = useState(null);
  const file = useRef(null);
  if (!setMode) return null;
  const picked = map.get("picture");
  const own = picked?.id && picked;
  const choose = async (e) => {
    const [picked] = e.target.files;
    e.target.value = ""; // the same one can be picked again
    if (!picked) return;
    try {
      setSrc(await small(picked));
    } catch {
      toast(t("That picture couldn't be opened"));
    }
  };
  if (src)
    return (
      <div className="jg-own">
        <img src={src} alt="" />
        <p>
          {t(
            "Everyone in the room will see it, whoever joins later too. Only this device keeps it.",
          )}
        </p>
        <button
          className="main"
          onClick={() => {
            share(map, src, name);
            setSrc(null);
          }}
        >
          {t("Share it with the room")}
        </button>
        <button onClick={() => setSrc(null)}>{t("Cancel")}</button>
      </div>
    );
  return (
    <div className="line">
      <span>{t(own ? `${own.by}'s picture` : "Picture")}</span>
      {own ? (
        <button onClick={() => takeOut(map)}>{t("Take it out")}</button>
      ) : (
        <button onClick={() => file.current.click()}>
          {t("Use your own")}
        </button>
      )}
      <input
        ref={file}
        className="jg-file"
        type="file"
        accept="image/*"
        hidden
        aria-label={t("Use your own")}
        onChange={choose}
      />
    </div>
  );
}
