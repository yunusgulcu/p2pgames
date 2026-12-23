import useSound from "use-sound";
import { useVolume } from "../../hooks/useStore";
import dice from "../Backgammon/assets/dice.mp3";

// a die's dots, each number's places on its face, three by three
export const PIPS = {
  1: ["2/2"],
  2: ["1/1", "3/3"],
  3: ["1/1", "2/2", "3/3"],
  4: ["1/1", "1/3", "3/1", "3/3"],
  5: ["1/1", "1/3", "2/2", "3/1", "3/3"],
  6: ["1/1", "2/1", "3/1", "1/3", "2/3", "3/3"],
};

// ten throws of two dice on a board (OpenGameArt, CC0), each from its first
// hit: where each starts in dice.mp3, and how long it lasts, in ms
const THROWS = {
  0: [0, 1033],
  1: [1500, 1062],
  2: [3000, 732],
  3: [4500, 967],
  4: [6000, 1116],
  5: [7500, 971],
  6: [9000, 850],
  7: [10500, 1098],
  8: [12000, 1091],
  9: [13500, 959],
};

// one of the throws heard, at this device's sound level
export function useRattle() {
  const { volume } = useVolume();
  const [play] = useSound(dice, { volume: 0.5 * volume, sprite: THROWS });
  return () => play({ id: String(Math.floor(Math.random() * 10)) });
}
