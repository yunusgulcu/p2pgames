import { useCallback, useSyncExternalStore } from "react";

// the four of a set of tiles, then those the "More colours" twist adds
// (rulesets.js), in the order it adds them
export const colors = ["red", "black", "blue", "yellow", "green", "purple"];
export const colorMap = {
  red: "#FF0000",
  black: "#000000",
  blue: "#1E90FF",
  yellow: "#FFA500",
  green: "#2E7D32",
  purple: "#9C27B0",
};

// a symbol per colour under the number, so no colour relies on hue alone
export const symbols = {
  red: "♥",
  black: "♠",
  blue: "♦",
  yellow: "♣",
  green: "▲",
  purple: "★",
};

// one colour per seat, apart from the tiles' colours
export const seatColors = {
  1: "#00897b",
  2: "#7e57c2",
  3: "#e65100",
  4: "#d81b60",
  5: "#6d4c41",
  6: "#558b2f",
  7: "#3949ab",
  8: "#546e7a",
  // past Okey's eight, for Tombala's seats (Table/Face.jsx)
  9: "#c0ca33",
  10: "#0288d1",
  11: "#8d6e63",
  12: "#ad1457",
};

// a phone or tablet held upright (rack.css has the same query): the rack in three lines
// of ten, the piles over it and the buttons in a row along the top
export const UPRIGHT = "(orientation: portrait) and (max-width: 1100px)";
export const useUpright = () => useMedia(UPRIGHT);

// a screen with room for a table in full: its rail, the seats round it, each
// hand and bet before them (Table/big.css); smaller ones have the simple one
export const useBig = () =>
  useMedia(
    "(min-width: 1101px) and (min-height: 600px) and (orientation: landscape)",
  );

// whether the screen is as a CSS media query says, now and as it changes
export const useMedia = (query) =>
  useSyncExternalStore(
    useCallback(
      (on) => {
        const q = matchMedia(query);
        q.addEventListener("change", on);
        return () => q.removeEventListener("change", on);
      },
      [query],
    ),
    () => matchMedia(query).matches,
  );
