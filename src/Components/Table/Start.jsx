import { useKey } from "../../hooks/useKey";
import { t } from "../../i18n";
import "./start.css";

// At a table that waits to start (Table's `lobby`), a player's Start, or
// what it waits for
export default function Start({ table }) {
  const start = !table.game && table.start;
  useKey("n", start);
  if (!start) return <p>{table.note}</p>;
  return (
    <button className="tb-start" aria-label={t("Start")} onClick={start}>
      {t("Start")}
      <kbd>N</kbd>
    </button>
  );
}
