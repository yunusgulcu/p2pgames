import { useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { encodeSave } from "./saveCode";
import { t } from "../i18n";

// Report a problem, in every table's ⋯ and where one broke (Trouble.jsx): Sentry's feedback form (the deployed
// site only), fetched on the first tap. A report carries the game's save
// code, to load the table as it was, the room and player as tags, and, for
// players who can't see each other (TODO.md), whom this page was connected
// to and whose presence it had as the form opened (root.jsx's window.room),
// beside each seat.
let feedback, form, saveCode, connections;
export async function report({ state = null, seats, tags }) {
  const { Sentry, room } = window;
  saveCode = await encodeSave(state);
  connections = JSON.stringify(
    {
      me: room?.me(),
      peers: room?.peers(),
      tabs: room?.tabs(),
      presence: room?.presence(),
      seats,
    },
    null,
    2,
  );
  try {
    feedback ??= new Promise((loaded) => {
      Sentry.onLoad(loaded);
      Sentry.forceLoad();
    }).then(async () => {
      Sentry.addEventProcessor((event, hint) => {
        if (event.type === "feedback") {
          hint.attachments = [
            ...(hint.attachments ?? []),
            { filename: "save-code.txt", data: saveCode },
            { filename: "connections.json", data: connections },
          ];
        }
        return event;
      });
      const integration = await Sentry.lazyLoadIntegration(
        "feedbackIntegration",
      );
      const it = integration({
        autoInject: false,
        showName: false,
        showEmail: false,
        showBranding: false,
        formTitle: t("Report a problem"),
        messageLabel: t("What happened?"),
        messagePlaceholder: t("What did you see, and what did you expect?"),
        isRequiredLabel: t("(required)"),
        submitButtonLabel: t("Send"),
        cancelButtonLabel: t("Cancel"),
        confirmButtonLabel: t("Done"),
        addScreenshotButtonLabel: t("Add a screenshot"),
        removeScreenshotButtonLabel: t("Remove screenshot"),
        highlightToolText: t("Highlight"),
        hideToolText: t("Hide"),
        removeHighlightText: t("Remove"),
        successMessageText: t("Thanks! Your report is on its way"),
        errorGenericText: t("Couldn't send the report"),
      });
      Sentry.addIntegration(it);
      return it;
    });
    // as Sentry's own attachTo does: one form, dropped once it's sent
    form ??= await (
      await feedback
    ).createForm({
      tags,
      onFormSubmitted: () => {
        form.removeFromDom();
        form = null;
      },
    });
    form.appendToDom();
    form.open();
  } catch {
    // an ad blocker, or no network: try again next tap
    feedback = form = null;
    toast(t("Couldn't open the report form"));
  }
}

// its line in ⋯. `state`: what the save code holds; `seats`: who's in each,
// [{ id, name, … }]; `player`: this page's name at the table
export default function ReportItem({ state, seats, player, then }) {
  const { roomId } = useParams();
  if (!window.Sentry) return null;
  const tags = { room: roomId, player };
  return (
    <button onClick={then(() => report({ state, seats, tags }))}>
      {t("Report a problem")}
    </button>
  );
}
