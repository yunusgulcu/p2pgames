import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import { create } from "zustand";
import { useDismiss, useKey } from "../hooks/useKey";
import {
  computer,
  made,
  muted,
  useAuthStore,
  useMuted,
} from "../hooks/useStore";
import { t } from "../i18n";
import { inPublic } from "../publicRooms";
import {
  callIn,
  canCall,
  heardCall,
  joinCall,
  leaveCall,
  setMic,
  useCall,
} from "./call";
import { direct } from "./direct";
import { EMOTES, found, lastWord, offered, wordsOf, withEmote } from "./emotes";
import { seatColors } from "./Okey/constants";
import { canRecord, isClip, play, record, SECS } from "./voice";
import "./talk.css";
import "./talk.float.css";

// Talking at the table, at every table: 💬 in the top row (at Okey, whose row
// is full, your own name: `talks`), or M, opens a plate at it with a few quick reactions, 7TV's emotes (emotes.js), a line to write, a voice
// message to hold a button for, heard before it's sent if you like, and what's
// been said so far, and a voice call to join (call.js). Another player's name opens it at theirs, to them alone;
// with two of them or more, who it's for is picked on it too, everyone each
// time 💬 opens it. What's said shows as a bubble at its sayer's seat for a
// while (`Talk`), or in from the screen's edge, with their name, where they
// have none. It goes straight to the pages in the room then (direct.js),
// never into the room's state: a page that comes later never has it, nor any
// save or stat. Each tab keeps what it heard, through a reload, till it's
// closed or goes to another room. One said to a player alone goes to their
// device and no other's, or not at all. Whoever's name it's opened at can be
// muted there, on this device alone.
const REACTIONS = ["👍", "👏", "😂", "😮", "😭", "⏳"];
const MOST = 80; // letters
const KEPT = 100; // messages
const SHORT = 0.5; // s: a voice message held for less isn't one
// ms a bubble stays, longer the more there is to read; a voice message long
// enough to be tapped
const lasts = ({ text, clip }) => (clip ? 20000 : 4000 + 60 * text.length);
const GAP = 10; // px between a seat's name and its bubble, or the edge

// `open`: where the plate's at, "own" (💬, or your name) or another's seat; `to`: the player it's for, one of
// `others`, null for everyone; `list`: all said and heard, each { by (a seat, or the id of a user without one), user (its sayer's id), from, to (whoIn, or
// null), at, text or clip }; `now`: the one at each seat; `draft`: a clip recorded, not sent; `playing`: the
// clip heard now
const useTalk = create(() => ({
  open: null,
  to: null,
  list: [],
  now: {},
  draft: null,
  playing: null,
}));

// the other players here (Talk's `others`)
let around = [];
const openAt = (seat, to = null) =>
  useTalk.setState((s) =>
    s.open === seat ? { open: null } : { open: seat, to },
  );

// hints (Hint.jsx) for a table's `talk`, with someone to talk to; `named`:
// whether it shows names to tap
export function useTalkTips({ me, others }, named = true) {
  const heard = useTalk((s) => s.list.some((m) => m.by !== me));
  return [
    ...(others.length && canRecord() && !inPublic() ? ["voice"] : []),
    ...(heard ? ["said"] : []),
    ...(named && others.length > 1 ? ["alone"] : []),
  ];
}

// what a name takes to open the plate: the seat, and its user where it's
// another's than this page's
export const talks = (seat, user) => ({
  "data-talk": user ? "other" : "own",
  title: user ? t(`Message ${user.name}`) : t("Say something"),
  onClick: () => {
    if (user) made("alone");
    openAt(
      user ? seat : "own",
      user && (around.find((o) => o.id === user.id) ?? user),
    );
  },
});

// on your own name at Okey, to say it's one to tap; the other tables have a
// button for it in the top row (TopRow.jsx)
// It shows a voice call: one to join, one you're in, or are silent in
export const TalkSign = () => {
  const { on, mic, who } = useCall();
  const call = on ? (mic ? "on" : "silent") : who.length ? "there" : undefined;
  return (
    <svg
      className="talk-mark"
      data-call={call}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M4 4h16v12h-9l-5 4v-4H4z" />
    </svg>
  );
};

export const TalkButton = () => (
  <button className="talk-toggle" aria-label={t("Say something")} {...talks()}>
    <TalkSign />
  </button>
);

// a player as they're named in what's said: `tint`, their seat's colour
// (seatColors), the same as on the table; 0, grey, without one
const GREY = "#757575";
const whoIn = (who) => ({
  name: String(who?.name ?? "").slice(0, 40),
  tint: Object.hasOwn(seatColors, who?.tint) ? who.tint : 0,
});
const Who = ({ name, tint }) => (
  <b className="who" style={{ "--c": seatColors[tint] ?? GREY }}>
    {name}
  </b>
);

// What another page says it said, or null. It's other people's writing: only
// words, no more than fit, and a clip that is one.
export function heardOf(said) {
  const { by, user, from, to = null, text, clip } = said ?? {};
  const isId = (v) => typeof v === "string" && v && v.length < 100;
  const someone = isId(by);
  if (!Number.isInteger(by) && !someone) return null;
  const who = {
    by,
    ...(isId(user) && { user }),
    from: whoIn(from),
    to: to && whoIn(to),
  };
  if (isClip(clip)) {
    const { type, secs, data } = clip;
    return { ...who, clip: { type, secs, data } };
  }
  if (typeof text !== "string" || !text) return null;
  return { ...who, text: text.slice(0, MOST) };
}

// All there is to say in a public room, to strangers: a reaction or an emote
// by itself, whatever their pages send
export const plain = ({ text }) => REACTIONS.includes(text) || EMOTES.has(text);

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
// the same line for what else goes only to the pages here now (the jigsaw's
// own picture): `send(said, to)`, and `hear`, who takes what's said under
// each name
export const straight = {
  send: (said, to) => line?.send(said, to) ?? false,
  hear: {},
};
function tune(provider) {
  // a lost room's copy (Reconnect.jsx) has no one to talk to: the room's own
  // line waits for it to come back
  if (!provider.on || line?.provider === provider) return;
  line?.close();
  const hear = (said) => {
    if (said?.call) return void heardCall(said.call);
    if (said?.picture) return void straight.hear.picture?.(said.picture);
    const message = heardOf(said);
    if (!message || muted(message.user)) return;
    if (!inPublic() || plain(message)) add(message);
  };
  const { send, close } = direct(provider, hear);
  const hangUp = callIn(provider, send);
  line = {
    provider,
    send,
    close() {
      hangUp();
      close();
    },
  };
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
const HANG_UP =
  "M3 14c5-5 13-5 18 0l-3 3-4-2v-3c-1.300-.3-2.700-.3-4 0v3l-4 2z";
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

// Its place, by what `selector` finds, a name or a button: under one in the
// upper half of the screen, else over it, whole on the screen
function usePlaceBy(selector) {
  const ref = useRef(null);
  const [, look] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    addEventListener("resize", look);
    return () => removeEventListener("resize", look);
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    const r = document.querySelector(selector)?.getBoundingClientRect();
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
  `said${REACTIONS.includes(text) || EMOTES.has(text) ? " reaction" : ""}${clip ? " voice" : ""}`;

const Emote = ({ name, src }) => (
  <img className="emote" src={src} alt={name} title={name} loading="lazy" />
);

function Words({ text }) {
  return wordsOf(text, EMOTES).map(({ word, src }, i) =>
    src ? <Emote key={i} name={word} src={src} /> : word,
  );
}

const What = ({ to, text, clip }) => (
  <>
    {to && (
      <small>
        → <Who {...to} />{" "}
      </small>
    )}
    {clip ? <Clip clip={clip} /> : <Words text={text} />}
  </>
);

function Bubble({ said }) {
  const ref = usePlaceBy(`[data-says="${said.by}"]`);
  return (
    <div ref={ref} className={kind(said)}>
      <What {...said} />
    </div>
  );
}

// all that's been said, the latest in sight
function Said({ list }) {
  useEffect(() => made("said"), []);
  const ref = useRef(null);
  useLayoutEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [list]);
  return (
    <ol ref={ref} className="talk-list" aria-label={t("Said so far")}>
      {list.map((m) => (
        <li key={`${m.at} ${m.by}`}>
          <small>
            <Who {...m.from} />{" "}
            {m.to && (
              <>
                → <Who {...m.to} />{" "}
              </>
            )}
            {new Date(m.at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>
          <span>
            <What {...m} to={null} />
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
    else {
      made("voice");
      useTalk.setState({ draft: clip });
    }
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

// The voice call (call.js): who's in it, each name a tap to mute them on this
// device, someone without a seat too, and joining it, or being silent in it
// and leaving; nobody's in it who didn't press for it here
function Call({ others }) {
  const { on, mic, who } = useCall();
  const { ids: mutes, toggle } = useMuted();
  const [note, setNote] = useState(null);
  if (!canCall() || !(on || who.length || others.length)) return null;
  const join = () =>
    joinCall().then(
      () => setNote(null),
      () => setNote("The microphone is blocked"),
    );
  const mute = t(mic ? "Mute yourself" : "Unmute yourself");
  const leave = t("Leave the call");
  return (
    <div className="call" role="group" aria-label={t("Voice call")}>
      {(on || who.length > 0) && (
        <p>
          {who.length
            ? who.map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  title={t(`${mutes.includes(id) ? "Unmute" : "Mute"} ${name}`)}
                  aria-pressed={mutes.includes(id)}
                  onClick={() => toggle(id)}
                >
                  <Who {...(others.find((o) => o.id === id) ?? { name })} />
                  {mutes.includes(id) && " 🔇"}
                </button>
              ))
            : t("Just you so far")}
        </p>
      )}
      {on ? (
        <>
          <button
            type="button"
            className={mic ? undefined : "silent"}
            aria-label={mute}
            title={mute}
            onClick={() => setMic(!mic)}
          >
            <Icon d={mic ? MIC : `${MIC}M4 3l16 18`} />
          </button>
          <button
            type="button"
            className="leave"
            aria-label={leave}
            title={leave}
            onClick={leaveCall}
          >
            <Icon d={HANG_UP} />
          </button>
        </>
      ) : (
        <button type="button" className="join" onClick={join}>
          {t(
            note ?? (who.length ? "Join the voice call" : "Start a voice call"),
          )}
        </button>
      )}
    </div>
  );
}

const BATCH = 24; // emotes drawn at a time, a few rows of them

// the emotes to pick from, more of them drawn as they're scrolled to
// or completed to (`at`)
function Emotes({ names, at = -1, pick }) {
  const [more, setDrawn] = useState(BATCH);
  const drawn = Math.max(more, at + 1);
  const on = useRef(null);
  useEffect(() => {
    on.current?.scrollIntoView({ block: "nearest" });
  }, [at]);
  return (
    <div
      className="emotes"
      role="group"
      aria-label={t("Emotes")}
      onScroll={({ currentTarget: e }) =>
        e.scrollTop + 2 * e.clientHeight > e.scrollHeight &&
        setDrawn((n) => Math.min(n + BATCH, names.length))
      }
    >
      {names.slice(0, drawn).map((name, i) => (
        <button
          key={name}
          ref={i === at ? on : null}
          type="button"
          className={i === at ? "at" : undefined}
          onClick={() => pick(name)}
        >
          <Emote name={name} src={EMOTES.get(name)} />
        </button>
      ))}
    </div>
  );
}

function Plate({ others, say, close }) {
  const { open, to, list, draft } = useTalk();
  const { ids: mutes, toggle } = useMuted();
  const ref = usePlaceBy(
    open === "own" ? '[data-talk="own"]' : `[data-says="${open}"]`,
  );
  const [text, setText] = useState("");
  // Tab completes the last word to an emote it finds, the next one with each
  // Tab, back with Shift: `from` the line as it was written, `i` which one
  const [tab, setTab] = useState(null);
  const from = tab?.from ?? text;
  const input = useRef(null);
  const write = (line) => {
    setTab(null);
    setText(line);
  };
  const put = (name) => {
    const next = withEmote(from, name);
    if (next.trimEnd().length > MOST) return false;
    setText(next.slice(0, MOST));
    return true;
  };
  const complete = (e) => {
    if (e.key !== "Tab" || e.target.selectionStart < text.length) return;
    const names = found(from, EMOTES);
    if (!names.length) return; // Tab goes on to the next button
    e.preventDefault();
    const by = e.shiftKey ? -1 : 1;
    const i = tab ? (tab.i + by + names.length) % names.length : 0;
    if (put(names[i])) setTab({ from, i });
  };
  const mic = useMic();
  const recording = mic.secs !== null;
  // in a public room the line only finds an emote
  const only = !!inPublic();
  const asks = only ? "Find an emote" : "Say something";
  // the name that opened it closes it by its own tap
  const inside = useRef({
    contains: (el) =>
      ref.current?.contains(el) || !!el.closest?.("[data-talk]"),
  });
  useDismiss(inside, close);
  const discard = () => {
    hush?.();
    useTalk.setState({ draft: null });
  };
  const micHere = canRecord() && !draft && !text.trim();
  // Space or Enter held on it, as a finger or the mouse
  const pressed = (e) => e.key === " " || e.key === "Enter";
  return (
    <form
      ref={ref}
      className="talk"
      onSubmit={(e) => {
        e.preventDefault();
        if (only) {
          const [name] = found(text.trim(), EMOTES);
          if (name) say({ text: name });
        } else if (!recording)
          say(draft ? { clip: draft } : { text: text.trim() });
      }}
      // its keys are its own, but for Escape: Enter here throws no tile
      onKeyDown={(e) => e.key !== "Escape" && e.stopPropagation()}
    >
      {list.length > 0 && <Said list={list} />}
      {(others.length > 1 || to !== null) && (
        <div className="whom" role="group" aria-label={t("To")}>
          {[null, ...others].map((o) => (
            <button
              key={o?.id ?? ""}
              type="button"
              aria-pressed={to?.id === o?.id}
              onClick={() => useTalk.setState({ to: o })}
            >
              {o ? <Who {...o} /> : t("To everyone")}
              {o && mutes.includes(o.id) && " 🔇"}
            </button>
          ))}
        </div>
      )}
      {to !== null && (
        <button type="button" className="mute" onClick={() => toggle(to.id)}>
          {t(`${mutes.includes(to.id) ? "Unmute" : "Mute"} ${to.name}`)}
        </button>
      )}
      <Call others={others} />
      <div className="reactions">
        {REACTIONS.map((r) => (
          <button key={r} type="button" onClick={() => say({ text: r })}>
            {r}
          </button>
        ))}
      </div>
      {/* sent by itself, as a reaction is, or put in the line being written,
          whose last word finds them */}
      {!recording && !draft && (
        <Emotes
          key={lastWord(from)}
          names={offered(from, EMOTES)}
          at={tab?.i}
          pick={(name) => {
            if (only || !text.trim()) return say({ text: name });
            if (!put(name)) return;
            setTab(null);
            input.current.focus();
          }}
        />
      )}
      <div className="line">
        {draft && (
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
        )}
        {recording && (
          <span className="recording" role="status">
            ● {clock(mic.secs)}
          </span>
        )}
        {/* what's written waits while there's a clip to send */}
        <input
          ref={input}
          type="text"
          value={text}
          onChange={(e) => write(e.target.value)}
          onKeyDown={complete}
          hidden={recording || !!draft}
          maxLength={MOST}
          autoComplete="off"
          enterKeyHint={only ? "search" : "send"}
          placeholder={t(mic.note ?? asks)}
          aria-label={t(asks)}
          // a touch screen's keyboard only once asked for: the reactions
          // are there without it
          autoFocus={computer}
        />
        {/* one place for the two: nothing to send, there's a voice message
            to record */}
        {only ? null : micHere ? (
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
        ) : (
          // a clip's takes the focus the microphone had: a key after it
          // isn't the table's
          <button aria-label={t("Send")} title={t("Send")} autoFocus={!!draft}>
            ➤
          </button>
        )}
      </div>
    </form>
  );
}

// `provider`: the room; `me`: the seat this page talks from, null without
// one: it talks all the same, but not at Okey (`seatOnly`), where it's your
// name that opens the plate; `others`: the other players here, bots left out, each { id (the
// user's), name, tint }, `tint` yours; `nameless`: a table that shows no names
// (Tombala), what's said in a pile over the corner, each led by whose it is
export default function Talk({
  provider,
  me,
  tint,
  others,
  nameless,
  seatOnly,
}) {
  const { open, now } = useTalk();
  const close = () => useTalk.setState({ open: null });
  const can = me != null || !seatOnly;
  useKey("m", can && (() => openAt("own")));
  useEffect(() => tune(provider), [provider]);
  // gone with its table, or the seat it takes
  useEffect(() => {
    return () => useTalk.setState({ open: null, now: {} });
  }, [provider, can]);
  useEffect(() => {
    around = others;
  });
  const say = (what) => {
    if (!line || (!what.clip && !what.text)) return;
    const { to } = useTalk.getState();
    const { id, name } = useAuthStore.getState().currentUser;
    const said = {
      by: me ?? id,
      user: id,
      from: { name, tint },
      to: to && { name: to.name, tint: to.tint },
      ...what,
    };
    if (!line.send(said, to?.id) && to) {
      toast(t("It didn't reach them, and went to no one else"));
      return;
    }
    made("talk");
    if (what.clip) useTalk.setState({ draft: null });
    close();
    add(said);
  };
  const said = Object.values(now);
  const seated = nameless ? [] : said.filter((s) => Number.isInteger(s.by));
  const piled = said.filter((s) => !seated.includes(s));
  return createPortal(
    <>
      <div role="log">
        {seated.map((s) => (
          <Bubble key={s.by} said={s} />
        ))}
        <div className={`said-pile${nameless ? "" : " edge"}`}>
          {piled.map((s) => (
            <div key={s.by} className={kind(s)}>
              <small>
                <Who {...s.from} />
              </small>{" "}
              <What {...s} />
            </div>
          ))}
        </div>
      </div>
      {open !== null && can && (
        <Plate others={others} say={say} close={close} />
      )}
    </>,
    document.body,
  );
}
