import useSound from "use-sound";
import bell from "../Components/Okey/assets/bell.mp3";
import { useVolume } from "./useStore";

// the bell that calls you: your turn at Okey, a ready check at every table;
// at this device's sound level
export function useBell() {
  const { volume } = useVolume();
  const [play] = useSound(bell, { volume: 0.1 * volume });
  return play;
}
