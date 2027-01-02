import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { onRequestPost } from "./feedback";

const picture = "data:image/jpeg;base64,abc=";

test("feedback is kept as sent: words or a picture, from the site or another app, and only so much of it", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("db/schema.sql", "utf8"));
  const DB = {
    prepare: (sql) => ({
      bind: (...args) => ({
        run: async () => ({ meta: db.prepare(sql).run(...args) }),
      }),
    }),
  };
  const post = (body, env = { DB }) =>
    onRequestPost({
      env,
      request: new Request("https://x/api/feedback", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    }).then((r) => r.status);
  const about = { room: "k7qp" };
  expect(
    await post({
      words: " A darker table ",
      who: "Ayşe",
      pictures: [picture],
      about,
    }),
  ).toBe(204);
  expect(await post({ app: "bot", words: "Play files" })).toBe(204);
  expect(await post({ words: "", pictures: [picture] })).toBe(204);
  for (const wrong of [
    null,
    {},
    { words: " " },
    { words: "x".repeat(4001) },
    { words: "x", app: "no app" },
    { words: "x", pictures: [picture, picture, picture, picture] },
    { words: "x", pictures: ["data:text/html;base64,abc="] },
    { words: "x", pictures: ["https://example.com/a.jpg"] },
  ])
    expect(await post(wrong), JSON.stringify(wrong)).toBe(400);
  expect(await post({ words: "x", about: "x".repeat(3e6) })).toBe(413);
  expect(await post({ words: "x" }, {})).toBe(404);
  const [first, second] = db.prepare("SELECT * FROM feedback").all();
  expect(first).toMatchObject({
    app: "p2pgames",
    who: "Ayşe",
    words: "A darker table",
    pictures: JSON.stringify([picture]),
    about: JSON.stringify(about),
  });
  expect(second).toMatchObject({ app: "bot", who: null, pictures: "[]" });
  // what goes with it is left out when it's too much, not the words
  expect(await post({ words: "long", about: "x".repeat(70_000) })).toBe(204);
  expect(db.prepare("SELECT about FROM feedback WHERE n = 4").get().about).toBe(
    null,
  );
  for (let i = 4; i < 30; i++) expect(await post({ words: "x" })).toBe(204);
  expect(await post({ words: "x" })).toBe(429);
  db.exec("UPDATE feedback SET at = 0");
  expect(await post({ words: "x" })).toBe(204);
  db.exec("UPDATE feedback SET size = 5e7");
  expect(await post({ words: "x" })).toBe(429);
});
