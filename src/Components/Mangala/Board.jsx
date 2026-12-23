import { Undo, useChangedAt } from "../Table";
import { t } from "../../i18n";
import { useKey } from "../../hooks/useKey";
import { useWake } from "../../hooks/useWake";
import { pitsOf, seatOf, sow, storeOf, undo } from "./rules";
import { nextMs, shown } from "./show";
import NextTap from "../Table/NextTap";
import Spot, { useBoardKeys } from "../Table/Spot";
import { winsOf } from "../Table/match";
import "./mangala.css";
import "./mangala.float.css";

// The board on the table: each side's six pits along its own edge, its
// store on its right, 48 glass stones in them (mangala.css lays it out).
export const COLOR = ["red", "blue"];

// where the pit `i` is as `viewer` sees it: its column, the stores 0 and 7,
// and its row, the far side's 0
function placeOf(i, viewer) {
  const from = (i - 7 * viewer + 14) % 14;
  return from < 7 ? [from + 1, 1] : [13 - from, 0];
}

// the k-th stone in a pit, how far from its middle: out in a spiral, the
// ones past its edge over the first again; a store is two pits tall
function lies(k, store) {
  const most = store ? 34 : 12;
  const r = Math.sqrt(((k % most) + 0.4) / most);
  const turn = k * 2.4 + Math.floor(k / most);
  return [
    Math.cos(turn) * r * (store ? 0.32 : 0.29),
    Math.sin(turn) * r * (store ? 0.78 : 0.3),
  ];
}

// The game on it (`table`, Table's useTable): the seat to move taps one of
// its pits, its stones seen sown one by one (show.js), what they take gone
// to the store after; nothing's played till they're down. The last sowing
// is its player's to take back; over, a tap on the board starts the next.
export default function Board({ state, table }) {
  const { live, mine, near, far, across, names, note, act, deal } = table;
  const { last, winner, back } = state;
  const seenAt = useChangedAt(last.n, live);
  const ms = seenAt ? Date.now() - seenAt : Infinity;
  const settled = last.kind !== "sow" || ms >= last.ms;
  useWake(settled ? null : seenAt + nextMs(last, ms));
  const { pits, hand } = shown(state, ms);

  const me = mine.includes(state.turn) ? state.turn : mine[0];
  const playing = settled && me !== undefined && state.turn === me;
  // across the table from the viewer, on this device: turned to them
  const away = (seat) => across && seat !== near;
  const over = settled && state.turn === null && last.kind !== "new";
  const said =
    note ??
    (!settled
      ? null
      : winner
        ? winsOf(state, names[winner.seat])
        : state.draw
          ? t("Draw")
          : last.again && t(`${names[state.turn]} plays again`));
  const next = over && deal;
  useKey("n", next);
  useBoardKeys(
    me !== undefined && state.turn !== null,
    pitsOf(me ?? 0).find((i) => state.pits[i].length) ?? 0,
  );

  const side = (seat) => (
    <div className={`mg-side${away(seat) ? " over" : ""}`} data-felt="">
      {said && (seat === near || across) && <p className="mg-said">{said}</p>}
      {back?.seat === seat && mine.includes(seat) && (
        <Undo className="mg-undo" onClick={() => act(undo(state, seat))} />
      )}
    </div>
  );
  const count = (i) => (
    <b className={away(seatOf(i)) ? "over" : undefined}>
      {pits[i].length || ""}
    </b>
  );

  const stones = [];
  const put = (stone, k, i, held) => {
    const store = i === storeOf(seatOf(i));
    const [col, row] = placeOf(i, near);
    const [dx, dy] = lies(k, store && !held).map((d) => (held ? d * 0.8 : d));
    stones.push(
      <i
        key={stone}
        className={`mg-stone c${stone % 5}${held ? " held" : ""}`}
        style={{ "--x": col + 0.5 + dx, "--y": (store ? 1 : row + 0.5) + dy }}
      />,
    );
  };
  pits.forEach((pit, i) => pit.forEach((stone, k) => put(stone, k, i)));
  hand?.stones.forEach((stone, k) => put(stone, k, hand.at, true));
  // in the same order every time: one moved in the page doesn't slide
  stones.sort((a, b) => a.key - b.key);

  return (
    <div className="mg-scene">
      {side(far)}
      <div className={`mg-board${settled ? "" : " sowing"}`}>
        {[far, near].map((seat) => (
          <div
            key={seat}
            className={`mg-store ${COLOR[seat]}${seat === near ? " near" : ""}`}
            title={names[seat]}
            data-store={seat}
          >
            <span />
            {count(storeOf(seat))}
          </div>
        ))}
        {[far, near].map((seat) => (
          <div key={seat} className={`mg-row${seat === near ? " near" : ""}`}>
            {(seat === near ? pitsOf(seat) : pitsOf(seat).reverse()).map(
              (i) => (
                <Spot
                  key={i}
                  id={i}
                  className={`mg-pit${playing && seat === me && pits[i].length ? " open" : ""}${!settled && last.from === i ? " from" : ""}`}
                  data-pit={i}
                  aria-label={t(`Pit ${(i % 7) + 1}: ${pits[i].length}`)}
                  onClick={() => playing && act(sow(state, me, i))}
                >
                  <span />
                  {count(i)}
                </Spot>
              ),
            )}
          </div>
        ))}
        <div className="mg-stones">{stones}</div>
        {next && <NextTap table={table} onClick={deal} />}
      </div>
      {side(near)}
    </div>
  );
}
