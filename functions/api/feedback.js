import { ABOUT, PICTURE, PICTURES, WORDS } from "../../src/cloudLimits.js";
import { bad, text } from "./games.js";

// What somebody sends with ⋯ → Send feedback (src/Components/Feedback.jsx),
// kept in D1's `feedback` (db/schema.sql) for the site's owner to read
// (scripts/feedback.js); nothing reads it back here. `app`: another app of
// ours that sends its own here. Anyone can post, so it only takes so much:
// what's over is refused, never an older one given up for it.
const MAX = PICTURES * PICTURE + ABOUT + 32 * 1024;
const HOURLY = 30;
const ALL = 100 * 1024 * 1024;

const isPicture = (p) =>
  text(p, PICTURE) && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p);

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
  const { app = "p2pgames", words, who, pictures = [], about } = post ?? {};
  const ok =
    text(app, 32) &&
    /^[a-z0-9]+$/.test(app) &&
    text(words, WORDS) &&
    (who == null || text(who, 64)) &&
    Array.isArray(pictures) &&
    pictures.length <= PICTURES &&
    pictures.every(isPicture) &&
    (words.trim() || pictures.length);
  if (!ok) return bad(400);
  const now = Date.now();
  const kept = JSON.stringify(about ?? null);
  const { meta } = await env.DB.prepare(
    `INSERT INTO feedback (at, app, who, words, pictures, about, size)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
     WHERE (SELECT count(*) FROM feedback WHERE at > ?8) < ${HOURLY}
       AND (SELECT coalesce(sum(size), 0) FROM feedback) < ${ALL}`,
  )
    .bind(
      now,
      app,
      who ?? null,
      words.trim(),
      JSON.stringify(pictures),
      kept.length > ABOUT ? null : kept,
      body.length,
      now - 3600_000,
    )
    .run();
  return bad(meta.changes ? 204 : 429);
}
