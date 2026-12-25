import { useParams } from "react-router-dom";
import { t } from "../i18n";
import { report } from "./ReportItem";
import "./trouble.css";

// In place of a game or a page that broke: what happened, plainly, and what
// to do about it, `children` its buttons, Report a problem after them.
// `told`: whether the error got to us by itself (reported.js), undefined till
// it's known; one that didn't shows its own words, to tell us. `state`: what
// a report carries, the broken game.
export default function Trouble({ title, says, told, error, state, children }) {
  const { roomId } = useParams();
  return (
    <div id="error-page">
      <div className="trouble" role="alert">
        <h1>{t(title)}</h1>
        {says && <p>{t(says)}</p>}
        <div className="trouble-moves">
          {children}
          {error && window.Sentry && (
            <button
              onClick={() =>
                report({ state, seats: [], tags: { room: roomId } })
              }
            >
              {t("Report a problem")}
            </button>
          )}
        </div>
        {told && <small>{t("We've been told about it")}</small>}
        {told === false && (
          <small>
            {t("This couldn't be reported by itself: please tell us, with")}{" "}
            <q>{error.statusText || error.message}</q>
          </small>
        )}
      </div>
    </div>
  );
}
