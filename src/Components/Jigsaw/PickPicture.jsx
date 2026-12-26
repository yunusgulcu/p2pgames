import { t } from "../../i18n";
import { takeOut } from "./own";
import { PICTURES } from "./pictures";

// Which painting everyone's jigsaw is, from now on (`picture` in the table's
// map, { painting: its place in PICTURES }), or another one each game
export default function PickPicture({ table }) {
  const { map, setMode } = table;
  if (!setMode) return null;
  const { id, painting } = map.get("picture") ?? {};
  // in place of a player's own too
  const pick = (picture) => {
    takeOut(map);
    if (picture) map.set("picture", picture);
  };
  return (
    <div className="jg-pick" role="group" aria-label={t("Picture")}>
      <button
        aria-pressed={!id && painting === undefined}
        onClick={() => pick(null)}
      >
        {t("Another each time")}
      </button>
      {PICTURES.map(({ small, name, by }, i) => (
        <button
          key={name}
          aria-pressed={painting === i}
          aria-label={`${t(name)}, ${by}`}
          title={`${t(name)}, ${by}`}
          onClick={() => pick({ painting: i })}
        >
          <img src={small} alt="" loading="lazy" />
        </button>
      ))}
    </div>
  );
}
