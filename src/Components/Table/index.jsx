import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import useSound from "use-sound";
import { toast } from "react-hot-toast";
import { useTestGame } from "../../hooks/useTestGame";
import { useAwareness, useDoc, useMap, useWebRtc } from "../../vendor/y-react";
import {
  made,
  useAuthStore,
  useFacing,
  useKeyHints,
  useVolume,
} from "../../hooks/useStore";
import { MOD, useKey } from "../../hooks/useKey";
import {
  useReadyCheck,
  useRollOrder,
  useTogether,
  WAIT_READY,
} from "../../hooks/useRoom";
import RollFor from "../RollFor";
import { useBell } from "../../hooks/useBell";
import { useTurnNotice } from "../../hooks/useNotice";
import { order, useRoll } from "../../hooks/useRoll";
import { useSample } from "../../hooks/useSample";
import ReadyCheck from "../ReadyCheck";
import StartRoll from "../StartRoll";
import Hint from "../Hint";
import Drawing, { DrawItems } from "../Drawing";
import { signalingServers, peerOpts } from "../../constants";
import { Confirm, Pick } from "../Confirm";
import { usePlaying } from "../HowToPlay";
import { PLAYS } from "../Menu";
import { SavedGames, useAutoSave } from "../Saves";
import { seatSaved } from "../seatSaved";
import Settings from "../Settings";
import { useTitles } from "../Stats/Awards";
import { gameOf } from "../Stats/history";
import { useRecord } from "../Stats/store";
import { decodeSave } from "../saveCode";
import { t } from "../../i18n";
import { useHeld } from "../../hooks/lastRoom";
import { atTable, firstAt, useNewVersion } from "../../version";
import { RoomHeard, useAutoSit } from "../../hooks/useAutoSit";
import { useKnock, useKnockTaps } from "../knock";
import Talk, { TalkButton, talks, useTalkTips } from "../Talk";
import { ScoreSheet } from "../ScoreSheet";
import { tint } from "./Face";
import { LENGTHS, inMatch, matchOver, toWin } from "./match";
import tok from "./assets/tok.mp3";
import applause from "../Okey/assets/finish.mp3";
import cheer from "../Okey/assets/won.mp3";
import awww from "./assets/aww.mp3";
import "./table.css";
import "./table.float.css";
import "./plate.css";
import { botName } from "../botName";
import { botPace } from "../../utils/botPace";
import { useChangedAt } from "../../hooks/useChangedAt";
import { useWake } from "../../hooks/useWake";
export { useChangedAt };
import "./top.float.css";
import { useMedia } from "../Okey/constants";
import DotsMenu from "../DotsMenu";
import { useGone } from "../../hooks/useGone";
import {
  PUBLIC_SECONDS,
  giveUp,
  inPublic,
  shown as inName,
} from "../../publicRooms";
import ReportItem from "../ReportItem";
import { fair } from "../fair";
import TurnTime from "./TurnTime";
import { useWatch } from "../../hooks/useWatch";
import { useTurnTimer } from "../../hooks/useTurnTimer";
import { LendItems, WatchItems, WatcherItems, useWatchAsks } from "../Watching";
import TopRow from "../TopRow";
import "./layer.float.css";

// whether hands come by themselves: not in the e2e, but for a test that asks
const comes = () => import.meta.env.MODE !== "e2e" || !!sessionStorage.autoNext;
// what a turn's time can be, 0 for none
const TURN_SECONDS = [0, 30, 60, 90, 120, 180];

// A table in the room, for a game played in turns (Backgammon, Go,
// TicTacToe for two, Batak for four; Tombala, as many as come, whose
// players draw and call when they like): its own Yjs map, `name`, with a
// `seat-0`, `seat-1`… for each of `sides`, who plays each, each written
// by whoever sits or stands, and `game`, the rules' state, written by the player to move, or by its hosts for a
// new game. Only one player moves at a time, so one key holds the whole
// game. A seat played by someone its player let watch, meanwhile (⋯, Let …
// play), is theirs with `away` and `awayName`, its player's: the game, its
// score and its name stay its player's. A game's state has `turn`, the seat to move, `winner` ({ seat })
// once one's won (or `winners`, the seats, when several win: Batak's
// defenders), and `score`, carried over by `newGame(prev, ids, mode)`
// while the same two sit. `sides`: what the seats are called, white and
// black. Players new to each other roll for who starts (hooks/useRoll.js),
// `newGame`'s fourth: { starter, dice }, a die a seat; where one side always
// starts (Go, Checkers), the winner of the roll takes it, and `swaps(mode)`
// has the two change sides for each next game, so each starts in turn.
// The way it's played, `mode` in the map (`first` till one's
// picked), is picked in the site's menu (Menu.jsx), or Go's board size in
// its ⋯ (`setMode`), by those seated while no game is in play (`idle`), or
// by anyone while nobody sits: before a player's first move (`touched`),
// it deals again; once a game's over, the next one.
// `bot`: the game's, { play(state, seat): its move, the next state, or a
// promise of it (Word tiles' waits for its words); wait(state): ms before
// it, 900 when not given }. Each game dealt has an `id`, as it's kept on
// the device (Saves.jsx). `options`: a game played in hands (Batak),
// `hand`: { over(state): one's over, the next to deal; next(state): its
// deal, after(state): ms after which that comes by itself, where it does
// (⋯ → Settings) }; a table that waits to start (`lobby`, Batak's):
// a full table deals only at a player's Start (`start`), and a new game
// goes back to that. `min`: the players a table plays with,
// its seats not all taken (Tombala's), every seat when not given.
// `turns`: false where nobody starts (Tombala's), and `sits` where whoever
// comes sits down by themselves all the same (does.js). For two, the players may
// play a match (match.js), its length `match` in the map, but not where
// the score isn't the games won (`matches`, Carrom's); `points(mode)`:
// where it's played to points (Backgammon's).
// `timeOut(game, seat)`: the move made for a turn out of its time (⋯ →
// Settings, none at first), the game's bot's when not given. `holds(game, seat)`: where
// hands are hidden, whether a seat has one in this game, which someone who
// hasn't may ask to watch (Watching.jsx). `aside`: what each seat's own page
// writes beside the game, `<aside>-<seat>` in the map (Tombala's marks), kept
// with a saved one. `carries`: at a table that waits to start, the next game
// carries on from the last one, its score or whose turn it is to start, kept
// under `done` meanwhile. `closeSeat(game, seat)`: the game without a seat
// closed in it (⋯), where more than two play, and `joinSeat(game, seat, id)`,
// with one more in it, level with whoever's last, or nothing where it can't
// be.
// `shows(last)`: how long a play goes on on the board, in ms (a die still
// rolling, a piece on its way): till it's done it's still its player's turn
// for everyone (`shown`, the game as the table says it), nobody's to play.
export function useTable(
  name,
  newGame,
  sides,
  first,
  bot,
  {
    hand,
    lobby,
    min = sides.length,
    turns = true,
    sits = turns,
    points = () => false,
    matches = sides.length === 2,
    timeOut = turns ? bot.play : null,
    holds,
    swaps,
    aside,
    carries,
    closeSeat,
    joinSeat,
    shows,
  } = {},
) {
  const { roomId } = useParams();
  const provider = useWebRtc(roomId, { signaling: signalingServers, peerOpts });
  const { states, localID, setLocalState } = useAwareness(provider.awareness);
  const currentUser = useAuthStore((s) => s.currentUser);
  useMap(name); // re-render on every change
  const map = fair(useDoc().getMap(name), name);
  // a public room's way to play is its name's
  const base = inPublic()?.mode ?? first;
  // each seat its own key, so two sitting down at once both stay
  const seats = sides.map((_, i) => inName(map.get(`seat-${i}`) ?? null));
  const game = map.get("game") ?? null;
  const { facing, setFacing } = useFacing();
  const live = !!game || seats.some(Boolean);
  const playedAt = useChangedAt(game?.last.n, live);
  const doneAt = game && playedAt && shows ? playedAt + shows(game.last) : 0;
  const showing = Date.now() < doneAt;
  useWake(showing ? doneAt : null);
  const shown = showing
    ? { ...game, turn: game.last.seat, winner: null, winners: null }
    : game;

  // the seats this page plays: one, or more on one device, taking turns
  const mine = seats.flatMap((u, i) => (u?.id === currentUser.id ? [i] : []));
  const seated = mine.length > 0;
  const both = mine.length > 1;
  // a seat of yours someone plays meanwhile: yours to see, and take back
  const lent = seats.findIndex((u) => u?.away === currentUser.id);
  // a hand watched by its player's leave, by those without one in the game
  // in play
  const watch = useWatch(
    holds ? provider.awareness : null,
    states,
    currentUser,
  );
  const watchSeat = useWatchAsks(watch, seated);
  const has = (i) => !!game && game.turn !== null && !!holds?.(game, i);
  const inGame = mine.some(has);
  // playing for the one they watched, they go back to watching after
  const own = mine.some((i) => has(i) && !seats[i].away);
  useEffect(() => {
    if (own && watch.sees) watch.stop();
  }, [own, watch.sees]); // eslint-disable-line react-hooks/exhaustive-deps
  // the seat whose hand this page is shown, not its own: -1 for none
  const sees = inGame
    ? -1
    : lent >= 0
      ? lent
      : seats.findIndex((u) => u && u.id === watch.sees);
  // the board as your seat sees it, or the one you watch, else the first
  // seat's, for someone watching or playing both
  const near = both ? 0 : (mine[0] ?? Math.max(sees, 0));
  // a knock on the table (knock.js), heard from the seat this page sees from
  const { volume } = useVolume();
  const knock = useKnock(
    provider.awareness,
    sides.map((_, i) => ({ id: i })),
    near,
    volume,
  );
  const full = seats.filter(Boolean).length >= min;
  // no game in play: none yet, one over, or one no player has moved in yet
  // (a bot may have: a mode picked deals again)
  const idle = !game || game.turn === null || !!game.winner || !game.touched;
  // who deals and picks the mode: the players, or with a bot in each seat,
  // anyone watching them
  const bots = seats.every((u) => u?.bot);
  const hosts = seated || bots;
  const ids = seats.map((u) => u?.away ?? u?.id ?? null);

  const sit = (i) => map.set(`seat-${i}`, currentUser);
  // a seat left: free, or one played for someone meanwhile, theirs again
  const leave = (i) => {
    const { away, awayName } = seats[i];
    map.set(`seat-${i}`, away ? { id: away, name: awayName } : null);
  };
  // your seat to someone you let watch
  const lend = (id) => {
    const to = [...states.values()].find((s) => s?.user?.id === id)?.user;
    if (!to || mine.length !== 1 || seats[mine[0]].away) return;
    const { id: away, name: awayName } = currentUser;
    map.set(`seat-${mine[0]}`, { ...to, away, awayName });
  };
  // a move made. `since`: the play this turn began at, its time running from
  // there: a roll and each checker after it are one turn, a card is one of
  // its own even when its trick's taker leads next
  const put = (next) => {
    const now = map.get("game");
    const on = !hand && next.id === now?.id && next.turn === now.turn;
    const since = on ? (now.since ?? now.last.n) : next.last.n;
    map.set("game", { ...next, since });
  };
  const mode = map.get("mode") ?? base;
  // the next match's length
  const length = (matches && map.get("match")) || 0;
  // the game before the next one dealt
  const prev = game ?? (carries ? (map.get("done") ?? null) : null);
  const deal = (m = mode, rolled) =>
    map.doc.transact(() => {
      const same =
        m === (prev?.mode ?? base) &&
        ids.every((id, i) => prev?.players?.[i] === id);
      // those in the seats `from`, in that order, in the same seats from the
      // first, and so their colours: who's in each then
      const reseat = (from) => {
        const now = [...seats];
        from
          .toSorted((a, b) => a - b)
          .forEach((to, i) => {
            const u = seats[from[i]];
            // a bot's id is its seat's (addBot)
            now[to] = u.bot ? { ...u, id: `bot-${to}` } : u;
            map.set(`seat-${to}`, now[to]);
          });
        return now.map((u) => u?.away ?? u?.id ?? null);
      };
      const swap = () => reseat([1, 0]);
      let next;
      if (same && swaps?.(m) && game.last.kind !== "new") {
        const players = swap();
        const score = game.score.toReversed();
        next = newGame({ ...game, players, score }, players, m);
      } else if (rolled?.order) {
        // the turns go by the seats: sat down as they rolled
        const starter = Math.min(...rolled.order);
        next = newGame(prev, reseat(rolled.order), m, { starter });
      } else next = newGame(prev, ids, m, rolled);
      if (rolled && !rolled.order && next.turn !== rolled.starter)
        next = newGame(prev, swap(), m);
      map.delete("roll");
      next = inMatch(next, game, { length, points: points(m), same });
      map.set("game", { ...next, id: Math.random().toString(36).slice(2) });
    });
  // dealt, or by players new to each other, rolled for first
  const dealFirst = (m) =>
    turns && begin && !ids.every((id, i) => prev?.players?.[i] === id)
      ? begin(
          seats.flatMap((u, i) => (u ? [i] : [])),
          ranks,
        )
      : deal(m);
  // a new game: dealt, or at a table that waits to start, back to waiting
  const toStart = () =>
    map.doc.transact(() => {
      if (carries && game) map.set("done", game);
      map.set("game", null);
    });
  const again = () => (lobby ? toStart() : dealFirst());
  // with nobody seated, a game left on the board goes with it
  const empty = !seats.some(Boolean);
  const canMode = (hosts && idle) || empty;
  // a table that waits to start goes back to waiting, in the new mode
  const setMode = (m) => {
    map.set("mode", m);
    if (lobby) {
      if (game) toStart();
    } else if (full && idle) dealFirst(m);
    else if (empty && game) map.set("game", null);
  };

  // the match's length: before it starts, between games of none, and once
  // it's over, for the next. A game dealt and not begun is in it at once.
  const canMatch =
    matches &&
    canMode &&
    (!game?.match || !game.score.some(Boolean) || matchOver(game));
  const setMatch = (n) =>
    map.doc.transact(() => {
      map.set("match", n);
      if (!game || game.touched || game.score.some(Boolean)) return;
      const to = n && toWin(n, points(game.mode ?? base));
      map.set("game", { ...game, match: n, to });
    });

  // the first game starts once every seat's taken (or at a table that waits
  // to start, at its Start), dealt by one page, so
  // no hand shows only to be replaced as two pages deal at once: the page
  // of the first seated player here, or with bots in every seat, the
  // room's first page (as plays a bot whose page is gone, below)
  const here = new Set([...states.values()].map((s) => s?.user?.id));
  const firstHere = seats.findIndex((u) => u && !u.bot && here.has(u.id));
  // whoever played yours gone (a closed tab): yours again, but not by a
  // page that's the one offline
  const deserted = lent >= 0 && !here.has(seats[lent].id) && states.size > 1;
  useEffect(() => {
    if (!deserted) return;
    // not one still to be heard from, as after a reload of this page
    const timer = setTimeout(() => sit(lent), 3000);
    return () => clearTimeout(timer);
  }, [deserted]); // eslint-disable-line react-hooks/exhaustive-deps
  const heard = useContext(RoomHeard);
  // the seat for whoever comes next: one in the game nobody plays, else the
  // first empty
  const running = !!game && game.turn !== null;
  const empties = [...seats.keys()].filter((i) => !seats[i]);
  const nextSeat =
    empties.find((i) => running && game.players[i]) ?? empties[0];
  // in a public room (publicRooms.js) a bot plays only till someone comes:
  // the seat they had, or a bot's in the game, or the next, or any bot's
  const open = !!inPublic();
  const botAt = (is = () => true) =>
    [...seats.keys()].find((i) => seats[i]?.bot && is(game?.players[i]));
  const freeSeat = open
    ? ((running
        ? (botAt((id) => id === currentUser.id) ?? botAt(Boolean))
        : undefined) ??
      nextSeat ??
      botAt())
    : nextSeat;
  useAutoSit({
    seat: mine[0] ?? null,
    table: game?.id ?? null,
    // where a seat's taken some other way (Tombala's cards), not by itself
    ready: sits && (map.size > 0 || heard),
    kept: (i) => !!seats[i],
    pick: () => (lent < 0 ? freeSeat : null),
    sit,
  });
  const alone =
    states.size <= 1 &&
    seats.some((u) => u && !u.bot && u.id !== currentUser.id);
  const held = useHeld(alone);
  const dealer =
    !held &&
    (firstHere >= 0
      ? mine.includes(firstHere)
      : bots && localID === firstAt(states));
  useEffect(() => {
    if (!lobby && !game && !rolling && full && hosts && dealer) dealFirst();
  });

  // The next game, or hand, once every player has pressed for it, while
  // the room waits for everyone (hooks/useRoom.js): a press is for the game
  // as it stands, so a move since wipes it. Started by one page, the first
  // seated player's here (their first tab, by its key).
  const startsHere =
    !held &&
    firstHere >= 0 &&
    localID ===
      Math.min(
        ...[...states]
          .filter(([, s]) => s?.user?.id === seats[firstHere].id)
          .map(([id]) => id),
      );
  // the players waited for, never a bot, one away holding it up
  const need = seats.flatMap((u, i) =>
    u && !u.bot ? [{ key: i, here: here.has(u.id) }] : [],
  );
  // a ready check after a break (⋯): moves, bots and the next game wait
  const check = useReadyCheck({ map, need, mine, starts: startsHere });
  // the page that plays a bot: the one that seated it, or that one gone,
  // the room's first
  const runs = (u) =>
    !!u?.bot &&
    !held &&
    (atTable(states.get(u.runner)) ? u.runner : firstAt(states)) === localID;
  const [rollOrder] = useRollOrder();
  const ranks = sides.length > 2 && rollOrder;
  const [rolling, begin] = useRoll({
    map,
    who: turns && full ? ids.join() : null,
    keys: seats.flatMap((u, i) => (u ? [i] : [])),
    mine,
    bots: seats.flatMap((u, i) => (runs(u) ? [i] : [])),
    starts: firstHere >= 0 ? startsHere : dealer,
    hold: check.open,
    go: (roll, starter) =>
      deal(mode, {
        starter,
        dice: sides.map((_, i) => roll.dice[i]?.at(-1)),
        order: roll.ranked ? order(roll) : null,
      }),
  });
  // a player's move (a bot's is written by the bot's driver, below), not
  // while a ready check holds the table
  const act = (next) =>
    check.open
      ? tell(WAIT_READY)
      : next && !rolling && put({ ...next, touched: true });
  const together = useTogether({
    map,
    round: game && full ? `${game.id}/${game.last?.n}` : null,
    need,
    mine,
    starts: startsHere,
    hold: check.open,
    go: () => {
      const now = map.get("game");
      if (hand?.over(now)) put({ ...hand.next(now), touched: true });
      else again();
    },
  });
  // or by itself, once what it brought has been seen, all its players here
  const auto = map.get("byHand") !== true;
  const rest =
    auto &&
    comes() &&
    hand?.after &&
    game &&
    hand.over(game) &&
    full &&
    !check.open &&
    !rolling &&
    need.every((p) => p.here)
      ? hand.after(game)
      : null;
  useEffect(() => {
    if (!rest || !startsHere) return;
    const timer = setTimeout(() => {
      const now = map.get("game");
      if (now?.id === game.id && now.last.n === game.last.n && hand.over(now))
        put({ ...hand.next(now), touched: true });
    }, rest);
    return () => clearTimeout(timer);
  }, [rest, startsHere, game?.id, game?.last?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  // A bot sits in an empty seat, either or both, and plays its turns
  // through the same rules, played by the page that seated it (`runner`),
  // or while that one's gone, the room's first page; anyone not seated can
  // take its seat; named by a letter no one in the room has (botName.js)
  const addBot = (i) =>
    map.set(`seat-${i}`, {
      id: `bot-${i}`,
      name: botName([
        ...seats.map((u) => u?.name),
        ...[...states.values()].map((s) => s?.user?.name),
      ]),
      bot: true,
      runner: localID,
    });
  // the seat the next bot takes, where the players can be more or fewer
  const botSeat = bot && min < sides.length ? nextSeat : undefined;
  // into the game in play, one who isn't in it (`joinSeat`), or nothing
  const join = (i, id) =>
    running && !game.players[i] ? joinSeat?.(game, i, id) : undefined;
  const joined = mine.length === 1 && join(mine[0], ids[mine[0]]);
  // where strangers play, by themselves
  useEffect(() => {
    if (open && joined && !check.open && !rolling) act(joined);
  });
  useGone({
    provider,
    states,
    localID,
    gone: seats.flatMap((u, i) =>
      (u ? !u.bot && !here.has(u.id) : running && game.players[i]) ? [i] : [],
    ),
    replace: (gone) =>
      map.doc.transact(() => {
        for (const i of gone) {
          if (bot && running && game.players[i]) addBot(i);
          else map.set(`seat-${i}`, null);
        }
      }),
  });
  const moreBots = () => {
    const next = join(botSeat, `bot-${botSeat}`);
    if (next && check.open) return tell(WAIT_READY);
    map.doc.transact(() => {
      addBot(botSeat);
      if (next) act(next);
    });
  };
  // the seats that can be closed: the empty ones in the game, while two stay
  const closable =
    closeSeat && running && game.players.filter(Boolean).length > 2
      ? empties.filter((i) => game.players[i])
      : [];
  const up = game && !game.winner && game.turn !== null && seats[game.turn];
  useTurnNotice(!!up && mine.includes(shown.turn));
  // and the bell, as at Okey, heard for a turn that comes, not between two
  // on one device or at a hand's end. Dev-only window.turnBells counts them
  const ring = useBell();
  const called =
    !!up && !both && !rolling && mine.includes(shown.turn) && !hand?.over(game);
  useEffect(() => {
    if (!called) return;
    ring();
    if (import.meta.env.DEV) window.turnBells = (window.turnBells ?? 0) + 1;
  }, [called]); // eslint-disable-line react-hooks/exhaustive-deps
  const plays = runs(up);
  useEffect(() => {
    if (!plays || check.open || rolling) return;
    let off = false;
    const timer = setTimeout(
      async () => {
        // as it is now: a score reset since doesn't come back
        const now = map.get("game");
        // a hand's end, waiting for everyone: dealt by one page (above)
        if (together.waits && hand?.over(now)) return;
        if (now.turn !== null && !now.winner && seats[now.turn]?.bot) {
          const next = await bot.play(now, now.turn);
          if (next && !off && map.get("game") === now) put(next);
        }
      },
      Number(botPace() ?? bot.wait?.(game) ?? 900),
    );
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [plays, game?.id, game?.last.n, together.waits, check.open, !!rolling]); // eslint-disable-line react-hooks/exhaustive-deps

  // a turn's time: a player's own page counts it, their first tab
  const pageOf = (u) =>
    Math.min(
      ...[...states].filter(([, s]) => s?.user?.id === u.id).map(([id]) => id),
    );
  const turnSeconds =
    (timeOut && (open ? PUBLIC_SECONDS : map.get("turnSeconds"))) || 0;
  const timed = turnSeconds && up && !up.bot && !hand?.over(game);
  const page = timed ? pageOf(up) : null;
  const turnTime = useTurnTimer({
    awareness: provider.awareness,
    states,
    total: turnSeconds,
    key: timed ? `${game.id}.${game.since ?? game.last.n}` : null,
    page,
    mine: page !== null && page === localID,
    alone: alone || held,
    paused: check.open || !!rolling || showing,
    move: async () => {
      const now = map.get("game");
      const next = await timeOut(now, game.turn);
      if (next && map.get("game") === now) put({ ...next, touched: true });
    },
    idle: open ? () => giveUp(() => leave(game.turn)) : undefined,
  });

  // a newer build of the site, offered in ⋯
  const news = useNewVersion({
    states,
    setLocalState,
    deal: game?.id,
    free: !!game && !up,
  });

  // the game kept on this device once a move's been made in it, so a deal
  // nobody's played yet doesn't push out the last one kept; a kept one
  // played again at today's table (⋯ → Saved games, by its hosts, or
  // anyone's while nobody sits), its bots and players back in their seats
  // (seatSaved.js) and the table's mode to its (the game's own, Go's the
  // table's)
  const asides = seats.map((_, i) => (aside && map.get(`${aside}-${i}`)) ?? 0);
  const kept = useMemo(
    () =>
      game && {
        table: name,
        game,
        seats,
        mode: game.mode ?? mode,
        ...(aside && { asides }),
      },
    [game, ...seats, mode, ...asides], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const back = (s) =>
    seatSaved(
      s.seats.map((u, i) => {
        if (!u) return s.game.players[i] ? { id: null, seat: null } : null;
        // one played for its player meanwhile, theirs again
        const { away, awayName } = u;
        const seat = away ? { id: away, name: awayName } : u;
        return { id: seat.id, bot: u.bot, seat };
      }),
      seats.map((u, i) => u && { id: ids[i], bot: u.bot, seat: u }),
    );
  useAutoSave(
    name,
    (game?.last.kind !== "new" || asides.some((a) => a?.id === game.id)) &&
      kept,
    game?.id,
  );
  // every game played here recorded on the device, for the stats, with
  // who sits in each seat as it goes
  useRecord(
    game?.id,
    game && {
      ...game,
      seats: seats.map(
        (u, i) => u && { id: ids[i], name: u.awayName ?? u.name, bot: !!u.bot },
      ),
    },
    {
      kind: name,
      mode: game?.mode ?? mode,
      me: currentUser.id,
      // a seat of yours someone plays meanwhile is yours still
      seated: ids.includes(currentUser.id),
      over: !!game && (!!game.winner || game.turn === null),
    },
  );
  const play = (s) =>
    PLAYS.find((p) => p.game === name && p.mode === s.mode) ??
    PLAYS.find((p) => p.game === name);
  // who sat there, or as at the table (`named`), its side
  const sat = (s, i) =>
    (s.seats.filter((u) => u?.id === s.seats[i]?.id).length < 2 &&
      s.seats[i]?.name) ||
    t(sides[i]);
  const saves = {
    name,
    state: kept,
    decode: async (code) => {
      const s = await decodeSave(code);
      return s?.table === name && s.game ? s : null;
    },
    summary: (s) =>
      [
        [play(s).name, play(s).kind].filter(Boolean).join(" "),
        s.game.winner
          ? t(`${sat(s, s.game.winner.seat)} wins!`)
          : s.game.turn !== null &&
            s.game.turn >= 0 &&
            t(`${sat(s, s.game.turn)}'s turn`),
        sides
          .flatMap((_, i) =>
            s.seats[i] ? [`${sat(s, i)} ${s.game.score[i]}`] : [],
          )
          .join(", "),
      ]
        .filter(Boolean)
        .join(" · "),
    seats: (s) => {
      const to = back(s);
      const who = (u) => u?.awayName ?? u?.name;
      return sides.flatMap((_, i) =>
        s.seats[i] || to[i]?.seat
          ? [[t(sides[i]), who(s.seats[i]), who(to[i]?.seat)]]
          : [],
      );
    },
    load: (s) =>
      map.doc.transact(() => {
        const to = back(s);
        to.forEach((u, i) => {
          if (u?.seat || seats[i]) map.set(`seat-${i}`, u?.seat ?? null);
        });
        s.asides?.forEach((a, i) => a && map.set(`${aside}-${i}`, a));
        map.delete("roll");
        map.set("mode", s.mode);
        // those in the game stay in it, whoever plays them now
        const players = s.game.players.map((p, i) => p && (to[i]?.id ?? p));
        map.set("game", { ...s.game, players });
      }),
  };

  // the mode in play, the game's own (backgammon's says none: the first),
  // or before a game the one picked: How to play's (root.jsx) and the menu's
  const playing = game ? (game.mode ?? base) : mode;
  // the room goes to another game (the menu) at its players' word between
  // games, or at anyone's while none of them is here: a player gone (a
  // closed tab) keeps the seat, and the game, for their return
  const playersHere = seats.some((u) => u && !u.bot && here.has(u.id));
  const why =
    !playersHere || (seated && idle)
      ? null
      : seated
        ? "A game is in play: finish it, or start a new one in ⋯"
        : "Only the players can change the game";
  const noSeat = !seated && lent < 0 && freeSeat === undefined;
  useEffect(
    () => usePlaying.setState({ mode: playing, why, full: noSeat }),
    [playing, why, noSeat],
  );
  // a mode picked in the menu for this table: its players' between games,
  // or anyone's while nobody sits; a game of players gone stays theirs
  const pick = usePlaying((s) => s.pick);
  useEffect(() => {
    if (pick?.game !== name) return;
    usePlaying.setState({ pick: null });
    if (pick.mode === playing) return;
    // only what a table nobody's picked one at starts with
    if (pick.first && (map.has("mode") || !canMode)) return;
    if (canMode) setMode(pick.mode);
    else if (!playersHere) tell("Its players are away: free their seats in ⋯");
    else tell(why ?? "Only the players can change the game");
  }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps

  // a new name (the sidebar) goes on your seats, once: another device of
  // yours may have another
  useEffect(() => {
    for (const i of mine) {
      if (seats[i].name !== currentUser.name) {
        map.set(`seat-${i}`, { ...seats[i], name: currentUser.name });
      }
    }
  }, [currentUser.name, mine.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  useTestGame(
    name,
    map,
    () => map.get("game"),
    (g) => map.set("game", g),
  );

  // one name on both seats says nothing: the sides, then
  const named = (s) =>
    (!both && (seats[s]?.awayName ?? seats[s]?.name)) || t(sides[s]);
  return {
    name,
    map,
    sides,
    seats,
    game,
    mine,
    seated,
    hosts,
    bots,
    both,
    full,
    near,
    far: 1 - near,
    knock,
    // who's here, for a piece held (useHolds.js)
    awareness: provider.awareness,
    states,
    // talking (Talk.jsx), from your seat (the first, playing both), or
    // without one
    talk: {
      provider,
      me: seated ? near : null,
      tint: seated ? tint(near) : 0,
      others: seats.flatMap((u, i) =>
        u && !u.bot && u.id !== currentUser.id && here.has(u.id)
          ? [{ id: u.id, name: u.name, tint: tint(i), seat: i }]
          : [],
      ),
    },
    // the two on this device sit face to face (Table's ⋯ menu): what's
    // one's to read is turned to them (`.over`)
    across: both && facing,
    facing,
    setFacing,
    here,
    // no seat, while a player's here: ⋯ changes only this device
    watching: !seated && playersHere,
    news,
    names: sides.map((_, i) => named(i)),
    // the room's here: a game, or a seat taken waiting for one
    live,
    // whether there's a roll before a game
    rolls: turns,
    shown,
    showing,
    note: game
      ? null
      : full && (lobby || rolling)
        ? t("Waiting to start")
        : seats.some(Boolean)
          ? t(
              sides.length > 2
                ? "Waiting for players"
                : "Waiting for a second player",
            )
          : t("Sit down to play"),
    act,
    sit,
    // a bot for an empty seat
    addBot: (i) => bot && !seats[i] && (() => addBot(i)),
    // one more, where the players can be more or fewer (⋯)
    moreBots: botSeat === undefined ? null : moreBots,
    // into the game in play, for one sat down since it began (⋯)
    join: joined
      ? () => {
          made("join");
          act(joined);
        }
      : null,
    // an empty seat out of the game in play (⋯)
    closable,
    closeSeat: (i) => act(closeSeat(game, i)),
    runs,
    stand: () => mine.forEach(leave),
    free: (i) => map.set(`seat-${i}`, null),
    // ⋯ → New Game, for the hosts of a full table, at once (to waiting,
    // at a table that waits to start); Start there, one player's tap
    newGame: hosts && full && (!lobby || game) && !open ? again : null,
    start:
      lobby && hosts && full && !game && !check.open && !rolling
        ? () => dealFirst()
        : null,
    rolling,
    // the next game, or hand, at one's end: pressed for while the room
    // waits for everyone, who's pressed (`ready`, seats) and whether this
    // page has (`pressed`)
    deal: hosts && full ? together.press : null,
    // ms till the next hand starts by itself, once one's over
    rest,
    // whether it does, and the room's switch for it, where a game can
    auto,
    setAuto: hand?.after && !open && ((on) => map.set("byHand", !on)),
    waits: together.waits,
    pressed: together.pressed,
    of: together.of,
    // the next game, or hand, without waiting for the rest (⋯)
    force: hosts && full ? together.force : null,
    // who's pressed: for the ready check while one's open
    ready: check.open ? check.ready : together.ready,
    check,
    turnTime,
    turnSeconds,
    setTurnSeconds: timeOut && !open ? (n) => map.set("turnSeconds", n) : null,
    // `seat`: the one whose hand is shown, not this page's own, null for
    // none; `players`: those there are to watch
    watch: {
      ...watch,
      watchSeat,
      seat: sees >= 0 ? sees : null,
      players: inGame
        ? []
        : seats.filter((u, i) => u && !u.bot && !u.away && has(i)),
    },
    // your seat played by someone you let watch, while you're away
    lending: {
      // (one who's sat down since has a hand of their own)
      to:
        inGame && mine.length === 1 && !seats[mine[0]].away
          ? watch.letting.filter((w) => !seats.some((u) => u?.id === w.id))
          : [],
      lend,
      takeBack: lent >= 0 ? () => sit(lent) : null,
      giveBack: mine.some((i) => seats[i].away)
        ? () => mine.forEach(leave)
        : null,
    },
    mode,
    setMode: canMode && !open ? setMode : null,
    matches,
    match: canMatch ? length : (game?.match ?? 0),
    setMatch: canMatch ? setMatch : null,
    points: points(game ? (game.mode ?? base) : mode),
    saves: (hosts || empty) && !open ? saves : null,
    // a public room, where no one ends the game or frees another's seat
    open,
  };
}

// A seat: the side's piece (`mark`), who sits there, or Sit while it's
// free (and 🤖, a bot: `bot`), a number by the name (`info`: { value,
// title }), and the games they've won (`points`), in a match of how many (`to`), on their
// own plate, so there's no telling whose is whose. A bot's, to someone not seated, has
// the Sit that takes it over in place of the number. `ready`: pressed for
// the next game, while it waits for everyone. `seat`: where what they say
// shows; another player's (`reach`: there is one to reach) is the tap to say
// it to them (Talk.jsx).
function Plate({
  seat,
  reach,
  mark,
  name,
  user,
  turn,
  here,
  ready,
  info,
  points,
  to,
  sit,
  bot,
  over,
  empty,
  eyes,
  time,
  stand,
}) {
  const Tag = reach ? "button" : "div";
  return (
    <Tag
      className={`tb-plate${turn ? " turn" : ""}${over ? " over" : ""}`}
      data-says={seat}
      {...(reach && talks(seat, user))}
    >
      <span className="tb-mark">{mark}</span>
      {user && <span className="name">{name}</span>}
      {sit ? (
        <button className="tb-sit" onClick={sit}>
          {t("Sit")}
        </button>
      ) : (
        !user && <span className="name empty">{empty}</span>
      )}
      {bot && (
        <button
          className="tb-bot"
          aria-label={t("Add a bot")}
          title={t("Add a bot")}
          onClick={bot}
        >
          🤖
        </button>
      )}
      {user && !here && <small className="away">{t("away")}</small>}
      {/* played for them meanwhile, and by whom */}
      {stand && (
        <small className="stand" title={`${stand} ${t("plays for them")}`}>
          ⇄
        </small>
      )}
      {ready && <small className="ready">{t("ready")}</small>}
      {eyes.length > 0 && (
        <small className="eyes" title={eyes.join(", ")}>
          👁 {eyes.length > 1 && eyes.length}
        </small>
      )}
      {info && !sit && <small title={info.title}>{info.value}</small>}
      <b
        className="tb-points"
        title={to ? t(`The match is won at ${to}`) : t("Score")}
      >
        {points}
        {to > 0 && <i>/{to}</i>}
      </b>
      <TurnTime time={time} />
    </Tag>
  );
}

// in groups, a line between them, as at the Okey table (TableMenu.jsx):
// the settings, your seat, the others', and in red the moves that end or
// replace the game
function Menu({
  device,
  everyone,
  join,
  stand,
  playBoth,
  free,
  addBot,
  closable,
  closeSeat,
  newGame,
  end,
  ending,
  resetScore,
  saves,
  check,
  force,
  deal,
  watching,
  watch,
  lending,
  news,
  report,
}) {
  const [saved, setSaved] = useState(false);
  const [settings, setSettings] = useState(false);
  return (
    <>
      <DotsMenu news={news}>
        {(then) => (
          <>
            <div className="group">
              {news && (
                <button className="news" onClick={() => location.reload()}>
                  {t("Update to the new version")}
                </button>
              )}
              <button onClick={then(() => setSettings(true))}>
                {t("Settings")}
              </button>
            </div>
            <div className="group">
              {/* the empty seat too, taking turns on this device */}
              {playBoth && (
                <button onClick={then(playBoth)}>{t("Play both sides")}</button>
              )}
              {join && (
                <Confirm label={t("Join this game")} onConfirm={then(join)} />
              )}
              {stand && <button onClick={then(stand)}>{t("Stand")}</button>}
            </div>
            <div className="group">
              <WatchItems {...watch} watch={watch} then={then} />
              <LendItems {...lending} then={then} />
              <WatcherItems watch={watch} then={then} />
            </div>
            {/* anyone frees a seat someone left without standing (a closed
                tab, another browser): the game waits in it */}
            <div className="group">
              {free.map(({ seat, name, go }) => (
                <Confirm
                  key={seat}
                  label={t(`Free seat: ${name}`)}
                  onConfirm={then(go)}
                />
              ))}
              {addBot && (
                <Confirm label={t("Add a bot")} onConfirm={then(addBot)} />
              )}
              {closable && (
                <Pick
                  label="Close seat"
                  choices={closable}
                  onConfirm={(i) => then(() => closeSeat(i))()}
                />
              )}
            </div>
            <div className="group">
              {check.start && (
                <button onClick={then(check.start)}>
                  {t("Start a ready check")}
                </button>
              )}
              {check.cancel && (
                <button onClick={then(check.cancel)}>
                  {t("End the ready check")}
                </button>
              )}
              {deal && <DrawItems deal={deal} then={then} />}
              {/* a player who can't press for the next game: on without */}
              {force && (
                <Confirm
                  label={t("Go on without waiting")}
                  onConfirm={then(force)}
                />
              )}
              {saves && (
                <button onClick={then(() => setSaved(true))}>
                  {t("Saved games")}
                </button>
              )}
              <ReportItem {...report} then={then} />
            </div>
            <div className="group ends">
              {newGame && (
                <Confirm label={t("New Game")} onConfirm={then(newGame)} />
              )}
              {end && <Confirm label={t(ending)} onConfirm={then(end)} />}
              {resetScore && (
                <Confirm
                  label={t("Reset score")}
                  onConfirm={then(resetScore)}
                />
              )}
            </div>
          </>
        )}
      </DotsMenu>
      {saved && saves && (
        <SavedGames {...saves} onClose={() => setSaved(false)} />
      )}
      {settings && (
        <Settings
          device={device}
          everyone={everyone}
          watching={watching}
          onClose={() => setSettings(false)}
        />
      )}
    </>
  );
}

// The table (useTable): the players and their scores beside the board, the
// buttons along the top (TopRow), and the board, `children`, as big as the room
// left fits. `mark(seat)`: the side's piece; `info(seat)`: a number by
// its name; `device`, `everyone`: the game's own settings, this device's
// and the room's (Settings.jsx). A board that
// seats its players round it itself (Batak) is a function, given each
// seat's plate: `children(plate)`. A game played as a match keeps a score
// sheet (`sheet`: its rounds' `rows`, ScoreSheet.jsx, and where not every
// seat plays, the `seats` in it), beside ⋯; its
// totals are the rows', so the score isn't reset on its own. A game with
// no end of its own (Batak's endless match), or one that's over all but
// played out (Backgammon's), is ended from ⋯: `end`, called `ending`.
// `draws`: where lines drawn on it are (Drawing.jsx), its board's selector
// as `area`, or with `sent` and `turn` too. `tips`: its own
// hints (Hint.jsx). `nameless`: a board with no plates on it
// (Tombala's); `bare`: one with no names on them in a game (Around).
export function Table({
  table,
  mark,
  info,
  secret,
  device,
  everyone,
  sheet,
  end,
  ending = "End the game",
  draws = { area: "[data-knocks]" },
  tips = [],
  nameless,
  bare,
  children,
}) {
  const { seats, game, mine, seated, both, full, near, far, across } = table;
  useApplause(game, table.showing);
  const { hints } = useKeyHints();
  const talkTips = useTalkTips(table.talk, !nameless && !bare);
  const score = game?.score ?? seats.map(() => 0);
  // once it's over, everyone's title: by their name on its score sheet, or
  // with no sheet a trophy in the top row
  const { shown } = table;
  const over = shown && (shown.winner || shown.winners || shown.turn === null);
  const titles = useTitles(
    over ? game.id : null,
    gameOf(table.name, game?.mode),
  );
  // the seats on its sheet: all, or those the game says are in it
  const cols = sheet?.seats ?? seats.map((_, i) => i);
  // a screen with no room for the titles' names by each player's
  const narrow = useMedia(`(max-width: ${cols.length * 130}px)`);
  // a line drawn goes at the next deal
  const deal = `${game?.id}/${game?.round}`;
  const around = typeof children === "function";
  // two quick taps on the felt knock (knock.js): only where it's bare,
  // marked data-felt, as beside the board, never on a piece or a button
  const onKnock = useKnockTaps(table.knock, (el) =>
    el.hasAttribute("data-felt"),
  );
  const plate = (s) => (
    <Plate
      seat={s}
      reach={table.talk.others.some((o) => o.id === seats[s]?.id)}
      mark={mark(s)}
      // a bot's plate says so; the sides name two in what's said
      name={seats[s]?.bot ? seats[s].name : table.names[s]}
      user={seats[s]}
      // whose turn it is, or who's won
      turn={
        shown &&
        (shown.winners?.includes(s) ?? (shown.winner?.seat ?? shown.turn) === s)
      }
      here={seats[s]?.bot || table.here.has(seats[s]?.id)}
      ready={table.ready.includes(s)}
      // a seat nobody's in has no pips or prisoners to speak of
      info={seats[s] && info?.(s)}
      points={score[s]}
      to={game?.to}
      sit={
        !seated && !table.lending.takeBack && (!seats[s] || seats[s].bot)
          ? () => table.sit(s)
          : null
      }
      bot={!table.watching && table.addBot(s)}
      over={across && s === far}
      empty={t(table.sides[s])}
      // who's watching this hand, for everyone to see
      eyes={seats[s] ? table.watch.watchers(seats[s].id) : []}
      time={!table.showing && game?.turn === s ? table.turnTime : null}
      stand={seats[s]?.away && seats[s].name}
    />
  );
  return (
    <div
      className={`tb-fit${hints ? "" : " no-keys"}${around ? " around" : ""}`}
      data-felt=""
      data-knocks=""
      onPointerDown={onKnock}
    >
      <TopRow
        talk={<TalkButton />}
        end={
          <>
            <Menu
              device={
                <>
                  {device}
                  {/* the two on this device, the screen between them */}
                  {both && (
                    <label>
                      <span>{t("Face to face")}</span>
                      <input
                        type="checkbox"
                        checked={table.facing}
                        onChange={(e) => table.setFacing(e.target.checked)}
                      />
                    </label>
                  )}
                </>
              }
              everyone={
                <>
                  {everyone}
                  {table.setTurnSeconds && (
                    <label>
                      <span>{t("Time a turn")}</span>
                      <select
                        value={table.turnSeconds}
                        onChange={(e) =>
                          table.setTurnSeconds(Number(e.target.value))
                        }
                      >
                        {TURN_SECONDS.map((n) => (
                          <option key={n} value={n}>
                            {t(n ? `${n} s` : "None")}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {table.setAuto && (
                    <label>
                      <span>{t("Next round starts by itself")}</span>
                      <input
                        type="checkbox"
                        checked={table.auto}
                        onChange={(e) => table.setAuto(e.target.checked)}
                      />
                    </label>
                  )}
                  {table.rolls && seats.length > 2 && <RollFor />}
                  {table.matches && (
                    <label>
                      <span>{t("Match")}</span>
                      <select
                        value={table.match}
                        disabled={!table.setMatch}
                        onChange={(e) => table.setMatch(Number(e.target.value))}
                      >
                        {LENGTHS.map((n) => (
                          <option key={n} value={n}>
                            {t(
                              !n
                                ? "None"
                                : table.points
                                  ? `First to ${n} points`
                                  : `Best of ${n}`,
                            )}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              }
              // not where there's no plate to sit down at again (Tombala's)
              stand={seated && !nameless && table.stand}
              join={table.join}
              // two seats only, neither with a thing to hide (`secret`): a
              // hand of cards isn't for passing round
              playBoth={
                seats.length === 2 &&
                !secret &&
                seated &&
                !full &&
                (() => table.sit(1 - mine[0]))
              }
              addBot={!table.watching && table.moreBots}
              closable={
                !table.watching &&
                table.closable.map((i) => ({
                  value: i,
                  name: t(table.sides[i]),
                }))
              }
              closeSeat={table.closeSeat}
              free={seats
                .flatMap((u, i) =>
                  u && !mine.includes(i) && !table.watching && !table.open
                    ? [i]
                    : [],
                )
                .map((i) => ({
                  seat: i,
                  name: table.names[i],
                  go: () => table.free(i),
                }))}
              watching={table.watching}
              watch={table.watch}
              lending={table.lending}
              news={table.news}
              report={{
                state: table.saves?.state ?? { game, seats },
                seats: seats.flatMap((u, i) =>
                  u ? [{ id: i, name: u.name, bot: !!u.bot }] : [],
                ),
                player: seated ? seats[mine[0]].name : undefined,
              }}
              newGame={!table.watching && table.newGame}
              saves={!table.watching && table.saves}
              check={table.watching ? {} : table.check}
              deal={!table.watching && deal}
              force={!table.watching && table.force}
              end={!table.watching && !table.open && end}
              ending={ending}
              resetScore={
                !sheet &&
                !table.watching &&
                !table.open &&
                table.hosts &&
                game?.score.some(Boolean) &&
                (() => table.act({ ...game, score: score.map(() => 0) }))
              }
            />
            {!sheet && titles.any}
            {titles.dialog}
            {sheet && (
              <ScoreSheet
                columns={cols.map((i) => ({
                  key: i,
                  head: (
                    <>
                      {table.names[i]}
                      {titles.of(i, narrow)}
                    </>
                  ),
                }))}
                rows={sheet.rows}
                totals={cols.map((i) => score[i])}
                lead={sheet.lead}
              />
            )}
          </>
        }
      />
      <div className="tb-head" data-felt="">
        {!around && plate(far)}
        {!around && plate(near)}
      </div>
      <div className="tb-wrap" data-felt="">
        {around ? children(plate) : children}
        {/* a ready check (⋯), in the table's layer box */}
        <ReadyCheck check={table.check} name={(k) => table.names[k]} />
        {/* who starts, rolled for before the first game */}
        {!table.check.open && (
          <StartRoll roll={table.rolling} name={(k) => table.names[k]} />
        )}
      </div>
      {/* the box a layer covers (Layer.jsx): one for every game here, in
          the middle of the screen whatever the board (layer.float.css) */}
      <div className="tb-layer" data-middle="" />
      <Drawing deal={deal} draws={draws} />
      <Talk {...table.talk} nameless={nameless} />
      {seated && game && !game.winner && !game.winners && (
        <Hint
          tips={[
            ...tips,
            ...(table.join ? ["join"] : []),
            ...talkTips,
            "knock",
          ]}
        />
      )}
    </div>
  );
}

// Each play seen, `last` ({ n, kind… }), heard: `hear(last)`, not the one
// the page first sees, whether it opened on it or it came over the network
// after. A new sound level is heard once it's set: `sample()`.
export function useHeard(last, hear, sample) {
  const heard = useRef(last?.n);
  const ear = useRef(hear);
  ear.current = hear;
  useEffect(() => {
    if (!last || last.n === heard.current) return;
    const first = heard.current === undefined;
    heard.current = last.n;
    if (!first) ear.current(last);
  }, [last]);
  useSample(sample);
}

// A game won, seen being played to its end (`showing`: its last play still
// going on on the board): the table clapping, as at the Okey table
// when a round's finished (finish.mp3, OkeyContext.jsx); a match of rounds
// on a sheet (Batak's) for longer, as Okey's game over (won.mp3), its
// rounds' ends with sounds of their own (useRoundEnd). Dev-only
// window.tableApplause counts them.
function useApplause(game, showing) {
  const { volume } = useVolume();
  const [clap] = useSound(applause, { volume: 0.5 * volume });
  const [long] = useSound(cheer, { volume: 0.5 * volume });
  // the game the last move heard was in: a new one (dealt, or a kept one
  // played again, won already) isn't a win seen
  const was = useRef(game?.id);
  useHeard(
    showing ? undefined : game?.last,
    () => {
      const same = was.current === game.id;
      was.current = game.id;
      if (!same || !(game.winner || game.winners?.length)) return;
      (game.rows ? long : clap)();
      if (import.meta.env.DEV) {
        window.tableApplause = (window.tableApplause ?? 0) + 1;
      }
    },
    () => {},
  );
}

// A round of a match over (a Batak deal), called with whether it went
// well: the table clapping, as for Okey's round (finish.mp3), or going
// "awww" (aww.mp3:
// Nox_Sound's "Voice_Crowd_Small_Expression_Awww_Stereo", Freesound
// 752706, CC0; about 5 dB louder, so played quieter), at this device's
// sound level. Dev-only window.tableRounds lists them ("clap", "aww").
export function useRoundEnd() {
  const { volume } = useVolume();
  const [clap] = useSound(applause, { volume: 0.5 * volume });
  const [aww] = useSound(awww, { volume: 0.3 * volume });
  return (made) => {
    (made ? clap : aww)();
    if (import.meta.env.DEV)
      window.tableRounds = [
        ...(window.tableRounds ?? []),
        made ? "clap" : "aww",
      ];
  };
}

// five checkers set down on a wooden board (Kenney's Impact Sounds, CC0):
// where each starts in tok.mp3, and how long it lasts, in ms
const TOKS = {
  0: [0, 262],
  1: [400, 262],
  2: [800, 262],
  3: [1200, 262],
  4: [1600, 262],
};

// a piece set down on wood, a checker or a stone, each a little
// different, never the one just heard, at this device's sound level
export function useTok() {
  const { volume } = useVolume();
  const [play] = useSound(tok, { volume: 0.5 * volume, sprite: TOKS });
  const last = useRef(0);
  return () => {
    last.current = (last.current + 1 + Math.floor(Math.random() * 4)) % 5;
    play({ id: String(last.current) });
  };
}

// takes back the last move: a round button, an arrow turning back, placed
// and sized by the game (`className`, `style`); or ⌘Z, Ctrl+Z
export function Undo({ className, style, onClick }) {
  useKey("mod+z", onClick);
  return (
    <button
      className={`tb-undo ${className}`}
      style={style}
      aria-label={t("Undo")}
      title={t("Undo")}
      onClick={onClick}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 14 4 9l5-5" />
        <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
      </svg>
      <kbd>{MOD}Z</kbd>
    </button>
  );
}

// why a move can't be made, a toast turned to the one who tried it when
// they sit `away` across the board (the toasts are the site's, outside it)
export const tell = (why, away) =>
  toast(t(why), { id: "why", style: away ? { rotate: "180deg" } : {} });
