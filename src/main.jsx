// first, for the site's own CSS to go over it
import "./vendor/bootstrap.css";
import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import {
  createRoutesFromElements,
  createBrowserRouter,
  Navigate,
  RouterProvider,
  Route,
  useParams,
} from "react-router-dom";
import { DocumentProvider } from "./vendor/y-react";
import { toast, Toaster } from "react-hot-toast";
import Root from "./routes/root";
import ErrorPage from "./error-page";
import "./index.css";
import NewRoom from "./routes/newRoom";
import { peerOpts, webrtc } from "./constants";
import { t } from "./i18n";
import { useAuthStore } from "./hooks/useStore";
import { closedRoom, inPublic, publicRoom } from "./publicRooms";
import { claim, linkedKey, startCloud } from "./cloud";
import { offerKey } from "./Components/YourGames";

// a key from another device's QR code, asked about once the page is up
const key = linkedKey();

// a TURN relay login, for players whose networks block a direct connection.
// y-webrtc reads peerOpts as it connects to someone, after the login page.
// Whether there's one:
let loggedIn = 0;
const login = () =>
  fetch("/api/turn")
    .then((r) => r.json())
    .then(({ iceServers }) => {
      if (!iceServers) return false;
      peerOpts.config.iceServers = iceServers;
      loggedIn = Date.now();
      return true;
    })
    .catch(() => false); // the dev server has no /api: STUN only
const relay = login();
// it lasts a day (functions/api/turn.js), a page left open longer; and one
// that couldn't be had is asked for again
const renew = () => Date.now() - loggedIn > 12 * 60 * 60 * 1000 && login();
setInterval(renew, 10 * 60 * 1000);
addEventListener("online", renew);
document.addEventListener("visibilitychange", renew);

// this player's id theirs, in a public room before anyone sees it there
const claimed = claim(!!inPublic());
startCloud();

// a browser that can't reach anyone (constants.js) says so, till tapped
if (!webrtc) {
  toast(
    (n) => (
      <span onClick={() => toast.dismiss(n.id)}>
        {t(
          "This browser has WebRTC turned off, so it can't play with others, only with bots.",
        )}
      </span>
    ),
    { id: "webrtc", duration: Infinity },
  );
}

// errors on the deployed site go to Sentry (yunusgulcu/p2pgames), and how fast
// pages load and answer taps: its loader (Performance on in the project's
// Client Keys settings) fetches the SDK with tracing at once. Not from a
// build served on this computer (perf/okey.mjs's runs, a preview), at
// whichever name it's reached by
if (
  import.meta.env.PROD &&
  !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
) {
  // every event tagged with the screen it came from, which Sentry can't tell
  // on its own: the window and the screen in CSS pixels, the pixel ratio and
  // which way it's turned, as they were at load. The loader calls this before
  // its own init, and merges these options into it
  window.sentryOnLoad = () => {
    const { Sentry } = window;
    const shown = {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      screen: `${screen.width}x${screen.height}`,
      dpr: window.devicePixelRatio,
      orientation: screen.orientation?.type,
    };
    // tags for errors, attributes for the spans tracing streams
    Sentry.init({ initialScope: { tags: shown, attributes: shown } });
    // who: the player's own id and name, never their address (the project
    // keeps no IPs), set again whenever they're picked or changed
    const who = ({ currentUser: u }) =>
      Sentry.setUser(u ? { id: u.id, username: u.name } : null);
    who(useAuthStore.getState());
    useAuthStore.subscribe(who);
    // the phone's model, which Android Chrome leaves out of its user agent
    // ("K") but gives a page that asks, with no prompt; Safari and Firefox
    // don't say
    navigator.userAgentData
      ?.getHighEntropyValues(["model"])
      .then(({ model }) => {
        if (!model) return;
        Sentry.setTag("model", model);
        Sentry.setAttribute("model", model);
      });
  };
  document.head.append(
    Object.assign(document.createElement("script"), {
      src: "https://js.sentry-cdn.com/5265340ee468b6a55143d3db1ac2cf4a.min.js",
      crossOrigin: "anonymous",
    }),
  );
}

// a link from before the room's game was the room's (/K7QP/okey): the room
function ToRoom() {
  const { roomId } = useParams();
  return <Navigate to={`/${roomId}`} replace />;
}

// A public room (publicRooms.js), its players reached through the relay
// alone, so none learns another's address: not before there's a login for
// it, and with none, nobody's reached. The dev server has no strangers, and
// no relay but a test's own (e2e/relay.js).
function PublicRoom() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Promise.all([relay, claimed]).then(([there]) => {
      if (there || !import.meta.env.DEV) {
        peerOpts.config.iceTransportPolicy = "relay";
        if (!there) toast(t("Can't reach other players now, only bots"));
      }
      setReady(true);
    });
  }, []);
  return ready ? <Root /> : null;
}

// a public room, at its one code; any other's a private one, and the name of
// a game that has no public room, a new one at it
function Room() {
  const { roomId } = useParams();
  const open = publicRoom(roomId);
  const none = closedRoom(roomId);
  if (none) return <NewRoom game={none.game} mode={none.mode} />;
  if (open)
    return open.id === roomId ? (
      <PublicRoom />
    ) : (
      <Navigate to={`/${open.id}`} replace />
    );
  return <Root />;
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route errorElement={<ErrorPage />}>
      <Route path="/" element={<NewRoom />} />
      {/* where a name was asked before: a new room too */}
      <Route path="/login" element={<NewRoom />} />
      {/* the room, at the game it's playing (root.jsx) */}
      <Route path="/:roomId" element={<Room />} />
      <Route path="/:roomId/*" element={<ToRoom />} />
    </Route>,
  ),
);
ReactDOM.createRoot(document.getElementById("root")).render(
  // <React.StrictMode>
  <DocumentProvider>
    <Toaster />
    <RouterProvider router={router} />
  </DocumentProvider>,
  // </React.StrictMode>
);
if (key) offerKey(key);
