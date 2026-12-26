import { Fragment, useEffect, useRef, useState } from "react";
import { MOD, useEscape } from "../hooks/useKey";
import "./HowToPlay.css";
import "./keys.css";
import "./how.float.css";
import "./pin.float.css";
import { create } from "zustand";
import { t } from "../i18n";
import { PRESETS } from "./Okey/rulesets";

// How each game is played, as briefly as it goes, for anyone who comes
// across the site with no one to teach them: what you're after, a turn,
// how it's scored and how it ends; the mode being played's only, and nothing
// else: what more the table can do is a hint (Hint.jsx). Opened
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
// a board's (Table/Spot.jsx)
const BOARD_KEYS = [
  ["← → ↑ ↓", "Move over the board"],
  ["Space", "Tap where you are"],
];
// where a move can be taken back (Table's Undo), and where scores are kept
// (ScoreSheet.jsx)
const UNDO_KEY = MAC ? "⌘ Z" : "Ctrl Z";
const UNDO = [UNDO_KEY, "Take your last move back"];
const SCORES = ["Tab", "Hold it to see the scores"];
// a table shot across (Table/Shot.jsx), and a ball hit off its middle too
const SHOT_KEYS = [
  ["← →", "Turn the aim"],
  [", .", "Turn it finely"],
  ["↑ ↓", "The strength"],
  ["Space", "Shoot"],
];
const CUE_KEYS = [...SHOT_KEYS, ["W A S D", "Where the ball's hit"]];
const WORD_SEARCH = {
  title: "Word search",
  keys: BOARD_KEYS,
  lines: [
    "Ten words are hidden among the letters, in a line any way, backwards too.",
    "Everyone at the table looks at once, no turns.",
    "Drag from a word's first letter to its last, or tap the two. It's in the colour of whoever found it.",
  ],
};
const MAHJONG = {
  title: "Mahjong",
  keys: [
    ...BOARD_KEYS,
    ["1 … 9", "Press the buttons under your hand, in order"],
    SCORES,
  ],
  lines: [
    "Four players, 13 tiles each: characters, circles and bamboos from 1 to 9, four winds and three dragons, four of each. Draw a tile, throw one, till your hand is four sets of three and a pair.",
    "A set is three alike (a pung) or three in a row of one kind (a chow); four alike are a kong, with a tile more to draw for it.",
    "A tile thrown can be claimed: by anyone to win with it, or for a pung or kong, by the next player for a chow. The set's laid open. A win goes before a pung, a pung before a chow.",
    "A hand is worth its faan: all chows 1, all pungs 3, one suit with winds and dragons 3, one suit alone 7, a pung of dragons, of your own wind or the round's 1 each, nothing laid down 1, self-drawn 1. The rarest are worth 10 or 13.",
    "No faan is 1 point, and each doubles it up to 4, then every two do. Whoever threw the tile pays it all; if you drew it, all three pay half each.",
    "The dealer is East, and deals again after winning or if no one does. A game ends once everyone's dealt; four rounds, and a least faan to win with, are in ⋯ → Settings.",
  ],
};
const POOL = {
  title: "Pool",
  keys: [
    ...CUE_KEYS,
    ["Shift ← → ↑ ↓", "Move the white, when it's yours to place"],
  ],
  lines: [
    "Tap where the white's to go, or drag to turn the aim; then drag the strength along its bar and let go.",
    "Drag the dot on the small ball to hit yours off its middle: high and it follows on, low and it comes back, to a side and it turns off the cushions. A tap puts the dot back.",
    "One has the balls 1 to 7, the other 9 to 15: the first ball in after the break says whose are whose. Pot all of yours, then the 8, and you win.",
    "Pot one of yours and you play on.",
    "A foul: the white goes in, meets no ball or not one of yours first, or no ball goes in and none touches a cushion after. The other puts the white where they like: drag it.",
    "The 8 in before the rest of yours, or with a foul, loses the game. On the break it's just put back.",
    "A house rule, in ⋯ → Settings: the 8 goes in the pocket across the middle of the table from where the last of yours went in, lit once it's its turn. In any other it loses the game.",
  ],
};
const THREE_CUSHION = {
  title: "Three-cushion",
  keys: CUE_KEYS,
  lines: [
    "Tap where your ball's to go, or drag to turn the aim; then drag the strength along its bar and let go.",
    "Drag the dot on the small ball to hit yours off its middle: high and it follows on, low and it comes back, to a side and it turns off the cushions. A tap puts the dot back.",
    "One plays the white, the other the yellow. A point: your ball meets both others, and touches the cushions three times or more before it meets the second one. The same cushion counts again.",
    "Score and you play on. Miss, and it's the other's turn.",
    "The opening shot has to meet the red first.",
    "A cushion your ball lies against doesn't count if you play straight into it.",
    "The first to 5 points wins. The opening shot changes sides each game.",
  ],
};
const CARROM = {
  title: "Carrom",
  keys: [["Shift ← →", "Move the striker"], ...SHOT_KEYS],
  lines: [
    "Drag the striker along your line, tap where it's to go or drag to turn the aim, then drag the strength along its bar and let go.",
    "Send your nine pieces into the pockets. Pot one of yours and you strike again. White starts.",
    "The red queen can go in once one of yours has, and is yours if you pot one of your own with her or right after. If not, she's back in the middle.",
    "The striker in a pocket is a foul: what you potted with it comes back, and one more of yours.",
    "All of yours in takes the board: a point for each of the other's still out, 3 more for the queen, till you've 22. The first to 25 wins, or whoever leads after eight boards.",
  ],
};
const NAME_CITY = {
  title: "Name, city, animal",
  keys: [["Enter", "On to the next word"], SCORES],
  lines: [
    "2 to 6 players, all writing at once. A letter's drawn: write a name, a city, an animal, a plant, a thing and a country starting with it.",
    "The first one done gives the others a minute more.",
    "Then everyone's words are out. Tap one that's wrong to strike it out: it counts for nothing once more than half of the others have.",
    "A word is 10 points, 5 if someone else wrote it too, 20 if you're the only one with a word there.",
    "The most points after five letters win.",
  ],
};
const DRAW_GUESS = {
  title: "Draw and guess",
  keys: [["Enter", "Send your guess"], SCORES],
  lines: [
    "2 to 6 players. In your turn, pick one of three words and draw it, with no letters or numbers.",
    "The others write what they think it is, as many times as they like, in 80 seconds. Two of its letters show on the way.",
    "The first to find it has 10 points, each one after 2 less, down to 4. Whoever drew it has 4 for each.",
    "Everyone draws twice, then the most points win.",
  ],
};
const HANGMAN = {
  title: "Hangman",
  keys: [["A … Z", "Guess a letter"]],
  lines: [
    "One thinks of a word, the other finds it, a letter at a time.",
    "A letter in the word shows everywhere it is. One that isn't draws a line of the man.",
    "Find the word before the sixth, his last leg, to win the game and a point. If not, they're the other's.",
    "The other thinks of the word in the next game.",
  ],
};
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
    "Every word your tiles make has to be in the word list: Vikisözlük's words in Turkish, without endings, every form of a word in English, either in mixed.",
    "Each letter scores its number. A square's bonus counts once, for the tile laid on it: 2L and 3L the letter, 2W and 3W the word. All seven tiles at once: 50 more.",
    "★ stands for any letter, and scores nothing.",
    "Or swap any of your tiles, while the bag has seven, or pass.",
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
  ["Enter", "Throw the tile, or go on to the next round"],
  ["Shift Enter", "Finish with it"],
  ["F", "Turn the tile over"],
  ["D", "Draw a tile"],
  ["T", "Take the discard, or put it back"],
  ["C", "Call it"],
  SCORES,
  [
    "Ctrl",
    "Spread the discards, while it's held, where they can be looked through",
  ],
];
// and at every table; Okey goes on with Enter
const NEXT = ["N", "Start, or the next game"];
const KEYS = [
  ["R", "Ready, in a ready check"],
  ["Shift R", "Start a ready check, or end it"],
  ["K", "Knock on the table"],
  ["M", "Say something"],
  ["Tab", "As you write: finish an emote's name, then on to the next match"],
];
// where the card sits at the side, the table in view (how.float.css)
const ASIDE = "(hover: hover) and (pointer: fine) and (orientation: landscape)";

// by game (the room's, Menu.jsx), then mode (the table's, or the Okey ruleset's
// kind, okeyKind), the first when it's not there
export const RULES = {
  tictactoe: {
    classic: {
      title: "Tic-tac-toe",
      keys: [...BOARD_KEYS, UNDO],
      lines: [
        TTT,
        "Three of yours in a row, across, down or diagonally, wins the game and a point.",
      ],
    },
    super: {
      title: "Super tic-tac-toe",
      keys: [...BOARD_KEYS, UNDO],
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
      keys: [...BOARD_KEYS, UNDO],
      lines: [
        "Take turns drawing a line between two dots, side by side or one over the other: tap between them. The other starts the next game.",
        "Draw a box's fourth side and it's yours, and you draw again.",
        "Once every line's drawn, the most of the 25 boxes wins the game and a point.",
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
      ],
    },
  },
  pisyedili: {
    pisyedili: {
      title: "Pis yedili",
      keys: [["D", "Draw a card, or pass"], ...BOARD_KEYS, SCORES],
      lines: [
        "2 to 6 players, seven cards each; two decks from five players up. Be the first out of cards.",
        "The round's first card is a club; its starter draws till there's one. That card has no power.",
        "In your turn, play a card of the same suit or the same number as the last one. Or draw one from the deck, then play or pass.",
        "7: the next player draws three cards and loses the turn, or plays a 7 on it, and the one after draws three more.",
        "8: the next player is skipped. 10: the turn goes the other way round.",
        "J: goes on any card but a J, or a 7 waiting to be answered; you name the suit to follow.",
        "A: everyone else draws a card, and you play again. You can't go out on an ace.",
        "The others count the cards they're left with: A 11, J 25, Q and K 10, the rest their number. Before that, each 7 in hand draws three more and each A one.",
        "Going out on a J doubles everyone's points, on a 7 triples them. After four rounds the fewest points win.",
      ],
    },
  },
  dominoes: {
    dominoes: {
      title: "Dominoes",
      keys: [["D", "Draw a tile"], ...BOARD_KEYS, SCORES],
      lines: [
        "2 to 4 players, seven tiles each of the 28; the rest are the yard, face down.",
        "Lay a tile at either end of the line, its number touching the same number. Tap it, and the end if it fits both, or drag it there.",
        "With none that fits, draw from the yard till one does. Once the yard's empty, your turn is passed.",
        "Out of tiles first, you win the round. If no one can play, whoever holds the fewest dots does; as few each, nobody.",
        "The winner scores every dot left in the players' hands, and starts the next round. The first to 100 points wins.",
      ],
    },
  },
  oldmaid: {
    oldmaid: {
      title: "Old Maid",
      keys: [...BOARD_KEYS, SCORES],
      lines: [
        "2 to 6 players. Three of the four kings are taken out, and the rest of the cards dealt.",
        "Two cards of the same number are a pair, laid down at once.",
        "In your turn, take a card from the hand the player before you holds out. If it makes a pair, the pair is laid down; then you hold out yours to the next.",
        "Out of cards, you're safe. Whoever is left with the king has a point against them.",
        "Once someone has three, the game's over, and the fewest win.",
      ],
    },
  },
  pisti: {
    pisti: {
      title: "Pişti",
      keys: [...BOARD_KEYS, SCORES],
      lines: [
        "2 to 4 players; four play as partners, across from each other. Four cards on the table, the last face up, and four each.",
        "In your turn, play a card on the pile. The same number as the top one, or a jack, takes the whole pile.",
        "Once everyone's cards are played, four more each, till the deck's out. What's left on the table goes to whoever took last.",
        "Taking a single card with its own number is a pişti: 10 points, or 20 for a jack with a jack. The deal's last card makes none.",
        "Each ace and each jack is a point, the two of clubs 2, the ten of diamonds 3, and the most cards 3.",
        "The first to 151 points wins.",
      ],
    },
  },
  king: {
    king: {
      title: "King",
      keys: [...BOARD_KEYS, SCORES],
      lines: [
        "4 players, each on their own, 13 cards each, the ace high; twenty hands.",
        "Each player names what's played in five of the hands: trumps twice, and three penalties. No penalty is named more than twice in a game.",
        "Follow the suit led; the highest of it takes the trick, or the highest trump. Whoever takes it leads the next.",
        "Trumps: every trick is 50 points. With none of the suit led, you have to play a trump.",
        "Penalties: every trick −50; every heart −30; every king and jack −60; every queen −100; Rıfkı, the king of hearts, −320; the last two tricks −180 each.",
        "At a penalty, its cards go first: thrown when you're out of the suit led, and played under a higher one. At No hearts and Rıfkı no heart is led till one's been thrown.",
        "The most points after twenty hands win.",
      ],
    },
  },
  poker: {
    poker: {
      title: "Poker",
      keys: [
        ["C", "Check or call"],
        ["B", "Bet or raise"],
        ["F", "Fold"],
      ],
      lines: [
        "2 to 6 players, 1000 chips each, no money. Two cards each, yours alone to see, and five on the table for everyone.",
        "The two players after the dealer put in the small and the big blind. They go up every 8 hands.",
        "There's a round of betting on your two cards, then after the first three on the table, the fourth and the fifth.",
        "In your turn, call to put in as much as the others have, raise to put in more, or fold and leave the hand. With nothing to call, check.",
        "At the end the best five of your two and the table's five win the pot; or everyone else has folded.",
        "From the lowest: a pair, two pairs, three of a kind, a straight (five in a row), a flush (five of a suit), a full house (three and two), four of a kind, a straight flush.",
        "All in with less than the others, you can win only as much from each as you put in. Whoever ends up with all the chips wins.",
      ],
    },
  },
  twentyone: {
    twentyone: {
      title: "21",
      keys: [
        ["Enter", "Bet"],
        ["H", "Hit"],
        ["S", "Stay"],
        ["D", "Double"],
        ["P", "Split"],
      ],
      lines: [
        "1 to 6 players, each against the dealer, 1000 chips each, no money. Come closer to 21 than the dealer without going over.",
        "K, Q and J are 10, an ace 1 or 11, the rest their number.",
        "Everyone bets, then has two cards. Hit for another card, or stay.",
        "On your first two cards you can double: twice the bet, and one more card. Two of the same worth can be split into two hands, once.",
        "The dealer draws up to 16 and stands on 17.",
        "A win pays as much as you bet; an ace and a ten at once, a blackjack, half as much again. Level, you get your bet back.",
        "After ten rounds the most chips win.",
      ],
    },
  },
  morris: {
    morris: {
      title: "Nine men's morris",
      keys: [...BOARD_KEYS, UNDO],
      lines: [
        "Nine pieces each. First take turns putting them down on the points, one at a time.",
        "Then move one along a line to the next point: tap it, then where it goes, or drag it there.",
        "Three of yours in a row along a line are a mill: take one of the other's pieces, one out of a mill if there is one.",
        "With three pieces left, yours can go to any empty point, unless ⋯ → Settings says otherwise.",
        "The other down to two pieces, or with no move left, you win the game and a point. The same position three times, or 50 moves each with nothing taken, is a draw.",
      ],
    },
  },
  wallrace: {
    wallrace: {
      title: "Wall race",
      keys: [...BOARD_KEYS, UNDO],
      lines: [
        "2 to 4 players, each starting in the middle of a side. The first to any square of the side across wins.",
        "In your turn, step to the next square, or put up a wall two squares long between squares: tap there to see it, then again to put it up.",
        "Walls stay for good. They can't cross each other, or leave anyone with no way across.",
        "Jump over a piece next to yours. With a wall behind it, go to either side of it instead.",
        "Two players have ten walls each, three have six, and four have five.",
      ],
    },
  },
  mahjong: {
    0.1: MAHJONG,
  },
  pool: {
    tr: POOL,
    en: POOL,
  },
  threecushion: {
    tr: THREE_CUSHION,
    en: THREE_CUSHION,
  },
  carrom: {
    tr: CARROM,
    en: CARROM,
  },
  namecity: {
    tr: NAME_CITY,
    en: NAME_CITY,
  },
  drawguess: {
    tr: DRAW_GUESS,
    en: DRAW_GUESS,
  },
  sudoku: {
    sudoku: {
      title: "Sudoku",
      keys: [
        ["← → ↑ ↓", "Move over the board"],
        ["1 … 9", "Write a digit"],
        ["P", "Pencil"],
        ["⌫", "Rub out"],
      ],
      lines: [
        "Everyone at the table solves the same one at once, no turns.",
        "Each row, each column and each box of nine has the digits 1 to 9, once each.",
        "Tap a square, then a digit. With the pencil, note the ones it could be.",
        "A digit twice in a row, a column or a box shows red.",
      ],
    },
  },
  minesweeper: {
    minesweeper: {
      title: "Minesweeper",
      keys: [
        ["← → ↑ ↓", "Move over the board"],
        ["Space", "Open the square"],
        ["F", "Put a flag up, or take it down"],
      ],
      lines: [
        "Everyone at the table plays the same board at once, no turns.",
        "A number says how many of the eight squares round it have a mine.",
        "Tap a square to open it. Open every one without a mine to win; one mine opened, and everyone loses.",
        "Hold a square, or right-click it, to put a flag where a mine is.",
        "Tap a number with all its flags up to open the rest round it.",
      ],
    },
  },
  wordsearch: {
    tr: WORD_SEARCH,
    en: WORD_SEARCH,
  },
  jigsaw: {
    jigsaw: {
      title: "Jigsaw",
      keys: [
        ["← → ↑ ↓", "Move over the pieces, or the one in hand"],
        ["Space", "Pick a piece up, or put it down"],
        ["Esc", "Put it back where it was"],
        ["+ − 0", "Look closer, further off, or at all of it"],
      ],
      lines: [
        "Everyone at the table puts the same picture together at once, no turns.",
        "Drag a piece onto the frame. Let go near its own place, it stays there.",
        "The pieces are all the right way up.",
        "Scroll, or pinch, to look closer; drag the bare table to look round.",
        "Pick the picture, or one of your own, and how many pieces: ⋯, Settings.",
      ],
    },
  },
  hangman: {
    tr: HANGMAN,
    en: HANGMAN,
  },
  sos: {
    sos: {
      title: "SOS",
      keys: [["S, O", "Pick the letter"], ...BOARD_KEYS, UNDO],
      lines: [
        "Take turns writing an S or an O: pick the letter below the squares, then tap an empty one. The other starts the next game.",
        "Make S-O-S in a line, across, down or diagonally, with any letters there, and it's yours, and you write again.",
        "Once every square's full, the most SOS wins the game and a point; as many each is a draw.",
      ],
    },
  },
  backgammon: {
    tavla: {
      title: "Backgammon",
      keys: [["Space", "Roll"], ...BOARD_KEYS, UNDO],
      lines: [
        "Race your 15 checkers round to your home, the last six points, then bear them off. The first to bear off all 15 wins.",
        "Tap Roll to throw the dice. Each die moves a checker that many points; a double moves four times. Every die that can be played must be.",
        "Tap a checker, then where it goes, or drag it there.",
        "Two or more of the other's checkers close a point. A lone one is a blot: land on it to hit it, and it goes to the bar.",
        "A checker on the bar comes back in on the other's home board before anything else moves.",
        "A win is a point; a mars, the other having borne none off, is two. A die each decides who starts the first game; its winner starts the next.",
      ],
    },
    checkers: {
      title: "Checkers",
      keys: [...BOARD_KEYS, ["Esc", "Let go of the piece you picked"], UNDO],
      lines: [
        "Men step diagonally forward on the dark squares; black moves first, and you swap colours each game.",
        "Jump a piece next to yours, onto the empty square past it, to take it, and jump on while you can. A jump has to be taken.",
        "A man reaching the far row becomes a king, stepping and jumping both ways.",
        "Take or block all the other's pieces to win. 40 moves each with no jump and no man going forward is a draw.",
      ],
    },
    dama: {
      title: "Dama",
      keys: [...BOARD_KEYS, ["Esc", "Let go of the piece you picked"], UNDO],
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
      keys: [
        ...BOARD_KEYS,
        ["Esc", "Let go of the piece you picked"],
        ["← →", "Pick what a pawn becomes"],
        UNDO,
      ],
      lines: [
        "Tap a piece, then where it goes, or drag it there. White moves first, and you swap colours each game.",
        "Attack the other's king so that it can't get away, checkmate, to win the game and a point. A king in check has to be made safe at once.",
        "Castle by moving the king two squares towards a rook, with nothing between them and neither moved yet, unless the king is in check or crosses one.",
        "A pawn that has just gone two squares can be taken by one beside it as if it had gone one. A pawn reaching the far row becomes the piece you pick.",
        "A draw: no move left with the king not in check, the same position three times, 50 moves each with no pawn moved and nothing taken, or too few pieces left to win.",
      ],
    },
  },
  go: {
    go: {
      title: "Go",
      keys: [...BOARD_KEYS, ["P", "Pass"], UNDO],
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
      keys: [...BOARD_KEYS, UNDO],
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
      keys: [...BOARD_KEYS, UNDO],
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
      keys: [...BOARD_KEYS, UNDO],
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
        ["B", "Every number drawn"],
      ],
      lines: [
        "Any number of players, a card each: three rows of five numbers from 1 to 90.",
        "To play, pick your card from the spread before the game, by its colour or a number you like; it stays yours for the next games, or pick another. Tap it again to put it back.",
        "Anyone at the table turns the cage for the next number: its crank, till a ball drops into the small cup, then on till that's at the top. Or a tap, and it turns by itself.",
        "Cover the numbers drawn on your card yourself: tap one, tap again to uncover it.",
        "Your card is yours alone till you call: any call, right or wrong, shows it to everyone, checked together.",
        "Call when a whole row is covered: the first to call takes the first line; then two rows take the second line, and the whole card Tombala, which ends the game.",
        "A call made on the same draw as the first shares the prize. A wrong call costs nothing but a laugh.",
      ],
    },
  },
  batak: {
    batak: {
      title: "Batak",
      keys: [
        ["1 … 9, 0", "Play a card, of those you can, in order"],
        [UNDO_KEY, "Take your bid back"],
        SCORES,
      ],
      lines: [
        "Four players, each on their own, 13 cards each, the ace high.",
        "Bid in turn the tricks you'll take, at least 5 and more than the last bid, or pass, out for the deal. The last one in names trumps and leads; if everyone passes, the first to bid takes it at 4.",
        "Follow the suit led, higher than the highest of it on the table if you can. With none of it, trump, higher than a trump on the table if you can; with neither, play anything.",
        "No trump is led till one's been played. The highest trump takes the trick, or with none, the highest of the suit led; whoever takes it leads the next.",
        "Each trick is a point. A bidder short of their bid, or anyone else who takes none, goes down: they lose the bid instead.",
        "Round each face a ring fills a trick at a time, the bidder's cut into their bid; anyone else still on none once tricks are being taken is ringed red. Trumps' cards have a gold edge.",
        "A game is 8 deals, each dealing in turn, or as many or to as many points as picked in ⋯ → Settings before it starts (∞: till someone ends it in ⋯). The most points at the end wins.",
        "With partners (⋯ → Settings), those across from each other count their tricks together: the least bid is 8, and if everyone passes the dealer takes it at 7.",
        "Three have 16 cards each and four are put aside: the least bid is 8. The bidder names trumps, takes the four up and buries any four. Anyone else who takes fewer than two goes down.",
        "Two have 13 cards each, the rest unseen: the least bid is 7.",
        "Scores ×10: a bid made is 10 a trick bid and 1 for each more, one missed loses 10 a trick bid; everyone else has 10 a trick.",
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
        </ul>
        {hints && (
          <>
            <h3>{t("Keys")}</h3>
            <dl className="key-list">
              {[...keys, ...(game === "okey" ? [] : [NEXT]), ...KEYS].map(
                ([key, does]) => (
                  <Fragment key={does}>
                    <dt>{t(key)}</dt>
                    <dd>{t(does)}</dd>
                  </Fragment>
                ),
              )}
            </dl>
          </>
        )}
      </div>
    </div>
  );
}
