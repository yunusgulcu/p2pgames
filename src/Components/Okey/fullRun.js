import { useContext, useEffect, useRef } from "react";
import { useVolume } from "../../hooks/useStore";
import { playChime } from "../knock";
import { isFullRun } from "./melds";
import { reduced } from "./moves";
import { OkeyContext } from "./OkeyContext";

const APART_MS = 70;

// once the tiles on their way to the table (moves.js) have landed, or after
// three seconds whatever's in the air
function landed(then, tries = 60) {
  setTimeout(() => {
    const flying = document.querySelector(".flights [data-tile-id]");
    if (flying && tries) landed(then, tries - 1);
    else then();
  }, 50);
}

// An easter egg: a full run (isFullRun) lights up on the table tile by tile,
// with one soft chime, on every page there: once a meld (an okey swapped out
// of it, or a tile taken back and laid again, is the same one), and never
// for those there already as the page comes
export function useFullRun() {
  const { okeyState } = useContext(OkeyContext);
  const { volume } = useVolume();
  const seen = useRef(null);
  const { melds, okeyTile } = okeyState;
  const deal = `${okeyState.deal}/${okeyState.round}`;
  useEffect(() => {
    const first = !seen.current || seen.current.deal !== deal;
    const had = first ? new Set() : seen.current.ids;
    const fresh = [];
    (melds ?? []).forEach((meld, i) => {
      if (!isFullRun(meld, okeyTile)) return;
      const ids = meld.tiles.map((t) => t.id);
      if (!ids.some((id) => had.has(id))) fresh.push(i);
      ids.forEach((id) => had.add(id));
    });
    seen.current = { deal, ids: had };
    // (a round's first sight, from its start, has no melds)
    if (first || !fresh.length) return;
    // not undone as the table changes: it goes on through the next move
    landed(() => {
      playChime(volume);
      if (reduced()) return;
      for (const i of fresh) {
        const tiles = document.querySelectorAll(`[data-meld="${i}"] .tile`);
        tiles.forEach((el, k) =>
          el.animate(
            [
              { filter: "none" },
              {
                filter:
                  "brightness(1.15) drop-shadow(0 0 6px rgba(255, 213, 79, 1))",
              },
              { filter: "none" },
            ],
            { duration: 600, delay: k * APART_MS, easing: "ease-in-out" },
          ),
        );
      }
    });
  }, [deal, melds, okeyTile, volume]);
}
