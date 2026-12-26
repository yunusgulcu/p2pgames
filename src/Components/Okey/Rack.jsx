import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Slot from "./Slot";
import Tile, { TileFace } from "./Tile";
import "./seats.css";
import "./seat.float.css";
import "./rack.css";
import "./rack.float.css";
import "./hands.css";
import "./hands.float.css";
import "./pile.css";
import "./pile.float.css";
import "./take.float.css";
import { OkeyContext } from "./OkeyContext";
import { t } from "../../i18n";
import { useHeld, useKey } from "../../hooks/useKey";
import { useCursor } from "../../hooks/useCursor";
import {
  canPeek as peekable,
  catchDiscard,
  claimDiscard,
  comesBack,
  drawTile as drawRule,
  returnDiscard,
  cantCatch,
  discardWait,
  freeSlot,
  isCaught,
  justOpened,
  pointsToOpen,
  rackPoints,
  roundOf,
  upForClaim,
  ended,
  partnerOf,
  placeTiles,
  gathers,
  lineOf,
  rowOf,
  seatAt,
  standIn,
  awaited,
  nameOf,
  tableSeats,
} from "./okey";
import { seatColors, UPRIGHT, useUpright } from "./constants";
import TeaGlass from "../TeaGlass";
import { useDragDropManager } from "react-dnd";
import { talks, TalkSign } from "../Talk";
import { initial } from "../botName";
import { made } from "../../hooks/useStore";

const turnOf = (s, player) => s.gameState === "play" && awaited(s) === player;

// Your own name says something (Talk.jsx). Its reach comes up over the table:
// a tile dragged there goes through to it
function MyName({ player, name }) {
  // (not useDragLayer, which can miss a drag's end: index.jsx)
  const monitor = useDragDropManager().getMonitor();
  const subscribe = useCallback(
    (changed) => monitor.subscribeToStateChange(changed),
    [monitor],
  );
  const dragging = useSyncExternalStore(subscribe, () => monitor.isDragging());
  return (
    <button className={dragging ? "talks through" : "talks"} {...talks(player)}>
      {name}
      <TalkSign />
    </button>
  );
}

// Whose turn it is, filling once in the time they wait before they may
// discard (rack.float.css), from when the turn reaches this device; full at once
// when they don't. The key starts it again on a new deal with the same
// starter. With a turn timer (useTurnTimer) it empties instead, as the
// turn's time runs, and stands still while that does.
function Timer({ okeyState }) {
  const { turnTime } = useContext(OkeyContext);
  const wait = turnTime?.total ?? discardWait(okeyState);
  return (
    <i
      key={turnTime?.key ?? `${okeyState.deal}-${awaited(okeyState)}`}
      className={
        turnTime ? `timer drains ${turnTime.runs ? "" : "stands"}` : "timer"
      }
      style={{
        "--wait": `${wait}s`,
        ...(turnTime && { "--gone": `${turnTime.left - wait}s` }),
      }}
    >
      <b />
      <b />
    </i>
  );
}

// how many tiles a player holds, while a round is played: in one finished
// from the hand too, which never shrinks, as it still says who has drawn
function TilesLeft({ player }) {
  const { okeyState, myHand } = useContext(OkeyContext);
  if (okeyState.gameState !== "play") return null;
  const left = myHand(player).filter(Boolean).length;
  const drew = okeyState.currentPlayer === player && okeyState.drawn;
  return (
    <span
      className={`tilesLeft ${drew ? "drew" : ""} ${left === 1 ? "last" : ""}`}
    >
      {left}
    </span>
  );
}

// a round opened with points, until you've opened: what your sets and runs
// are worth as they lie on your rack, against what opening takes
function RackPoints({ player }) {
  const { okeyState } = useContext(OkeyContext);
  const { gameState, opened } = okeyState;
  if (gameState !== "play" || opened[player]) return null;
  const { opening } = roundOf(okeyState);
  if (!opening) return null;
  return (
    <span className="badge points">
      {rackPoints(okeyState, player)}/{pointsToOpen(okeyState)}
    </span>
  );
}

// A name and what everyone at the table can see about them, or an empty
// seat to sit in or put a bot in; a bot's seat is anyone's to take over
// (a seat round the table, on its avatar: `avatarSits`)
function Name({ player, avatarSits, children }) {
  const {
    okeyState,
    me,
    sit,
    seatBot,
    together,
    check,
    watch,
    playersHere,
    pour,
  } = useContext(OkeyContext);
  const seat = seatAt(okeyState, player);
  // upright, more than five seats have no room for every empty one's 🤖
  // under its name: only one in the round has it (the others' in ⋯)
  const crowded = useUpright() && tableSeats(okeyState).length > 5;
  // who's watching this hand, for everyone to see
  const eyes = seat.user ? watch.watchers(seat.user.id) : [];
  const bot = seat.user?.bot && !avatarSits;
  // round the table the avatar is the Sit (Seat)
  const sitHere = !me && !avatarSits && (!seat.user || bot) && (
    <button onClick={() => sit(player)}>{t("Sit")}</button>
  );
  // a seat whose player dropped out shows who it's waiting for
  if (!seat.user) {
    const away = seat.away && seat.awayName;
    return (
      <h1 className="playerName">
        <span className="name">{away || t(`Player ${player}`)}</span>{" "}
        <span className="badges">
          {seat.away && <span className="badge away">{t("away")}</span>}
          {sitHere}
          {/* not a watcher's to add, while a player's here (TableMenu) */}
          {(!crowded || seat.away || seat.hand.length > 0) &&
            (me || !playersHere) && (
              <button
                aria-label={t("Add a bot")}
                onClick={() => seatBot(player)}
              >
                🤖
              </button>
            )}
        </span>
      </h1>
    );
  }
  const playing = okeyState.gameState === "play";
  const turn = turnOf(okeyState, player);
  const name = <span className="name">{nameOf(seat)}</span>;
  return (
    <h1
      className={`playerName ${turn && playing ? "active" : ""}`}
      data-says={player}
    >
      {player === me ? <MyName player={player} name={name} /> : name}
      {/* under a seat's name, so the row doesn't shift each turn */}
      <span className="badges">
        {/* played for them meanwhile (okey.handOver), and by whom */}
        {standIn(seat) && (
          <span className="badge away stand" title={t("plays for them")}>
            ⇄ {seat.user.name}
          </span>
        )}
        {/* round the table, the tile count says it (TilesLeft) */}
        {playing && turn && okeyState.drawn && !avatarSits && (
          <span className="badge drew">{t("drew")}</span>
        )}
        {playing &&
          okeyState.opened[player] &&
          (justOpened(okeyState, player) ? (
            <span className="badge just">{t("just opened")}</span>
          ) : (
            <span className="badge">{t("opened")}</span>
          ))}
        {/* pressed for the next round, while it waits for everyone, or
            Ready in a ready check */}
        {(check.open ? check.ready : together.ready).includes(player) && (
          <span className="badge">{t("ready")}</span>
        )}
        {eyes.length > 0 && (
          <span className="badge eyes" title={eyes.join(", ")}>
            👁 {eyes.length === 1 ? eyes[0] : eyes.length}
          </span>
        )}
        {sitHere}
      </span>
      {playing && <TeaGlass idle={!turn} onPour={pour} />}
      {children}
    </h1>
  );
}

// Your rack (its tiles show only to you), with your name on its top edge;
// once the round ends, every hand (`hands`, yours first) in place of its
// tiles
function Rack({ player, hands }) {
  const {
    myHand,
    moveTile,
    movedWith,
    sorted,
    drawTile,
    okeyState,
    me,
    view,
    watch,
    act,
    takeBack,
    held,
    unhold,
    waiting,
    selected,
  } = useContext(OkeyContext);
  const offer = upForClaim(okeyState);
  // claiming the discard out of turn
  const claim = (tile) =>
    offer?.tileId === tile.id && me !== okeyState.currentPlayer;
  // My claim on the discard, or my draw while the others have time to
  // catch the discard, waits as a ghost in the slot I dropped it on
  // (OkeyContext's `waiting`): moved along the rack as any tile,
  // the others making room for it; dragged off the rack, it's withdrawn. A
  // claim's penalty tile, unknown till it's drawn, a blank ghost beside it,
  // moved and dragged off as any ghost too.
  const ghost = me === player &&
    waiting && {
      ...waiting,
      cancel: waiting.claim ? () => act(claimDiscard, me, null) : unhold,
    };
  const isPenalty = (tile) => !!tile && tile.id === ghost?.penalty?.tile.id;
  const isGhost = (tile) =>
    !!ghost && (tile?.id === ghost.tile.id || isPenalty(tile));
  // A tile being carried or dragged, as it is by now: a ghost picked up
  // before its draw came, or its claim was won, is a tile of my hand
  const current = (tile) =>
    myHand(player).find((t) => t?.id === tile.id) ?? tile;
  // `gather`: put down by keys (Slot), side by side, sorted
  function onDrop(picked, toIndex, gather) {
    const tile = current(picked);
    if (isGhost(tile) || tile.source.includes("hand")) {
      // by keys: side by side, unless they're a line's with only gaps
      // between them, which keep their gaps (gathers)
      const line = lineOf(okeyState, player);
      const ids = movedWith(tile);
      moveTile(
        player,
        tile,
        toIndex,
        gather && gathers(myHand(player), line, ids),
      );
    } else if (tile.id === "penalty") {
      // its claim just won or lost: nothing to move
    } else if (tile.source.startsWith("claim-") || claim(tile)) {
      // a claim. Its ghost, let go once it's lost, is no draw, and
      // no claim on the discard that came after: only the tile dragged
      if (claim(tile)) act(claimDiscard, me, toIndex);
    } else if (tile.source === "table") takeBack(tile, toIndex);
    else drawTile(player, tile, toIndex);
  }
  // a row's slots (15 unless the rules or the player say), empty before a deal, on someone else's
  // rack (watched from outside the game), and once the round ends: the
  // hands are shown
  const over = ended(okeyState);
  // yours, or watched by their leave (`view`): shown, nothing on it taken
  const hand = view === player && !over ? myHand(player) : [];
  // by keys (useCursor): your slots, read along as they show; Space lifts
  // what's picked, or else the tile there, with what moves with it as a
  // drag does (movedWith)
  const keyed = me === player && !over;
  const width = rowOf(okeyState, player);
  // the rack as it shows: the ghosts in their slots with the rest
  const shown = [...hand];
  for (const g of [ghost, ghost?.penalty]) {
    if (g && g.slot >= 0 && !shown[g.slot]) shown[g.slot] = g.tile;
  }

  // A tile held over a slot shows what dropping it there would do
  // (placeTiles): the tiles in its way slide aside, the moved ones leave
  // their slots, and the slots they'd land in are marked.
  // (not useDragLayer: a quick drag on a phone could end before it
  // rendered and leave the tile in the air, index.jsx)
  // Every slot that says the tile is over it, the latest last: a quick drag
  // from one row to the other can have react-dnd say two at once, and the
  // one it then leaves mustn't take the other's preview with it.
  const [hovers, setHovers] = useState([]);
  const onOver = useCallback(
    (index, tile) =>
      setHovers((h) => {
        const rest = h.filter((x) => x.index !== index);
        if (tile) return [...rest, { index, tile }];
        return rest.length === h.length ? h : rest;
      }),
    [],
  );
  const hover = hovers.at(-1);
  const dragging = hover && hand.length > 0 && current(hover.tile);
  // carried by keys, not a pointer: put down side by side in the order
  // picked (onDrop's `gather`)
  const carried = useCursor(
    (s) => !!dragging && s.lifted?.tile.id === dragging.id,
  );
  const gathered =
    carried && gathers(shown, lineOf(okeyState, player), movedWith(dragging));
  // the same as the move will do (okey.moveTiles, placeAround): over the
  // rack as it shows, the ghost one of its tiles
  const moved = !dragging
    ? []
    : isGhost(dragging) || dragging.source === `hand-${me}`
      ? gathered
        ? sorted(movedWith(dragging))
            .map((id) => shown.find((t) => t?.id === id))
            .filter(Boolean)
        : shown.filter((t) => t && movedWith(dragging).includes(t.id))
      : dragging.source === "table"
        ? (comesBack(okeyState, me, dragging.id) ?? [dragging])
        : claim(dragging) || okeyState.currentPlayer === me
          ? [dragging]
          : [];
  const ids = moved.map((t) => t.id);
  const lift = (tile) => () => {
    const lead = selected.includes(tile?.id)
      ? tile
      : (shown.find((t) => t && selected.includes(t.id)) ?? tile);
    if (!lead) return null;
    // a group goes from its first tile's slot, where it lands side by side
    const ids = movedWith(lead);
    const first = shown.findIndex((t) => t && ids.includes(t.id));
    return { tile: shown[first], ids, at: `slot-${first}` };
  };
  // as the move will place them: along your screen's lines (lineOf)
  const preview =
    moved.length > 0 &&
    placeTiles(
      shown,
      lineOf(okeyState, player),
      moved,
      hover.index,
      dragging.id,
      gathered,
    );
  // the slots as they show: a row each line, or upright both rows as one run
  // in lines of --cols (rack.css); read as a drag renders, so always current
  const cols = matchMedia(UPRIGHT).matches ? Math.ceil((width * 2) / 3) : width;
  function slotProps(tile, index) {
    const ghostly = isGhost(tile);
    const props = {
      tile: tile?.id === held ? null : tile,
      ...(ghostly && { onDragOff: ghost.cancel }),
    };
    // a line's ends reach over the rack's ends (rack.float.css)
    const ends = [
      index % cols === 0 && "first",
      (index % cols === cols - 1 || index === 2 * width - 1) && "last",
    ];
    const cls = (...c) =>
      [ghostly && "ghost", ...ends, ...c].filter(Boolean).join(" ");
    if (!preview) return { ...props, className: cls() };
    // a moved tile may land where one of them was: its slot is marked too
    const landing = ids.includes(preview[index]?.id);
    // a moved tile leaves its slot, the pointer holding it; carried by
    // keys, with no pointer, it shows in the slot it would land in
    const moving = tile && ids.includes(tile.id);
    if (moving && !carried) {
      return { ...props, className: cls("moving", landing && "over") };
    }
    const to = tile ? preview.findIndex((t) => t?.id === tile.id) : index;
    if (to === index) return { ...props, className: cls(landing && "over") };
    return {
      ...props,
      className: cls("aside", landing && "over"),
      style: {
        "--dx": (to % cols) - (index % cols),
        "--dy": Math.floor(to / cols) - Math.floor(index / cols),
      },
    };
  }
  // carried by keys, tiles land side by side from the cursor's slot on
  // (placeTiles): a slot with no room for them all before its line's end
  // is no stop, or the cursor would go on where the tiles can't follow
  const line = lineOf(okeyState, player);
  const roomFor = (index) => (item) =>
    item.ids.length > line || (index % line) + item.ids.length <= line;
  const row = (from) =>
    Array.from({ length: width }, (_, i) => shown[from + i] ?? null).map(
      (tile, i) => (
        <Slot
          key={from + i}
          index={from + i}
          onDrop={onDrop}
          onOver={onOver}
          disabled={me !== player}
          place={
            keyed && {
              id: `slot-${from + i}`,
              group: "rack",
              lift: lift(tile),
              fits: roomFor(from + i),
            }
          }
          {...slotProps(tile, from + i)}
        />
      ),
    );

  const turn = turnOf(okeyState, player);
  // someone else's rack, watched from outside the game: where to ask
  const { user } = seatAt(okeyState, player);
  const askable =
    !me &&
    view !== player &&
    okeyState.gameState === "play" &&
    user &&
    !user.bot &&
    !watch.asked.includes(user.id);
  // your name's tab on its own row, the rack's top edge under it (foot.css)
  return (
    <>
      <Name player={player}>
        {me === player && (
          <>
            <RackPoints player={player} />
            <TilesLeft player={player} />
          </>
        )}
      </Name>
      <div
        className={`rack ${turn ? "turn" : ""} ${preview ? "holding" : ""}`}
        // your tiles yours alone: no line drawn on them (Drawing.jsx)
        data-private=""
        // --cols: a row wrapped in two on a phone upright (rack.css)
        style={{
          "--row": width,
          "--cols": Math.ceil((width * 2) / 3),
          // the cells over the slots at the end of the last line
          "--spare": Math.ceil((width * 2) / 3) * 3 - width * 2 + 1,
        }}
        data-seat={player}
      >
        {turn && <Timer okeyState={okeyState} />}
        {askable && <small className="ask">{t("Ask to watch from ⋯")}</small>}
        <div className="top">{row(0)}</div>
        <div className="bottom">{row(width)}</div>
        {over && <Hands players={hands} />}
      </div>
    </>
  );
}

// Someone else at the table: a round avatar in their seat's colour with
// how many tiles they hold, your partner's with a 🤝 on it, and their
// name. An empty seat's, or a bot's, while you watch, is the Sit that
// takes it (a bot's: over): under its
// name, beside drew and opened, the next pile would cover it. (The partner
// sign was a word among the badges, and ran into the next pile beside
// "just opened" under a short name.)
// `from`: the grid column it starts in (Board.jsx's two lines of seats)
export function Seat({ player, from }) {
  const { okeyState, sit, me, watch, watchSeat } = useContext(OkeyContext);
  const partnered = partnerOf(okeyState, me) === player;
  const user = seatAt(okeyState, player).user;
  const name = nameOf(seatAt(okeyState, player));
  const turn = turnOf(okeyState, player);
  const takeOver = !me && (!user || user.bot);
  // with no seat, a player's avatar is the tap that asks to watch their
  // hand, or goes to it once they've let you (useWatch)
  const asks = !me && user && !user.bot;
  const Avatar = takeOver || asks ? "button" : "div";
  return (
    <div
      className={`seat ${turn ? "turn" : ""}`}
      data-seat={player}
      style={from ? { gridColumnStart: from } : undefined}
    >
      <Avatar
        className={`avatar ${name ? "" : "empty"} ${takeOver ? "sit" : ""} ${asks ? "asks" : ""}`}
        data-of={player}
        style={{ "--c": seatColors[player] }}
        {...(takeOver && {
          "aria-label": t("Sit"),
          onClick: () => sit(player),
        })}
        {...(asks && {
          "aria-label": t(
            `${watch.allowed.includes(user.id) ? "Watch" : "Ask to watch"}: ${name}`,
          ),
          onClick: () => watchSeat(user),
        })}
      >
        {turn && <Timer okeyState={okeyState} />}
        {takeOver ? t("Sit") : initial(name)}
        <TilesLeft player={player} />
        {partnered && (
          <span
            className="partnerMark"
            role="img"
            title={t("partner")}
            aria-label={t("partner")}
          >
            🤝
          </span>
        )}
      </Avatar>
      {/* over both the avatar and the name, a finger's size (seat.float.css) */}
      {me && user && !user.bot && (
        <button
          className="to-them"
          aria-label={t(`Message ${user.name}`)}
          {...talks(player, user)}
        />
      )}
      <Name player={player} avatarSits />
    </div>
  );
}

// Every hand once the round ends, on your rack, with what each scored:
// each as it sat on its rack, so the groups keep their spaces (hands.css)
function Hands({ players }) {
  const { okeyState, myHand } = useContext(OkeyContext);
  const round = okeyState.round - 1;
  const used = (player, from) => {
    const n = rowOf(okeyState, player);
    return (
      myHand(player)
        .slice(from, from + n)
        .findLastIndex(Boolean) + 1
    );
  };
  // each shown hand's length in slots
  const lengths = players
    .map((p) => used(p, 0) + used(p, rowOf(okeyState, p)))
    .filter(Boolean);
  const slots = Math.max(1, ...lengths);
  // A phone upright, and six hands or more anywhere (in two columns,
  // hands.css), lay out by what room they have: from the side column's foot
  // down to the rack's, the tiles as big as fit when a hand runs on in one,
  // two or three lines (--hand-t, --per: tiles to a line)
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const fit = () => {
      const up = matchMedia(UPRIGHT).matches;
      const n = el.children.length || 1;
      const cols = !up && n > 5 ? 2 : 1;
      el.toggleAttribute("data-two", cols === 2);
      if (!up && cols === 1) return;
      const rack = el.parentElement.getBoundingClientRect();
      const side = el.closest(".board").querySelector(".side");
      const t = parseFloat(
        document.documentElement.style.getPropertyValue("--t"),
      );
      const score = el.querySelector(".score")?.offsetWidth ?? 0;
      // beside a hand's avatar and score, inside its and the list's padding
      const wide =
        (el.clientWidth - t * (0.28 + (cols - 1) * 0.06)) / cols -
        t * 1.02 -
        score;
      const deep = Math.ceil(n / cols);
      const high =
        rack.bottom -
        (side?.getBoundingClientRect().bottom ?? rack.top) -
        14 -
        t * 0.28 -
        deep * t * 0.12 -
        (deep - 1) * t * 0.06;
      let best = { size: 0 };
      for (const lines of [1, 2, 3]) {
        const per = Math.ceil(slots / lines);
        // a short hand runs on in fewer lines than the longest
        const each = lengths.map((l) => Math.ceil(l / per));
        const rows = Array.from({ length: deep }, (_, i) =>
          Math.max(...each.slice(i * cols, (i + 1) * cols)),
        );
        const size = Math.min(
          cols === 2 ? t / 2 : t, // two columns leave the melds in sight
          wide / (per + 0.3),
          high / rows.reduce((sum, r) => sum + r * 1.39 + (r - 1) * 0.08, 0),
        );
        if (size > best.size) best = { size, per };
      }
      el.style.setProperty("--hand-t", `${Math.floor(best.size)}px`);
      el.style.setProperty("--per", best.per);
    };
    fit();
    addEventListener("resize", fit);
    // once the side column has moved (useSideFit, Board.jsx)
    el.addEventListener("fit", fit);
    return () => {
      removeEventListener("resize", fit);
      el.removeEventListener("fit", fit);
    };
  });
  return (
    <div className="hands" ref={ref}>
      {players.map((player) => {
        const hand = myHand(player);
        if (!hand.some(Boolean)) return null;
        const name = nameOf(okeyState.players.find((p) => p.id === player));
        const score = okeyState.scores?.[player]?.[round];
        return (
          <div key={player} className="hand" data-hand={player}>
            <span className="avatar" style={{ "--c": seatColors[player] }}>
              {initial(name)}
            </span>
            <b className="score">{score > 0 ? `+${score}` : score}</b>
            <div className="tiles">
              {[0, rowOf(okeyState, player)].map((from) => {
                const row = hand.slice(from, from + rowOf(okeyState, player));
                return (
                  <span key={from} className="half">
                    {row
                      .slice(0, row.findLastIndex(Boolean) + 1)
                      .map((tile, i) =>
                        tile ? (
                          <Tile key={tile.id} tile={tile} disabled />
                        ) : (
                          <i key={i} className="gap" />
                        ),
                      )}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// how long a discard taken at once still shows on its pile, ms
const LINGER = 2000;

// A player's discard pile, between them and the next player, who may take
// its top tile; anyone else can catch the latest discard
export function DiscardPile({ player, small }) {
  const {
    okeyState,
    me,
    myDiscardPile,
    isMyTurn,
    discardTile,
    act,
    held,
    heldDraw,
    unhold,
    dragging,
    touched,
    myHand,
    drawTile,
  } = useContext(OkeyContext);
  const monitor = useDragDropManager().getMonitor();
  useEffect(() => {
    dragging.current = (id) =>
      monitor.isDragging() && monitor.getItem().tile.id === id;
  }, [dragging, monitor]);
  function onDiscard(tile, index) {
    const took = okeyState.tookDiscard;
    if (took?.tileId === tile.id && took.from === player)
      act(returnDiscard, me);
    else discardTile(player, tile, index);
  }
  const pile = myDiscardPile(player);
  const top = pile.at(-1);
  // The latest discard taken off this pile sooner than LINGER after this
  // page saw it land stays in view for the rest of that time, faded
  // (slot.css): taken at once, the table never saw what was thrown.
  const thrown = useRef(null); // { tile, at, deal }
  const [taken, setTaken] = useState(null); // { tile, until }
  useEffect(() => {
    const was = thrown.current;
    if (top && top.id === okeyState.lastDiscard) {
      if (was?.tile.id !== top.id) {
        thrown.current = {
          tile: top,
          at: performance.now(),
          deal: okeyState.deal,
        };
        setTaken(null);
      }
      return;
    }
    thrown.current = null;
    if (!was || was.deal !== okeyState.deal) return;
    if (pile.some((x) => x.id === was.tile.id)) return;
    const until = was.at + LINGER;
    if (until > performance.now()) setTaken({ tile: was.tile, until });
  }, [top, pile, okeyState.lastDiscard, okeyState.deal]);
  useEffect(() => {
    if (!taken) return;
    const timer = setTimeout(
      () => setTaken(null),
      taken.until - performance.now(),
    );
    return () => clearTimeout(timer);
  }, [taken]);
  // the pair round: a tap on a pile spreads all its tiles beside it, to
  // look through; another tap, there or anywhere, puts them back. Ctrl held
  // on its own spreads every pile, till it's let go
  const [peek, setPeek] = useState(false);
  const pileRef = useRef();
  const canPeek = pile.length > 1 && peekable(okeyState);
  const all = useHeld("Control", canPeek);
  useEffect(() => {
    if (!peek) return;
    made("pile");
    const away = (e) => !pileRef.current?.contains(e.target) && setPeek(false);
    addEventListener("pointerdown", away);
    return () => removeEventListener("pointerdown", away);
  }, [peek]);
  const caught = isCaught(okeyState, top?.id);
  // my discard, there to take back a moment, or till the others' time to
  // take the last one ends
  const ghost = held && player === me && myHand(me).find((t) => t?.id === held);
  // a touch takes it back to where it was on my rack, unless it's dragged to
  // another place there; the click that ends the touch is for nothing else
  const kept = useRef(false);
  const touch = () => {
    touched.current = kept.current = true;
    const end = (e) => {
      removeEventListener("pointerup", end);
      removeEventListener("pointercancel", end);
      touched.current = false;
      // a drag ends after this, where it's dropped
      if (monitor.isDragging()) return;
      if (e.type === "pointerup") made("unthrow");
      unhold();
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  };
  // Call! for the latest discard, whoever threw it, always over the pile
  // left of your rack, beside Take: two answers to the same tile, a thumb
  // away (along the top it would lie on the melds or on the tile you'd
  // drag). Its pile glows (latest). Whether it fits a meld is for them to
  // see.
  const latest = okeyState.lastDiscard;
  const canCatch = !small && player !== me && me && !cantCatch(okeyState, me);
  // Take: the discard onto your rack, as dragging it there does
  // (Rack's onDrop), for whom a drag is hard. On your turn the previous
  // discard, waiting out the others' time to catch it; out of turn the one
  // on offer, claimed (outOfTurnTakes). Only when the rule would let it.
  // While it waits, a ghost on the rack, it's Cancel, as dragging the
  // ghost off is.
  const offer = upForClaim(okeyState);
  const claimed =
    offer && okeyState.players.find((p) => p.id === me)?.claim?.id === offer.id;
  const slot = me ? freeSlot(myHand(me), lineOf(okeyState, me)) : -1;
  const lets = (s) => s && typeof s !== "string";
  function takeButton() {
    if (small || player === me || !me) return null;
    if (heldDraw?.tile.source === `discard-${player}`)
      return { cancel: unhold };
    if (claimed) return { cancel: () => act(claimDiscard, me, null) };
    if (heldDraw || slot < 0) return null;
    if (isMyTurn()) {
      return top && lets(drawRule(okeyState, me, top, slot))
        ? { tile: top.id, press: () => drawTile(me, top, slot, true) }
        : null;
    }
    return offer && lets(claimDiscard(okeyState, me, slot))
      ? { tile: offer.tileId, press: () => act(claimDiscard, me, slot) }
      : null;
  }
  const take = takeButton();
  const press = {
    catch: canCatch && (() => act(catchDiscard, me)),
    take: take && (take.cancel ?? take.press),
  };
  // T again puts back the discard it took off this pile, where that's free
  // (returnDiscard): a penalty is never a key pressed twice
  const took = okeyState.tookDiscard;
  const { takeMustBeUsed, returnPenalty } = okeyState.rules ?? {};
  const putBack =
    !!me &&
    took?.player === me &&
    took.from === player &&
    !(takeMustBeUsed && !took.opened && returnPenalty) &&
    myHand(me).some((x) => x?.id === took.tileId) &&
    (() => act(returnDiscard, me));
  useKey("c", press.catch);
  useKey("t", press.take || putBack);
  return (
    <div
      ref={pileRef}
      className={`discardPile ${small ? "small" : ""} ${pile.length ? "" : "empty"}`}
      data-pile={player}
      onPointerDownCapture={() => (kept.current = false)}
      onClickCapture={(e) => kept.current && e.stopPropagation()}
      onClick={(e) => canPeek && !e.target.closest("button") && setPeek(!peek)}
    >
      <span className="count">{pile.length}</span>
      {(peek || all) && canPeek && (
        <div className="peek">
          {pile.map((tile) => (
            <TileFace key={tile.id} id={tile.id} />
          ))}
        </div>
      )}
      <Slot
        type="DISCARD"
        showBorder
        className={
          ghost
            ? "ghost"
            : taken
              ? "taken"
              : caught
                ? "caught"
                : top?.id === okeyState.lastDiscard
                  ? "latest"
                  : ""
        }
        onDrop={onDiscard}
        onPointerDown={ghost ? touch : undefined}
        tile={ghost || taken?.tile || top}
        disabled={!ghost && !!taken}
        // the latest discard lies turned on the tile before it, both in
        // sight; one that lingers lies alone (see-through, two faces at
        // once read as neither)
        under={
          !ghost &&
          !taken &&
          !caught &&
          top?.id === okeyState.lastDiscard &&
          pile.length > 1 && (
            <span className="under" aria-hidden="true">
              <TileFace id={pile.at(-2).id} />
            </span>
          )
        }
        canDiscard={() => isMyTurn(player)}
      />
      {take && (
        <button
          className={take.cancel ? "take cancel" : "take"}
          onClick={(e) => {
            // or Space or Enter would press it again
            e.currentTarget.blur();
            press.take();
          }}
        >
          {take.cancel ? (
            t("Cancel")
          ) : (
            <>
              <TileFace id={take.tile} />
              {t("Take")}
            </>
          )}
          <kbd>T</kbd>
        </button>
      )}
      {canCatch && (
        <button className="catch" onClick={press.catch}>
          {/* which tile: it may lie on another pile */}
          <TileFace id={latest} />
          {t("Call!")}
          <kbd>C</kbd>
        </button>
      )}
    </div>
  );
}

export default Rack;
