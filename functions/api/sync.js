import { DATA, STEPS } from "../../src/cloudLimits.js";
import { bad, hash, id, isPlayer, owns, text } from "./games.js";

// A player's games and saves kept for their other devices (D1's `kept`,
// db/schema.sql): what a device puts up, and what came from the others since
// it last asked. Whose they are is by the player's secret, as with a
// finished game's post (games.js).
const MAX = 2 * 1024 * 1024; // twice what a page sends at once
const PUTS = 40; // items a post
const PAGE = 20; // items an answer
// what's kept for a player, the latest played: games with their steps, saves,
// and all together; and the bytes of the steps and of the rest, over which
// the oldest give way, never the new (some 130 matches of Okey with their
// steps, and 1,900 without)
const LATEST = 100;
const SAVES = 60;
const ITEMS = 5000;
const ALL_STEPS = 8 * 1024 * 1024;
const ALL_DATA = 16 * 1024 * 1024;
// a player's rows past the latest `most` bytes of `what`
const past = (what, most) =>
  `SELECT n FROM (
     SELECT n, sum(length(CAST(${what} AS BLOB)))
       OVER (ORDER BY at DESC, n DESC) AS upto
     FROM kept WHERE player = ?1 AND ${what} IS NOT NULL)
   WHERE upto > ${most}`;

const isItem = (i) =>
  typeof i?.item === "string" &&
  /^(game:[\w-]{1,64}|save:[a-z0-9]{1,32}:[\w-]{1,64})$/.test(i.item) &&
  Number.isFinite(i.at) &&
  typeof i.data === "string" &&
  (i.steps == null || typeof i.steps === "string");
const fits = (i) => text(i.data, DATA) && text(i.steps ?? "", STEPS);

export async function onRequestPost({ request, env }) {
  // none on a preview deploy, as games.js's
  if (!env.DB) return bad(404);
  const body = await request.text();
  if (body.length > MAX) return bad(413);
  let post;
  try {
    post = JSON.parse(body);
  } catch {
    return bad(400);
  }
  // `check`: only whether the key's right, and the name that goes with it
  if (post?.check) {
    const { player } = post;
    if (!id(player?.id) || !text(player.secret, 128)) return bad(400);
    const { results } = await env.DB.prepare(
      "SELECT name FROM ids WHERE id = ?1 AND secret = ?2",
    )
      .bind(player.id, await hash(player.secret))
      .all();
    return results.length ? Response.json(results[0]) : bad(403);
  }
  // `claim`: the id this player's from now on, no name given
  if (post?.claim) {
    const { id, secret } = post.player ?? {};
    if (!isPlayer({ id, secret, name: "" })) return bad(400);
    return bad((await owns(env, { id, secret })) ? 204 : 403);
  }
  const { player, since = 0, put = [], drop } = post ?? {};
  const ok =
    isPlayer(player) &&
    Number.isInteger(since) &&
    Array.isArray(put) &&
    put.length <= PUTS &&
    put.every(isItem);
  if (!ok) return bad(400);
  if (!put.every(fits)) return bad(413);
  if (!(await owns(env, player))) return bad(403);
  const me = player.id;
  const run = (sql, ...args) => env.DB.prepare(sql).bind(me, ...args);
  if (drop) {
    await run("DELETE FROM kept WHERE player = ?1").run();
    return new Response(null, { status: 204 });
  }
  // the others' first, then this one's in, all in one transaction, so what's
  // written between isn't passed over
  const answers = await env.DB.batch([
    run(
      `SELECT n, item, at, data, steps FROM kept
       WHERE player = ?1 AND n > ?2 ORDER BY n LIMIT ${PAGE + 1}`,
      since,
    ),
    // the later of two, of one game on two devices
    ...put.map((i) =>
      run(
        `INSERT OR REPLACE INTO kept (player, item, at, data, steps)
         SELECT ?1, ?2, ?3, ?4, ?5 WHERE NOT EXISTS (
           SELECT 1 FROM kept WHERE player = ?1 AND item = ?2 AND at > ?3)`,
        i.item,
        // a device whose clock is ahead has nothing newer than now, or what
        // comes after would lose to it for good
        Math.min(i.at, Date.now()),
        i.data,
        i.steps ?? null,
      ),
    ),
    ...(put.length
      ? [
          run(
            `UPDATE kept SET steps = NULL
             WHERE player = ?1 AND steps IS NOT NULL AND n NOT IN (
               SELECT n FROM kept WHERE player = ?1 AND steps IS NOT NULL
               ORDER BY at DESC LIMIT ${LATEST})`,
          ),
          run(
            `DELETE FROM kept
             WHERE player = ?1 AND item LIKE 'save:%' AND n NOT IN (
               SELECT n FROM kept WHERE player = ?1 AND item LIKE 'save:%'
               ORDER BY at DESC LIMIT ${SAVES})`,
          ),
          run(
            `DELETE FROM kept WHERE player = ?1 AND n NOT IN (
               SELECT n FROM kept WHERE player = ?1
               ORDER BY at DESC LIMIT ${ITEMS})`,
          ),
          run(
            `UPDATE kept SET steps = NULL
             WHERE player = ?1 AND n IN (${past("steps", ALL_STEPS)})`,
          ),
          run(
            `DELETE FROM kept
             WHERE player = ?1 AND n IN (${past("data", ALL_DATA)})`,
          ),
        ]
      : []),
    run("SELECT max(n) AS n FROM kept WHERE player = ?1"),
  ]);
  const items = answers[0].results.slice(0, PAGE);
  const more = answers[0].results.length > PAGE;
  const last = answers.at(-1).results[0]?.n ?? 0;
  return Response.json({
    items: items.map(({ item, at, data, steps }) => ({
      item,
      at,
      data,
      steps,
    })),
    more,
    since: more ? items.at(-1).n : Math.max(last, since),
  });
}
