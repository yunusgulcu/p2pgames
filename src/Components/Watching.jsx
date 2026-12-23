import { useCallback, useEffect } from "react";
import { toast } from "react-hot-toast";
import { t } from "../i18n";
import { Confirm } from "./Confirm";
import "./watch.css";

// Watching a hand by its player's leave (useWatch, hooks/useWatch.js), as
// every table with hidden hands shows it.

// `seated`: this page plays, so it's asked: Accept or Decline, till
// answered. Returns `watchSeat(user)`, a tap on a player or their line in
// ⋯: watch them, if they've let you, or ask
export function useWatchAsks(watch, seated) {
  const asking = watch.requests.map((r) => r.id).join();
  useEffect(() => {
    if (!seated) return;
    for (const r of watch.requests) {
      const answer = (how) => () => {
        how(r.id);
        toast.dismiss(`watch-${r.id}`);
      };
      toast(
        <span className="watch-ask">
          <span>{t(`${r.name} wants to watch your hand`)}</span>
          <button onClick={answer(watch.accept)}>{t("Accept")}</button>
          <button onClick={answer(watch.decline)}>{t("Decline")}</button>
        </span>,
        {
          id: `watch-${r.id}`,
          duration: Infinity,
          className: "watch-plate",
        },
      );
    }
    // gone, or seated since: nothing left to answer
    return () => watch.requests.forEach((r) => toast.dismiss(`watch-${r.id}`));
  }, [asking, seated]); // eslint-disable-line react-hooks/exhaustive-deps
  return useCallback(
    (user) => {
      if (watch.allowed.includes(user.id)) return watch.see(user.id);
      watch.ask(user.id);
      toast(t(`Asked: ${user.name}`));
    },
    [watch],
  );
}

// ⋯'s lines for someone watching: a player asked here, then a tap to go
// from one who's let you to another. `players`: [{ id, name }]
export const WatchItems = ({ watch, watchSeat, players, then }) =>
  players.map((p) =>
    watch.sees === p.id ? (
      <button key={p.id} onClick={then(watch.stop)}>
        {t(`Stop watching: ${p.name}`)}
      </button>
    ) : watch.allowed.includes(p.id) ? (
      <button key={p.id} onClick={then(() => watch.see(p.id))}>
        {t(`Watch: ${p.name}`)}
      </button>
    ) : (
      <button
        key={p.id}
        disabled={watch.asked.includes(p.id)}
        onClick={then(() => watchSeat(p))}
      >
        {t(
          watch.asked.includes(p.id)
            ? `Asked: ${p.name}`
            : `Ask to watch: ${p.name}`,
        )}
      </button>
    ),
  );

// and for a player: those they let watch, each sent off
export const WatcherItems = ({ watch, then }) =>
  watch.letting.map(({ id, name }) => (
    <button key={id} onClick={then(() => watch.end(id))}>
      {t(`No more watching for: ${name}`)}
    </button>
  ));

// A seat played meanwhile by someone let watch its hand: `to` ([{ id, name
// }]) those it can go to, `lend(id)`; `takeBack`, its player back; and
// `giveBack`, whoever plays it done with it (null where there's none)
export const LendItems = ({ to, lend, takeBack, giveBack, then }) => (
  <>
    {to.map(({ id, name }) => (
      <Confirm
        key={id}
        label={t(`Let ${name} play`)}
        onConfirm={then(() => lend(id))}
      />
    ))}
    {takeBack && <button onClick={then(takeBack)}>{t("I'm back")}</button>}
    {giveBack && (
      <button onClick={then(giveBack)}>{t("Give the seat back")}</button>
    )}
  </>
);
