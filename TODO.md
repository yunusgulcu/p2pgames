# TODO

## Every table

- **Two players in a room who can't see each other,** at a four-player Okey table, till one reloaded. Next time, before anyone reloads, both send ⋯ → Report a problem (it carries whom the page is connected to and whose presence it has, `connections.json`), then compare the two.
- **Two who lost their room at once, one left on "Reconnecting…"** for over 30 seconds, the cause unknown. Rare, and only with the whole e2e suite running: "two who lost their room at once find it again in each other" (`e2e/okey.e2e.js`) passes by itself, 52 times of 52. Next time, before a rerun, whether that page was connected to the other one: if it was, look in `lastRoom.js` and `RoomHeard`; if not, in y-webrtc's retries (`patches/`).
- **Two Firefox players in one room.** Headless, they connect. To check on the live site: one room in two real Firefox browsers, both players there.
- **R is pressed by accident,** and starts a ready check for everyone at the table (`useRoom.js`). Starting one should take more than a bare letter: held a moment, ⇧R, or from ⋯ alone; R stays the key that answers one already going.
- **"…: next round waits for everyone" shows on first joining a room,** though no one has just switched it. It's meant for a switch made while you're there: `useRoomSync` (`useRoom.js`) likely takes the room's setting coming in, after the default a page starts with, for one. Say nothing till the room's state has come.
- **The ⋯ button's dots are tiny on a phone** beside `?` and the scores: they're a character in the button's text (`DotsMenu.jsx`), the scores a drawing. As big as its neighbours, at every table.
- **ESLint 10.** Waits for an `eslint-plugin-react` release that supports it (jsx-eslint/eslint-plugin-react#3977); then `eslint` and `@eslint/js` together. `eslint-plugin-react-hooks` 7's React Compiler rules flag 64 deliberate places: `eslint.config.js` keeps the hooks' own two.
- **On a real iPhone:** the room opened from the Home Screen (fullscreen's button there says how): nothing under the status bar, its own saves.
- **A voice call on real phones** (`call.js`): two on different networks, one an iPhone, both heard.

## Okey

### Known

- **Take and Call! on a short or upright phone** stand over the pile, as everywhere (`take.float.css`). A lower place was meant for them there: decide whether they move.
- **The bot buttons covered on a phone upright** (Firefox on a phone; fine on its side). Not reproduced in headless Chromium, WebKit or Firefox at thirteen phone sizes: needs a screenshot or a report from the phone.
- Sitting down or adding a bot mid-round replaces the table, so a move someone makes in that same moment is lost (their tile snaps back). A version that loses nothing: the joining page only takes the seat, and the page whose turn it is deals them in through their inbox, as out-of-turn takes do. Worth it once players report it.
- From the README's old list, not seen since: with a bad connection, a tile drawn from the middle shows before it goes back; animations stopped after a long session and Chrome crashed (a memory leak?).

## Site

- **Errors handled better, and a nicer error page.** Both pages (`error-page.jsx`, and a game's own in `Caught`, `root.jsx`) are bare "Oops!" text with the error's own words. In the table's style, saying what happened plainly and what to do: try again (a game that couldn't load, the network gone just then), another game, Report a problem. And whether the error was reported by itself, or the browser kept the report from being sent (an ad blocker stops Sentry), so whoever sees it knows to tell us.
- **The Content-Security-Policy** (`public/_headers`), on its first deploy: a voice message, an emote, a save file and Sentry, nothing refused in the console.
- **A public table for every game,** Draw and guess and Hangman too (`src/publicRooms.js`, seven so far), and the public tables' buttons out of the game picker (`links` in `Menu.jsx`).
