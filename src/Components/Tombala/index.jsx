import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import useSound from "use-sound";
import {
  Table,
  tell,
  useChangedAt,
  useHeard,
  useRoundEnd,
  useTable,
  useTok,
} from "../Table";
import { Face } from "../Table/Face";
import NextTap from "../Table/NextTap";
import Layer from "../Layer";
import { useDismiss, useKey } from "../../hooks/useKey";
import { useWake } from "../../hooks/useWake";
import { botPace } from "../../utils/botPace";
import {
  useAuthStore,
  useReadAloud,
  useVolume,
  made,
} from "../../hooks/useStore";
import { t, turkish } from "../../i18n";
import { useWebRtc } from "../../vendor/y-react";
import { peerOpts, signalingServers } from "../../constants";
import cheering from "../Okey/assets/won.mp3";
import Cage from "./Cage";
import {
  ALL,
  PRIZES,
  aim,
  anyLeft,
  botPicks,
  call,
  draw,
  newGame,
  newSpread,
  owners,
  seeded,
  shownOf,
  STRIP,
  whyNotCall,
  whyNotDraw,
} from "./rules";
import {
  GAP,
  GAPS,
  follow,
  moved,
  nearest,
  newCrank,
  spinFor,
  stopAt,
  takeHold,
  toTop,
  turnBy,
} from "./crank";
import "./tombala.css";
import "./tombala.float.css";

// The room's Tombala table (Table: its own Yjs map, the seats, ⋯), the
// rules' state in rules.js: from two players up, the cards picked before
// each game and a Start dealing it, the next game back to picking. A casual game for a crowd: the calls are the show. Each
// player sees only their own card, covers it by hand (a tap on a number, or
// its digits typed) and calls when a row, two or the card are covered; any
// call, right or wrong, shows the caller's card to everyone, checked
// together (Check), a prize cheered, a wrong call laughed at. What a player
// has covered and called is theirs alone, `marks-<seat>` in the table's map
// ({ id: the game's, n: the numbers, call: { k: calls so far, prize: the
// last one's, or null for a wrong one } }), written only by its player's
// page, so covers made at once never overwrite each other; so is the card
// they picked before the game, `pick-<seat>` ({ user, k: its place in the
// spread, at }), kept for the games after. A page that doesn't sit is the
// room's TV: the spread and who picked what, then the number drawn last
// big, the board of all ninety, the prizes, each check, and at the end
// everyone's card.
// as many players as come (rules.js): shortcut: seats are fixed keys in the
// room, 90 of them; a bigger SEATS if a room ever fills it
const SEATS = 90;
const SIDES = Array.from({ length: SEATS }, (_, i) => `Player ${i + 1}`);
// the numbers drawn before the last, shown by it
const RECENT = 4;
// a prize's reward, as long as it's written (or comes from another page)
const REWARD = 40;
// a typed number's first digit waits this long for a second
const DIGIT_MS = 700;
// a number drawn by a tap: the cage turns itself (`last.spin`, crank.js's
// spinFor), once round each TURN_MS or so, the balls clacking, before it
// rolls out and shows, on every page at once; for those who'd rather nothing
// moved, without turning
const TURN_MS = 1000;
const STILL = !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")
  .matches;
const CLACK_MS = 300;
// the cage in 3D, three.js loaded with it, where the browser draws WebGL
// on a graphics chip; the SVG one meanwhile, and where it draws it in
// software (a turn of the drum would take a whole CPU) or not at all. An
// e2e asks for it by name (`cage3d`), its browser's WebGL being software.
const Cage3D = lazy(() => import("./Cage3D"));
const SOFT = /swiftshader|llvmpipe|softpipe|software|basic render/i;
const GL = (() => {
  if (import.meta.env.DEV && globalThis.cage3d) return true;
  try {
    const gl = document
      .createElement("canvas")
      .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = gl.getParameter(
      info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER,
    );
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return !SOFT.test(name);
  } catch {
    return false;
  }
})();
// a prize called is on everyone's screen this long at least
const CHEER_MS = 5000;
// a bot calls this long after it could, the players first
const CALLS_MS = 4000;
// a crank being turned, its angle sent to the others this often at most
const CRANK_MS = 50;
// let go it runs on, slowing: after this long, in ms, e times slower, and
// stopped at this many degrees a ms
const RUN_MS = 350;
const STOPPED = 0.02;
// but with a ball in its holder it goes on at this many or faster, till the
// ball's at the top and out, and stops there
const BRING = 0.36;
// the flat cage's crank, of its box (Cage.jsx)
const FLAT_ARM = 0.4;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
// tombala's confetti: where each bit falls from, how late, its colour
const CONFETTI = Array.from({ length: 48 }, (_, i) => ({
  "--x": `${(i * 37) % 100}%`,
  "--d": `${((i * 53) % 100) / 60}s`,
  "--c": ["#ffd54f", "#e53935", "#43a047", "#1e88e5", "#fb8c00", "#fff"][i % 6],
}));

// the cards' colours (rules: `color`), as a box of tombala cards has them
const CARD_COLORS = [
  "#f2c230",
  "#f07f22",
  "#e0559b",
  "#3c6fd6",
  "#7c45c4",
  "#2e9a5b",
  "#d93a3a",
  "#169c9c",
  "#b98ad6",
  "#4bb4e6",
  "#9bc53d",
  "#a0703c",
];

// who sits at a seat; nobody, none
const nameAt = (table, s) => table.seats[s] && table.names[s];
// a seat's covers and calls in this game
const recordOf = (map, game, s) => {
  const m = map.get(`marks-${s}`);
  return game && m?.id === game.id ? m : { n: [] };
};

// read out by the browser's own speech, at this device's sound level, in
// its language; in a voice on the device where it has one (a browser's
// online voices send what's said, players' names too, to their maker)
function say(text, volume) {
  const speech = globalThis.speechSynthesis;
  if (!speech || !globalThis.SpeechSynthesisUtterance) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = turkish ? "tr-TR" : "en-GB";
  const own = speech
    .getVoices()
    .find((v) => v.localService && v.lang.startsWith(turkish ? "tr" : "en"));
  if (own) u.voice = own;
  u.volume = volume;
  speech.cancel();
  speech.speak(u);
}

const verdict = (prize) =>
  prize === null ? t("Not yet!") : `${t(PRIZES[prize])}!`;

// a prize's reward, if the table's written one down, after a gift
const Reward = ({ text }) =>
  text ? <span className="tm-reward">🎁 {text}</span> : null;

// How far a disc's dragged before it's a drag, not a tap, in px
const SLIP = 6;
// A number on your card: tapped, covered with a disc that hides it, or
// uncovered; the disc dragged aside, by a finger or the mouse, shows it till
// it's let go
function Num({ n, on, onCover }) {
  const [at, setAt] = useState(null);
  const from = useRef(null);
  const put = () => {
    if (from.current) from.current.held = false;
    setAt(null);
  };
  return (
    <button
      className={`tm-num${on ? " on" : ""}${at ? " aside" : ""}`}
      aria-pressed={on}
      onClick={() => {
        if (!from.current?.moved) onCover(n);
        from.current = null;
      }}
      onPointerDown={(e) => {
        from.current = { x: e.clientX, y: e.clientY, held: on };
        if (on) e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const f = from.current;
        if (!f?.held) return;
        const [x, y] = [e.clientX - f.x, e.clientY - f.y];
        if (!f.moved && Math.hypot(x, y) < SLIP) return;
        f.moved = true;
        made("peek");
        setAt({ translate: `${x}px ${y}px` });
      }}
      onPointerUp={put}
      onPointerCancel={put}
    >
      {n}
      {on && <i className="tm-disc" style={at} />}
    </button>
  );
}

// A card: three rows of nine, a number or a blank, in its colour, its
// number in the box in a blank of the middle row; the ones covered under a
// red disc. Yours (`onCover`) a button a number (Num), hidden by its disc.
// Anyone's to see, the numbers read through them. Checked (`drawn`, the
// numbers out), a full row's discs gold and a number covered that hasn't
// been drawn struck out.
function Card({ card, marks, onCover, drawn }) {
  const box = card.rows[1].indexOf(null);
  return (
    <span
      className={`tm-card${onCover ? " mine" : ""}`}
      style={{ "--card": CARD_COLORS[card.color] }}
    >
      {card.rows.map((row, r) => {
        const full =
          drawn &&
          row.every((n) => n === null || (marks.includes(n) && drawn.has(n)));
        return row.map((n, c) => {
          const key = r * 9 + c;
          if (n === null)
            return (
              <i key={key} className="tm-blank">
                {r === 1 && c === box && card.no}
              </i>
            );
          const on = marks.includes(n);
          const className = [
            "tm-num",
            on && "on",
            on && drawn && !drawn.has(n) && "wrong",
            full && "full",
          ]
            .filter(Boolean)
            .join(" ");
          return onCover ? (
            <Num key={key} n={n} on={on} onCover={onCover} />
          ) : (
            <span key={key} className={className}>
              {n}
            </span>
          );
        });
      })}
    </span>
  );
}

// `n` cards' rows in one, two, three and four columns, for their size
// (tokens.css, .tm-spread)
const rowsOf = (n) =>
  Object.fromEntries(
    [1, 2, 3, 4].map((c) => [`--rows-${c}`, Math.ceil(n / c)]),
  );

// The spread before a game: the cards out of the
// room's box face up (shownOf), and any picked past them, each a tap to
// pick, and so to play, while a seat's `free` for a page not sitting; a
// card someone has picked their face on it and no one else's to take;
// yours pressed.
function Spread({ spread, own, me, free, onPick, table }) {
  const out = shownOf(own);
  const n = spread.filter((_, k) => k < out || own.has(k)).length;
  return (
    <div className="tm-spread-box">
      <div
        className="tm-spread"
        aria-label={t("Pick a card")}
        style={rowsOf(n)}
      >
        {spread.map((c, k) => {
          const s = own.get(k);
          if (k >= out && s === undefined) return null;
          return (
            <button
              key={c.no}
              className={`tm-pick${s !== undefined && s !== me ? " taken" : ""}`}
              aria-pressed={me !== undefined && s === me}
              disabled={
                (me === undefined && !free) || (s !== undefined && s !== me)
              }
              onClick={() => onPick(k)}
            >
              <Card card={c} marks={[]} />
              {s !== undefined && <Face seat={s} name={nameAt(table, s)} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// The game over: every player's card as they left it, their covers
// checked against the numbers drawn (Card), the closest first, for the
// table to see how near each came
function Cards({ game, records, table }) {
  const drawn = new Set(game.drawn);
  const left = (s) =>
    game.cards[s].rows.flat().filter((n) => n && !drawn.has(n)).length;
  const played = game.cards.flatMap((c, s) => (c ? [s] : []));
  return (
    <div className="tm-spread-box">
      <ul className="tm-spread" style={rowsOf(played.length)}>
        {played
          .sort((a, b) => left(a) - left(b))
          .map((s) => (
            <li key={s} className="tm-pick">
              <Card card={game.cards[s]} marks={records[s].n} drawn={drawn} />
              <Face seat={s} name={nameAt(table, s)} />
            </li>
          ))}
      </ul>
    </div>
  );
}

// The check: a call, right or wrong, the caller's card on everyone's
// screen over the table (Layer), the verdict over it, and on the caller's
// own (`mine`) why it's wrong. Gone at a tap, at Escape, or once the next
// number's drawn, a prize's not before CHEER_MS (Tombala).
function Check({ check, game, name, reward, mine, onClose }) {
  const plate = useRef(null);
  useDismiss(plate, onClose);
  const won = check.prize !== null;
  return (
    <Layer>
      <div ref={plate} className={`tm-check${won ? " won" : ""}`}>
        <b className="tm-verdict">{verdict(check.prize)}</b>
        {won && <Reward text={reward} />}
        <span className="tm-caller">{name}</span>
        {mine && !won && (
          <span role="status">
            {t(whyNotCall(game, check.seat, check.marks))}
          </span>
        )}
        <Card
          card={game.cards[check.seat]}
          marks={check.marks}
          drawn={new Set(game.drawn)}
        />
      </div>
    </Layer>
  );
}

// The board of all ninety, the numbers drawn lit, the last brightest:
// in its place on a screen with room, and over the table at a tap on the
// ball (Board)
function Pano({ shown, last, className = "tm-pano", ref }) {
  return (
    <ol ref={ref} className={className} aria-label={t("Numbers drawn")}>
      {Array.from({ length: ALL }, (_, i) => (
        <li
          key={i}
          className={
            i + 1 === last ? "last" : shown.includes(i + 1) ? "on" : ""
          }
        >
          {i + 1}
        </li>
      ))}
    </ol>
  );
}

// The board over the table (Layer), on every screen, a phone's too, which
// has no room for it beside the cage and your card; open as the numbers
// go on being drawn, gone at a tap, at Escape or at B again
function Board({ shown, last, onClose }) {
  const plate = useRef(null);
  useDismiss(plate, onClose);
  return (
    <Layer>
      <div ref={plate}>
        <Pano shown={shown} last={last} className="tm-board" />
      </div>
    </Layer>
  );
}

export default function Tombala() {
  // the room's box of cards, the same on every page, each seat's pick from
  // it dealt with the game
  const { roomId } = useParams();
  const box = useRef([]);
  const picked = useRef([]);
  const table = useTable(
    "tombala",
    (prev, ids, mode) =>
      newGame(prev, ids, mode, Math.random, box.current, picked.current),
    SIDES,
    null,
    // a bot has no turn to play: it only calls (below)
    { play: () => null },
    { lobby: true, min: 2, turns: false, aside: "marks", carries: true },
  );
  const { map, game, seats, mine } = table;
  const me = mine[0];
  const picks = botPicks(
    seats.map((u, s) => {
      const p = map.get(`pick-${s}`);
      return u && p?.user === u.id ? p : null;
    }),
    seats.map((u) => !!u?.bot),
  );
  picked.current = picks;
  const own = owners(picks);
  // the box as big as the cards out, those picked and the seats need
  const strips = Math.ceil(
    Math.max(
      shownOf(own),
      Math.max(-1, ...own.keys()) + 1,
      seats.filter(Boolean).length,
    ) / STRIP,
  );
  const spread = useMemo(
    () => newSpread(seeded(roomId ?? ""), strips),
    [roomId, strips],
  );
  box.current = spread;
  // each prize's reward, if the table writes one down (⋯ → Settings,
  // everyone here): a key each in the table's map, `reward-<prize>`, kept
  // for the games after
  const rewards = PRIZES.map((_, i) =>
    String(map.get(`reward-${i}`) ?? "").slice(0, REWARD),
  );
  // how far apart two numbers come out at least, in seconds
  const gap = GAPS.includes(map.get("gap")) ? map.get("gap") : GAP;
  const setReward = (i, text) => map.set(`reward-${i}`, text.slice(0, REWARD));
  // no plates to sit at: a card picked from the spread is a seat taken,
  // the first free one, for a page not sitting yet; yours tapped again put
  // back, the seat with it
  const user = useAuthStore((s) => s.currentUser);
  const free = seats.findIndex((u) => !u);
  const pickIt = (k) => {
    const s = me ?? free;
    if (own.get(k) === me && me !== undefined) return table.stand();
    if (me === undefined) table.sit(s);
    map.set(`pick-${s}`, { user: user.id, k, at: Date.now() });
  };
  const card = game?.cards[me];
  const drawn = game?.drawn ?? [];
  const over = !!game && game.turn === null;
  const { volume } = useVolume();
  const { aloud, setAloud } = useReadAloud();

  // everyone sees the cage turn for a number drawn by a tap (one brought up by
  // the crank they saw turned already) and hears its balls
  // clack, then the one that rolls out (the 3D cage by itself, unless it's
  // out of sight and so still), read out where this device does:
  // till then it's shown nowhere (`shown`), not for a number that came with
  // the game
  const tok = useTok();
  useHeard(
    game?.last,
    (last) => {
      if (last.kind !== "draw") return;
      const still = !GL || document.hidden;
      const wait = last.spin || 0;
      if (still)
        for (let ms = CLACK_MS; ms < wait; ms += CLACK_MS) setTimeout(tok, ms);
      setTimeout(() => {
        if (still) tok();
        if (aloud) say(String(last.number), volume);
      }, wait);
    },
    tok,
  );
  const drawnAt = useChangedAt(drawn.length, table.live);
  // when it's out: `drawnAt` and its spin
  const outAt = drawnAt && drawnAt + (game?.last.spin || 0);
  const rolling = Date.now() < outAt;
  useWake(rolling ? outAt : null);
  const shown = rolling ? drawn.slice(0, -1) : drawn;

  // your covers, yours to change: on and off, a number drawn or not; a
  // bot's, every number that's out
  const records = seats.map((u, s) => {
    const rec = recordOf(map, game, s);
    return u?.bot ? { ...rec, n: shown } : rec;
  });
  const coverIt = (n) => {
    const rec = records[me];
    map.set(`marks-${me}`, {
      ...rec,
      id: game.id,
      n: rec.n.includes(n) ? rec.n.filter((x) => x !== n) : [...rec.n, n],
    });
  };
  // a call, said to everyone through your record (a check on every page),
  // why it's wrong on yours alone (Check); a prize to the game. Not while a
  // ready check holds the table (act says so).
  // shortcut: a call and a draw written at the same moment keep only one
  // (the game is one key) and the caller calls again; the prize through
  // the caller's own record too, once players report losing one
  const callFrom = (s) => {
    if (table.check.open) return table.act(game);
    const rec = records[s];
    const next = call(game, s, rec.n);
    map.set(`marks-${s}`, {
      ...rec,
      id: game.id,
      call: { k: (rec.call?.k ?? 0) + 1, prize: next ? next.last.prize : null },
    });
    if (next) table.act(next);
  };
  const shout = () => callFrom(me);
  // a bot this page plays with something to call
  const caller =
    game && !table.check.open
      ? seats.findIndex((u, s) => table.runs(u) && call(game, s, shown))
      : -1;
  const callIt = useRef(null);
  callIt.current = () => callFrom(caller);
  useEffect(() => {
    if (caller < 0) return;
    const wait = Number(botPace() ?? CALLS_MS);
    const timer = setTimeout(() => callIt.current(), wait);
    return () => clearTimeout(timer);
  }, [caller, game?.id, game?.prizes.length]);

  // each call seen made, checked on every page: the caller's card shown,
  // a prize clapped, tombala cheered under confetti, a wrong call "awww"ed,
  // read out where this device does; not the ones made before the page
  // came. Shown till the next number, or a tap.
  const roundEnd = useRoundEnd();
  const [cheer] = useSound(cheering, { volume: 0.5 * volume });
  const [checks, setChecks] = useState([]);
  const [check] = checks;
  // a prize's stays up CHEER_MS, whatever's tapped, drawn or called; a call
  // made meanwhile has its turn after
  const [cheered, setCheered] = useState(false);
  useEffect(() => {
    const won = check && check.prize !== null;
    setCheered(!!won);
    if (!won) return;
    const timer = setTimeout(() => {
      setCheered(false);
      setChecks((list) => (list.length > 1 ? list.slice(1) : list));
    }, CHEER_MS);
    return () => clearTimeout(timer);
  }, [check]);
  const calls = records.map((r) => r.call?.k ?? 0);
  const heard = useRef(null);
  useEffect(() => {
    const was = heard.current;
    heard.current = { id: game?.id, calls };
    // not those that came with the game, a saved one's
    if (!game || was?.id !== game.id) return;
    calls.forEach((k, s) => {
      if (k <= was.calls[s]) return;
      const { prize } = records[s].call;
      const next = { seat: s, prize, id: game.id, at: game.drawn.length };
      setChecks((list) => (cheered ? [...list, next] : [next]));
      if (prize === PRIZES.length - 1) cheer();
      else roundEnd(prize !== null);
      if (aloud) say(`${nameAt(table, s)}: ${verdict(prize)}`, volume);
    });
  }, [calls.join(), game?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const checking =
    check?.id === game?.id && (cheered || check?.at === drawn.length)
      ? check
      : null;
  // the crank (crank.js), one for the page; a number `up` by it drawn, or
  // by a tap any, the one waiting in its holder first
  const [crank] = useState(newCrank);
  const drawIt = (up) => {
    const why = whyNotDraw(game);
    if (why) tell(why);
    else {
      const spin = up ? 0 : spinFor(Date.now() - outAt, gap);
      table.act(draw(game, me, up ?? crank.pick ?? undefined, spin));
    }
  };

  // a number's digits typed cover it, as a tap does: two at once, or one
  // and a pause
  const typed = useRef({ text: "", timer: null });
  const latest = useRef(null);
  latest.current =
    card &&
    ((n) => {
      if (card.rows.flat().includes(n)) coverIt(n);
      else tell(`${n} isn't on your card`);
    });
  useEffect(() => {
    const now = typed.current;
    const onKey = (e) => {
      const go = latest.current;
      if (!go || !/^\d$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey)
        return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]"))
        return;
      e.preventDefault();
      clearTimeout(now.timer);
      now.text += e.key;
      const done = () => {
        const n = Number(now.text);
        now.text = "";
        latest.current?.(n);
      };
      if (now.text.length === 2) done();
      else now.timer = setTimeout(done, DIGIT_MS);
    };
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      clearTimeout(now.timer);
    };
  }, []);

  // the cage: a number drawn (a tap, or its crank turned till a ball
  // drops in the holder and is brought to the top). Its crank
  // turns for fun as well, live everywhere, drawing nothing, when there's
  // nothing to draw; not while the cage turns by itself
  const start = !game && table.start;
  const next = over && table.deal;
  const canDraw = me !== undefined && game && !over && !rolling;
  const playing = game && !over;
  useKey("n", start || next);
  useKey("d", canDraw ? () => drawIt() : null);
  // the crank turned here, sent through the room's awareness: { deg, pick },
  // null once it's stopped with nothing in the holder
  const aware = useWebRtc(roomId, {
    signaling: signalingServers,
    peerOpts,
  }).awareness;
  const turn = useRef(null);
  const run = useRef(null);
  const sent = useRef(0);
  const send = (done) => {
    sent.current = performance.now();
    const { angle: deg, pick } = crank;
    aware.setLocalStateField(
      "crank",
      done && pick === null ? null : { deg, pick },
    );
  };
  const at = useRef();
  at.current = {
    rolling,
    choose: () =>
      canDraw && Date.now() - outAt >= gap * 1000 ? anyLeft(game) : null,
    drawIt,
  };
  const turnOn = (deg) => {
    if (at.current.rolling) return;
    const had = crank.pick;
    crank.near = true;
    const up = turnBy(crank, deg, () => at.current.choose());
    moved(crank);
    if (up !== null) {
      made("crank");
      at.current.drawIt(up);
    }
    if (crank.pick !== had || performance.now() - sent.current > CRANK_MS)
      send();
  };
  const stopRun = () => {
    cancelAnimationFrame(run.current);
    run.current = null;
  };
  useEffect(() => {
    const onChange = ({ added, updated }) => {
      if (turn.current || run.current || at.current.rolling) return;
      for (const id of [...added, ...updated]) {
        const theirs = aware.getStates().get(id)?.crank;
        if (id === aware.clientID || !theirs) continue;
        crank.near = false;
        crank.angle = nearest(theirs.deg, crank.angle);
        crank.pick = theirs.pick;
        moved(crank);
      }
    };
    aware.on("change", onChange);
    return () => {
      aware.off("change", onChange);
      aware.setLocalStateField("crank", null);
      stopRun();
    };
  }, [aware]); // eslint-disable-line react-hooks/exhaustive-deps
  // a number out, or a game begun: nothing in the holder, the balls to mix
  // again; a tap's, once the cage has turned for it, that ball picked up on
  // its last way through them
  useEffect(() => {
    let frame;
    if (rolling && !STILL) {
      stopRun();
      crank.near = true;
      const [from, began] = [crank.angle, performance.now()];
      const { spin } = game.last;
      const to = stopAt(from, Math.round(spin / TURN_MS));
      const go = (now) => {
        const t = Math.min(Math.max(now - began, 0) / spin, 1);
        crank.angle = from + (to - from) * ease(t);
        if (crank.angle > to - 180) crank.pick = drawn.at(-1);
        moved(crank);
        if (t < 1) frame = requestAnimationFrame(go);
      };
      go(began);
    }
    const settle = () => {
      if (rolling) crank.angle = stopAt(crank.angle, 0);
      crank.pick = null;
      crank.from = crank.angle;
      if (!turn.current && !run.current) send(true);
      moved(crank);
    };
    if (!rolling) settle();
    return () => {
      cancelAnimationFrame(frame);
      if (rolling) settle();
    };
  }, [drawn.length, rolling]); // eslint-disable-line react-hooks/exhaustive-deps
  // where a pointer is by the crank, as crank.js's hand is: the 3D cage's
  // seen from the side (Cage3D's `handAt`), the flat one's to its right
  const handAt = (e) => {
    const cage = e.currentTarget.querySelector(".tm-cage");
    if (cage.handAt) return cage.handAt(e.clientX, e.clientY);
    const r = cage.getBoundingClientRect();
    const [fx, fy] = cage.dataset.axle.split(" ").map(Number);
    return [
      (e.clientY - r.top - r.height * fy) / (r.width * FLAT_ARM),
      (e.clientX - r.left - r.width * fx) / (r.width * FLAT_ARM),
    ];
  };
  const grab = (e) => {
    if (rolling) return;
    stopRun();
    turn.current = {
      x: e.clientX,
      y: e.clientY,
      hand: takeHold(handAt(e), crank.angle),
      then: e.timeStamp,
      speed: 0,
      moved: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const wind = (e) => {
    const h = turn.current;
    if (!h || h.cranked) return;
    h.moved ||= Math.hypot(e.clientX - h.x, e.clientY - h.y) > SLIP;
    if (!h.moved || rolling) return;
    const by = follow(h.hand, handAt(e));
    const ms = e.timeStamp - h.then;
    if (ms > 0) h.speed += (by / ms - h.speed) * Math.min(1, ms / 50);
    h.then = e.timeStamp;
    if (by) h.way = Math.sign(by);
    turnOn(by);
  };
  // let go, it runs on a little, or as far as brings up the ball it has; a turn, not a tap: the click that ends it
  // draws nothing more
  const release = (e) => {
    const h = turn.current;
    if (!h || h.cranked) return;
    turn.current = h.moved ? { cranked: true } : null;
    if (!h.moved) return;
    let speed = e.timeStamp - h.then > 80 || rolling || STILL ? 0 : h.speed;
    let then = performance.now();
    const go = (now) => {
      const ms = Math.max(now - then, 0);
      then = now;
      speed *= Math.exp(-ms / RUN_MS);
      const way = h.way ?? 1;
      const bringing = crank.pick !== null;
      if (bringing) speed = way * Math.max(Math.abs(speed), BRING);
      if (at.current.rolling || Math.abs(speed) < STOPPED) {
        run.current = null;
        send(true);
        return;
      }
      run.current = requestAnimationFrame(go);
      const left = bringing ? toTop(crank.angle, way) : Infinity;
      turnOn(way * Math.min(Math.abs(speed) * ms, left));
      if (bringing && crank.pick === null) speed = 0;
    };
    go(then);
  };
  const press = () => {
    if (turn.current?.cranked) turn.current = null;
    else if (canDraw) drawIt();
  };
  // once it's over, only for a share of the tombala
  const canCall = !!card && (!over || !!call(game, me, records[me].n));
  const shoutWord = t(
    game && aim(game) < PRIZES.length - 1 ? "Line!" : "Tombala!",
  );
  useKey("enter", canCall ? shout : null);
  // the board of all ninety over the table, a tap on the ball or B, where
  // it isn't in its place already (tombala.css leaves it off a small
  // screen); the tap on the ball that closes it closes it on the way down
  // (useDismiss), so its click, just after, leaves it closed
  const [board, setBoard] = useState(false);
  const pano = useRef(null);
  const closed = useRef(0);
  const closeBoard = () => {
    closed.current = performance.now();
    setBoard(false);
  };
  const off = () => !pano.current?.offsetParent;
  const tapBall = () => {
    if (off()) made("ball");
    setBoard((b) => !b && off() && performance.now() - closed.current > 500);
  };
  // someone's here to watch: the room's on a TV, or as good as
  const tv =
    !!game && [...table.here].some((id) => !seats.some((u) => u?.id === id));
  useEffect(() => {
    if (tv) made("tv");
  }, [tv]);
  useKey("b", game ? () => setBoard((b) => !b && off()) : null);

  const last = shown.at(-1);
  // a number seen drawn pops out; not one that came with the game
  const fresh = drawnAt > 0;
  const winners = over && game.winners;
  const party = checking?.prize === PRIZES.length - 1;
  const cage = <Cage left={ALL - drawn.length} crank={crank} />;
  return (
    <Table
      table={table}
      tips={[
        "crank",
        "tv",
        ...(me !== undefined && records[me].n.length ? ["peek"] : []),
        ...(shown.length > 1 && off() ? ["ball"] : []),
      ]}
      nameless
      mark={(s) => <Face seat={s} name={nameAt(table, s)} />}
      everyone={
        <>
          <label>
            <span>{t("Between two draws")}</span>
            <select
              value={gap}
              onChange={(e) => map.set("gap", Number(e.target.value))}
            >
              {GAPS.map((n) => (
                <option key={n} value={n}>
                  {t(`${n} s`)}
                </option>
              ))}
            </select>
          </label>
          {PRIZES.map((name, i) => (
            <label key={name}>
              <span>{t(`${name}'s reward`)}</span>
              <input
                type="text"
                value={rewards[i]}
                maxLength={REWARD}
                placeholder={t("None")}
                onChange={(e) => setReward(i, e.target.value)}
              />
            </label>
          ))}
        </>
      }
      device={
        <label>
          <span>{t("Read the numbers aloud")}</span>
          <input
            type="checkbox"
            checked={aloud}
            onChange={(e) => setAloud(e.target.checked)}
          />
        </label>
      }
    >
      {() => (
        <div
          className={`tm-table${me !== undefined ? " seated" : ""}${game && !over ? " playing" : ""}`}
          data-felt=""
        >
          <button
            className="tm-bag"
            aria-label={t("Draw a number")}
            // a crank to turn even with nothing to draw
            aria-disabled={!canDraw}
            onClick={press}
            onPointerDown={grab}
            onPointerMove={wind}
            onPointerUp={release}
            onPointerCancel={release}
          >
            {GL ? (
              <Suspense fallback={cage}>
                <Cage3D
                  out={shown}
                  crank={crank}
                  still={STILL}
                  volume={volume}
                />
              </Suspense>
            ) : (
              cage
            )}
            {canDraw && <kbd>D</kbd>}
          </button>
          <ol className="tm-prizes" data-felt="">
            {PRIZES.map((name, i) => {
              const p = game?.prizes[i];
              return (
                <li
                  key={name}
                  title={p?.seats.map((s) => nameAt(table, s)).join(", ")}
                  className={
                    p ? "taken" : playing && i === aim(game) ? "next" : ""
                  }
                >
                  <b>{t(name)}</b> <Reward text={rewards[i]} />
                  {p?.seats.map((s) => (
                    <Face key={s} seat={s} name={nameAt(table, s)} />
                  ))}
                </li>
              );
            })}
          </ol>
          <div className="tm-now" data-felt="">
            {winners ? (
              <p className="tm-said">
                {t(
                  `${winners.map((s) => nameAt(table, s)).join(" & ")} ${winners.length > 1 ? "win" : "wins"}!`,
                )}
              </p>
            ) : last ? (
              <>
                <button
                  className={`tm-ball${fresh ? " fresh" : ""}`}
                  key={shown.length}
                  aria-label={t("Numbers drawn")}
                  aria-expanded={board}
                  onClick={tapBall}
                >
                  {last}
                  <kbd>B</kbd>
                </button>
                <ol className="tm-recent">
                  {shown
                    .slice(-RECENT - 1, -1)
                    .reverse()
                    .map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                </ol>
              </>
            ) : !game && me === undefined && free >= 0 ? (
              // till you have one, or no seat's left
              <p className="tm-said tm-ask">{t("Pick a card to play")}</p>
            ) : (
              !start &&
              seats.some(Boolean) &&
              table.note && <p className="tm-said">{table.note}</p>
            )}
            {!game && !table.watching && table.moreBots && (
              <button
                className="tb-bot"
                aria-label={t("Add a bot")}
                title={t("Add a bot")}
                onClick={table.moreBots}
              >
                🤖
              </button>
            )}
            {start && (
              <button
                className="tm-start"
                aria-label={t("Start")}
                onClick={start}
              >
                {t("Start")}
                <kbd>N</kbd>
              </button>
            )}
            {next && (
              <NextTap className="tm-next" table={table} onClick={next} />
            )}
            {canCall && (
              <button
                className="tm-shout"
                aria-label={shoutWord}
                onClick={shout}
              >
                {shoutWord}
                <kbd>↵</kbd>
              </button>
            )}
          </div>
          {!game && (
            <Spread
              spread={spread}
              own={own}
              me={me}
              free={free >= 0}
              onPick={pickIt}
              table={table}
            />
          )}
          {playing && (
            <div className="tm-main" data-felt="">
              {card && (
                <div data-private="">
                  <Card card={card} marks={records[me].n} onCover={coverIt} />
                </div>
              )}
              <Pano shown={shown} last={last} ref={pano} />
            </div>
          )}
          {over && <Cards game={game} records={records} table={table} />}
          {board && last && (
            <Board shown={shown} last={last} onClose={closeBoard} />
          )}
          {checking && (
            <Check
              check={{ ...checking, marks: records[checking.seat].n }}
              game={game}
              name={nameAt(table, checking.seat)}
              mine={checking.seat === me}
              reward={checking.prize !== null && rewards[checking.prize]}
              onClose={() => cheered || setChecks([])}
            />
          )}
          {party && (
            <div className="tm-confetti" aria-hidden="true">
              {CONFETTI.map((style, i) => (
                <i key={i} style={style} />
              ))}
            </div>
          )}
        </div>
      )}
    </Table>
  );
}
