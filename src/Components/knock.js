import { useCallback, useEffect, useRef } from "react";
import { useKey } from "../hooks/useKey";
import { made, muted } from "../hooks/useStore";
import { isDirect } from "../presence";
import "./knock.float.css";

// A knock on the table, at every table: two quick taps on the felt
// (`useKnockTaps`), or K, somewhere on it, heard by everyone at once (`useKnock`), from where it
// was: left or right of them, as they sit, and seen there (`showKnock`).

// Where on `me`'s table a knock is (x to their right, y away from them,
// each -1 … 1), made by seat `by` at (x, y) on their own screen. Seats go
// round the table in the order `players` lists them, the next one on your
// right (Okey's Board.jsx, Batak's); someone watching sees it as the first
// seat.
export function spotOf({ x, y, by }, players, me) {
  const ids = players.map((p) => p.id);
  const at = (id) => Math.max(0, ids.indexOf(id));
  const turn = ((at(by) - at(me) + ids.length) % ids.length) / ids.length;
  const a = turn * 2 * Math.PI;
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return {
    x: clamp(x * Math.cos(a) - y * Math.sin(a)),
    y: clamp(x * Math.sin(a) + y * Math.cos(a)),
  };
}

// how far right of `me` it's heard (-1 left … 1 right)
export const panOf = (k, players, me) => spotOf(k, players, me).x;

// A knock seen: two rings spreading on the felt of the table that listens
// for knocks (marked data-knocks), about where it was tapped, and nothing
// that says whose it was.
export function showKnock({ x, y }) {
  const felt = document.querySelector("[data-knocks]");
  if (!felt) return;
  // development: the rings drawn
  if (import.meta.env.DEV) {
    window.knockSpots = [...(window.knockSpots ?? []), { x, y }];
  }
  const r = felt.getBoundingClientRect();
  const mark = document.createElement("span");
  mark.className = "knock-mark";
  mark.style.left = `${r.left + ((x + 1) / 2) * r.width}px`;
  mark.style.top = `${r.top + ((1 - y) / 2) * r.height}px`;
  felt.append(mark);
  setTimeout(() => mark.remove(), 900);
}

// browsers let a page make sound only after a tap or a key: the first one
// readies it, so a knock from someone else can be heard (no page in tests)
let audio;
export const speaker = () => (audio ??= new AudioContext());
for (const type of ["pointerdown", "keydown"]) {
  globalThis.addEventListener?.(type, () => speaker().resume(), {
    once: true,
    capture: true,
  });
}

// the page's sound, or null till it may make any
export const ears = () => (audio?.state === "running" ? audio : null);

// a knuckle on wood, twice: a short click over a low thud
export function playKnock(pan, volume) {
  if (import.meta.env.DEV) window.knocks = [...(window.knocks ?? []), pan];
  if (!volume) return;
  speaker();
  audio.resume();
  const out = new StereoPannerNode(audio, { pan });
  out.connect(audio.destination);
  const { sampleRate } = audio;
  const noise = new AudioBuffer({ length: sampleRate * 0.03, sampleRate });
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  for (const delay of [0, 0.15]) {
    const t = audio.currentTime + delay;
    // a sound that comes in sharp and dies away over `length` seconds
    const fade = (peak, length) => {
      const gain = new GainNode(audio);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak * volume, t + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      gain.connect(out);
      return gain;
    };
    const thud = new OscillatorNode(audio);
    thud.frequency.setValueAtTime(180, t);
    thud.frequency.exponentialRampToValueAtTime(80, t + 0.1);
    thud.connect(fade(0.9, 0.14));
    thud.start(t);
    thud.stop(t + 0.15);
    const click = new AudioBufferSourceNode(audio, { buffer: noise });
    click
      .connect(
        new BiquadFilterNode(audio, { type: "bandpass", frequency: 1500 }),
      )
      .connect(fade(0.5, 0.03));
    click.start(t);
  }
}

// a soft bell, two notes a fifth apart (a full run at Okey, Okey/fullRun.js)
export function playChime(volume) {
  if (import.meta.env.DEV) window.chimes = (window.chimes ?? 0) + 1;
  if (!volume) return;
  speaker();
  audio.resume();
  for (const [i, frequency] of [880, 1320].entries()) {
    const t = audio.currentTime + i * 0.12;
    const gain = new GainNode(audio, { gain: 0.0001 });
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.15 * volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    const note = new OscillatorNode(audio, { frequency });
    note.connect(gain).connect(audio.destination);
    note.start(t);
    note.stop(t + 1.5);
  }
}

// A knock sent round as this page's presence (`awareness`), not the game,
// and heard once by every page already at the table, at this device's
// sound `volume`. `players`: the seats round the table, in order ({ id }),
// `me` the one this page hears as; `onKnock` as it knocks itself. The
// knock: knock(x, y), each -1 … 1.
export function useKnock(awareness, players, me, volume, onKnock) {
  // as this render has the table and the sound level
  const hear = useRef();
  hear.current = (k) => {
    const spot = spotOf(k, players, me);
    playKnock(spot.x, volume);
    showKnock(spot);
  };
  useEffect(() => {
    const heard = new Map(
      [...awareness.getStates()].map(([id, s]) => [id, s?.knock?.at]),
    );
    const onChange = ({ added, updated }) => {
      for (const id of [...added, ...updated]) {
        const k = awareness.getStates().get(id)?.knock;
        // a page that has just come keeps its last knock to itself
        const fresh = heard.has(id) && k && k.at !== heard.get(id);
        heard.set(id, k?.at);
        const by = awareness.getStates().get(id)?.user?.id;
        if (fresh && !muted(by) && isDirect(awareness, id)) hear.current(k);
      }
    };
    awareness.on("change", onChange);
    return () => awareness.off("change", onChange);
  }, [awareness]);
  const mine = useRef();
  mine.current = onKnock;
  const knock = useCallback(
    (x, y) => {
      made("knock");
      mine.current?.();
      awareness.setLocalStateField("knock", { x, y, by: me, at: Date.now() });
    },
    [awareness, me],
  );
  // -0.8 … 0.8: clear of the edges
  const any = () => Math.random() * 1.6 - 0.8;
  useKey("k", () => knock(any(), any()));
  return knock;
}

// two quick taps where `felt(target)` allows, off anything to pick up or
// press, knock on the table where they land: x and y from -1 to 1 across
// the element listening (its onPointerDown)
export function useKnockTaps(knock, felt) {
  const last = useRef(null);
  return (e) => {
    if (!felt(e.target)) return;
    const tap = { at: e.timeStamp, x: e.clientX, y: e.clientY };
    const before = last.current;
    last.current = tap;
    if (
      !before ||
      tap.at - before.at > 350 ||
      Math.hypot(tap.x - before.x, tap.y - before.y) > 30
    ) {
      return;
    }
    last.current = null;
    const r = e.currentTarget.getBoundingClientRect();
    knock(
      ((tap.x - r.left) / r.width) * 2 - 1,
      1 - ((tap.y - r.top) / r.height) * 2,
    );
  };
}
