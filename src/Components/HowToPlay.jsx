import { Fragment, useEffect, useRef, useState } from "react";
import { MOD, useEscape } from "../hooks/useKey";
import "./keys.css";
import "./how.float.css";
import "./pin.float.css";
import { create } from "zustand";
import { t } from "../i18n";
import { PRESETS } from "./Okey/rulesets";

// How each game is played, as briefly as it goes, for anyone who comes
// across the site with no one to teach them: what you're after, a turn,
// how it's scored and how it ends; the mode being played's only. Opened
// by the corner's ? (root.jsx), at the Okey table from its ⋯
// (TableMenu.jsx).
const TTT =
  "Take turns marking a square, X first; the other starts the next game.";
const OKEY = [
  "2 to 4 players. 106 tiles: 1 to 13 in four colours, two of each, and two fake okeys.",
  "The tile turned up at the deal is the indicator. The okey, its colour one higher, stands for any tile; a fake okey stands for the okey's own colour and number.",
  "A turn: draw from the middle, or take the tile the player before you threw; then throw one.",
  "Sets: one number in different colours. Runs: one colour in a row. Three tiles or more each.",
];
// played by keys (Okey's keys.js), under its rules: each key and what it
// does, on this device's keyboard (a Mac's, or the others')
const MAC = MOD === "⌘";
const WORDS = {
  title: "Word tiles",
  keys: [
    ["← → ↑ ↓", "Move over the board, and turn the word"],
    ["A … Z", "Put down a letter"],
    ["⌫", "Take the last tile back"],
    ["Enter", "Play the word"],
    ["Esc", "Take every tile back, then leave the board"],
  ],
  lines: [
    "2 to 6 players, seven tiles each. In your turn, lay a word in one line, joined to those on the board; the first goes over the middle.",
    "Drag your tiles to the board, or tap a square, then the word's letters; tap the square again to write down instead of across.",
    "Try a word while the others play, and drag your tiles along the rack to arrange them: only you see it.",
    "Every word your tiles make has to be in the word list: Vikisözlük's words in Turkish, without endings, every form of a word in English, either in mixed.",
    "Each letter scores its number. A square's bonus counts once, for the tile laid on it: 2L and 3L the letter, 2W and 3W the word. All seven tiles at once: 50 more.",
    "★ stands for any letter, and scores nothing.",
    "Or swap any of your tiles, while the bag has seven, or pass.",
    "A bot plays about as well as you do.",
    "It ends when someone's out of tiles and the bag's empty: they gain what the others hold, and the others lose it. Or after two turns each with no word. The highest score wins.",
  ],
};
const OKEY_KEYS = [
  ["← → ↑ ↓", "Move over your tiles and the melds"],
  [MAC ? "⌥ ← →" : "Ctrl ← →", "Jump a group"],
  [MAC ? "⌘ ← →" : "Home End", "To the row's end"],
  ["1 … 9, 0", "Your next tile with that number (0: 10)"],
  ["Shift 1 2 3 …", "Your next 11, 12, 13 …"],
  ["X", "Select the tile"],
  ["Shift ← →", "Select the tiles passed"],
  ["Space", "Pick up, then put down"],
  ["Esc", "Cancel, then unselect"],
  ["L", "Lay what's selected"],
  ["Enter", "Throw the tile"],
  ["Shift Enter", "Finish with it"],
  ["F", "Turn the tile over"],
  ["D", "Draw a tile"],
  ["T", "Take the discard, or put it back"],
  ["C", "Call it"],
  [
    "Ctrl",
    "Spread the discards, while it's held, where they can be looked through",
  ],
];
// a board's (Table/Spot.jsx)
const BOARD_KEYS = [
  ["← → ↑ ↓", "Move over the board"],
  ["Space", "Tap where you are"],
];
// and at every table
const KEYS = [
  ["R", "Start a ready check"],
  ["K", "Knock on the table"],
  ["M", "Say something"],
  ["Tab", "As you write: finish an emote's name, then on to the next match"],
];
// what's said at the table (Talk.jsx), and who can read it: at every one,
// and where there are more than two
export const TALK =
  "It goes to everyone in the room then, and no one who joins later; your browser keeps it till you close the tab.";
export const ALONE =
  "With three or more, pick who it's for, or tap their name: it goes to their device alone.";
// at a table for more or fewer players
export const JOIN =
  "Come in the middle of a game? Join it from ⋯, level with whoever's last.";
// where the card sits at the side, the table in view (how.float.css)
const ASIDE = "(hover: hover) and (pointer: fine) and (orientation: landscape)";

// by game (the room's, Menu.jsx), then mode (the table's, or the Okey ruleset's
// kind, okeyKind), the first when it's not there
export const RULES = {
  tictactoe: {
    classic: {
      title: "Tic-tac-toe",
      keys: BOARD_KEYS,
      lines: [
        TTT,
        "Three of yours in a row, across, down or diagonally, wins the game and a point.",
      ],
    },
    super: {
      title: "Super tic-tac-toe",
      keys: BOARD_KEYS,
      lines: [
        TTT,
        "Nine small boards in one. Where you mark in a small board sends the other to that board of the nine.",
        "Three in a row takes a small board; three boards in a row win the game and a point. Sent to a board that's decided, play anywhere.",
      ],
    },
  },
  dots: {
    dots: {
      title: "Dots and boxes",
      keys: BOARD_KEYS,
      lines: [
        "Take turns drawing a line between two dots, side by side or one over the other: tap between them. The other starts the next game.",
        "Draw a box's fourth side and it's yours, and you draw again.",
        "Once every line's drawn, the most of the 25 boxes wins the game and a point.",
        "Too far behind to win? Call it a game in ⋯, and it goes to the other.",
      ],
    },
  },
  ludo: {
    ludo: {
      title: "Ludo",
      keys: [["Space", "Roll the die"], ...BOARD_KEYS],
      lines: [
        "2 to 4 players, four pieces each. Take all four round the board and home before the others.",
        "In your turn, tap the die, then the piece to move by its number.",
        "A six brings a piece out onto its start, and you roll again. With none on the track you have three tries at it.",
        "While you have pieces waiting in the yard, a six brings one out, and the one on your start has to move on.",
        "Land on someone else's piece and it goes back to its yard. On its own start it's safe.",
        "Home takes the exact number, and pieces there can't be passed.",
      ],
    },
  },
  snakes: {
    snakes: {
      title: "Snakes and ladders",
      keys: [["Space", "Roll the die"]],
      lines: [
        "2 to 6 players, all starting on the first square. In your turn, tap the die: your piece goes that far.",
        "At a ladder's foot it climbs up; at a snake's head it slides down.",
        "Roll a six and you go again. The first to the last square wins.",
      ],
    },
  },
  seabattle: {
    seabattle: {
      title: "Sea battle",
      keys: [
        ["Tab", "Pick a ship: the arrows move it, Space turns it"],
        ["S", "Shuffle your ships"],
        ["Enter", "Ready"],
        ...BOARD_KEYS,
      ],
      lines: [
        "Lay your five ships where the other can't see: drag one to move it, tap it to turn it, or shuffle them all. Then press Ready.",
        "Take turns shooting at a square of the other's sea: red is a hit, white a miss. A finger's first tap aims, the second fires.",
        "A ship is sunk once every square of it's hit, and then it shows. Sink all five to win the game and a point.",
        "The other shoots first in the next game.",
        "Lost already? Resign in ⋯.",
      ],
    },
  },
  yacht: {
    yacht: {
      title: "Yacht",
      keys: [["Enter", "Roll"], ["1 – 5", "Keep a die"], ...BOARD_KEYS],
      lines: [
        "2 to 6 players, twelve rounds. In your turn, roll the five dice up to three times; tap a die to keep it from the next roll.",
        "Then tap a line of the sheet to take its points. Each is used once, for 0 when the dice don't fit it.",
        "Ones to Sixes: the sum of that number; 63 between them give 35 more. Choice: the sum of all five.",
        "Full house, three of one and two of another: the sum of all five. Four of a kind: the sum of those four.",
        "Little straight, four in a row: 15 points. Big straight, five in a row: 30. Yacht, five of a kind: 50.",
        "Everyone has a column on the sheet, whose turn it is in yellow. The most points win.",
      ],
    },
  },
  memory: {
    memory: {
      title: "Memory",
      keys: BOARD_KEYS,
      lines: [
        "2 to 6 players, eighteen pairs of pictures face down.",
        "In your turn, turn two cards over. Everyone sees them.",
        "A pair is yours, and you go again. Two that differ are turned back, and the turn passes: remember where they are.",
        "Once every pair's found, the most pairs win.",
        "A bot remembers only the last few cards turned.",
      ],
    },
  },
  sos: {
    sos: {
      title: "SOS",
      keys: [["S, O", "Pick the letter"], ...BOARD_KEYS],
      lines: [
        "Take turns writing an S or an O: pick the letter below the squares, then tap an empty one. The other starts the next game.",
        "Make S-O-S in a line, across, down or diagonally, with any letters there, and it's yours, and you write again.",
        "Once every square's full, the most SOS wins the game and a point; as many each is a draw.",
        "Lost already? Resign in ⋯.",
      ],
    },
  },
  backgammon: {
    tavla: {
      title: "Backgammon",
      keys: [["Space", "Roll"], ...BOARD_KEYS],
      lines: [
        "Race your 15 checkers round to your home, the last six points, then bear them off. The first to bear off all 15 wins.",
        "Tap Roll to throw the dice. Each die moves a checker that many points; a double moves four times. Every die that can be played must be.",
        "Tap a checker, then where it goes, or drag it there; two quick taps on it and the game moves it.",
        "Two or more of the other's checkers close a point. A lone one is a blot: land on it to hit it, and it goes to the bar.",
        "A checker on the bar comes back in on the other's home board before anything else moves.",
        "A win is a point; a mars, the other having borne none off, is two. A die each decides who starts the first game; its winner starts the next.",
        "Too far behind to win once you've passed each other? Call it a game in ⋯, and it goes to the other.",
      ],
    },
    checkers: {
      title: "Checkers",
      keys: BOARD_KEYS,
      lines: [
        "Men step diagonally forward on the dark squares; black moves first, and you swap colours each game.",
        "Jump a piece next to yours, onto the empty square past it, to take it, and jump on while you can. A jump has to be taken.",
        "A man reaching the far row becomes a king, stepping and jumping both ways.",
        "Take or block all the other's pieces to win. 40 moves each with no jump and no man going forward is a draw.",
      ],
    },
    dama: {
      title: "Dama",
      keys: BOARD_KEYS,
      lines: [
        "Men step straight forward or sideways, never back; white moves first, and you swap colours each game.",
        "Jump a piece next to yours to take it, and jump on while you can. A jump has to be taken, and of them the one taking the most.",
        "A man reaching the far row becomes a king: it goes any distance straight, and jumps a piece from afar, landing anywhere past it.",
        "Take or block all the other's pieces to win. A king against a lone man is a draw, as are 40 moves each with no jump and no man going forward.",
      ],
    },
  },
  chess: {
    chess: {
      title: "Chess",
      keys: BOARD_KEYS,
      lines: [
        "Tap a piece, then where it goes. White moves first, and you swap colours each game.",
        "Attack the other's king so that it can't get away, checkmate, to win the game and a point. A king in check has to be made safe at once.",
        "Castle by moving the king two squares towards a rook, with nothing between them and neither moved yet, unless the king is in check or crosses one.",
        "A pawn that has just gone two squares can be taken by one beside it as if it had gone one. A pawn reaching the far row becomes the piece you pick.",
        "A draw: no move left with the king not in check, the same position three times, 50 moves each with no pawn moved and nothing taken, or too few pieces left to win.",
        "Lost already? Resign in ⋯. Agreed on a draw? Start a new game there.",
      ],
    },
  },
  go: {
    go: {
      title: "Go",
      keys: [...BOARD_KEYS, ["P", "Pass"]],
      lines: [
        "Take turns putting a stone on an empty point, black first; you swap colours each game. Tap your bowl to pass.",
        "Stones with no empty point beside them, alone or joined in a line, are captured.",
        "No stone may go where it would have none, unless it captures; nor may a capture undo the last one at once (ko).",
        "Two passes in a row end the game. Each side counts its stones on the board and the empty points only its stones surround; white gets 7.5 more for going second.",
        "Every stone left counts, so capture the other's dead stones before you pass. After a pass the board shows whose each empty point would be.",
        "The higher count wins the game and a point.",
      ],
    },
  },
  fourinarow: {
    fourinarow: {
      title: "Four in a row",
      keys: BOARD_KEYS,
      lines: [
        "Take turns dropping a disc down a column, where it rests on the ones under it. Black starts; the other starts the next game.",
        "Four or more of yours in a line, across, down or diagonally, wins the game and a point.",
        "A full rack with no line is a draw.",
      ],
    },
  },
  mangala: {
    mangala: {
      title: "Mangala",
      keys: BOARD_KEYS,
      lines: [
        "The pits along your edge are yours, and the store on your right. Tap a pit to sow its stones to the right, one by one, the first back into it; one alone goes to the next pit. They go on round the board, past the other's store.",
        "The last stone in your store: you play again.",
        "The last one making a pit of the other's even, 2, 4, 6…: every stone in it is yours.",
        "The last one in an empty pit of yours, with stones across from it: they're yours, and so is it.",
        "Once a side has no stones left, whoever's side it is gets all that are left on the other. The most stones win the game and a point; 24 each is a draw. The other starts the next game.",
      ],
    },
  },
  gomoku: {
    gomoku: {
      title: "Five in a row",
      keys: BOARD_KEYS,
      lines: [
        "Take turns putting a stone on an empty point of the 15×15 board. Black starts; the other starts the next game.",
        "Five or more of yours in a line, across, down or diagonally, wins the game and a point.",
        "A full board with no line is a draw.",
      ],
    },
  },
  wordtiles: { tr: WORDS, en: WORDS, mixed: WORDS },
  tombala: {
    tombala: {
      title: "Tombala",
      keys: [
        ["0 … 9", "Type a number on your card to cover it, or uncover it"],
        ["D", "Draw a number"],
        ["Enter", "Call"],
        ["N", "Start, or the next game"],
        ["B", "Every number drawn"],
      ],
      lines: [
        "Any number of players, a card each: three rows of five numbers from 1 to 90.",
        "To play, pick your card from the spread before the game, by its colour or a number you like; it stays yours for the next games, or pick another. Tap it again to put it back.",
        "Anyone at the table turns the cage for the next number: its crank, till a ball drops into the small cup, then on till that's at the top. Or a tap, and it turns by itself.",
        "Cover the numbers drawn on your card yourself: tap one, tap again to uncover it. The disc hides its number: drag it aside to check.",
        "On a small screen, tap the ball for every number drawn so far.",
        "Your card is yours alone till you call: any call, right or wrong, shows it to everyone, checked together.",
        "Call when a whole row is covered: the first to call takes the first line; then two rows take the second line, and the whole card Tombala, which ends the game.",
        "A call made on the same draw as the first shares the prize. A wrong call costs nothing but a laugh.",
        "In ⋯ → Settings, the table can write down what each line and Tombala win.",
        "🤖 seats a bot, as many as you like: it covers and calls, a little slower than you could, and leaves the drawing to you.",
        "When the game ends, everyone's card shows as they left it, the closest first.",
        "Open the room on a TV without sitting down: it shows the numbers drawn and every call. In ⋯ → Settings it can read them aloud.",
      ],
    },
  },
  batak: {
    batak: {
      title: "Batak",
      lines: [
        "Four players, each on their own, 13 cards each, the ace high.",
        "Bid in turn the tricks you'll take, at least 5 and more than the last bid, or pass, out for the deal. The last one in names trumps and leads; if everyone passes, the first to bid takes it at 4.",
        "Follow the suit led, higher than the highest of it on the table if you can. With none of it, trump, higher than a trump on the table if you can; with neither, play anything.",
        "No trump is led till one's been played. The highest trump takes the trick, or with none, the highest of the suit led; whoever takes it leads the next.",
        "Tap a card before your turn and it's played once your turn comes, if it may be; tap it again to keep it.",
        "Each trick is a point. A bidder short of their bid, or anyone else who takes none, goes down: they lose the bid instead.",
        "Round each face a ring fills a trick at a time, the bidder's cut into their bid; anyone else still on none once tricks are being taken is ringed red. Trumps' cards have a gold edge.",
        "A game is 8 deals, or 4, 12, 16, 32 or endless (∞, till someone ends it in ⋯), as picked in ⋯ before it starts, each dealing in turn. The most points at the end wins.",
      ],
    },
  },
  okey: {
    classic: {
      title: "Okey",
      keys: OKEY_KEYS,
      lines: [
        ...OKEY,
        "Finish by laying your whole hand in sets and runs, or seven pairs, as you throw your last tile.",
        "The finisher scores −20, the others the numbers on their tiles (an okey 25). The lowest total wins.",
      ],
    },
    americano: {
      title: "Americano",
      keys: OKEY_KEYS,
      lines: [
        ...OKEY,
        "13 hands, each opened with the melds it names; the last is finished from the hand in one go, nothing laid before.",
        "Once open, lay more melds and add to anyone's; finish by throwing your last tile.",
        "A discard can be claimed out of turn, with a tile from the middle as a penalty; a tile thrown that fits a meld on the table can be called (Call!), and its thrower pays 20. A wrong call costs nothing, and everyone sees it.",
        "Finishing scores −20, not opening 100, the rest their tiles (an okey 25); the okey thrown last doubles them. The lowest total after 13 hands wins.",
      ],
    },
    101: {
      title: "101",
      keys: OKEY_KEYS,
      lines: [
        ...OKEY,
        "11 hands. Open with sets and runs worth 101 or more at face value, or with five pairs.",
        "Before you open, take a discard only to open with it that turn; once open, take them as you like, and lay and add to melds.",
        "Finishing scores −101, not opening 202, the rest their tiles (an okey 101); pairs and the okey thrown last double the scores. The lowest total after 11 hands wins.",
      ],
    },
  },
};

// which sheet an Okey ruleset reads by, a table's own too: one hand
// finished from the rack, hands opened by points, or by melds named; none
// picked yet, the first preset's, as the lobby's (GameSettings.jsx)
export const okeyKind = (rules) =>
  !rules
    ? okeyKind(PRESETS[0])
    : rules.rounds.some((r) => r.opening)
      ? "101"
      : rules.rounds.length === 1 && !rules.rounds[0].melds
        ? "classic"
        : "americano";

// the room's table (Table's useTable, Okey's): the mode it plays, for the ?
// and the site's menu; why you can't take the room to another game now
// (null: you can); and a game picked in the menu, { game, mode, first }, for
// its table to take up (Menu.jsx), `first` where the table may have its own;
// `full`: no seat for this page, nor a bot's to take
export const usePlaying = create(() => ({
  mode: null,
  why: null,
  pick: null,
  full: false,
}));

const rulesOf = (game, mode) =>
  RULES[game][mode] ?? Object.values(RULES[game])[0];

// the rules of `game`'s `mode` on a card over the table, and its keys while
// `hints` (where keycaps show: ⋯ → Settings → Key hints); a tap outside
// closes it, and Escape
export default function HowToPlay({ game, mode, hints, onClose }) {
  const { title, lines, keys = [] } = rulesOf(game, mode);
  // pinned, it stays open while you play, till × or ?
  const [pinned, setPinned] = useState(false);
  useEscape(!pinned && onClose);
  // a press outside the card closes it and, where the card sits at the
  // side with the table in view (how.float.css), goes on to what it
  // pressed; ? itself opens and shuts it (SiteButtons.jsx)
  const card = useRef(null);
  useEffect(() => {
    const down = (e) => {
      if (card.current?.contains(e.target)) return;
      if (e.target.closest?.(".help-toggle")) return;
      if (pinned && matchMedia(ASIDE).matches) return;
      onClose();
    };
    addEventListener("pointerdown", down, true);
    return () => removeEventListener("pointerdown", down, true);
  }, [onClose, pinned]);
  return (
    <div className="how-to">
      <div ref={card} className="card" role="dialog" aria-label={t(title)}>
        {/* not .close: Bootstrap 3's, all but see-through */}
        <button className="shut" aria-label={t("Close")} onClick={onClose}>
          ×
        </button>
        <button
          className="pin"
          aria-label={t("Keep it open")}
          title={t("Keep it open")}
          aria-pressed={pinned}
          onClick={() => setPinned(!pinned)}
        >
          📌
        </button>
        <h2>{t(title)}</h2>
        <ul>
          {lines.map((line) => (
            <li key={line}>{t(line)}</li>
          ))}
          <li>
            {t(
              game === "okey"
                ? "Tap your name to say something."
                : "Tap the speech bubble to say something.",
            )}{" "}
            {t(TALK)}
          </li>
          {[
            "okey",
            "batak",
            "tombala",
            "wordtiles",
            "memory",
            "ludo",
            "snakes",
            "yacht",
          ].includes(game) && <li>{t(ALONE)}</li>}
          {["wordtiles", "memory", "ludo", "snakes", "yacht"].includes(
            game,
          ) && <li>{t(JOIN)}</li>}
        </ul>
        {hints && (
          <>
            <h3>{t("Keys")}</h3>
            <dl className="key-list">
              {[...keys, ...KEYS].map(([key, does]) => (
                <Fragment key={key}>
                  <dt>{t(key)}</dt>
                  <dd>{t(does)}</dd>
                </Fragment>
              ))}
            </dl>
          </>
        )}
      </div>
    </div>
  );
}
