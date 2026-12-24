import { useRollOrder } from "../hooks/useRoom";
import { t } from "../i18n";

// What the roll before a game is for (hooks/useRoll.js), a setting for
// everyone here at a table for more than two
export default function RollFor() {
  const [ranked, setRanked] = useRollOrder();
  return (
    <label>
      <span>{t("The opening roll picks")}</span>
      <select
        value={ranked ? "order" : "first"}
        onChange={(e) => setRanked(e.target.value === "order")}
      >
        <option value="order">{t("The order")}</option>
        <option value="first">{t("Who starts")}</option>
      </select>
    </label>
  );
}
