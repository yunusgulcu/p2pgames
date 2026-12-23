import { useContext, useEffect, useRef } from "react";
import { OkeyContext } from "./OkeyContext";
import { canFlip, claimDiscard, flipTile, seatAt } from "./okey";
import { opened, useKey } from "../../hooks/useKey";
import {
  findNext,
  here,
  lower,
  show,
  useCursor,
  useCursorKeys,
} from "../../hooks/useCursor";

// Okey by keys, the way text is moved around (useCursor): the cursor over
// your rack's tiles and the melds, one stop each, a meld's only when
// there's something to do there (AmericanoTable); the piles keep their own
// keys (D draws, Board.jsx; T takes and C calls, Rack.jsx), the cursor
// going to the tile you got. A number jumps to your next tile showing it
// (0 for 10, with Shift 10 more: Shift+3 for 13), keeping what's picked, as every
// move does; X picks the tile under the cursor or lets it go, as a tap
// does, and Shift with a move adds the tiles it passes. L lays what's
// picked, wherever it lies (the rules sort it into melds); put down by
// Space, it lands side by side in the order picked. Enter
// throws the tile under the cursor (or the one carried) onto your pile and
// Shift+Enter onto the middle, to finish; F turns it over, a fake okey
// upside down. Not while the cursor's hidden, but for the piles' keys and
// L: Enter presses a button then. Escape takes back a discard or a take
// still waiting.
export function useKeyPlay() {
  const {
    okeyState,
    me,
    act,
    myHand,
    selected,
    select,
    toggleSelected,
    discardTile,
    finishGame,
    layMelds,
    waiting,
    dragged,
    spin,
    held,
    unhold,
  } = useContext(OkeyContext);
  const plays = !!me && okeyState.gameState === "play";
  // what the keys read as they're pressed
  const now = useRef();
  now.current = { hand: myHand(me), selected };
  // what was picked as a Shift selection started, which it adds to
  const before = useRef([]);
  useCursorKeys(plays, {
    start: () => `slot-${Math.max(0, myHand(me).findIndex(Boolean))}`,
    select: (specs, fresh) => {
      if (fresh) before.current = now.current.selected;
      const ids = specs.map((p) => p.tile?.id).filter(Boolean);
      const old = before.current;
      select([...old, ...ids.filter((id) => !old.includes(id))]);
    },
    clear: () => select([]),
  });

  // Escape takes back what waits: my claim, or my draw or discard held for
  // the others' time. A tile carried is put down first (useCursor, which
  // hears the key after this).
  const cancel = useRef();
  cancel.current = waiting?.claim
    ? () => act(claimDiscard, me, null)
    : (waiting || held) && unhold;
  // the hand as D or T was pressed, till the tile it brings shows
  const got = useRef(null);
  useEffect(() => {
    if (!plays) return;
    const onKey = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || opened()) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) {
        return;
      }
      if (e.key === "Escape") {
        if (!e.repeat && !useCursor.getState().lifted) cancel.current?.();
        return;
      }
      // by where it is, not what it types: Shift+1 is ! or a dead key
      const digit = /^Digit(\d)$/.exec(e.code)?.[1];
      if (digit) {
        const d = Number(digit);
        const n = (d || 10) + (e.shiftKey ? 10 : 0);
        e.preventDefault();
        const { lifted } = useCursor.getState();
        const to = findNext(
          "rack",
          (p) => p.tile?.rank === n && !lifted?.ids.includes(p.tile.id),
        );
        if (to) show(to);
      } else if (!e.repeat && !e.shiftKey && /^[dt]$/i.test(e.key)) {
        got.current = new Set(
          now.current.hand.filter(Boolean).map((t) => t.id),
        );
      }
    };
    const off = () => (got.current = null);
    // first, before D's and T's own (useKey) have moved anything: React
    // draws between one listener and the next
    addEventListener("keydown", onKey, true);
    addEventListener("pointerdown", off);
    return () => {
      removeEventListener("keydown", onKey, true);
      removeEventListener("pointerdown", off);
    };
  }, [plays]);
  // the next change after D or T: the cursor on the slot of what it
  // brought, a tile or a draw still waiting out the others' time (its ghost)
  useEffect(() => {
    const before = got.current;
    if (!before || !plays) return;
    got.current = null;
    const hand = myHand(me);
    const i =
      waiting?.slot >= 0 && !before.has(waiting.tile.id)
        ? waiting.slot
        : hand.findIndex((t) => t && !before.has(t.id));
    if (i >= 0) show(`slot-${i}`);
  }, [okeyState, waiting, plays, myHand, me]);

  // carried by keys, and gone meanwhile: a claim lost, a tile thrown by the
  // turn's timer, one from the melds once the turn's over
  useEffect(() => {
    const { lifted } = useCursor.getState();
    if (!lifted) return;
    // (won, it's in the inbox a moment before it's in my hand)
    const inbox = seatAt(okeyState, me).inbox ?? [];
    const mine = [
      ...myHand(me),
      ...inbox,
      waiting?.tile,
      waiting?.penalty?.tile,
    ];
    const still =
      lifted.tile.source === "table"
        ? okeyState.currentPlayer === me
        : lifted.ids.every((id) => mine.some((t) => t?.id === id));
    if (!still) lower();
  }, [okeyState, waiting, myHand, me]);

  // a menu or dialog has the keys (opened)
  const on = useCursor((s) => s.on) && plays;
  const at = () => here()?.tile ?? null;
  useKey(
    "x",
    on &&
      (() => {
        const tile = at();
        // what's carried stays as it was lifted
        if (tile && !useCursor.getState().lifted) toggleSelected(tile);
      }),
  );
  useKey(
    "f",
    on &&
      (() => {
        const tile = at();
        // a fake okey showing turns instead, as a right click does (Tile.jsx)
        if (tile?.rank === "👌" && !tile.hidden) spin(tile);
        else if (tile && canFlip(okeyState, me, tile))
          act(flipTile, me, tile.id);
      }),
  );
  // one tile, nobody carried it there, so it flies (moves.js)
  const toss = (to) => () => {
    const { lifted } = useCursor.getState();
    if (lifted?.ids.length > 1) return;
    const tile = lifted?.tile ?? at();
    if (!tile) return;
    useCursor.setState({ lifted: null });
    to(tile);
    dragged.current = null;
  };
  useKey("enter", on && toss((tile) => discardTile(me, tile)));
  useKey("shift+enter", on && toss(finishGame));
  useKey("l", plays && selected.length > 0 && layMelds);
}
