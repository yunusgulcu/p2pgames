import { useVolume } from "../hooks/useStore";
import { speaker } from "./knock";

// A voice message: { type, secs, data }, its sound in base64, about 3 KB a
// second
export const SECS = 15; // the longest
// Opus first; a Safari that can't record it has the other
const TYPES = ["audio/webm;codecs=opus", "audio/mp4"];
const typeHere = () =>
  TYPES.find((type) => globalThis.MediaRecorder?.isTypeSupported(type));

export const canRecord = () =>
  !!globalThis.navigator?.mediaDevices?.getUserMedia && !!typeHere();

// one from another page, as it should be, or not one
export const isClip = (clip) =>
  TYPES.includes(clip?.type) &&
  clip.secs >= 0 &&
  clip.secs <= SECS + 1 &&
  typeof clip.data === "string" &&
  /^[A-Za-z0-9+/]+=*$/.test(clip.data);

const base64 = (blob) =>
  new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(reader.result.split(",")[1]);
    reader.onerror = fail;
    reader.readAsDataURL(blob);
  });

// Recording from now, the browser asking first if it hasn't: how many `secs`
// so far, and `stop`, which lets the microphone go and gives the clip. Throws
// if it isn't let.
export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = typeHere();
  const recorder = new MediaRecorder(stream, {
    mimeType: type,
    audioBitsPerSecond: 24000,
  });
  const parts = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  const ended = new Promise((done) => (recorder.onstop = done));
  recorder.start();
  const from = performance.now();
  const secs = () => Math.min(SECS, (performance.now() - from) / 1000);
  return {
    secs,
    async stop() {
      const long = secs();
      if (recorder.state !== "inactive") recorder.stop();
      await ended;
      stream.getTracks().forEach((track) => track.stop());
      return { type, secs: long, data: await base64(new Blob(parts)) };
    },
  };
}

// plays it as loud as this device's Sound is set, `done` once it's over or
// stopped, by what this gives. Through Web Audio, as the table's sounds: an
// iPhone ignores an <audio>'s own volume.
export function play({ type, data }, done) {
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const audio = new Audio(url);
  const out = speaker();
  out.resume();
  const loud = out.createGain();
  loud.gain.value = useVolume.getState().volume;
  const leave = useVolume.subscribe((s) => (loud.gain.value = s.volume));
  out.createMediaElementSource(audio).connect(loud).connect(out.destination);
  let over = false;
  const stop = () => {
    if (over) return;
    over = true;
    audio.pause();
    leave();
    loud.disconnect();
    URL.revokeObjectURL(url);
    done();
  };
  audio.onended = stop;
  audio.onerror = stop;
  audio.play().catch(stop);
  return stop;
}
