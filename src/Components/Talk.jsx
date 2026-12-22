import { useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { useDismiss, useKey } from "../hooks/useKey";
import { computer, made } from "../hooks/useStore";
import { t } from "../i18n";
import "./talk.css";
import "./talk.float.css";

// Talking at the table, at every table: your own name tapped (`talks`), or
// M, opens a plate at it with a few quick reactions and a line to write, and
// what's said shows as a bubble at its sayer's seat for a few seconds
// (`Talk`). It goes round as this page's presence, never the game: its
// sender takes it back once it's been read, so no save, stat or page that
// comes later has it. One said to a partner alone still reaches every
// device here, and only the partner's shows it: the help page says so
// (HowToPlay.jsx).
const REACTIONS = ["👍", "👏", "😂", "😮", "😭", "⏳"];
const MOST = 80; // letters
// ms it stays, longer the more there is to read
const lasts = (text) => 4000 + 60 * text.length;
const GAP = 10; // px between a seat's name and its bubble, or the edge

const useTalk = create(() => ({ open: false }));

// what a seat's own name takes, for its player, to open the plate
export const talks = () => ({
  "data-talk": "",
  title: t("Say something"),
  onClick: () => useTalk.setState((s) => ({ open: !s.open })),
});

// What's said now, one a seat, the newest: [{ by, to, text, at }], as seat
// `me` may see it. The pages' presences (`states`) are other people's
// writing: only words, and no more than fit, come of them.
export function saidNow(states, me) {
  const said = new Map();
  for (const { say } of states) {
    if (typeof say?.text !== "string") continue;
    if (say.to != null && me !== say.to && me !== say.by) continue;
    if (said.get(say.by)?.at > say.at) continue;
    said.set(say.by, { ...say, text: say.text.slice(0, MOST) });
  }
  return [...said.values()];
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
    el.style.top = `${under ? r.bottom + GAP : r.top - h - GAP}px`;
    el.style.setProperty("--at", `${mid - left}px`);
  });
  return ref;
}

const kind = (text) => `said${REACTIONS.includes(text) ? " reaction" : ""}`;

function Bubble({ by, to, text }) {
  const ref = useBySeat(by);
  return (
    <div ref={ref} className={kind(text)}>
      {to != null && (
        <span role="img" aria-label={t("To your partner alone")}>
          🤝{" "}
        </span>
      )}
      {text}
    </div>
  );
}

function Plate({ me, partner, say, close }) {
  const ref = useBySeat(me);
  // the name that opened it closes it by its own tap
  const inside = useRef({
    contains: (el) =>
      ref.current?.contains(el) || !!el.closest?.("[data-talk]"),
  });
  useDismiss(inside, close);
  const line = useRef(null);
  const send = (aside) => say(line.current.value, aside);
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
      <div className="reactions">
        {REACTIONS.map((r) => (
          <button key={r} type="button" onClick={() => say(r, false)}>
            {r}
          </button>
        ))}
      </div>
      <div className="line">
        <input
          ref={line}
          type="text"
          maxLength={MOST}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={t("Say something")}
          aria-label={t("Say something")}
          // a touch screen's keyboard only once asked for: the reactions
          // are there without it
          autoFocus={computer}
        />
        <button aria-label={t("Send")} title={t("Send")}>
          ➤
        </button>
        {partner != null && (
          <button
            type="button"
            aria-label={t("To your partner alone")}
            title={t("To your partner alone")}
            onClick={() => send(true)}
          >
            🤝
          </button>
        )}
      </div>
    </form>
  );
}

// `awareness`, `states`: the pages in the room; `me`: the seat this page
// talks from, null without one; `partner`: the seat that plays with it, if
// any; `names`: at a table that shows none (Tombala), each seat's, before
// what they say, in a pile over the corner
export default function Talk({ awareness, states, me, partner = null, names }) {
  const { open } = useTalk();
  const timer = useRef(null);
  const close = () => useTalk.setState({ open: false });
  useKey("m", me != null && (() => useTalk.setState({ open: true })));
  const say = (words, aside) => {
    const text = words.trim();
    if (!text) return;
    made("talk");
    close();
    const to = aside ? partner : null;
    awareness.setLocalStateField("say", { text, by: me, to, at: Date.now() });
    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => awareness.setLocalStateField("say", null),
      lasts(text),
    );
  };
  // gone with its table, or its seat
  useEffect(
    () => () => {
      close();
      clearTimeout(timer.current);
      awareness.setLocalStateField("say", null);
    },
    [awareness, me],
  );
  const said = saidNow(states.values(), me);
  return createPortal(
    <>
      <div role="log" className={names && "said-pile"}>
        {said.map((s) =>
          names ? (
            <div key={s.by} className={kind(s.text)}>
              <small>{names[s.by]}</small> {s.text}
            </div>
          ) : (
            <Bubble key={s.by} {...s} />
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
