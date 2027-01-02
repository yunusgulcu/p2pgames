import { useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { BUILD } from "../version";
import { encodeSave } from "./saveCode";
import { t } from "../i18n";

// Send feedback, an idea or a wish as well as a problem, in every table's ⋯,
// and Report a problem where one broke (Trouble.jsx): the dialog
// (Feedback.jsx), fetched on the first tap. What goes with it: the game's
// save code, to load the table as it was, the room, the build and the browser,
// and, for players who can't see each other (TODO.md), whom this page was
// connected to and whose presence it had as it opened (root.jsx's
// window.room), beside each seat.
export async function report({ state = null, seats, room, player }) {
  const { room: page } = window;
  try {
    const [{ open }, save] = await Promise.all([
      import("./Feedback"),
      encodeSave(state),
    ]);
    open({
      who: player?.slice(0, 64),
      about: {
        room,
        build: BUILD,
        browser: navigator.userAgent,
        window: `${innerWidth}x${innerHeight}`,
        save,
        connections: {
          me: page?.me(),
          peers: page?.peers(),
          tabs: page?.tabs(),
          presence: page?.presence(),
          seats,
        },
      },
    });
  } catch {
    // no network: try again next tap
    toast(t("Couldn't open the feedback form"));
  }
}

// its line in ⋯. `state`: what the save code holds; `seats`: who's in each,
// [{ id, name, … }]; `player`: this page's name at the table
export default function ReportItem({ state, seats, player, then }) {
  const { roomId } = useParams();
  return (
    <button
      onClick={then(() => report({ state, seats, room: roomId, player }))}
    >
      {t("Send feedback")}
    </button>
  );
}
