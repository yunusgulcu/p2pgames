import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { useDismiss, useKey } from "../hooks/useKey";
import { computer, made, useAuthStore } from "../hooks/useStore";
import { t } from "../i18n";
import { direct } from "./direct";
import { canRecord, isClip, play, record, SECS } from "./voice";
import "./talk.css";
import "./talk.float.css";

// Talking at the table, at every table: your own name tapped (`talks`), or
// M, opens a plate at it with a few quick reactions, a line to write, a voice
// message to hold a button for, heard before it's sent if you like, and what's
// been said so far. What's said shows as a bubble at its sayer's seat for a
// while (`Talk`). It goes straight to the pages in the room then (direct.js),
// never into the room's state: a page that comes later never has it, nor any
// save or stat. Each tab keeps what it heard, through a reload, till it's
// closed or goes to another room. One said to a partner alone still reaches
// every device here, and only the partner's keeps or shows it: the help page
// says so (HowToPlay.jsx).
const REACTIONS = ["👍", "👏", "😂", "😮", "😭", "⏳"];
const MOST = 80; // letters
const KEPT = 100; // messages
const SHORT = 0.5; // s: a voice message held for less isn't one
// ms a bubble stays, longer the more there is to read; a voice message long
// enough to be tapped
const lasts = ({ text, clip }) => (clip ? 20000 : 4000 + 60 * text.length);
const GAP = 10; // px between a seat's name and its bubble, or the edge

// `list`: all said and heard, each { by, to, name, at, text or clip }; `now`:
// the one at each seat; `draft`: a clip recorded, not sent; `playing`: the
// clip heard now
const useTalk = create(() => ({
  open: false,
  list: [],
  now: {},
  draft: null,
  playing: null,
}));

// what a seat's own name takes, for its player, to open the plate
export const talks = () => ({
  "data-talk": "",
  title: t("Say something"),
  onClick: () => useTalk.setState((s) => ({ open: !s.open })),
});

// What another page says it said, as seat `me` may hear it, or null. It's
// other people's writing: only words, no more than fit, and a clip that is one.
export function heardOf(said, me) {
  const { by, to = null, name, text, clip } = said ?? {};
  if (!Number.isInteger(by)) return null;
  if (to !== null && (me === null || (me !== to && me !== by))) return null;
  const who = { by, to, name: String(name ?? "").slice(0, 40) };
  if (isClip(clip)) {
    const { type, secs, data } = clip;
    return { ...who, clip: { type, secs, data } };
  }
  if (typeof text !== "string" || !text) return null;
  return { ...who, text: text.slice(0, MOST) };
}

// this tab's own, the latest room's; the oldest voice messages left out
// where they don't all fit
function keep(room, list) {
  try {
    sessionStorage.setItem("talk", JSON.stringify({ room, list }));
  } catch {
    const voice = list.findIndex((m) => m.clip);
    if (voice >= 0) keep(room, list.toSpliced(voice, 1));
  }
}
function keptIn(room) {
  try {
    const kept = JSON.parse(sessionStorage.getItem("talk"));
    return kept?.room === room ? kept.list : [];
  } catch {
    return [];
  }
}

// the room it goes round, one a page, outliving the table: a message heard
// while the game's changed isn't lost
let line = null;
let seat = null;
function tune(provider) {
  // a lost room's copy (Reconnect.jsx) has no one to talk to: the room's own
  // line waits for it to come back
  if (!provider.on || line?.provider === provider) return;
  line?.close();
  const hear = (said) => {
    const message = heardOf(said, seat);
    if (message) add(message);
  };
  line = { provider, ...direct(provider, hear) };
  useTalk.setState({ list: keptIn(provider.roomName), now: {}, draft: null });
}

function add(message) {
  const m = { ...message, at: Date.now() };
  useTalk.setState(({ list, now }) => ({
    list: [...list, m].slice(-KEPT),
    now: { ...now, [m.by]: m },
  }));
  keep(line.provider.roomName, useTalk.getState().list);
  const go = () => {
    const { now, playing } = useTalk.getState();
    if (now[m.by] !== m) return;
    if (m.clip && playing === m.clip) return setTimeout(go, 1000);
    const rest = { ...now };
    delete rest[m.by];
    useTalk.setState({ now: rest });
  };
  setTimeout(go, lasts(m));
}

let hush = null;
function listen(clip) {
  const was = useTalk.getState().playing;
  hush?.();
  if (was === clip) return;
  useTalk.setState({ playing: clip });
  hush = play(clip, () => {
    hush = null;
    useTalk.setState({ playing: null });
  });
}

// lines, in the text's own colour: the emoji are dark, as the plate is
const MIC =
  "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3";
const BIN = "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5";
const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
);

const clock = (secs) => `0:${String(Math.round(secs)).padStart(2, "0")}`;

function Clip({ clip }) {
  const on = useTalk((s) => s.playing === clip);
  return (
    <button
      type="button"
      className="clip"
      aria-label={`${t(on ? "Stop" : "Listen")} ${clock(clip.secs)}`}
      onClick={() => listen(clip)}
    >
      {on ? "■" : "▶"} {clock(clip.secs)}
    </button>
  );
}

// Its place, by the name of `seat` (data-says): under one in the upper half
// of the screen, else over it, whole on the screen
function useBySeat(seat) {
  const ref = useRef(null);
  const [, look] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    addEventListener("resize", look);
    return () => removeEventListener("resize", look);
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    const name = [...document.querySelectorAll("[data-says]")].find(
      (n) => n.dataset.says === String(seat),
    );
    const r = name?.getBoundingClientRect();
    el.hidden = !r?.width;
    if (el.hidden) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const mid = r.left + r.width / 2;
    const left = Math.max(GAP, Math.min(mid - w / 2, innerWidth - w - GAP));
    const under = r.top + r.height / 2 < innerHeight / 2;
    el.classList.toggle("under", under);
    el.style.left = `${left}px`;
    const top = under ? r.bottom + GAP : r.top - h - GAP;
    el.style.top = `${Math.max(GAP, Math.min(top, innerHeight - h - GAP))}px`;
    el.style.setProperty("--at", `${mid - left}px`);
  });
  return ref;
}

const kind = ({ text, clip }) =>
  `said${REACTIONS.includes(text) ? " reaction" : ""}${clip ? " voice" : ""}`;

const What = ({ to, text, clip }) => (
  <>
    {to !== null && (
      <span role="img" aria-label={t("To your partner alone")}>
        🤝{" "}
      </span>
    )}
    {clip ? <Clip clip={clip} /> : text}
  </>
);

function Bubble({ said }) {
  const ref = useBySeat(said.by);
  return (
    <div ref={ref} className={kind(said)}>
      <What {...said} />
    </div>
  );
}

// all that's been said, the latest in sight
function Said({ list }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [list]);
  return (
    <ol ref={ref} className="talk-list" aria-label={t("Said so far")}>
      {list.map((m) => (
        <li key={`${m.at} ${m.by}`}>
          <small>
            {m.name}{" "}
            {new Date(m.at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>
          <span>
            <What {...m} />
          </span>
        </li>
      ))}
    </ol>
  );
}

// The microphone, on while its button's held: `secs` recorded so far, null
// while it isn't; `hold` and `letGo`, the clip left as the draft, to hear,
// send or throw away; `note`: why there's none. Never on without the plate:
// closed, it's stopped, what was said still there when it's opened again.
function useMic() {
  const [secs, setSecs] = useState(null);
  const [note, setNote] = useState(null);
  const on = useRef(null);
  const held = useRef(0); // which hold it is, 0 let go
  const holds = useRef(0);
  const letGo = async () => {
    if (!held.current) return;
    held.current = 0;
    const recording = on.current;
    on.current = null;
    setSecs(null);
    const clip = await recording?.stop();
    // a tap, or let go of to answer the browser's asking
    if (!clip || clip.secs < SHORT) setNote("Hold it while you talk");
    else useTalk.setState({ draft: clip });
  };
  const hold = async () => {
    if (held.current) return;
    const mine = ++holds.current;
    held.current = mine;
    hush?.();
    setNote(null);
    setSecs(0);
    try {
      const recording = await record();
      if (held.current === mine) on.current = recording;
      else recording.stop();
    } catch {
      if (held.current === mine) {
        held.current = 0;
        setSecs(null);
      }
      setNote("The microphone is blocked");
    }
  };
  const latest = useRef(letGo);
  latest.current = letGo;
  const going = secs !== null;
  useEffect(() => {
    if (!going) return;
    const timer = setInterval(() => {
      if (!on.current) return;
      const so = on.current.secs();
      if (so >= SECS) latest.current();
      else setSecs(so);
    }, 200);
    return () => clearInterval(timer);
  }, [going]);
  useEffect(() => () => void latest.current(), []);
  return { secs, note, hold, letGo };
}

function Plate({ me, partner, say, close }) {
  const ref = useBySeat(me);
  const { list, draft } = useTalk();
  const mic = useMic();
  const recording = mic.secs !== null;
  // the name that opened it closes it by its own tap
  const inside = useRef({
    contains: (el) =>
      ref.current?.contains(el) || !!el.closest?.("[data-talk]"),
  });
  useDismiss(inside, close);
  const line = useRef(null);
  const send = (aside) => {
    if (recording) return;
    useTalk.setState({ draft: null });
    say(draft ? { clip: draft } : { text: line.current.value.trim() }, aside);
  };
  const discard = () => {
    hush?.();
    useTalk.setState({ draft: null });
  };
  // Space or Enter held on it, as a finger or the mouse
  const pressed = (e) => e.key === " " || e.key === "Enter";
  return (
    <form
      ref={ref}
      className="talk"
      onSubmit={(e) => {
        e.preventDefault();
        send(false);
      }}
      // its keys are its own, but for Escape: Enter here throws no tile
      onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
    >
      {list.length > 0 && <Said list={list} />}
      <div className="reactions">
        {REACTIONS.map((r) => (
          <button key={r} type="button" onClick={() => say({ text: r }, false)}>
            {r}
          </button>
        ))}
      </div>
      <div className="line">
        {draft ? (
          <>
            <button
              type="button"
              aria-label={t("Discard")}
              title={t("Discard")}
              onClick={discard}
            >
              <Icon d={BIN} />
            </button>
            <Clip clip={draft} />
          </>
        ) : (
          canRecord() && (
            <button
              type="button"
              className={`mic${recording ? " on" : ""}`}
              aria-label={t("Hold to record a voice message")}
              title={t("Hold to record a voice message")}
              onPointerDown={(e) => {
                if (e.button) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                mic.hold();
              }}
              onPointerUp={mic.letGo}
              onPointerCancel={mic.letGo}
              onBlur={mic.letGo}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (!pressed(e)) return;
                e.preventDefault();
                if (!e.repeat) mic.hold();
              }}
              onKeyUp={(e) => pressed(e) && mic.letGo()}
            >
              <Icon d={MIC} />
            </button>
          )
        )}
        {recording && (
          <span className="recording" role="status">
            ● {clock(mic.secs)}
          </span>
        )}
        {/* what's written waits while there's a clip to send */}
        <input
          ref={line}
          type="text"
          hidden={recording || !!draft}
          maxLength={MOST}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={t(mic.note ?? "Say something")}
          aria-label={t("Say something")}
          // a touch screen's keyboard only once asked for: the reactions
          // are there without it
          autoFocus={computer}
        />
        <button aria-label={t("Send")} title={t("Send")} disabled={recording}>
          ➤
        </button>
        {partner != null && (
          <button
            type="button"
            aria-label={t("To your partner alone")}
            title={t("To your partner alone")}
            disabled={recording}
            onClick={() => send(true)}
          >
            🤝
          </button>
        )}
      </div>
    </form>
  );
}

// `provider`: the room; `me`: the seat this page talks from, null without
// one; `partner`: the seat that plays with it, if any; `names`: at a table
// that shows none (Tombala), each seat's, before what they say, in a pile
// over the corner
export default function Talk({ provider, me, partner = null, names }) {
  const { open, now } = useTalk();
  const close = () => useTalk.setState({ open: false });
  useKey("m", me != null && (() => useTalk.setState({ open: true })));
  useEffect(() => tune(provider), [provider]);
  // gone with its table, or its seat
  useEffect(() => {
    seat = me ?? null;
    return () => {
      seat = null;
      useTalk.setState({ open: false, now: {} });
    };
  }, [provider, me]);
  const say = (what, aside) => {
    if (!line || (!what.clip && !what.text)) return;
    made("talk");
    close();
    const said = {
      by: me,
      to: aside ? partner : null,
      name: useAuthStore.getState().currentUser.name,
      ...what,
    };
    add(said);
    line.send(said);
  };
  const said = Object.values(now);
  return createPortal(
    <>
      <div role="log" className={names && "said-pile"}>
        {said.map((s) =>
          names ? (
            <div key={s.by} className={kind(s)}>
              <small>{names[s.by]}</small> <What {...s} />
            </div>
          ) : (
            <Bubble key={s.by} said={s} />
          ),
        )}
      </div>
      {open && me != null && (
        <Plate me={me} partner={partner} say={say} close={close} />
      )}
    </>,
    document.body,
  );
}
