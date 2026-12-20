import { useRef, useState } from "react";
import { t } from "../i18n";
import "./pick.css";

// a destructive or replacing action takes a second tap within 3s
// `name`: what it's called to a screen reader or a test, where its
// words are shorter
export function Confirm({ label, name, onConfirm, children }) {
  const [armed, setArmed] = useState(false);
  const timer = useRef();
  return (
    <button
      className={armed ? "armed" : ""}
      aria-label={armed ? undefined : name}
      onClick={() => {
        clearTimeout(timer.current);
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
          timer.current = setTimeout(() => setArmed(false), 3000);
        }
      }}
    >
      {armed ? t("Sure? Tap again") : label}
      {children}
    </button>
  );
}

// one action for any of several (seats, players): the action and a list
// to pick which, in one line of the menu; with only one, its name on it
export function Pick({ label, choices, onConfirm }) {
  const [value, setValue] = useState();
  const chosen = choices.find((c) => c.value === value) ?? choices[0];
  if (!chosen) return null;
  const confirm = (
    <Confirm
      label={choices.length > 1 ? t(label) : t(`${label}: ${chosen.name}`)}
      name={t(`${label}: ${chosen.name}`)}
      onConfirm={() => onConfirm(chosen.value)}
    />
  );
  if (choices.length === 1) return confirm;
  return (
    <div className="pick">
      {confirm}
      <select
        aria-label={t(label)}
        value={chosen.value}
        onChange={(e) =>
          setValue(choices.find((c) => `${c.value}` === e.target.value).value)
        }
      >
        {choices.map((c) => (
          <option key={c.value} value={c.value}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
