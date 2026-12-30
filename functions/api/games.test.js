import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { onRequestPost } from "./games";

// D1's prepare/bind/run over Node's SQLite, the schema as deployed
function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("db/schema.sql", "utf8"));
  const prepare = (sql) => ({
    bind: (...args) => ({
      run: async () => ({ meta: db.prepare(sql).run(...args) }),
    }),
  });
  const batch = async (all) => {
    db.exec("BEGIN");
    for (const q of all) await q.run();
    db.exec("COMMIT");
  };
  return { db, DB: { prepare, batch } };
}

const post = (env, body) =>
  onRequestPost({
    env,
    request: new Request("https://x/api/games", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  }).then((r) => r.status);

const game = (secret, over = {}) => ({
  game: "g1",
  kind: "okey",
  mode: "americano",
  build: 1797790304776,
  at: 1,
  player: { id: "p1", name: "Ayşe", secret },
  players: [
    { id: "p1", ids: ["p1"], name: "Ayşe", seat: 1, result: "won", caught: 3 },
    { id: "bot2", ids: ["bot2"], name: "Can", bot: true, seat: 2 },
    { id: "p3", ids: ["p3", "p4"], name: "Ece", seat: 3 },
  ],
  settings: { rules: { botSkill: 50 } },
  ...over,
});

test("a player's posts need their first secret; only a player posts a game", async () => {
  const { db, DB } = d1();
  const env = { DB };
  const secret = "s".repeat(32);
  expect(await post(env, game(secret))).toBe(204);
  expect(await post(env, game(secret, { at: 2 }))).toBe(204);
  expect(await post(env, game("t".repeat(32)))).toBe(403);
  expect(await post(env, game(secret, { players: [{ id: "someone" }] }))).toBe(
    400,
  );
  expect(await post(env, game("short"))).toBe(400);
  const settings = "x".repeat(16 * 1024);
  expect(await post(env, game(secret, { settings }))).toBe(413);
  expect(await post({}, game(secret))).toBe(404);
  const rows = db.prepare("SELECT at, settings FROM posts").all();
  expect(rows).toEqual([{ at: 2, settings: '{"rules":{"botSkill":50}}' }]);
  expect(
    db.prepare("SELECT secret FROM ids WHERE id = 'p1'").get().secret,
  ).not.toBe(secret);
  // every player a row of the game, bots too; every person an id to merge
  const ids = db.prepare("SELECT id, secret FROM ids ORDER BY id").all();
  expect(ids.map((r) => r.id)).toEqual(["p1", "p3"]);
  expect(ids[1].secret).toBeNull();
  const ece = db.prepare("SELECT * FROM plays WHERE id = 'p3'").get();
  expect(ece.ids).toBe('["p3","p4"]');
  expect(
    JSON.parse(
      db.prepare("SELECT counts FROM plays WHERE id = 'p1'").get().counts,
    ),
  ).toEqual({ caught: 3 });
  // Ece's id merged into Ayşe's: one person in every query by person
  db.exec("UPDATE ids SET person = 'p1' WHERE id = 'p3'");
  const people = db
    .prepare(
      "SELECT person, person_name, count(*) n FROM people WHERE bot = 0 GROUP BY person",
    )
    .all();
  expect(people).toEqual([{ person: "p1", person_name: "Ayşe", n: 2 }]);
  // Ece posting later claims her id with her own secret
  expect(
    await post(
      env,
      game("e".repeat(32), {
        player: { id: "p3", name: "Ece", secret: "e".repeat(32) },
      }),
    ),
  ).toBe(204);
});

test("a post adds its own account of a game, and renames no id that has posted", async () => {
  const { db, DB } = d1();
  const env = { DB };
  expect(await post(env, game("s".repeat(32)))).toBe(204);
  // Ece's account of the same game: Ayşe lost it, and is called something else
  const ece = game("e".repeat(32), {
    player: { id: "p3", name: "Ece", secret: "e".repeat(32) },
    players: [
      { id: "p1", ids: ["p1"], name: "X", seat: 1, result: "lost" },
      { id: "p3", ids: ["p3"], name: "Ece", seat: 3, result: "won" },
      { id: "p5", ids: ["p5"], name: "Deniz", seat: 4 },
    ],
  });
  expect(await post(env, ece)).toBe(204);
  const rows = (sql) => db.prepare(sql).all();
  expect(
    rows("SELECT poster, result FROM plays WHERE id = 'p1' ORDER BY poster"),
  ).toEqual([
    { poster: "p1", result: "won" },
    { poster: "p3", result: "lost" },
  ]);
  // each player's own account where they posted one, someone's otherwise
  expect(
    rows("SELECT id, poster, result, person_name FROM people ORDER BY id"),
  ).toEqual([
    { id: "bot2", poster: "p1", result: null, person_name: null },
    { id: "p1", poster: "p1", result: "won", person_name: "Ayşe" },
    { id: "p3", poster: "p3", result: "won", person_name: "Ece" },
    { id: "p5", poster: "p3", result: null, person_name: "Deniz" },
  ]);
});
