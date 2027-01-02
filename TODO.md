# TODO

## Every table

- **Two players in a room who can't see each other,** at a four-player Okey table, till one reloaded. One way to it is closed: two pages that called each other in the same moment ended connected and deaf to each other (`patches/`). Next time, before anyone reloads, both send ⋯ → Report a problem (it carries whom the page is connected to and whose presence it has, `connections.json`), then compare the two.
- **Two Firefox players in one room.** Headless, they connect. To check on the live site: one room in two real Firefox browsers, both players there.
- **ESLint 10.** Waits for an `eslint-plugin-react` release that supports it (jsx-eslint/eslint-plugin-react#3977); then `eslint` and `@eslint/js` together. `eslint-plugin-react-hooks` 7's React Compiler rules flag 64 deliberate places: `eslint.config.js` keeps the hooks' own two.
- **On a real iPhone:** the room opened from the Home Screen (fullscreen's button there says how): nothing under the status bar, its own saves.
- **A voice call on real phones** (`call.js`): two on different networks, one an iPhone, both heard.

## Okey

### Known

- **The bot buttons covered on a phone upright** (Firefox on a phone; fine on its side). Not reproduced in headless Chromium, WebKit or Firefox at thirteen phone sizes: needs a screenshot or a report from the phone.
- Sitting down or adding a bot mid-round replaces the table, so a move someone makes in that same moment is lost (their tile snaps back). A version that loses nothing: the joining page only takes the seat, and the page whose turn it is deals them in through their inbox, as out-of-turn takes do. Worth it once players report it.
- The room's Yjs document grows with every write, some 3 KB an Okey round (134 KB after three matches of 13, the page's heap 1 MB a match with it), till the room's last page closes. A deal's keys in a map of their own (`sync.js`) would let a finished deal's go; worth it once a room is played in for days.
- **A called discard, taken.** Called just as the next player takes it, it's owed by no one, till whoever took it throws it on: then they pay for a call that wasn't theirs. In 101 the same after taking a called tile, whose thrower has paid already (`penaltiesSoFar` in `okey.js`). To decide: a call counts against whoever threw the tile, once.
- Sitting down in the lobby in the same moment as someone else or a bot can lose the seat (the seats are one key, `sync.js`), and the page isn't sat down again by itself (`useAutoSit`): a tap on Sit does it.

## Poker

- **A short big blind.** Of a big blind of 20 whose player has 5 chips, the next pays 10 and can raise from 30 (`toCall`, `raiseOf` in `Poker/rules.js`). The usual rule is 20 and 40, as if it had been put in whole. To decide.
