import { useState } from "react";
import { t } from "../i18n";
import { useEscape } from "../hooks/useKey";
import "./DotsMenu.css";
import "./DotsMenu.float.css";

// A table's ⋯, at the end of its top row (TopRow.jsx), Okey's (TableMenu.jsx)
// and the others' (Table): what's in it is `children(then)`, in `.group`s, a
// line between them (an empty one takes none), the moves that end or replace
// the game last and in red (`.ends`). `then(action)`: an item's press, the
// menu folding away as it does its job. `news`: a dot on it, easy to leave
// be. A tap outside only closes it, playing nothing under it.
export default function DotsMenu({ news, children }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const then = (action) => () => {
    close();
    action();
  };
  useEscape(open && close);
  return (
    <div className="table-menu">
      <button
        className={news ? "dots news" : "dots"}
        aria-label={t("Table menu")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ⋯
      </button>
      {open && (
        <>
          <div className="backdrop" onClick={close} />
          <div className="menu">{children(then)}</div>
        </>
      )}
    </div>
  );
}
