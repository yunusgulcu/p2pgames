import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-hot-toast";
import { uniqBy } from "lodash-es";
import { useAwareness, useDoc, useMap, useWebRtc } from "../vendor/y-react";
import { useAuthStore } from "../hooks/useStore";
import { useEscape } from "../hooks/useKey";
import { signalingServers, peerOpts } from "../constants";
import Credits from "./Credits";
import StatsDialog from "./Stats/StatsDialog";
import { usePlaying } from "./HowToPlay";
import coffee from "../assets/coffee.svg";
import king from "./Chess/assets/kl.svg";
import { t, turkish } from "../i18n";
import { PUBLIC, inPublic } from "../publicRooms";
import "./menu.css";
import "./nudge.float.css";

// Each way to play a game the room can (root.jsx): the game, the room's
// `game`, and the mode its table plays (Table's useTable; none, Go:
// the game as its table has it), or `kinds`, the modes picked at the table,
// for the search and the stats, the `first` of them till one is;
// its name (Okey and Go as they are: t() would make Go the login's "Gir"),
// a kind of it under the name, and its icon, the game's own material:
// grid paper, the walnut case, a tile on the felt, the kaya board
const paper = (
  <>
    <rect width="40" height="40" fill="#fdfaf2" />
    <path
      d="M0 10h40M0 20h40M0 30h40M10 0v40M20 0v40M30 0v40"
      stroke="#cfdcf3"
    />
  </>
);
const x = (at, size, width) => (
  <path
    d={`M${at[0]} ${at[1]}l${size} ${size}M${at[0] + size} ${at[1]}l${-size} ${size}`}
    stroke="#2747a0"
    strokeWidth={width}
    strokeLinecap="round"
  />
);
const o = (at, r, width) => (
  <circle
    cx={at[0]}
    cy={at[1]}
    r={r}
    fill="none"
    stroke="#c62828"
    strokeWidth={width}
  />
);
const white = (cx, cy) => (
  <circle cx={cx} cy={cy} r="4.5" fill="#f6efe0" stroke="#bba882" />
);
const black = (cx, cy) => (
  <circle cx={cx} cy={cy} r="4.5" fill="#2a2a2a" stroke="#000" />
);
const tile = (
  <>
    <rect width="40" height="40" fill="#2a6a1f" />
    <rect x="11" y="9" width="18" height="25" rx="3" fill="#cbb68a" />
    <rect x="11" y="6" width="18" height="25" rx="3" fill="#fbf6e8" />
    <text
      x="20"
      y="25"
      textAnchor="middle"
      fontSize="16"
      fontWeight="800"
      fill="#c62828"
    >
      7
    </text>
  </>
);
// the ones most likely picked first, a guess. `links`: the addresses that open
// a new room at it (main.jsx)
export const PLAYS = [
  {
    // its rules picked in its lobby (⋯ → Rules), Americano's till then
    game: "okey",
    links: PUBLIC.okey,
    name: "Okey",
    kinds: { americano: t("Americano"), classic: t("Classic"), 101: "101" },
    icon: tile,
  },
  {
    game: "backgammon",
    mode: "tavla",
    links: ["backgammon", "tavla"],
    name: t("Backgammon"),
    icon: (
      <>
        <rect width="40" height="40" fill="#4a2c17" />
        <rect x="4" y="4" width="32" height="32" rx="2" fill="#ead9c0" />
        <path d="M4 4l6 20 6-20zM24 4l6 20 6-20z" fill="#2b1a10" />
        <path d="M14 4l6 20 6-20z" fill="#8e4f28" />
        <circle cx="13" cy="29" r="5.5" fill="#f6efe0" stroke="#bba882" />
        <circle cx="26" cy="29" r="5.5" fill="#2a2a2a" stroke="#000" />
      </>
    ),
  },
  {
    // its mode, a match's length, picked at the table (⋯), as Go's size
    game: "batak",
    links: ["batak"],
    name: "Batak",
    icon: (
      <>
        <rect width="40" height="40" fill="#2a6a1f" />
        <g stroke="#bbb" strokeWidth="0.8">
          <rect
            x="6"
            y="8"
            width="17"
            height="24"
            rx="2"
            fill="#fffdf8"
            transform="rotate(-12 14 20)"
          />
          <rect
            x="17"
            y="8"
            width="17"
            height="24"
            rx="2"
            fill="#fffdf8"
            transform="rotate(10 26 20)"
          />
        </g>
        <text
          x="11"
          y="23"
          fontSize="11"
          fill="#1c1c1c"
          transform="rotate(-12 14 20)"
        >
          ♠
        </text>
        <text
          x="23"
          y="25"
          fontSize="11"
          fill="#c62828"
          transform="rotate(10 26 20)"
        >
          ♥
        </text>
      </>
    ),
  },
  // two squares' pieces
  {
    game: "chess",
    links: ["chess", "satranc"],
    name: t("Chess"),
    icon: (
      <>
        <rect width="40" height="40" fill="#ead9c0" />
        <path d="M20 0h20v20H20zM0 20h20v20H0z" fill="#6e4b33" />
        <image href={king} x="1" y="1" width="38" height="38" />
      </>
    ),
  },
  {
    // how many rounds, picked at the table (⋯)
    game: "pisyedili",
    links: ["pisyedili"],
    name: "Pis yedili",
    // a seven on the felt, another under it
    icon: (
      <>
        <rect width="40" height="40" fill="#2a6a1f" />
        <g stroke="#bbb" strokeWidth="0.8" fill="#fffdf8">
          <rect
            x="7"
            y="7"
            width="18"
            height="26"
            rx="2"
            transform="rotate(-14 16 20)"
          />
          <rect x="15" y="7" width="18" height="26" rx="2" />
        </g>
        <text
          x="24"
          y="21"
          textAnchor="middle"
          fontSize="15"
          fontWeight="800"
          fill="#1c1c1c"
        >
          7
        </text>
        <text x="24" y="31" textAnchor="middle" fontSize="11" fill="#1c1c1c">
          ♣
        </text>
      </>
    ),
  },
  {
    game: "yacht",
    links: PUBLIC.yacht,
    name: t("Yacht"),
    // a sail of a die over the water
    icon: (
      <>
        <rect width="40" height="40" fill="#4fc3f7" />
        <path d="M0 31q5-3 10 0t10 0 10 0 10 0v9H0z" fill="#1565c0" />
        <path d="M7 27h26l-4 6H11z" fill="#6d4c41" />
        <rect x="10" y="5" width="20" height="20" rx="4" fill="#fffdf6" />
        <path d="M20 25v3" stroke="#6d4c41" strokeWidth="2" />
        {[
          [15, 10],
          [25, 10],
          [20, 15],
          [15, 20],
          [25, 20],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#222" />
        ))}
      </>
    ),
  },
  {
    // its language picked at the table, before Start: at first the one the
    // page of whoever opens it is in
    game: "wordtiles",
    links: ["wordtiles", "kelime"],
    first: () => (turkish ? "tr" : "en"),
    name: t("Word tiles"),
    kinds: { tr: t("Turkish"), en: t("English"), mixed: t("Mixed") },
    // two letter tiles on its board
    icon: (
      <>
        <rect width="40" height="40" fill="#eadfc8" />
        <path d="M0 10h40M0 30h40M20 0v40" stroke="#5b3a1e" strokeWidth="0.8" />
        {["A", "Z"].map((l, i) => (
          <g key={l} transform={`translate(${i * 18} 0)`}>
            <rect x="3" y="12" width="16" height="17" rx="2.5" fill="#cbb68a" />
            <rect x="3" y="11" width="16" height="16" rx="2.5" fill="#fbf6e8" />
            <text
              x="11"
              y="23.5"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill="#222"
            >
              {l}
            </text>
          </g>
        ))}
      </>
    ),
  },
  {
    // to how many points, picked at the table (⋯)
    game: "dominoes",
    links: ["dominoes", "domino"],
    name: t("Dominoes"),
    // two tiles end to end, five to five
    icon: (
      <>
        <rect width="40" height="40" fill="#2a6a1f" />
        <g fill="#fbf6e8" stroke="#8d7a55" strokeWidth="0.8">
          <rect x="3" y="4" width="15" height="30" rx="2.5" />
          <rect x="18.5" y="19" width="18.5" height="15" rx="2.5" />
        </g>
        <path d="M5 19h11" stroke="#8d7a55" />
        {[
          [10.5, 11.5],
          ...[6.5, 14.5].flatMap((x) => [22.5, 30.5].map((y) => [x, y])),
          [10.5, 26.5],
          ...[22, 33.5].flatMap((x) => [22.5, 30.5].map((y) => [x, y])),
          [27.75, 26.5],
        ].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" fill="#222" />
        ))}
      </>
    ),
  },
  {
    game: "fourinarow",
    links: ["fourinarow"],
    name: t("Four in a row"),
    icon: (
      <>
        <rect width="40" height="40" fill="#dcb06b" />
        {[7, 20, 33].flatMap((x) =>
          [7, 20, 33].map((y) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#4a2c14" />
          )),
        )}
        <circle cx="7" cy="33" r="5" fill="#1c1c1c" />
        <circle cx="20" cy="33" r="5" fill="#f7f5ee" />
        <circle cx="20" cy="20" r="5" fill="#1c1c1c" />
        <circle cx="33" cy="33" r="5" fill="#f7f5ee" />
      </>
    ),
  },
  {
    game: "seabattle",
    links: ["seabattle", "amiralbatti"],
    name: t("Sea battle"),
    // a ship on its sea, hit once
    icon: (
      <>
        <rect width="40" height="40" fill="#1d5f8a" />
        <path
          d="M10 0v40M20 0v40M30 0v40M0 10h40M0 20h40M0 30h40"
          stroke="#fff"
          strokeWidth="0.6"
          opacity="0.35"
        />
        <path
          d="M5 15.5h21q6 1 9 4.5-3 3.5-9 4.5H5q-2-4.5 0-9z"
          fill="#b9c2c9"
          stroke="#37474f"
        />
        <circle cx="11" cy="20" r="2" fill="#78868f" />
        <path
          d="M22 13l2 4.5 5-1.5-2.5 4 3.5 3.5-5-.3L22 28l-2-4.8-5 .3 3.5-3.5L16 16l4 1.5z"
          fill="#e53935"
          stroke="#ffd54f"
        />
      </>
    ),
  },
  // a card, a number covered, and the bag's last
  {
    game: "tombala",
    links: ["tombala"],
    name: "Tombala",
    icon: (
      <>
        <rect width="40" height="40" fill="#2a6a1f" />
        <rect x="3" y="8" width="34" height="18" rx="2" fill="#fdf6e3" />
        <path
          d="M3 14h34M3 20h34M9.8 8v18M16.6 8v18M23.4 8v18M30.2 8v18"
          stroke="#d8c9a3"
          strokeWidth="0.6"
        />
        <circle cx="13.2" cy="17" r="2.6" fill="#c62828" />
        <circle
          cx="29"
          cy="31"
          r="6"
          fill="#fdf6e3"
          stroke="#c62828"
          strokeWidth="1.4"
        />
        <text
          x="29"
          y="33.6"
          textAnchor="middle"
          fontSize="7"
          fontWeight="800"
          fill="#c62828"
        >
          42
        </text>
      </>
    ),
  },
  {
    game: "backgammon",
    mode: "dama",
    links: ["dama"],
    name: t("Dama"),
    icon: (
      <>
        <rect width="40" height="40" fill="#e2c48f" />
        <path
          d="M10 0v40M20 0v40M30 0v40M0 10h40M0 20h40M0 30h40"
          stroke="#8a6436"
        />
        {black(15, 15)}
        {black(25, 15)}
        {white(15, 25)}
        {white(25, 25)}
      </>
    ),
  },
  {
    game: "ludo",
    links: ["ludo", "kizmabirader"],
    name: t("Ludo"),
    // two pieces on the cross of its board
    icon: (
      <>
        <rect width="40" height="40" fill="#f3e3bd" />
        <path
          d="M14 0h12v14h14v12H26v14H14V26H0V14h14z"
          fill="#fffdf8"
          stroke="#6b5636"
        />
        {[
          ["#00897b", 12, 14],
          ["#e65100", 27, 22],
        ].map(([fill, x, y]) => (
          <g
            key={fill}
            transform={`translate(${x} ${y})`}
            fill={fill}
            stroke="#fff"
            strokeWidth="1.2"
          >
            <path d="M-7 11c0-6 4-7 4-11h6c0 4 4 5 4 11z" />
            <circle cy="-3" r="5" />
          </g>
        ))}
      </>
    ),
  },
  {
    game: "tictactoe",
    mode: "classic",
    links: ["tictactoe", "xox"],
    name: t("Tic-tac-toe"),
    kind: t("Classic"),
    icon: (
      <>
        {paper}
        {x([8, 8], 10, 3)}
        {o([27, 27], 6, 3)}
      </>
    ),
  },
  // two rows of pits, glass stones in them, and the stores
  {
    game: "mangala",
    links: ["mangala"],
    name: "Mangala",
    icon: (
      <>
        <rect width="40" height="40" fill="#2a6a1f" />
        <rect x="2" y="9" width="36" height="22" rx="5" fill="#7a4c2a" />
        <g fill="#3f2511">
          <rect x="4" y="12" width="5" height="16" rx="2.5" />
          <rect x="31" y="12" width="5" height="16" rx="2.5" />
          {[13, 20, 27].flatMap((x) =>
            [15.5, 24.5].map((y) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="3" />
            )),
          )}
        </g>
        {[
          [12, 15, "#5cc4e8"],
          [14.2, 16.3, "#f2b134"],
          [20, 24.5, "#ef7d6d"],
          [26, 15, "#7dcf6b"],
          [28, 16.5, "#5cc4e8"],
          [33.5, 17, "#f2b134"],
          [33.2, 21, "#ef7d6d"],
          [6.5, 23, "#7dcf6b"],
        ].map(([x, y, fill]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" fill={fill} />
        ))}
      </>
    ),
  },
  {
    game: "snakes",
    links: ["snakes", "snakesandladders", "yilanmerdiven"],
    name: t("Snakes and ladders"),
    // a ladder up four of its squares, a snake down them
    icon: (
      <>
        <rect width="40" height="40" fill="#fff3d6" />
        <path d="M0 0h20v20H0zM20 20h20v20H20z" fill="#f6d9a0" />
        <path
          d="M7 36L15 5M13 37L21 6M8.5 30l6 1.5M10.5 22l6 1.5M12.5 14l6 1.5"
          fill="none"
          stroke="#a8713a"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M30 8q-8 6 0 12t0 13"
          fill="none"
          stroke="#2e7d32"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle cx="30.5" cy="7.5" r="3.8" fill="#2e7d32" />
        <circle cx="31.5" cy="6.5" r="1" fill="#fff" />
      </>
    ),
  },
  {
    game: "memory",
    links: ["memory", "hafiza"],
    name: t("Memory"),
    // a card face down over one turned up
    icon: (
      <>
        <rect width="40" height="40" fill="#2e7d32" />
        <rect
          x="6"
          y="6"
          width="18"
          height="18"
          rx="3"
          fill="#2b6399"
          stroke="#fffdf8"
          strokeWidth="2"
        />
        <rect x="16" y="16" width="19" height="19" rx="3" fill="#fffdf8" />
        <path
          d="M25.5 31.5c-4-3-6.5-5-6.5-7.7a3.3 3.3 0 0 1 6.5-1 3.3 3.3 0 0 1 6.5 1c0 2.7-2.5 4.7-6.5 7.7z"
          fill="#c62828"
        />
      </>
    ),
  },
  {
    game: "sos",
    links: ["sos"],
    name: "SOS",
    icon: (
      <>
        {paper}
        {[
          ["S", 5, "#2747a0"],
          ["O", 15, "#c62828"],
          ["S", 25, "#2747a0"],
        ].map(([l, at, fill]) => (
          <text
            key={at}
            x={at + 5}
            y={at + 9}
            textAnchor="middle"
            fontSize="13"
            fontWeight="800"
            fill={fill}
          >
            {l}
          </text>
        ))}
        <path
          d="M4 3.5 36 35.5"
          stroke="#2747a0"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.7"
        />
      </>
    ),
  },
  // on Tic-tac-toe's paper
  {
    game: "dots",
    links: ["dots", "dotsandboxes"],
    name: t("Dots and boxes"),
    icon: (
      <>
        {paper}
        <path
          d="M10.5 12l8 1.5-8 2 8 1.5-8 2M20.5 12l8 1.5-8 2 8 1.5-8 2"
          fill="none"
          stroke="#c62828"
          strokeWidth="1.4"
          opacity="0.6"
        />
        <path
          d="M10 10h20M10 20h20M10 10v20M20 10v10M30 10v10"
          stroke="#2747a0"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {[10, 20, 30].flatMap((x) =>
          [10, 20, 30].map((y) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#333" />
          )),
        )}
      </>
    ),
  },
  {
    game: "backgammon",
    mode: "checkers",
    links: ["checkers"],
    name: t("Checkers"),
    icon: (
      <>
        <rect width="40" height="40" fill="#ead9c0" />
        <path
          d="M10 0h10v10H10zM30 0h10v10H30zM0 10h10v10H0zM20 10h10v10H20zM10 20h10v10H10zM30 20h10v10H30zM0 30h10v10H0zM20 30h10v10H20z"
          fill="#5a3820"
        />
        {black(25, 15)}
        {white(15, 25)}
      </>
    ),
  },
  // on Go's board
  {
    game: "gomoku",
    links: ["gomoku"],
    name: t("Five in a row"),
    icon: (
      <>
        <rect width="40" height="40" fill="#dcb06b" />
        <path
          d="M4 0v40M12 0v40M20 0v40M28 0v40M36 0v40M0 4h40M0 12h40M0 20h40M0 28h40M0 36h40"
          stroke="#7a5626"
          strokeWidth="0.6"
        />
        {[4, 12, 20, 28, 36].map((p) => (
          <circle key={p} cx={p} cy={40 - p} r="3.6" fill="#1c1c1c" />
        ))}
        <circle cx="12" cy="20" r="3.6" fill="#f7f5ee" stroke="#bbb" />
        <circle cx="28" cy="28" r="3.6" fill="#f7f5ee" stroke="#bbb" />
      </>
    ),
  },
  // its board's size picked at the table (its ⋯): the rules are the same
  {
    game: "go",
    links: ["go"],
    name: "Go",
    icon: (
      <>
        <rect width="40" height="40" fill="#dcb06b" />
        <path
          d="M8 0v40M20 0v40M32 0v40M0 8h40M0 20h40M0 32h40"
          stroke="#7a5626"
        />
        <circle cx="20" cy="20" r="7" fill="#1c1c1c" />
        <circle cx="18" cy="18" r="2" fill="#555" />
        <circle cx="32" cy="32" r="7" fill="#f7f5ee" stroke="#bbb" />
      </>
    ),
  },
  {
    game: "tictactoe",
    mode: "super",
    links: ["supertictactoe", "superxox"],
    name: t("Tic-tac-toe"),
    kind: t("Super"),
    icon: (
      <>
        {paper}
        <path
          d="M14 3v34M26 3v34M3 14h34M3 26h34"
          stroke="#333"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {x([5, 5], 5, 1.8)}
        {o([20, 20], 3, 1.8)}
        {x([29, 29], 5, 1.8)}
        {o([32, 8], 3, 1.8)}
      </>
    ),
  },
];

// the way of playing `p` (one of PLAYS) says, for its table to take up
export const pickMode = (p) => {
  const mode = p.mode ?? p.first?.();
  if (mode)
    usePlaying.setState({ pick: { game: p.game, mode, first: !p.mode } });
};

// The room's game, the same for everyone in it, in the room's Yjs map
// `room`: Okey till one's picked, and for someone joining, till the
// room's comes over the network. A tab reloaded alone in its room brings
// back the one it was at, as `seed` (root.jsx), under any picked since.
export const useRoomGame = () => {
  useMap("room"); // re-render on every change
  const room = useDoc().getMap("room");
  // a public room's is its name's
  const open = inPublic();
  if (open) return [open.game, () => {}];
  const game = room.get("game") ?? room.get("seed")?.game;
  return [
    PLAYS.some((p) => p.game === game) ? game : "okey",
    (g) => room.set("game", g),
  ];
};

const share = () =>
  navigator.clipboard
    ?.writeText(window.location.href)
    .then(() => toast.success(t("Copied!")))
    .catch(() => toast(t("Couldn't copy")));

// who's in the room, once each (a player's tabs are one player), you
// first. Your name is changed where it is: ✎ or a tap on it, then Enter or
// a tap away keeps it, Esc leaves it as it was, and so does an empty one.
// The new name goes on your seat (OkeyContext, Table).
function Here() {
  const { roomId } = useParams();
  const provider = useWebRtc(roomId, { signaling: signalingServers, peerOpts });
  const { states } = useAwareness(provider.awareness);
  const me = useAuthStore((s) => s.currentUser);
  const rename = useAuthStore((s) => s.rename);
  const named = useAuthStore((s) => s.named);
  const [editing, setEditing] = useState(false);
  const mine = (u) => u.id === me.id;
  const here = uniqBy(
    [...states.values()].map((s) => s?.user).filter(Boolean),
    "id",
  ).sort((a, b) => mine(b) - mine(a));
  return (
    <ul className="here">
      {here.map((u) => (
        <li
          key={u.id}
          className={mine(u) ? "me" : undefined}
          onClick={() => mine(u) && setEditing(true)}
        >
          <span className="dot" style={{ background: u.color }}>
            {u.name?.[0]?.toUpperCase()}
          </span>
          {mine(u) && editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = e.target.username.value.trim();
                if (name && name !== me.name) rename(name);
                setEditing(false);
              }}
            >
              <input
                name="username"
                aria-label={t("Your name")}
                defaultValue={me.name}
                autoFocus
                onFocus={(e) => e.target.select()}
                onBlur={(e) => e.target.form.requestSubmit()}
                onKeyDown={(e) => {
                  if (e.key !== "Escape") return;
                  e.stopPropagation(); // the menu stays open
                  e.target.value = me.name;
                  e.target.blur();
                }}
              />
            </form>
          ) : (
            <>
              {u.name}
              {mine(u) && (
                <>
                  <small>({t("you")})</small>
                  <button
                    className={named ? "rename" : "rename nudge"}
                    aria-label={t("Change your name")}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    >
                      <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
                    </svg>
                  </button>
                </>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

// The site's menu, from ☰ in the corner: a card over the game, as the
// table's ⋯ opens from the other corner. A search over the games, and
// beside it the room's code, a tap on it copying the invite; every way to
// play each game in a grid that scrolls once there are more than fit (from
// the one being played); then who's here. A tap outside, Esc or a pick
// closes it. A pick takes the room there, everyone in it, as its table's
// players can between games (Table's useTable, Okey's MenuPicks), and says
// why not when it can't. Opened afresh each time (root.jsx): its search
// empty, your name not being changed.
export default function Menu({ onClose }) {
  const { roomId } = useParams();
  const [q, setQ] = useState("");
  const [stats, setStats] = useState(false);
  const plays = PLAYS.filter((p) =>
    [p.name, p.kind, ...Object.values(p.kinds ?? {})]
      .join(" ")
      .toLocaleLowerCase()
      .includes(q.trim().toLocaleLowerCase()),
  );
  const [game, setGame] = useRoomGame();
  const mode = usePlaying((s) => s.mode);
  const at = (p) => p.game === game && (!p.mode || p.mode === mode);
  const pick = (p) => {
    onClose();
    if (at(p)) return;
    // a public room stays at its game: another's is somewhere else
    if (inPublic()) return location.assign(`/${p.links[0]}`);
    if (p.game !== game) {
      const { why } = usePlaying.getState();
      if (why) return toast(t(why), { id: "why" });
      setGame(p.game);
    }
    pickMode(p);
  };
  const list = useRef();
  useEffect(() => {
    list.current.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }, []);
  // the coffee and the credits go once the card runs out of room (a phone
  // on its side, a room full of people), so it scrolls only when nothing
  // else can go: checked as the screen, the people or the games change
  const card = useRef();
  const foot = useRef();
  useEffect(() => {
    const fit = () => {
      foot.current.style.display = "";
      const over = card.current.scrollHeight > card.current.clientHeight;
      foot.current.style.display = over ? "none" : "";
    };
    const seen = new ResizeObserver(fit);
    seen.observe(document.documentElement);
    seen.observe(list.current);
    seen.observe(card.current.querySelector(".here"));
    return () => seen.disconnect();
  }, []);
  useEscape(onClose);
  return (
    <>
      <div className="site-menu-backdrop" onClick={onClose} />
      <div className="site-menu" ref={card}>
        <div className="top">
          <input
            className="find"
            type="search"
            placeholder={t("Find a game")}
            aria-label={t("Find a game")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button
            className="invite"
            onClick={share}
            aria-label={t("Copy invite link")}
            title={t("Copy invite link")}
          >
            <b>{roomId}</b>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M15 5H6a1 1 0 0 0-1 1v9" />
            </svg>
          </button>
          <button
            className="stats"
            onClick={() => setStats(true)}
            aria-label={t("Your stats")}
            title={t("Your stats")}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path d="M1 8h4.4v6H1zM5.8 3h4.4v11H5.8zM10.6 10H15v4h-4.4z" />
            </svg>
          </button>
        </div>
        <nav className="games" ref={list}>
          {plays.map((p) => (
            <button
              key={`${p.game} ${p.mode}`}
              className={at(p) ? "active" : undefined}
              onClick={() => pick(p)}
            >
              <svg className="game-icon" viewBox="0 0 40 40" aria-hidden="true">
                {p.icon}
              </svg>
              {p.name} {p.kind && <small>{p.kind}</small>}
            </button>
          ))}
        </nav>
        {!plays.length && <p className="none">{t("No game by that name")}</p>}
        {/* the public rooms (publicRooms.js) */}
        <nav className="open-rooms" aria-label={t("Play with anyone")}>
          <span>{t("Play with anyone")}</span>
          {Object.keys(PUBLIC).map((g) => (
            <a key={g} href={`/${g}`}>
              {PLAYS.find((p) => p.game === g).name}
            </a>
          ))}
        </nav>
        <aside>
          <Here />
          <footer ref={foot}>
            <a
              className="bmc-btn"
              href="https://buymeacoffee.com/manivela"
              target="_blank"
              rel="noreferrer"
            >
              <img src={coffee} alt="" />
              Buy me a coffee
            </a>
            <Credits game={game} />
          </footer>
        </aside>
      </div>
      {stats && <StatsDialog plays={PLAYS} onClose={() => setStats(false)} />}
    </>
  );
}
