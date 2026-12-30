// A finished game's summary from one of its players' devices, kept in D1
// (DB, db/schema.sql) for the site's owner to query; nothing reads it back
// here. A player is an id and a secret their device made: the first post
// keeps the secret's hash, and later posts for that id must match it. A post
// adds its own account of the game beside the others' (plays, by poster),
// and names another's id only till that id has posted.
const MAX = 16 * 1024; // three times a match of Okey's 50 rounds long
export const id = (v) => typeof v === "string" && /^[\w-]{1,64}$/.test(v);
export const text = (v, n) => typeof v === "string" && v.length <= n;

export const bad = (status) => new Response(null, { status });

export const isPlayer = (p) =>
  id(p?.id) && text(p.name, 64) && text(p.secret, 128) && p.secret.length >= 16;

export async function hash(secret) {
  const bytes = new TextEncoder().encode(secret);
  const sum = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(sum)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// whether it's that player, by their secret; the first to come with an id has
// it, so a page claims its own before a stranger sees it (src/cloud.js)
export async function owns(env, player) {
  const secret = await hash(player.secret);
  const kept = await env.DB.prepare(
    `INSERT INTO ids (id, name, secret, seen) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (id) DO UPDATE
     SET name = coalesce(?2, name), secret = ?3, seen = ?4
     WHERE ids.secret IS NULL OR ids.secret = ?3`,
  )
    .bind(player.id, player.name ?? null, secret, Date.now())
    .run();
  return !!kept.meta.changes;
}

export async function onRequestPost({ request, env }) {
  // a preview deploy has no DB bound: its test games go nowhere
  if (!env.DB) return bad(404);
  const body = await request.text();
  if (body.length > MAX) return bad(413);
  let post;
  try {
    post = JSON.parse(body);
  } catch {
    return bad(400);
  }
  const { game, kind, mode, build, at, player, players, settings } = post;
  const ok =
    id(game) &&
    id(kind) &&
    (mode == null || text(mode, 64)) &&
    Number.isFinite(build) &&
    Number.isFinite(at) &&
    isPlayer(player) &&
    Array.isArray(players) &&
    players.length <= 16 &&
    players.every(
      (p) =>
        id(p?.id) &&
        text(p.name, 64) &&
        Number.isInteger(p.seat) &&
        Array.isArray(p.ids) &&
        p.ids.length <= 8 &&
        p.ids.every(id) &&
        (p.result == null || text(p.result, 16)) &&
        (p.title == null || text(p.title, 32)),
    ) &&
    // only a player of the game posts it
    players.some((p) => p?.id === player.id || p?.ids?.includes(player.id));
  if (!ok) return bad(400);
  const now = Date.now();
  if (!(await owns(env, player))) return bad(403);
  const people = players.filter((p) => !p.bot && p.id !== player.id);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT OR REPLACE INTO posts
       (game, poster, kind, mode, build, at, settings)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
    ).bind(
      game,
      player.id,
      kind,
      mode ?? null,
      build,
      at,
      JSON.stringify(settings ?? null),
    ),
    ...people.map((p) =>
      env.DB.prepare(
        `INSERT INTO ids (id, name, seen) VALUES (?1, ?2, ?3)
         ON CONFLICT (id) DO UPDATE SET seen = ?3,
         name = CASE WHEN ids.secret IS NULL THEN ?2 ELSE ids.name END`,
      ).bind(p.id, p.name, now),
    ),
    ...players.map((p) => {
      const { id, ids, name, bot, seat, result, title, ...counts } = p;
      return env.DB.prepare(
        `INSERT OR REPLACE INTO plays
         (game, poster, id, name, bot, seat, result, title, ids, counts)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
      ).bind(
        game,
        player.id,
        id,
        name,
        bot ? 1 : 0,
        seat,
        result ?? null,
        title ?? null,
        JSON.stringify(ids),
        JSON.stringify(counts),
      );
    }),
  ]);
  return new Response(null, { status: 204 });
}
