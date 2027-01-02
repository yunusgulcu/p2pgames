import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { toast } from "react-hot-toast";
import useSound from "use-sound";
import { create } from "zustand";
import { useDismiss, useKey } from "../hooks/useKey";
import {
  computer,
  made,
  muted,
  useAuthStore,
  useMuted,
  useVolume,
} from "../hooks/useStore";
import { locale, t } from "../i18n";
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
import chime from "./chime.mp3";
import { direct } from "./direct";
import { nameFor } from "./botName";
import { EMOTES, found, lastWord, offered, wordsOf, withEmote } from "./emotes";
import { seatColors } from "./Okey/constants";
import { canRecord, isClip, play, record, SECS } from "./voice";
import "./talk.css";
import "./talk.float.css";

// Talking at the table, at every table: 💬 in the top row (at Okey, whose row
// is full, your own name: `talks`), or M, opens a plate at it: what's been
// said so far, a few quick reactions, a line to write and a voice message to
// hold a button for, heard before it's sent if you like. In place of what's
// been said it opens 7TV's emotes (emotes.js, 😀), or the people here, to
// pick whom it's for or mute one; over them, a voice call to join (call.js).
// A public room (publicRooms.js) has the reactions and the emotes alone.
// Another player's name opens it at theirs, to them alone; 💬, to everyone
// each time. What's said shows as a bubble at its sayer's seat for a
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
const BUBBLES = 12; // shown at once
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
    ...(heard && !inPublic() ? ["said"] : []),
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
// and whose it is there: by the name picked for its sayer, to `me`, this
// page's own, where it's for one alone; null from no one
export const picked = ({ from, to, ...said }, me) =>
  said.user
    ? {
        ...said,
        from: { ...from, name: nameFor(said.user) },
        to: to && { ...to, name: me },
      }
    : null;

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
// own picture, where each points at a puzzle): `send(said, to)`, and `hear`, who takes what's said under
// each name
export const straight = {
  send: (said, to) => line?.send(said, to) ?? false,
  hear: {},
};
export const saidBy = (heard, user) => ({
  ...heard,
  user,
  by: around.find((o) => o.id === user)?.seat ?? user,
  ...(heard?.point && { point: { ...heard.point, user } }),
});
function tune(provider) {
  // a lost room's copy (Reconnect.jsx) has no one to talk to: the room's own
  // line waits for it to come back
  if (!provider.on || line?.provider === provider) return;
  line?.close();
  // `user`: in a public room, whose connection it came over (direct.js), and
  // so who says it, from their own seat, whatever it says itself
  const hear = (heard, user) => {
    if (user === null) return;
    const said = user === undefined ? heard : saidBy(heard, user);
    if (said?.call) return void heardCall(said.call);
    if (said?.picture) return void straight.hear.picture?.(said.picture);
    if (said?.point) return void straight.hear.point?.(said.point);
    const message = heardOf(said);
    if (!message || muted(message.user)) return;
    if (!inPublic()) return add(message);
    const { name } = useAuthStore.getState().currentUser;
    const theirs = plain(message) && picked(message, name);
    if (theirs) add(theirs);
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

// what's shown of what's just been said, by its sayer: the oldest gone where
// there are too many, as a page saying it's one after another could make
export function shownWith(now, m) {
  const all = { ...now, [m.by]: m };
  const sayers = Object.keys(all);
  if (sayers.length <= BUBBLES) return all;
  const at = (k) => all[k].at;
  delete all[sayers.reduce((a, b) => (at(b) < at(a) ? b : a))];
  return all;
}

function add(message) {
  const m = { ...message, at: Date.now() };
  useTalk.setState(({ list, now }) => ({
    list: [...list, m].slice(-KEPT),
    now: shownWith(now, m),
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

const LULL = 5 * 60000; // ms after which the time's said again

// lines, in the text's own colour: the emoji are dark, as the plate is
const MIC =
  "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3";
const HANG_UP =
  "M3 14c5-5 13-5 18 0l-3 3-4-2v-3c-1.300-.3-2.700-.3-4 0v3l-4 2z";
const PHONE =
  "M6 3h3l2 5-2.5 1.5a12 12 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z";
const LOUD = "M4 9v6h4l5 4V5L8 9zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11";
const HUSHED = "M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5";
const SMILE =
  "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14a4.5 4.5 0 0 0 8 0M9 9v.5M15 9v.5";
const DOWN = "M6 9l6 6 6-6";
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

// all that's been said, the latest in sight, each in a line of its own as a
// name and its words; the time only where the talk starts again
function Said({ list }) {
  useEffect(() => made("said"), []);
  const ref = useRef(null);
  useLayoutEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight;
  }, [list]);
  return (
    <ol ref={ref} className="talk-list" aria-label={t("Said so far")}>
      {list.map((m, i) => (
        <li key={`${m.at} ${m.by}`}>
          {!(m.at - list[i - 1]?.at < LULL) && (
            <time>
              {new Date(m.at).toLocaleTimeString(locale(), {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          )}
          <Who {...m.from} />
          {m.to ? " " : ": "}
          <What {...m} />
        </li>
      ))}
    </ol>
  );
}

// The people here: a name picks whom it's for, the button beside it mutes
// them on this device; 📞 by who's in the voice call
function People({ people, to, pick }) {
  const { ids: mutes, toggle } = useMuted();
  const { who } = useCall();
  return (
    <div className="whom" role="group" aria-label={t("To")}>
      {(people.length > 1 || to) && (
        <button type="button" aria-pressed={!to} onClick={() => pick(null)}>
          {t("To everyone")}
        </button>
      )}
      {people.map((o) => {
        const off = mutes.includes(o.id);
        const mute = t(`${off ? "Unmute" : "Mute"} ${o.name}`);
        return (
          <div key={o.id}>
            <button
              type="button"
              aria-pressed={to?.id === o.id}
              onClick={() => pick(o)}
            >
              <Who {...o} />
              {who.some(({ id }) => id === o.id) && <Icon d={PHONE} />}
            </button>
            <button
              type="button"
              className={off ? "mute off" : "mute"}
              aria-label={mute}
              title={mute}
              onClick={() => toggle(o.id)}
            >
              <Icon d={off ? HUSHED : LOUD} />
            </button>
          </div>
        );
      })}
    </div>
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

// The voice call (call.js): joining it, or how many are in it, being silent
// and leaving; nobody's in it who didn't press for it here
function Call({ others }) {
  const { on, mic, who } = useCall();
  if (!canCall() || !(on || who.length || others.length)) return null;
  const join = () =>
    joinCall().catch(() => toast(t("The microphone is blocked")));
  const joins = t(who.length ? "Join the voice call" : "Start a voice call");
  const mute = t(mic ? "Mute yourself" : "Unmute yourself");
  const leave = t("Leave the call");
  const names = who.map((o) => o.name).join(", ") || t("Just you so far");
  return (
    <div className="call" role="group" aria-label={t("Voice call")}>
      {(on || who.length > 0) && (
        <span title={names} aria-label={names} role="img">
          <Icon d={PHONE} /> {who.length + on}
        </span>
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
        <button
          type="button"
          className={who.length ? "join" : undefined}
          aria-label={joins}
          title={joins}
          onClick={join}
        >
          <Icon d={PHONE} />
        </button>
      )}
    </div>
  );
}

const BATCH = 24; // emotes drawn at a time, a few rows of them

// the emotes to pick from, more of them drawn as they're scrolled to
// or completed to (`at`); `row`: in one, to swipe along
function Emotes({ names, at = -1, pick, row }) {
  const [more, setDrawn] = useState(BATCH);
  const drawn = Math.max(more, at + 1);
  const on = useRef(null);
  useEffect(() => {
    on.current?.scrollIntoView({ block: "nearest" });
  }, [at]);
  return (
    <div
      className={row ? "emotes row" : "emotes"}
      role="group"
      aria-label={t("Emotes")}
      onScroll={({ currentTarget: e }) =>
        e.scrollTop + 2 * e.clientHeight > e.scrollHeight &&
        e.scrollLeft + 2 * e.clientWidth > e.scrollWidth &&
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
  const { who } = useCall();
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
    if (!finds.length) return; // Tab goes on to the next button
    e.preventDefault();
    const by = e.shiftKey ? -1 : 1;
    const i = tab ? (tab.i + by + finds.length) % finds.length : 0;
    if (put(finds[i])) setTab({ from, i });
  };
  const mic = useMic();
  const recording = mic.secs !== null;
  // in a public room the line only finds an emote
  const only = !!inPublic();
  const asks = only ? "Find an emote" : "Say something";
  // what's in the plate's middle: "emotes", "people" or, null, what's been
  // said; strangers have only emotes to say
  const [shows, setShows] = useState(only ? "emotes" : null);
  const show = (what) => {
    setShows(shows === what ? null : what);
    if (computer) input.current.focus();
  };
  // someone in the call may have no seat
  const people = [
    ...others,
    ...who.filter(({ id }) => !others.some((o) => o.id === id)),
  ];
  const finds = found(from, EMOTES);
  const pick = (name) => {
    if (only || !text.trim()) return say({ text: name });
    if (!put(name)) return;
    setTab(null);
    input.current.focus();
  };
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
      <div className="talk-head">
        {(people.length > 0 || to) && (
          <button
            type="button"
            className="to"
            aria-expanded={shows === "people"}
            onClick={() => show("people")}
          >
            {to && "→ "}
            {!to && people.length > 1 ? (
              <span>{t("To everyone")}</span>
            ) : (
              <Who {...(to ?? people[0])} />
            )}
            <Icon d={DOWN} />
          </button>
        )}
        <Call others={others} />
      </div>
      {shows === "people" ? (
        <People
          people={people}
          to={to}
          pick={(o) => {
            useTalk.setState({ to: o });
            show("people");
          }}
        />
      ) : shows === "emotes" ? (
        <Emotes
          key={lastWord(from)}
          names={offered(from, EMOTES)}
          at={tab?.i}
          pick={pick}
        />
      ) : (
        list.length > 0 && <Said list={list} />
      )}
      {/* sent by itself, as a reaction is, or put in the line being written,
          whose last word finds them */}
      {finds.length > 0 && shows !== "emotes" && !recording && !draft ? (
        <Emotes
          key={lastWord(from)}
          names={finds}
          at={tab?.i}
          pick={pick}
          row
        />
      ) : (
        <div className="reactions">
          {REACTIONS.map((r) => (
            <button key={r} type="button" onClick={() => say({ text: r })}>
              {r}
            </button>
          ))}
        </div>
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
        <div className="write" hidden={recording || !!draft}>
          <input
            ref={input}
            type="text"
            value={text}
            onChange={(e) => write(e.target.value)}
            onKeyDown={complete}
            maxLength={MOST}
            autoComplete="off"
            enterKeyHint={only ? "search" : "send"}
            placeholder={t(mic.note ?? asks)}
            aria-label={t(asks)}
            // a touch screen's keyboard only once asked for: the reactions
            // are there without it
            autoFocus={computer}
          />
          {!only && (
            <button
              type="button"
              aria-label={t("Emotes")}
              title={t("Emotes")}
              aria-pressed={shows === "emotes"}
              onClick={() => show("emotes")}
            >
              <Icon d={SMILE} />
            </button>
          )}
        </div>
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

// a soft chime for what someone else says, one for several close together
const CHIME_GAP = 2000; // ms
function useChime() {
  const { volume } = useVolume();
  const [ring] = useSound(chime, { volume: 0.12 * volume });
  const last = useTalk((s) => s.list.at(-1));
  const rang = useRef(0);
  useEffect(() => {
    const now = Date.now();
    // not what's kept from before a reload
    if (!last || now - last.at > 1000 || now - rang.current < CHIME_GAP) return;
    if (last.user === useAuthStore.getState().currentUser?.id) return;
    rang.current = now;
    ring();
  }, [last]); // eslint-disable-line react-hooks/exhaustive-deps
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
  useChime();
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
