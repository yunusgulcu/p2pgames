import { useEffect, useRef } from "react";
import { useVolume } from "./useStore";

const STILL_MS = 200;

// A new sound level, tried out: `play` once the slider's been still for a
// moment, not at every step on its way, nor as the page loads.
export function useSample(play) {
  const { volume } = useVolume();
  const level = useRef(volume);
  const latest = useRef(play);
  latest.current = play;
  useEffect(() => {
    if (level.current === volume) return;
    const timer = setTimeout(() => {
      level.current = volume;
      latest.current();
    }, STILL_MS);
    return () => clearTimeout(timer);
  }, [volume]);
}
