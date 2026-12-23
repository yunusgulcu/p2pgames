const TYPES = ["image/webp", "image/png", "image/gif", "image/avif"];
const YEAR = 31536000;

// where an emote's picture is, or null: nothing but an id goes into an
// address, so this fetches from nowhere else
export function addressOf([from, id, ...more] = []) {
  if (more.length || typeof id !== "string") return null;
  if (from === "bttv" && /^[0-9a-f]{24}$/.test(id))
    return `https://cdn.betterttv.net/emote/${id}/2x`;
  if (from === "7tv" && /^[0-9A-Za-z]{24,26}$/.test(id))
    return `https://cdn.7tv.app/emote/${id}/2x.webp`;
  return null;
}

// An emote's picture, /api/emote/bttv/<id> or /api/emote/7tv/<id>, fetched by
// the site and kept by the browser for good: an id's picture never changes
export async function onRequestGet({ params }) {
  const url = addressOf(params.path);
  const none = (status) =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (!url) return none(404);
  let res;
  try {
    res = await fetch(url, {
      cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": YEAR } },
    });
  } catch {
    return none(502);
  }
  const type = res.headers.get("Content-Type");
  if (!res.ok || !TYPES.includes(type)) return none(502);
  return new Response(res.body, {
    headers: {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": `public, max-age=${YEAR}, immutable`,
    },
  });
}
