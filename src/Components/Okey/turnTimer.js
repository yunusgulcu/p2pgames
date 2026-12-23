import { useTurnTimer } from "../../hooks/useTurnTimer";
import { awaited } from "./okey";
import * as bots from "./bot";

const waitedFor = (s) => {
  const id = s.gameState === "play" ? awaited(s) : null;
  return s.players.find((p) => p.id === id);
};

// Okey's turn timer (the ruleset's `turnSeconds`), out of time played as a
// bot would (bots.timeOut)
export function useOkeyTimer({
  awareness,
  states,
  okeyState,
  me,
  paused,
  setOkeyState,
}) {
  const total = okeyState.rules?.turnSeconds ?? 0;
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
      const next = bots.timeOut(okeyState, me);
      if (next) setOkeyState(next);
    },
  });
}
