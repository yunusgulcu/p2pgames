import { useEffect } from "react";

// A piece picked up, seen lifted by everyone in the room. `at`: where the
// piece this page's player picked is, as the rules count it, null for none.
// It travels as the page's presence (awareness), once as it's picked and
// once as it's put back, never where the pointer is; and it's for the game
// as it stands (`play`), so a move made leaves nothing held.
// Returns where the piece someone else holds is, or null.
export function useHolds({ awareness, states, game }, at) {
  const play = game && `${game.id}/${game.last.n}`;
  const holds = at === null ? null : play;
  useEffect(() => {
    awareness.setLocalStateField("holds", holds && { at, play: holds });
  }, [awareness, at, holds]);
  const theirs = [...states].find(
    ([id, s]) => id !== awareness.clientID && play && s?.holds?.play === play,
  );
  return theirs?.[1].holds.at ?? null;
}
