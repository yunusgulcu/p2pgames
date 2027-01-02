-- The D1 database bound as DB to the Pages project's production deploys
-- (functions/api/games.js); its preview deploys have none.
-- Every deploy runs it whole (.github/workflows/test.yml), so it only makes
-- what isn't there: a change to a table already live isn't made by it.

-- Every player id seen in a game (bots aside). One person on several
-- devices has an id on each: point them at one, and every query by
-- `person` counts them as one:
--   UPDATE ids SET person = 'kept-id' WHERE id IN ('other-id', 'another-id');
-- secret: the hash of the secret of the device that posts as this id.
CREATE TABLE IF NOT EXISTS ids (
  id TEXT PRIMARY KEY,
  person TEXT,
  name TEXT,
  secret TEXT,
  seen INTEGER
);

-- a finished game as one of its players' devices sent it, with the rules
-- that differ from the defaults and that device's settings
CREATE TABLE IF NOT EXISTS posts (
  game TEXT NOT NULL,
  poster TEXT NOT NULL,
  kind TEXT,
  mode TEXT,
  build TEXT,
  at INTEGER,
  settings TEXT,
  PRIMARY KEY (game, poster)
);

-- each player of a finished game, as each poster's device counted it:
-- `ids`, the ids the game itself saw as this one person (a device switched
-- mid-game), a hint for merging; `counts`, the rest of what the stats
-- counted for them
CREATE TABLE IF NOT EXISTS plays (
  game TEXT NOT NULL,
  poster TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT,
  bot INTEGER,
  seat INTEGER,
  result TEXT,
  title TEXT,
  ids TEXT,
  counts TEXT,
  PRIMARY KEY (game, poster, id)
);

-- A player's games and saves, for their other devices (functions/api/
-- sync.js): `item`, game:<id> or save:<table>:<game>; `at`, when it was
-- played; `data`, what's kept of it; `steps`, a finished game's, those of
-- each player's latest alone. `n` goes up with every write: a device asks
-- for what came after the last it saw.
-- A player whose browser lost their key, once sure it's them: their games to
-- the id their browser has now (their new key's, up to its dot), copied, as
-- only new rows come down to it:
--   INSERT OR IGNORE INTO kept (player, item, at, data, steps)
--   SELECT 'new-id', item, at, data, steps FROM kept WHERE player = 'old-id';
CREATE TABLE IF NOT EXISTS kept (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  player TEXT NOT NULL,
  item TEXT NOT NULL,
  at INTEGER NOT NULL,
  data TEXT NOT NULL,
  steps TEXT,
  UNIQUE (player, item)
);

-- plays by person, under the name their id last had, with their game's
-- kind, mode and time; `name`, what they were called in that game. One
-- account of each player's game: their own device's where it posted one.
CREATE VIEW IF NOT EXISTS people AS
SELECT
  coalesce(i.person, p.id) AS person,
  n.name AS person_name,
  p.*,
  g.kind,
  g.mode,
  g.at
FROM (
  SELECT *, row_number() OVER (
    PARTITION BY game, id ORDER BY poster = id DESC, poster
  ) AS nth
  FROM plays
) p
LEFT JOIN ids i ON i.id = p.id
LEFT JOIN ids n ON n.id = coalesce(i.person, p.id)
LEFT JOIN (
  SELECT game, kind, mode, max(at) AS at FROM posts GROUP BY game
) g ON g.game = p.game
WHERE p.nth = 1;

-- What people send with ⋯ → Send feedback, and with another app of ours
-- (`app`; functions/api/feedback.js), read with scripts/feedback.js:
-- `pictures`, a JSON list of data: URLs, each of which a browser's address
-- bar opens; `about`, the room, the build and the game's save code; `size`,
-- all of it in letters
CREATE TABLE IF NOT EXISTS feedback (
  n INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  app TEXT NOT NULL,
  who TEXT,
  words TEXT NOT NULL,
  pictures TEXT NOT NULL,
  about TEXT,
  size INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_at ON feedback (at, size);
