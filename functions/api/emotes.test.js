import { afterEach, expect, test, vi } from "vitest";
import { onRequestGet as list } from "./emotes";
import { addressOf, onRequestGet as picture } from "./emote/[[path]].js";

const B = "54fa8f1401e468494b85b537";
const S = "01FHPDFPMG000DWASEV07BSCYM";
const answers = (by) =>
  vi.stubGlobal("fetch", (url) => Promise.resolve(by(new URL(url).hostname)));
afterEach(() => vi.unstubAllGlobals());

test("both sets in one, without what's laid over another emote", async () => {
  answers((host) =>
    Response.json(
      host === "7tv.io"
        ? {
            emotes: [
              { name: "EZ", id: S, flags: 0 },
              { name: "PETPET", id: S, flags: 1 },
              { name: "bad", id: "../x", flags: 0 },
            ],
          }
        : [
            { code: "monkaS", id: B, modifier: false },
            { code: "w!", id: B, modifier: true },
          ],
    ),
  );
  expect(await (await list()).json()).toEqual([
    { name: "monkaS", src: `/api/emote/bttv/${B}` },
    { name: "EZ", src: `/api/emote/7tv/${S}` },
  ]);
});

test("one of them down leaves the other's, asked again soon", async () => {
  answers((host) =>
    host === "7tv.io"
      ? new Response("", { status: 500 })
      : Response.json([{ code: "monkaS", id: B }]),
  );
  const res = await list();
  expect(await res.json()).toHaveLength(1);
  expect(res.headers.get("Cache-Control")).toContain("max-age=60");
});

test("a picture comes from the two services alone, and only a picture", async () => {
  expect(addressOf(["bttv", B])).toContain(B);
  for (const path of [
    undefined,
    ["bttv"],
    ["bttv", "../../x"],
    ["bttv", B, "x"],
    ["evil.example.com", B],
  ])
    expect(addressOf(path)).toBeNull();
  const get = () => picture({ params: { path: ["7tv", S] } });
  const typed = (type) => () =>
    new Response("x", { headers: { "Content-Type": type } });
  answers(typed("image/webp"));
  expect((await get()).status).toBe(200);
  answers(typed("image/svg+xml"));
  expect((await get()).status).toBe(502);
  expect((await picture({ params: { path: ["x"] } })).status).toBe(404);
});
