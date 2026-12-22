import { useEffect, useReducer, useRef } from "react";

// The players' pointers, at every table: drawn where they are on screen
// where every screen's table is laid out alike (Awareness.jsx), and turned
// round where each player's is laid out from their own seat (Pointers:
// Okey's, Batak's, Backgammon's). Each move goes to every page in the room
// and is passed on by each, so they're sent at most POINTER_MS apart, and
// not at all in a room of more than CROWD pages, which would swamp a phone.
// A pointer left still IDLE_MS is taken away, and nothing more sent for it
// till it moves.
export const POINTER_MS = 50;
// a player's colour (useStore.js), clear on the felt, wood and paper: their
// pointer's, and the lines they draw (Drawing.jsx)
export const INK = {
  red: "#ff5252",
  green: "#b2ff59",
  blue: "#40c4ff",
  orange: "#ffab40",
  yellow: "#ffeb3b",
};
export const IDLE_MS = 10000;
export const CROWD = 8;
export const crowded = (awareness) => awareness.getStates().size > CROWD;

// a part of the page one player's alone (Tombala's card, your rack at
// Okey, your hand at Batak), marked data-private: their pointer over it
// isn't sent, and no one's shows on it
export const overPrivate = (el) => !!el?.closest?.("[data-private]");

// A pointer's updates to the room: `send` called at most every POINTER_MS
// with the last place it's given, null for none, never null twice running;
// and with null once the pointer's been still IDLE_MS. `cancel` drops what
// waits.
export function sender(send) {
  let last = -Infinity;
  let timer = 0;
  let idle = 0;
  let next;
  let sent;
  const flush = () => {
    timer = 0;
    if (next === null && sent === null) return;
    last = performance.now();
    sent = next;
    send(next);
  };
  const call = (value) => {
    next = value;
    clearTimeout(idle);
    if (value !== null) idle = setTimeout(() => call(null), IDLE_MS);
    if (timer) return;
    const wait = last + POINTER_MS - performance.now();
    if (wait <= 0) flush();
    else timer = setTimeout(flush, wait);
  };
  call.cancel = () => {
    clearTimeout(timer);
    clearTimeout(idle);
  };
  return call;
}

// the pointers drawn over the page, each a dot in its player's colour and
// their name, light with a dark edge to read on anything; none under a layer
// (LayerStack.css)
export function PointerMarks({ marks }) {
  return (
    <svg
      className="pointers"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        padding: 0,
        margin: 0,
        zIndex: 100,
        pointerEvents: "none",
      }}
    >
      {marks.map(({ id, x, y, name, color }) => (
        <g key={id}>
          <circle
            cx={x}
            cy={y}
            r={6}
            fill={INK[color] ?? INK.yellow}
            stroke="#000"
            strokeWidth={2}
          />
          <text
            x={x + 9}
            y={y - 7}
            fill="#fff"
            stroke="#000"
            strokeWidth={3}
            strokeLinejoin="round"
            paintOrder="stroke"
            style={{ fontSize: 12, fontWeight: 700 }}
          >
            {name}
          </text>
        </g>
      ))}
    </svg>
  );
}

// where a point on screen is on `area` (the table's felt, or its board),
// x to the right and y up, each -1 … 1, as a knock's (knock.js); null off
// it, and the area's box, to draw on
const boxOf = (area) => document.querySelector(area)?.getBoundingClientRect();
function onArea(area, px, py) {
  const r = boxOf(area);
  if (!r?.width || !r.height) return null;
  const x = ((px - r.left) / r.width) * 2 - 1;
  const y = 1 - ((py - r.top) / r.height) * 2;
  return Math.abs(x) <= 1 && Math.abs(y) <= 1 ? { x, y } : null;
}

// the others seen from across the table, the way Okey lays its seats out:
// turned round
export const ACROSS = ({ x, y }) => ({ x: -x, y: -y });

// At a table laid out for each player from their own seat: a seated page's
// pointer sent as a spot on `area` (`spot`: { x, y }, with what `sent`
// adds, such as its seat), and the others' drawn on this page's `area`
// where `turn` puts them as this page sees the table (ACROSS, or by seat
// as a knock's, spotOf), so a hand seems to reach in from its player's
// side, never up from your own rack or hand.
export default function Pointers({
  awareness,
  seated,
  turn,
  sent,
  area = "[data-knocks]",
}) {
  const [, redraw] = useReducer((n) => n + 1, 0);
  const latest = useRef();
  latest.current = sent;
  useEffect(() => {
    if (!seated) return;
    const send = sender((spot) => awareness.setLocalStateField("spot", spot));
    const move = (e) => {
      const spot =
        !overPrivate(e.target) &&
        !crowded(awareness) &&
        onArea(area, e.clientX, e.clientY);
      send(spot ? { ...spot, ...latest.current } : null);
    };
    addEventListener("pointermove", move);
    return () => {
      removeEventListener("pointermove", move);
      send.cancel();
      awareness.setLocalStateField("spot", null);
    };
  }, [awareness, seated, area]);
  useEffect(() => {
    awareness.on("change", redraw);
    return () => awareness.off("change", redraw);
  }, [awareness]);

  const r = boxOf(area);
  if (!r || crowded(awareness)) return null;
  const marks = [...awareness.getStates()].flatMap(([id, s]) => {
    if (id === awareness.clientID || !s?.spot) return [];
    const { x, y } = turn(s.spot);
    const px = r.left + ((x + 1) / 2) * r.width;
    const py = r.top + ((1 - y) / 2) * r.height;
    if (overPrivate(document.elementFromPoint(px, py))) return [];
    return [{ id, x: px, y: py, name: s.user?.name, color: s.user?.color }];
  });
  return <PointerMarks marks={marks} />;
}
