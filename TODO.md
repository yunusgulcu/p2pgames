# TODO

## Every table

- **A piece someone holds, shown in their hand.** Pointers come in from each player's side at every table (`Pointers.jsx` where the layout turns for each player, `Awareness.jsx` where it doesn't); a tile, card or checker someone has picked up or is dragging isn't shown in it yet. To settle: what it looks like at each table, and that nothing hidden (a tile from a rack, a card from a hand) shows its face.
- **Best of X, or first to X.** Before the first game the players choose the match's length: best of X games or first to X points (a mars is two). Batak plays matches already; the two-player tables' score just carries on. To settle: who chooses it, and whether it can change mid-match.
- **Stats and titles for every game.** Only Okey gives titles. Backgammon's recordings already count rolls, doubles and checkers sent to the bar (`backgammonCounts` in `Stats/history.js`), with no titles from them; Checkers, Go and Tic-tac-toe count nothing. Titles for Backgammon could be the luckiest roller, the one who sends the most checkers to the bar, and the one who always comes in from the bar on the first try (not counted yet).
- **Missed moves at every table,** as Okey's missed finishes (under Okey): a count and a title wherever a game has a clear miss. In Backgammon a hit or a bear-off passed up, in Tic-tac-toe a win or a block. To settle: which games have one (Checkers' captures may be forced already; Go's misses aren't clear-cut).
- **How long each player takes to play.** A turn's time in the stats, with titles for the quickest and slowest; worked out from the steps already recorded (`at`, `Stats/history.js`). To settle: average or median, whether bots count. It shows the time, never hurries anyone.
- **First-game hints.** In a player's first game at a table, short messages on screen say what to do next, so nobody gets stuck: in Backgammon, for example, it isn't obvious that you tap the dice to roll. To settle: how it squares with "as few words as it can" (the conventions, explaining goes on the help page `?`), what counts as a first game (per device, in localStorage, `hooks/useStore.js`).
- **The ready check: a sound or a buzz, and a desktop notification** for a tab that's hidden (today its title blinks). It nudges, never hurries.
- **Players' pointers that read on any background.** Each pointer is a dot with its player's name beside it (`Awareness.jsx`), easy to read on the green felt but lost over a card, a tile, the board or a dialog. To settle: the name on a chip of its own (the player's colour, a dark outline or shadow), how it sits beside the dot without hiding what it points at, and that it stays small.
- **A key knocks on the table.** A key does what two quick taps on bare felt do (`knock.js`), the knock landing at a random spot of the felt. To settle: which key.
- **Sitting down by yourself, at every game.** "Can we make the auto sit work on all games and for the first one in the room as well." Only Okey seats a page that joins by itself (`seatToJoin` in `okey.js`, kept off by sessionStorage `watch`); at the shared table (`Table/index.jsx`: Batak, Backgammon, Go, the rest) everyone taps Sit. The room's first page to sit down by itself too, at every game.
- **Batak's layout changes once you sit.** "Why does the layout change after I sit in Batak?" Not looked into yet: see it first (screenshots before and after the Sit tap, at each size). Sitting turns the seats so yours is at the bottom (`viewer`, `place` in `Batak/index.jsx`) and brings your hand in under the middle (`Hand`, only for a seated player).
- **A Start at every table, and dice for who goes first.** Today the shared table deals as soon as every seat's taken, and only Batak waits for a Start (`useTable`'s `lobby`). Every game takes up `lobby`, then a roll everyone sees: a die each, the highest first, ties rolled again; once, as the same players sit down, then each game's own rule as now. Go and Checkers swap colours each game. To settle: where the dice show on a board that has none, and whether the loser starting is a setting.
- **The next game's press at Backgammon and Batak.** The other tables show a "Next game" button (`Table/NextSign.jsx`, Okey's `next.css`); here it's still the dice and the deck, with no words.
- **Two players in a room who can't see each other,** at a four-player Okey table, till one reloaded. Next time, before anyone reloads, both send ⋯ → Report a problem (it carries whom the page is connected to and whose presence it has, `connections.json`), then compare the two.
- **Firefox: y-webrtc throws on an answer for a connection that's gone.** Hundreds of `existingConn is undefined` a minute with two pages in a room (y-webrtc.js, the `signal` case); the table still syncs. Seen in headless Firefox only.
- **ESLint 10.** Waits for an `eslint-plugin-react` release that supports it (jsx-eslint/eslint-plugin-react#3977); then `eslint` and `@eslint/js` together. `eslint-plugin-react-hooks` 7's React Compiler rules flag 64 deliberate places: `eslint.config.js` keeps the hooks' own two.
- **Fullscreen on iPhone.** Safari has no Fullscreen API for pages; "Add to Home Screen" opens the site without bars once `index.html` has `apple-mobile-web-app-capable`, an `apple-touch-icon` and a manifest with `display: standalone`. To settle: how players learn of it, the status bar over the corner buttons (safe-area insets), and that a Home Screen app keeps its own saves. Check on a real iPhone.
- **A way to talk at the table.** Today only a knock and the pointers. Built once in shared code for every table. To settle: text, quick phrases and reactions, voice messages or a live call; where it sits on a phone upright; whether messages stay after a reload; how a player mutes someone; a channel between partners at eşli.

## Okey

### To design

- **Watching a hand: what's left.** Okey has it (`hooks/useWatch.js`: asked by a tap on a seat or in ⋯, an eye by the name, the player ends it in ⋯); the other tables with a hidden hand (Batak) take it up with a call. A watcher still sends its pointer, and doesn't see a tile the player holds over the rack. The seat at the bottom of a watcher's screen is asked only from ⋯. An accept is a courtesy, not a lock: every hand reaches every browser.
- **An easter egg for a full run, 1 to 13,** of one colour on the table. To settle: what happens (a sound, the tiles lighting up in turn, a pop at the seat), whether an okey or a wrap from 13 to 1 counts. Quiet enough not to slow the table.
- **A die decides who starts the first round.** As Backgammon does (`newGame` in `Backgammon/rules.js`): a die each, shown at the table. Today the first seat starts the first round (`startGame` in `game.js`, `dealRound`'s `starter`); after that it passes round the table each round, as it should (`nextRound` in `okey.js`). To settle: how the dice show (Backgammon's, `Dice` in its `Board.jsx`) and who throws them, a tie thrown again, the rotation going on from whoever the die picked, and whether it's a ruleset setting (`DEFAULTS` in `rulesets.js`) or every ruleset's.
- **A turn timer, off by default.** A ruleset setting; run out, the turn plays itself (a draw, then a tile thrown that's in no set or run and no okey). "Nothing times out" stays the rule without it. To settle: which tile, how the time shows, and who makes the move for a page that's asleep (a hand is written only by its owner).

- **Seeing the discard piles' tiles on the pairs round.** A way to look through every tile in a discard pile while the round is played in pairs (a pile tapped spreads, today, for whoever's turn it is to take). To settle: whether it shows to everyone or only the player to take, and how it closes (tap outside, Escape). One way: holding Ctrl spreads every pile for as long as it is held, closing on release; Ctrl with an arrow already moves the cursor by a word off the Mac (`useCursor`), so the two must not clash.
- **Melds in the middle that never move.** A meld on the table stays where it was laid while others are laid or added to; today the melds shown by kind (sets, pairs, runs) still shift as the table reorders. Sets and runs told apart without moving anything, or else back to the old order (melds unsorted, in the order laid): a table that moves is worse than one unsorted.
- **The watch request's dialog doesn't fit the rest of the UI.** The one a player gets when someone asks to watch their hand (`hooks/useWatch.js`) looks out of place beside the table's other dialogs and menus. To settle: what's off (see it first, at each size), and whether it becomes the shared `Dialog` (`Saves.jsx`) or a plate in a `Layer`.
- **More colours and more numbers.** Rulesets that set how many colours the tiles come in and how high the numbers go, beside `tileSets` (copies of each tile).
- **Opening one meld at a time.** A player lays their opening melds one by one instead of all at once; the turn can't be passed (no discard) until what's laid meets the round's opening (its melds, points or pairs). To settle: whether melds laid short of the opening can be taken back to the rack.
- **The claim's extra tile from the discarder.** A ruleset setting beside `outOfTurnTakes`: the extra tile a claim brings (Americano's) comes from the hand of the player who threw the discard, picked by them, instead of from the pile. To settle: whether the table waits on their pick, and which tile a bot gives. The tile reaches the claimant through their inbox, as a hand is written only by its owner.
- **A title card with the breakdown and the ranking.** The card a title opens shows everyone's count ranked, and under the winner's the count split by the other player in it (took the discard 46 times: 20 from one, 14 from another). The split isn't recorded yet: counted from the steps, and a changed stat bumps `VERSION`. To settle: titles with no other player in them, partners, and the card's room on a phone with eight names.
- **Missed finishes in the stats.** A count of turns where a player could have finished but threw a tile instead, with a title for whoever misses the most (beside `TITLES` in `Stats/history.js`). A recording already notes where every tile is (`okeyView`), so it can be worked out from what's recorded. To settle: what counts as a miss (the hand after the draw passes `checkFinished`, or also a finish the player would have had to rearrange their tiles to see), whether bots are counted, and the title's name.

### Known

- **A ghost lifted by keys that lands before it's put down stops moving.** A draw or claim waiting as a ghost on the rack (`ghost` in `Rack.jsx`), lifted by keys (`useCursor`'s `lifted`), turns into a real tile while still lifted, and then gets messed up and won't move. Not looked into: reproduce it first. A guess to check: `lifted.tile` still holds the ghost's tile and source, so putting it down takes the wrong branch of `onDrop`.
- **The tea glass changes only on the page that taps it.** A tap on it (`TeaGlass.jsx`) pours the next drink, kept in a `zustand` store of this page's own, so the other players still see the old one. It should change for everyone at the table, as a room setting does (`hooks/useRoom.js`, the newest tap wins). To settle: whether it's per glass (whoever's turn it is, the loser's by the trophy) or one drink for the whole table.
- **The bot buttons covered on a phone upright** (Firefox on a phone; fine on its side). Not reproduced in headless Chromium, WebKit or Firefox at thirteen phone sizes: needs a screenshot or a report from the phone.
- **Room for a phone's edges.** Buttons in the corners sit 12px from the screen's edge, with no `env(safe-area-inset-*)`; Okey's Sit and bot buttons touch the edge at 320px wide.
- **Okey's side column on a phone, at its fullest** (a claim from several, your takes and a wrong call at once) shrinks to 63-76%, its text 6-9px. The message box could get a row of its own, or the long lines be worded shorter.
- **A round's end on a phone, six hands or more, in two columns.** The list of hands rises over the table and is drawn smaller on a short screen (`zoom` in `rack.css`) to stay clear of the next step, while each row uses only about half its width: two columns of hands would show their tiles about 1.6 times as big.
- Sitting down or adding a bot mid-round replaces the table, so a move someone makes in that same moment is lost (their tile snaps back). A version that loses nothing: the joining page only takes the seat, and the page whose turn it is deals them in through their inbox, as out-of-turn takes do. Worth it once players report it.
- Too few titles may be given out: the bar for one (`LEAST` 3, `Z` 1.5, the same for every count) decides how often.
- From the README's old list, not seen since: with a bad connection, a tile drawn from the middle shows before it goes back; animations stopped after a long session and Chrome crashed (a memory leak?).

## Backgammon

- **A move shown late at Backgammon,** sometimes only after the opponent rolled. Not looked into. First: on whose screen, and whether the checker stayed or the board jumped; both players' recorded steps (`Stats/history.js`) show which page saw what when.
- **"It's a game" before the end.** When the outcome is clear, a player can offer to end the game early instead of playing out the rest, offered only when the game isn't close. To settle: what counts as not close (no contact left and a big lead in pips?), whether the other player has to accept, and whether it scores a mars when the loser hasn't borne any checkers off. Like any move that ends a game, it lives in the ⋯ menu behind a second tap.
- **Cocked dice, rarely.** Once in a long while a die lands on a checker or leans against the frame and is thrown again, as at a real table. Rare enough to be funny.

## New games

Two-player board games can sit at the shared table (`Table/`), as Backgammon, Checkers, Go and Tic-tac-toe do.

- **Chess.** On Checkers' 8×8 board.
- **Mangala.** Two rows of six pits and a store each, sown round the board, captured by evens and by landing in an empty pit of your own.
- **Dots and boxes.** On Tic-tac-toe's paper, with its pen sound.
- **Kızma Birader (Ludo).** Two to four race their pieces round the board, sending each other home. Rolls Backgammon's dice.
- **Yılan merdiven (Snakes and ladders).** Pure luck, for kids; rolls Backgammon's dice.
- **İsim Şehir Hayvan.** A letter drawn, everyone writes a name, a city, an animal… starting with it; a word someone else wrote too scores less. To settle: who judges a word.
- **Amiral Battı (Sea battle).** Each fleet hidden from the other, as Okey's hands are.
- **Adam asmaca (Hangman).** On Tic-tac-toe's paper, with its pen.
- **Mahjong.** Four players and tiles, Okey's cousin. A big one: many tiles, and scoring with many rules.
- **Crazy Eights.** Cards matched by suit or number, an eight changes the suit.
- **Poker (Texas hold'em).** Chips, not money. Hands hidden as Okey's are.
- **SOS.** S or O written on a grid in turns; an "SOS" in a line scores and plays again. On Tic-tac-toe's paper, with its pen.
- **Papaz kaçtı (Old Maid).** Cards drawn from each other's hands, pairs laid down; whoever is left with the odd king loses. For kids.
- **21 (Blackjack).** Against a dealer: a bot, or a player who deals. Chips, not money, as Poker's.
- **Bilardo (pool) and Carrom.** Aim, then a shot's strength, the balls or pieces rolling where it sends them. To settle: whether every page runs the same physics from the shot, or the shooter's page sends where everything stopped.
- **Puzzles solved together: Sudoku, Minesweeper.** Both players on the same board at once, not in turns.
- **Jigsaw puzzles together.** Everyone dragging pieces onto one picture. Freely licensed pictures, or a player's own, sent to the others' pages as the game is.
- **Memory (Hafıza).** Cards face down, two turned a turn, a pair kept and played again; most pairs wins.
- **Kelime avı (word search) together.** Everyone finding the hidden words in one grid at once. The grid is made from the word list Word tiles and Draw and guess use.
- **Draw and guess.** One player draws a word, the others guess it. On Tic-tac-toe's paper, with its pen. To settle: the word lists, in English and Turkish.
- **Card games: Pişti, King.** On Batak's deck, deal, card face, trick taker and sounds (`Cards/`), at the shared table seating four (`Table/`), each hand shown only to its player. To settle: what else they share (King's tricks are Batak's).
- **Batak, more of it.** Eşli (partners across), two or three players, the ×10 scores some apps keep, and a match to a points target as well as a number of deals.
- **Yacht.** Five dice, rolled up to three times a turn, scored in a card of categories. It can roll Backgammon's dice.
- **Dominoes.** Tiles laid end to end, matching numbers, for two to four players. To settle: which game (block, draw, or one scored by the ends, like All Fives), partners at four as in Okey's eşli, and what it takes from the Okey table (tiles in a rack, the seats round a table).
- **Word tiles.** A crossword game: letter tiles laid on a grid to make words, scored by letter and square. To settle: its own board and letter values, which word list checks a word in English and in Turkish, and whether a word is checked when it's played or only when another player challenges it.

## Site

- **A direct link to a game.** A link that opens a given game: today a room's URL is only its id (`/:roomId`), and the game it plays lives in the room's Yjs `room` map (`game`, or `seed` for a page alone, `routes/root.jsx`), picked from the game list. To settle: the link's shape (a path such as `/tombala` for a new room, or `?game=` on a room's), what it does in a room already playing another game (the newest pick wins, as `useRoomGame` does in `Menu.jsx`, or only a room with no game yet), and whether it carries how the game is played (`mode`).
- **Cloud saves.** A setting in ⋯ → Settings, on by default, as Steam's: a player's games, saves and stats go up to the site and come down on their other devices by themselves, only what changed since (the games not sent yet, by id), sent as a game ends and fetched as a page opens; one device at a time, never two at once. The same place shows the player's secret key (`deviceSecret()`, today sent hashed with every finished game, `functions/api/games.js`) as stars, with a copy button, to be the same player on another device or keep it somewhere safe. To settle: how a key is entered elsewhere (with the player's id, localStorage `user`); what goes up besides the stats' recordings (`Stats/store.js`): saves, this device's settings; where it's kept (D1 or R2) and how much per player; what wins when two devices did play at once; and what turning it off does with what's already up.
- **The login page.** "The login page looks very ugly compared to the rest of the app now." It's a bare name field and Go on Bootstrap's defaults (`routes/Login.jsx`, a `.centered` div), while every table has the felt, the tiles and the round dark buttons. To settle: what it shows besides the name (the room it leads to, the games), and that it looks like the tables.
- **What a page load carries.**
  - All of lodash ships for some twenty of its functions (73 KB of the main bundle): import each by name (`lodash-es`), and `cloneDeep` could be the browser's `structuredClone`.
  - Bootstrap 3's whole stylesheet comes from a CDN (`index.html`), holding up the first paint, with no integrity hash: serve the rules in use from here, or add the hash.
  - The Buy me a coffee button's font (Google Fonts, `index.html`) holds up the first paint too: load it without blocking, or serve it from here.
  - No Content-Security-Policy (`public/_headers`). To settle on a preview deploy: one that lets the signalling, TURN, Sentry and the fonts through.
  - The sounds are 500 KB of MP3, `dice.mp3` 181 KB of it: a lower bitrate.

## Flaky tests

These failed once on CI or in a full run in Docker here, unrelated to the push, and passed on rerunning. A red run emails whoever pushed and blocks the deploy, so a rerun each time isn't a fix.

- **Tic-tac-toe: a reload shows the sheet as it is, no ink being drawn** (`e2e/tictactoe.e2e.js`, phone). Timed out once on CI inside a click. Not reproduced in 80 runs here; the reload now waits for the move to reach the other page, the one race in it. If it fails again, the trace says which click.
