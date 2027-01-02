import { Component, Fragment, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import * as Y from "yjs";
import { useDoc, useWebRtc } from "../vendor/y-react";
import { signalingServers, peerOpts, webrtc } from "../constants";
import Awareness from "../Components/Awareness";
import { usePlaying } from "../Components/HowToPlay";
import { SiteButtons } from "../Components/SiteButtons";
import Menu, { useRoomGame } from "../Components/Menu";
import { LastSeen, Reconnecting } from "../Components/Reconnect";
import { RoomHeard } from "../hooks/useAutoSit";
import Trouble from "../Components/Trouble";
import { useRoomSync } from "../hooks/useRoom";
import { useKey } from "../hooks/useKey";
import { lastRoom, RoomCut, useCutOff } from "../hooks/lastRoom";
import { useLanguage, useSiteButtons } from "../hooks/useStore";
import { crashed, forget, spent, WELL } from "../crashes";
import { checkPresence } from "../presence";
import { inPublic, tableCode } from "../publicRooms";
import { t } from "../i18n";
import { sendError } from "../reported";
import { reloadedForNewer } from "../version";
import { toast } from "react-hot-toast";

// the games a room plays, by the room's `game` (Menu.jsx's useRoomGame),
// Okey till another's picked, each loaded once it's played (Loaded)
const GAMES = {
  okey: () => import("../Components/Okey"),
  tictactoe: () => import("../Components/TicTacToe"),
  backgammon: () => import("../Components/Backgammon"),
  chess: () => import("../Components/Chess"),
  dots: () => import("../Components/Dots"),
  sos: () => import("../Components/Sos"),
  memory: () => import("../Components/Memory"),
  ludo: () => import("../Components/Ludo"),
  snakes: () => import("../Components/Snakes"),
  seabattle: () => import("../Components/SeaBattle"),
  yacht: () => import("../Components/Yacht"),
  go: () => import("../Components/Go"),
  gomoku: () => import("../Components/Gomoku"),
  fourinarow: () => import("../Components/FourInARow"),
  batak: () => import("../Components/Batak"),
  mangala: () => import("../Components/Mangala"),
  tombala: () => import("../Components/Tombala"),
  wordtiles: () => import("../Components/WordTiles"),
  pisyedili: () => import("../Components/PisYedili"),
  dominoes: () => import("../Components/Dominoes"),
  oldmaid: () => import("../Components/OldMaid"),
  pisti: () => import("../Components/Pisti"),
  king: () => import("../Components/King"),
  poker: () => import("../Components/Poker"),
  twentyone: () => import("../Components/TwentyOne"),
  morris: () => import("../Components/Morris"),
  wallrace: () => import("../Components/WallRace"),
  mahjong: () => import("../Components/Mahjong"),
  pool: () => import("../Components/Pool"),
  threecushion: () => import("../Components/ThreeCushion"),
  carrom: () => import("../Components/Carrom"),
  namecity: () => import("../Components/NameCity"),
  drawguess: () => import("../Components/DrawGuess"),
  sudoku: () => import("../Components/Sudoku"),
  minesweeper: () => import("../Components/Minesweeper"),
  wordsearch: () => import("../Components/WordSearch"),
  jigsaw: () => import("../Components/Jigsaw"),
  hangman: () => import("../Components/Hangman"),
};

const loaded = {};

// a public room's game is its name's: loaded while the room's heard
// (useKnown). One that can't be says so once it's shown
if (inPublic()) GAMES[inPublic().game]().catch(() => {});

// Whether the room's game is known: it's come over the network, or this
// page has synced with everyone who answered (none picked: Okey), or no
// one has within a second of reaching the signaling server (an empty
// room: the game this tab was at, a reload alone, else Okey). A slow
// network gets 6 s, then Okey till the room's comes. Without WebRTC there's
// no one to hear: alone at once.
// A room this device was lately in with others (lastRoom.js) isn't taken
// for empty: `last`, once no one's answered as fast, is it as it was, shown
// while they're waited for, and `carryOn` goes on without them.
// The room's first page doesn't wait: the login writes a new room's game,
// and the e2e's say so, once (sessionStorage alone: the room's id).
// more of nobody answering, ms, before a seat's taken for this page
const QUIET = 2000;
function useKnown() {
  const { roomId } = useParams();
  const provider = useWebRtc(roomId, { signaling: signalingServers, peerOpts });
  // before anyone's come: the room connects once this has run
  checkPresence(provider.awareness);
  const room = useDoc().getMap("room");
  const has = room.has("game") || room.has("seed");
  const [heard, setHeard] = useState(() => {
    try {
      if (sessionStorage.getItem("alone") !== roomId) return false;
      sessionStorage.removeItem("alone");
      return true;
    } catch {
      return false; // blocked: it waits
    }
  });
  // all there is in the room is here (hooks/useAutoSit.js): not just known,
  // but come from everyone in it, or no one's answered for a while longer
  const [sure, setSure] = useState(heard || !webrtc);
  const [quiet, setQuiet] = useState(false);
  const [last] = useState(() => (heard ? null : lastRoom(roomId)));
  const [waiting, setWaiting] = useState(false);
  // nobody answered: the game and its way of playing this tab was at
  // (Root), as the room's `seed`, which a game picked since outranks
  // (Menu.jsx's useRoomGame), so a page that only seemed alone never
  // takes the room from its game
  const seed = () => {
    try {
      const was = JSON.parse(sessionStorage.getItem("room-game"));
      if (was?.room !== roomId || room.has("game") || room.has("seed")) return;
      room.set("seed", { game: was.game, mode: was.mode });
      if (was.mode != null) usePlaying.setState({ pick: was });
    } catch {
      // blocked or unreadable: Okey
    }
  };
  // whom this page is connected to and whose presence it has, for players
  // in one room who can't see each other (TODO.md): sent with a report
  // (⋯ → Report a problem), and read from the console on the live
  // site too (window.room.peers())
  useEffect(() => {
    globalThis.room = {
      me: () => provider.room?.peerId,
      peers: () =>
        Object.fromEntries(
          [...(provider.room?.webrtcConns ?? [])].map(([id, c]) => [
            id,
            c.connected ? "connected" : "connecting",
          ]),
        ),
      tabs: () => [...(provider.room?.bcConns ?? [])],
      presence: () =>
        Object.fromEntries(
          [...provider.awareness.getStates()].map(([id, s]) => [
            id,
            s?.user?.name ?? null,
          ]),
        ),
    };
  }, [provider]);
  const [carried, setCarried] = useState(false); // by a tap
  // older than anything the others have since, so it never goes over it
  const carryOn = (byHand) => {
    if (byHand) setCarried(true);
    Y.applyUpdate(room.doc, last.state);
    setHeard(true);
  };
  useEffect(() => {
    if (sure) return;
    const answered = () => provider.room?.webrtcConns.size > 0;
    const all = () => answered() && provider.room.synced && setSure(true);
    provider.on("synced", all);
    all();
    const timer = quiet && setTimeout(() => answered() || setSure(true), QUIET);
    return () => {
      provider.off("synced", all);
      clearTimeout(timer);
    };
  }, [provider, sure, quiet]);
  const go = useRef();
  go.current = { seed, carryOn };
  useEffect(() => {
    if (heard || has) return;
    const { doc } = room;
    const done = () => setHeard(true);
    const { seed, carryOn } = go.current;
    const answered = () => provider.room?.webrtcConns.size > 0;
    // no one: wait for those who were here, or it's empty
    const nobody = () => {
      if (last) return setWaiting(true);
      seed();
      setQuiet(true);
      done();
    };
    // no WebRTC (constants.js): no one to hear, so alone at once
    if (!webrtc) {
      seed();
      return done();
    }
    let alone;
    const reached = () => {
      clearTimeout(alone);
      alone = setTimeout(() => answered() || nobody(), 1000);
    };
    const conns = provider.signalingConns;
    if (conns.some((c) => c.connected)) reached();
    conns.forEach((c) => c.on("connect", reached));
    // everyone who answered has nothing: they lost it as this page did, so
    // it goes back in, each one's copy with the others'
    const synced = ({ synced }) => {
      if (!synced) return;
      if (last && Y.encodeStateVector(doc).length === 1) carryOn();
      else done();
    };
    provider.on("synced", synced);
    // (heard before this page first drew, on a slow phone)
    if (provider.room?.synced && answered()) synced({ synced: true });
    // the room's state come, from one who went on with it
    doc.on("update", done);
    const slow = setTimeout(last ? nobody : done, 6000);
    return () => {
      clearTimeout(alone);
      clearTimeout(slow);
      conns.forEach((c) => c.off("connect", reached));
      provider.off("synced", synced);
      doc.off("update", done);
    };
  }, [provider, heard, has, room, roomId, last]);
  return {
    known: has || heard,
    last: waiting ? last : null,
    carryOn: () => carryOn(true),
    carried,
    sure,
  };
}

// A game that throws (its shared state, say) shows the error in its place,
// the corner's buttons and the menu still there: the room's game is
// everyone's, so a crash that came with it would come back on a reload.
// Anyone can take the room to another game from it (the menu: no table
// says why not), which starts afresh (its `key`); Sentry hears of it. Tried
// again it's drawn anew, and at a public table (`table`, its name), where
// it may crash for whoever comes, it's started afresh once it has crashed
// each time (crashes.js); one that couldn't load (`load`) by a reload, as a
// browser may not ask for the same file twice.
class Caught extends Component {
  state = { error: null, told: undefined };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidMount() {
    this.running();
  }
  componentDidUpdate(_, was) {
    if (was.error && !this.state.error) this.running();
  }
  componentWillUnmount() {
    clearTimeout(this.well);
  }
  running() {
    const { table } = this.props;
    clearTimeout(this.well);
    if (table && !this.state.error)
      this.well = setTimeout(() => forget(table), WELL);
  }
  componentDidCatch(error) {
    const { table } = this.props;
    clearTimeout(this.well);
    // (not a file that didn't load: nothing in the room did that)
    if (table && !error.load) crashed(table);
    console.error(error);
    sendError(error).then((told) => this.setState({ told }));
    // nor is the last table's mode this one's: the one picked for it, if any
    usePlaying.setState(({ pick }) => ({
      why: null,
      mode: pick?.mode ?? null,
    }));
  }
  render() {
    const { error, told } = this.state;
    if (!error) return this.props.children;
    if (error.load)
      return (
        <GameTrouble
          title="This game couldn't be loaded"
          says="Check your connection and try again"
          error={error}
          again={() => location.reload()}
        />
      );
    const { table } = this.props;
    const afresh = !!table && spent(table);
    return (
      <GameTrouble
        title="Something went wrong at this table"
        says={
          afresh
            ? "It keeps going wrong: try again for a new game"
            : "Try again, or play another game"
        }
        error={error}
        told={told}
        again={(map) => {
          if (afresh) {
            map.doc.transact(() => map.clear());
            forget(table);
          }
          this.setState({ error: null, told: undefined });
        }}
      />
    );
  }
}

function GameTrouble({ again, ...props }) {
  const [game] = useRoomGame();
  const map = useDoc().getMap(game);
  return (
    <Trouble {...props} state={map.toJSON()}>
      <button onClick={() => again(map)}>{t("Try again")}</button>
      <button onClick={() => useSiteButtons.setState({ menu: true })}>
        {t("Another game")}
      </button>
    </Trouble>
  );
}

// the room's settings and this device's kept agreed, once the room's state
// is known (hooks/useRoom.js)
function RoomSync() {
  useRoomSync();
  return null;
}

// a public room says it is one, and with no seat left, where the next table is
function PublicSays({ name, n }) {
  const full = usePlaying((s) => s.full);
  useEffect(() => {
    toast(
      t("Public table: anyone can join, each under a name picked for them"),
      {
        id: "public",
        duration: 5000,
      },
    );
  }, []);
  useEffect(() => {
    if (!full) return;
    toast.dismiss("public");
    toast(
      <span className="watch-ask">
        <span>{t("This table's full")}</span>
        <button onClick={() => location.assign(`/${tableCode(name, n + 1)}`)}>
          {t("Next table")}
        </button>
        <button onClick={() => toast.dismiss("full")}>{t("Watch")}</button>
      </span>,
      { id: "full", duration: Infinity, className: "watch-plate" },
    );
    return () => toast.dismiss("full");
  }, [full, name, n]);
  return null;
}

// A game, and what goes over it, once it's loaded; one that can't be is its
// error's page (Caught), or the page reloaded where a deploy took its file.
// Not React's lazy() and Suspense: they hold back what has loaded till
// 300 ms after the "..." showed, on a fast network most of the wait.
function Loaded({ game, children }) {
  const [Game, setGame] = useState(() => loaded[game]);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (Game) return;
    GAMES[game]().then(
      (m) => {
        loaded[game] = m.default;
        setGame(() => m.default);
      },
      async (e) =>
        (await reloadedForNewer()) ||
        setError(Object.assign(e, { load: true })),
    );
  }, [Game, game]);
  if (error) throw error;
  if (!Game) return "...";
  return (
    <>
      <Game />
      {children}
    </>
  );
}

// the game the room was at, under the plate that says it's reconnecting
function LastTable(props) {
  const [game] = useRoomGame();
  return (
    <Caught>
      <Loaded key={game} game={game}>
        <Reconnecting {...props} />
      </Loaded>
    </Caught>
  );
}

const closeMenu = () => useSiteButtons.setState({ menu: false });

// the site's buttons where each table keeps them, from the page's first
// frame: hidden while a table's top row holds them (SiteButtons.css), which
// has them in the same place and looking the same. The menu itself waits
// till the room's game is known.
function Corner() {
  const [game] = useRoomGame();
  return (
    <div className={game === "okey" ? "corner okey" : "corner"}>
      <SiteButtons />
    </div>
  );
}

export default function Root() {
  // the menu, from ☰ (SiteButtons.jsx): opened afresh each time
  const menuOpen = useSiteButtons((s) => s.menu);
  // and from the key left of 1
  useKey("Backquote", () => useSiteButtons.setState({ menu: !menuOpen }));
  const [game] = useRoomGame();
  const playing = usePlaying((s) => s.mode);
  // nothing to pick, nor a game shown, till the room's is known: someone
  // joining would see Okey first, or take the room there
  const { known, last, carryOn, carried, sure } = useKnown();
  // the game this tab is at, and how it's played, for a reload alone in
  // the room (useKnown): the room's own, never Okey shown while it's on
  // its way
  const { roomId } = useParams();
  const room = useDoc().getMap("room");
  const set = room.has("game") || room.has("seed");
  useEffect(() => {
    if (!known || !set) return;
    try {
      sessionStorage.setItem(
        "room-game",
        JSON.stringify({ room: roomId, game, mode: playing }),
      );
    } catch {
      // blocked: a reload alone comes back to Okey
    }
  }, [known, set, roomId, game, playing]);
  // a language picked (⋯ → Settings) draws the room afresh in it, as each
  // t() reads it while drawing: the doc, the connection and what's known
  // of the room stay, so the table and its players carry on
  const lang = useLanguage((s) => s.lang);
  // an open page that loses its room: its table stays, looked at till it's
  // back, or gone on with alone
  const provider = useWebRtc(roomId, { signaling: signalingServers, peerOpts });
  const cut = useCutOff(provider, roomId, room.doc, known);
  const [alone, setAlone] = useState(false);
  useEffect(() => {
    if (!cut) setAlone(false);
  }, [cut]);
  if (!known)
    return (
      <>
        <Awareness />
        <Corner />
        {last && (
          <LastSeen state={last.state}>
            <div id="detail">
              <LastTable onCarry={carryOn} />
            </div>
          </LastSeen>
        )}
      </>
    );
  return (
    <Fragment key={lang}>
      {/* you to the others */}
      <Awareness />
      <RoomSync />
      {inPublic() && <PublicSays {...inPublic()} />}
      {menuOpen && <Menu onClose={closeMenu} />}
      <Corner />
      <div id="detail">
        <Caught key={game} table={inPublic() && `${location.pathname} ${game}`}>
          <RoomHeard.Provider value={sure}>
            <RoomCut.Provider
              value={cut && !alone ? "cut" : cut || carried ? "on" : null}
            >
              <Loaded game={game}>
                {cut && !alone && (
                  <Reconnecting onCarry={() => setAlone(true)} />
                )}
              </Loaded>
            </RoomCut.Provider>
          </RoomHeard.Provider>
        </Caught>
      </div>
    </Fragment>
  );
}
