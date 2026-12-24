# p2pgames

Collection of games modified to work over webRTC using [YJS](https://github.com/yjs/yjs)

demo: <https://p2p.yunusgulcu.com/>

### Features

- You are given a room if you just visit the demo page. you can share this room link with your friends to let them join the same room.
- A link can open a new room at a game: `/tictactoe`, `/supertictactoe`, `/dots`, `/sos`, `/seabattle` (`/amiralbatti`), `/checkers`, `/dama`, `/pisyedili`, `/king`, `/poker`, `/21` (`/blackjack`), `/oldmaid` (`/papazkacti`), `/morris` (`/dokuztas`), `/wallrace` (`/duvaryarisi`), `/hangman` (`/adamasmaca`), `/go`, `/gomoku`, `/fourinarow`, `/mangala`, `/ludo` (`/kizmabirader`), `/memory` (`/hafiza`), `/snakes` (`/yilanmerdiven`), `/tombala`, `/wordtiles` (`/kelime`), `/mahjong`, `/pool` (`/bilardo`), `/threecushion` (`/3bant`), `/carrom` (`/karom`), `/namecity` (`/isimsehir`), `/drawandguess` (`/cizbil`), `/sudoku`, `/minesweeper` (`/mayintarlasi`), `/wordsearch` (`/kelimeavi`), `/jigsaw` (`/yapboz`)
- Public tables, where strangers meet: `/okey`, `/yacht` (`/yat`), `/batak`, `/backgammon` (`/tavla`), `/chess` (`/satranc`), `/pisti` and `/dominoes` (`/domino`). Everyone who opens one is at the same table (the next ones are `/okey-2`…): connections go through the relay alone, what's said is reactions and emotes, or on a voice call to whoever joins it, and a bot plays for whoever's gone or lets two turns run out
- On an iPhone, Share → Add to Home Screen opens the room without the browser's bars
- Another player's name says something to them alone, or mutes them
- No sign-up and no name to type: a new browser plays at once under a name picked for it (Merry Stork, Çevik Tavşan), changed in ☰, which shows an orange dot till it is
- See a list of all users in the current room
- play TicTacToe on a sheet of squared paper
  - tap Sit on a name plate to take X or O; anyone else watches
  - X and O are drawn in ink as they're made, and a win struck through; the two take turns to start
  - the last mark can be taken back till the other marks; a tap on the sheet starts the next game
  - Classic or Super, picked on the sheet: nine small boards in a big one, each mark sending the other to the matching small board, three boards in a row to win
- play backgammon (tavla) with another person in your room
  - tap Sit on a name plate to take white or black; anyone else watches
  - each player sees the board from their own side, their home bottom right
  - a picked checker shows where each die takes it and, in one go, where both do (3-2 also shows 5)
  - both dice have to be played when they can, and when only one can, the higher one; a move the rules rule out says why
  - a mars (the other has borne nothing off) counts two, and the score carries from game to game
  - a die each decides who starts the first game; its winner starts the next, rolling both
  - dice with only one way to play them still wait for your tap, the checker picked and its landing spots lit
  - two quick taps on a checker and the game moves it, by the better die
  - a tap on the dice rolls them, and starts the next game once one's won
  - ⋯ has the home on the left for those who play so
  - the back of the case is a checkerboard: American checkers or Turkish dama, picked on the board between games, against each other or a bot
- play Chess, by [FIDE's Laws](https://handbook.fide.com/chapter/E012023): castling, taking in passing, a pawn becoming what you pick, and every draw; a bot plays too, and ⋯ resigns
- play Okey
  - 2 to 8 players
  - on a computer, D draws from the middle, T takes the discard and Space calls a tile that fits the table; a wrong call costs no points, but after two warnings each one locks calling until everyone has thrown
  - check [wikipedia](https://en.wikipedia.org/wiki/Okey) for the rules
- play Go, on a 9×9, 13×13 or 19×19 board, picked beside your bowl
  - tap Sit on a name plate to take black or white; a tap on your bowl passes
  - counted as the [Tromp-Taylor rules](https://tromp.github.io/go.html) count: two passes in a row end the game and count it, every stone on the board alive (capture dead stones first: it costs nothing), white 7.5 more for moving second; no suicide, and plain ko
  - after a pass the board shows whose each empty point would count for
  - check [wikipedia](https://en.wikipedia.org/wiki/Rules_of_Go) for the rules
- play Dots and boxes, five boxes by five, or SOS, six squares by six, on the squared paper; a bot plays too
- play Four in a row: discs dropped down the columns of a rack, four of yours in a line wins; a bot plays too
- play Five in a row on the Go board, 15×15: five or more of yours in a line wins; a bot plays too
- play Mangala, by the [Turkish championship's rules](https://yunusemre.meb.gov.tr/meb_iys_dosyalar/2023_01/13171831_MANGALA_TURNUVA_KURALLARI.pdf): 48 stones sown one by one round the pits, every page watching them go; a bot plays too
- play Batak, four at the table, each on their own or partners across, or three (four cards buried by the bidder), or two: bid the tricks you'll take, name trumps, follow suit
  - a match of 8 deals, or 4, 12, 16, 32 or endless (ended from ⋯), or to a number of points, picked before it starts, with its score sheet a row a deal; scores times ten for those who count so
  - 🤖 on an empty seat puts a bot in it
- play Tombala, as many at the table as come: anyone seated turns the cage's crank for the next number (and anyone, for fun, when there's none to draw), every screen watching it turn live, the balls tumbling inside in 3D (three.js); each covers their own card by hand (a tap, or the number typed) and calls a line, two lines or Tombala
  - a card picked from the spread of the room's box is a seat taken, by its colour or a number one likes; the spread starts as one strip of six that share no number and grows a card for each taken, so a shared prize is rarer
  - 🤖 seats a bot, as many as wanted: it covers and calls by itself, and never draws
  - each card is its player's alone till they call: any call shows it to everyone, checked together, a prize clapped (Tombala cheered under confetti), a wrong one "awww"ed
  - a call on the same draw as the first shares the prize; what each prize wins can be written down in ⋯ → Settings
  - at the end, everyone's card as they left it, the closest first; the next game starts with picking cards again
  - a page that doesn't sit is the room's TV: the last number big, the board of all ninety, the prizes, and every check; ⋯ → Settings can read the numbers aloud there
- play Ludo as Kızma birader, two to four at the table: a six to come out, others sent back to their yard, home by the exact number; bots play too
- play Snakes and ladders, two to six at the table; bots play too
- play Sea battle (Amiral battı): five ships laid out of the other's sight, a shot each in turn; a bot plays too
- play Yacht, two to six at the table: five dice, three rolls, a card of twelve places; bots play too
- play Memory, two to six at the table: eighteen pairs of pictures face down, two turned over a turn; bots play too
- play Pis yedili, two to six at the table, by [Turkish Wikipedia's rules](https://tr.wikipedia.org/wiki/Pis_Yedili): 7s, 8s, 10s, jacks and aces with a power each; bots play too
- play Dominoes, the [draw game](https://www.pagat.com/domino/line/draw.html), two to four at the table; bots play too
- play Pişti, two to four at the table, four as partners or each alone, by [Pagat's rules](https://www.pagat.com/fishing/pishti.html); bots play too
- play King, four at the table, [the Turkish way](https://www.pagat.com/compendium/rifki.html): twenty hands, trumps and penalties; bots play too
- play Poker, [no-limit hold'em](https://www.pagat.com/poker/variants/texasholdem.html) for chips, two to six at the table; bots play too
- play [21](https://www.pagat.com/banking/blackjack.html) against the dealer, for chips, one to six at the table; bots play too
- play Old Maid (Papaz kaçtı), [with the king](https://www.pagat.com/passing/oldmaid.html), two to six at the table; bots play too
- play [Nine men's morris](https://en.wikipedia.org/wiki/Nine_men%27s_morris) (Dokuz taş); a bot plays too
- play Wall race (Duvar yarışı), two to four at the table: across the board first, with walls to put in the others' way; bots play too
- play Hangman (Adam asmaca) on paper, in Turkish or English; a bot plays too
- play Mahjong, four at the table, scored [the Hong Kong way](https://en.wikipedia.org/wiki/Hong_Kong_mahjong_scoring_rules); bots play too
- play Pool, eight-ball by [the WPA's rules](https://wpapool.com/rules/), [three-cushion billiards](https://en.wikipedia.org/wiki/Three-cushion_billiards) (Üç bant), or [Carrom](https://en.wikipedia.org/wiki/Carrom): aim, set the strength and the spin, and every page rolls the same shot; a bot plays too
- play Name, city, animal (İsim şehir hayvan), two to six at the table: a letter drawn, a word for each, the others judging
- play Draw and guess, two to six at the table, in Turkish or English
- solve a Sudoku, a Minesweeper field, a word search or a jigsaw together, everyone at the same board at once; the jigsaw of a painting or a picture of your own, which stays on your device and is sent to the others' pages while you're there
- play Word tiles, two to six at the table, on a bigger board from four up: letter tiles laid as crossing words, scored by letter and square; in Turkish, English, or both mixed
  - its own board, tiles and letter values; every word is checked as it's laid, against ENABLE in English and [Vikisözlük](https://tr.wiktionary.org) in Turkish
  - ⋯ → Settings can give a turn a time: out of it, the word on the board is played, or the turn passed; someone without a seat can ask a player to watch their hand
  - tiles go down by a drag, by taps or typed, tried out while the others play; ★ is any letter; 🤖 plays about as well as who it plays
- your stats, from the bar chart in ☰: every game you sit at is recorded move by move on your device (IndexedDB) and the stats worked out from the record, so a stat added later counts the games already played: wins, streaks, time played, your nemesis, who takes the discard and who feeds the table at Okey, doubles and hits at backgammon, and more; Export and Import take the record to another device, and the site keeps it, and saved games, for the player's other devices (⋯ → Settings: off there, or their key to be the same player elsewhere); each finished game's summary (its players' names and counts, the rules played and this device's settings) also goes to the site's own store
  - an Okey game over puts a title on the score sheet under everyone, each where they stood out most at that game (The Feeder, Hawk-eye…); a tap on one opens every title with everyone's numbers
  - your games, saves and stats come to your other devices by your key (⋯ → Settings → Where your games are kept): copied, or scanned there as a QR code
  - someone who stands up and sits back down on another device under the same name is one player, in that game and every game either device played
- talk at the table: 💬 has reactions, emotes, a line to write, voice messages and a voice call for those who join it, straight between their devices and never kept
- every game's rules, in brief, are a tap away: ? in the corner
- in every two-player game, 🤖 on an empty seat puts a bot in it (in either seat, or both to watch them play), ⋯ lets one device play both sides, and Face to face turns each player's words to them when they sit across the screen

## FAQ

**Q: All players look the same in backgammon?**

**A:** disable dark mode extensions

## Known bugs and improvements

In [TODO.md](TODO.md).

## Running locally

- `bun install` ([Bun](https://bun.sh); the tools themselves run on Node)
- `bun run dev`

## License

© Yunus Gülcü. All rights reserved; [ask me](https://github.com/yunusgulcu) if you'd like to use it. Parts made by others keep their own terms: `src/vendor/y-react` (MIT), Word tiles' Turkish words (CC BY-SA 4.0, `src/Components/WordTiles/words.js`) and the sounds credited in each game.
