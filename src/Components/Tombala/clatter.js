import { ears } from "../knock";
import balls from "./assets/balls.wav";

// What tombala's cage sounds like: each hit in it heard as it happens
// (drum.js's `hits`), on a ball or the wires, as one of a ping pong ball's
// bounces: balls.wav, TAKES of them end to end, cut from Freesound's 444372
// by cj_ascoli (CC0). The ball drawn lands in the stand's brass cup with a
// bounce and the cup's ring over it.
const TAKES = 10;
// [a note in Hz, how loud, how long it rings in seconds]
const RING = [
  [2350, 0.14, 0.13],
  [4700, 0.06, 0.07],
];
const RING_LONG = 0.7;
// a hit this fast (a ball's fall from the top of the cage) is as loud as any
const LOUDEST = 14;
// the most heard of one frame's hits, the hardest, and what they're spread
// over, in seconds: together they'd be one thump
const MOST = 5;
const FRAME = 1 / 60;
// a take at its loudest, among as many as sound at once
const LEVEL = 1;

// how loud, 0 … 1, what's heard of a frame's `hits` (how fast each): the
// hardest
export const heardOf = (hits) =>
  hits
    .map((v) => Math.min(v / LOUDEST, 1) ** 1.4)
    .sort((a, b) => b - a)
    .slice(0, MOST);

// the takes fetched with the cage, decoded once the page may make sound;
// none if they never came
const file =
  globalThis.window &&
  fetch(balls)
    .then((r) => r.arrayBuffer())
    .catch(() => null);
let bank;
function open(audio) {
  if (bank?.audio === audio) return bank;
  // held under what many at once would add up to
  const out = new DynamicsCompressorNode(audio, {
    threshold: -6,
    ratio: 12,
    attack: 0.001,
    release: 0.08,
  });
  out.connect(audio.destination);
  bank = { audio, out, takes: null };
  file
    .then((bytes) => bytes && audio.decodeAudioData(bytes.slice(0)))
    .then((takes) => (bank.takes = takes ?? null))
    .catch(() => {});
  return bank;
}

function bounce(audio, loud, wait) {
  const { out, takes } = open(audio);
  if (!takes) return;
  const long = takes.duration / TAKES;
  const hit = new AudioBufferSourceNode(audio, {
    buffer: takes,
    playbackRate: 0.9 + Math.random() * 0.2,
  });
  hit.connect(new GainNode(audio, { gain: loud })).connect(out);
  hit.start(
    audio.currentTime + wait,
    Math.floor(Math.random() * TAKES) * long,
    long,
  );
}

// a frame's hits heard, at this device's sound `volume`
export function clatter(hits, volume) {
  const audio = volume && hits.length && ears();
  if (!audio) return;
  for (const loud of heardOf(hits))
    bounce(audio, LEVEL * loud * volume, Math.random() * FRAME);
}

// the ball drawn, into a brass cup
export function ting(loud, volume) {
  const audio = volume && ears();
  if (!audio) return;
  bounce(audio, LEVEL * loud * volume, 0);
  const t = audio.currentTime;
  for (const [frequency, level, ring] of RING) {
    const gain = new GainNode(audio, { gain: 0 });
    gain.gain.setValueAtTime(level * loud * volume, t);
    gain.gain.setTargetAtTime(0, t, ring);
    const note = new OscillatorNode(audio, { frequency });
    note.connect(gain).connect(open(audio).out);
    note.start(t);
    note.stop(t + RING_LONG);
  }
}
