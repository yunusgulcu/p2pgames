import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { onRequestPost } from "./sync";

// D1's prepare/bind/run/all and batch over Node's SQLite
export function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("db/schema.sql", "utf8"));
  const prepare = (sql) => ({
    bind: (...args) => ({
      run: async () => ({ meta: db.prepare(sql).run(...args) }),
      all: async () => ({ results: db.prepare(sql).all(...args) }),
    }),
  });
  const batch = async (all) => {
    db.exec("BEGIN");
    const out = [];
    for (const q of all) out.push(await q.all());
    db.exec("COMMIT");
    return out;
  };
  return { db, DB: { prepare, batch } };
}
const SECRET = "s".repeat(32);
const post = async (env, body) => {
  const player = { id: "p1", name: "Ayşe", secret: SECRET };
  const r = await onRequestPost({
    env,
    request: new Request("https://x/api/sync", {
      method: "POST",
      body: JSON.stringify({ player, ...body }),
    }),
  });
  return r.status === 200 ? r.json() : r.status;
};
const game = (n, at = n) => ({
  item: `game:g${n}`,
  at,
  data: `{"n":${n}}`,
  steps: "x",
});

test("what one device puts up the other gets once, its own never back", async () => {
  const env = { DB: d1().DB };
  const a = await post(env, { put: [game(1), game(2)] });
  expect(a.items).toEqual([]);
  const b = await post(env, { put: [game(3)] });
  expect(b.items.map((i) => i.item)).toEqual(["game:g1", "game:g2"]);
  expect((await post(env, { since: b.since })).items).toEqual([]);
  const back = await post(env, { since: a.since });
  expect(back.items.map((i) => i.item)).toEqual(["game:g3"]);
});

test("an id is its first claimer's, without a name, whoever sees it after", async () => {
  const { db, DB } = d1();
  const env = { DB };
  const id = "k3j2";
  const claim = (secret, more) =>
    post(env, { claim: true, player: { id, secret, ...more } });
  expect(await claim(SECRET)).toBe(204);
  expect(db.prepare("SELECT id, name FROM ids").all()).toEqual([
    { id, name: null },
  ]);
  // a stranger who saw it: not by a claim, nor by a game put up
  const thief = { id, name: "X", secret: "t".repeat(32) };
  expect(await claim(thief.secret)).toBe(403);
  expect(await post(env, { player: thief, put: [game(1)] })).toBe(403);
  // its player's still, their name kept once they've given one
  const player = { id, name: "Ayşe", secret: SECRET };
  expect((await post(env, { player })).items).toEqual([]);
  expect(await claim(SECRET)).toBe(204);
  expect(await post(env, { player, check: true })).toEqual({ name: "Ayşe" });
  expect(await claim("short")).toBe(400);
  expect(await post(env, { claim: true, player: null })).toBe(400);
});

test("a long list comes in pages, each once", async () => {
  const env = { DB: d1().DB };
  const all = Array.from({ length: 45 }, (_, i) => game(i));
  await post(env, { put: all.slice(0, 30) });
  await post(env, { put: all.slice(30) });
  const got = [];
  for (let since = 0, more = true; more;) {
    const page = await post(env, { since });
    got.push(...page.items.map((i) => i.item));
    ({ since, more } = page);
  }
  expect(got).toEqual(all.map((i) => i.item));
});

test("the later of two wins; the steps of the latest games alone are kept", async () => {
  const { db, DB } = d1();
  const env = { DB };
  const save = (at, data) => ({ item: "save:chess:g1", at, data });
  await post(env, { put: [save(5, "late")] });
  await post(env, { put: [save(3, "early")] });
  expect((await post(env, {})).items[0].data).toBe("late");
  for (let k = 0; k < 4; k++)
    await post(env, {
      put: Array.from({ length: 30 }, (_, i) => game(k * 30 + i)),
    });
  const rows = db.prepare("SELECT at, steps FROM kept ORDER BY at").all();
  const withSteps = rows.filter((r) => r.steps);
  expect(withSteps).toHaveLength(100);
  expect(withSteps[0].at).toBe(20);
});

test("only with the player's secret; checked without making a player", async () => {
  const { db, DB } = d1();
  const env = { DB };
  const other = { id: "p1", name: "X", secret: "t".repeat(32) };
  expect(await post(env, { check: true })).toBe(403);
  expect(db.prepare("SELECT count(*) AS n FROM ids").get().n).toBe(0);
  await post(env, { put: [game(1)] });
  expect(await post(env, { check: true })).toEqual({ name: "Ayşe" });
  expect(await post(env, { check: true, player: other })).toBe(403);
  expect(await post(env, { player: other })).toBe(403);
  expect(await post(env, { player: other, drop: true })).toBe(403);
  expect(await post(env, { put: [{ ...game(1), item: "x" }] })).toBe(400);
  expect(await post({}, {})).toBe(404);
  expect(await post(env, { drop: true })).toBe(204);
  expect((await post(env, {})).items).toEqual([]);
});
