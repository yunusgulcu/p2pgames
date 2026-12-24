import { useTurnTimer } from "../../hooks/useTurnTimer";
import { awaited, discardTile, standUp } from "./okey";
import * as bots from "./bot";
import { PUBLIC_SECONDS, giveUp, inPublic } from "../../publicRooms";

const waitedFor = (s) => {
  const id = s.gameState === "play" ? awaited(s) : null;
  return s.players.find((p) => p.id === id);
};

// Okey's turn timer (the ruleset's `turnSeconds`), out of time played as a
// bot would (bots.timeOut), or with `discard`, the tile they'd just thrown
export function useOkeyTimer({
  awareness,
  states,
  okeyState,
  me,
  paused,
  discard,
  setOkeyState,
}) {
  const total =
    okeyState.rules?.turnSeconds || (inPublic() ? PUBLIC_SECONDS : 0);
  const seat = waitedFor(okeyState);
  const key =
    total && seat && !seat.user?.bot
      ? `${okeyState.deal}.${okeyState.discards ?? 0}.${seat.id}`
      : null;
  return useTurnTimer({
    awareness,
    states,
    total,
    key,
    page: seat?.userKey,
    mine: !!key && seat.id === me,
    alone:
      states.size <= 1 &&
      okeyState.players.some((p) => p.user && !p.user.bot && p.id !== me),
    paused,
    move: () => {
      const thrown = discard && discardTile(okeyState, me, discard);
      const next =
        thrown && typeof thrown === "object"
          ? thrown
          : bots.timeOut(okeyState, me);
      if (next) setOkeyState(next);
    },
    idle: inPublic()
      ? () =>
          giveUp(() => {
            const next = standUp(okeyState, me);
            if (next) setOkeyState(next);
          })
      : undefined,
  });
}
