import { assert, describe, expect, test } from "vitest";
import { isEqual } from "lodash";
import * as okey from "../Okey/okey";
import * as bot from "../Okey/bot";
import * as game from "../Okey/game";
import { AMERICANO } from "../Okey/rulesets";
import { isOkey } from "../Okey/melds";
import * as tictactoe from "../TicTacToe/rules";
import * as backgammon from "../Backgammon/rules";
import backgammonBot from "../Backgammon/bot";
import * as batak from "../Batak/rules";
import batakBot from "../Batak/bot";
import {
  diff,
  identities,
  patch,
  replay,
  sameObjects,
  snapshot,
  step,
  summarize,
  together,
  withTitles,
  unfinishedGone,
} from "./history";
import { couldFinish } from "./missed";

// four bots play an Americano round out from `s`, every state a page
// would see
function play(s) {
  const states = [s];
  for (let now = 0; s.gameState === "play";) {
    now += 60000; // past the others' time to take the discard
    s = bot.step(s, s.currentPlayer, now);
    states.push(s);
    // the others, between moves: tiles won onto the rack, or a claim
    for (const p of s.players) {
      if (s.gameState !== "play") break;
      const next = p.inbox?.length
        ? okey.collectInbox(s, p.id)
        : bot.claim(s, p.id) || bot.catchTile(s, p.id);
      if (next) states.push((s = next));
    }
  }
  return states;
}

const round = (number) =>
  play(
    okey.setUp(
      {
        ...game.initialState,
        drawPile: game.tiles.map((t) => ({ ...t, hidden: true })),
        players: game.initialState.players.map((p) =>
          p.id <= 4
            ? {
                ...p,
                user: { id: `u${p.id}`, name: `P${p.id}` },
                userKey: p.id,
              }
            : p,
        ),
      },
      number,
      {},
      1,
      AMERICANO,
    ),
  );

// the side takes in `states`, by seat: each new tookDiscard
function sideTakes(states) {
  const took = {};
  states.forEach((s, i) => {
    const t = s.tookDiscard;
    if (t && !isEqual(t, states[i - 1]?.tookDiscard)) {
      took[t.player] = (took[t.player] ?? 0) + 1;
    }
  });
  return took;
}

// each state recorded as a page records it, at a second apart
function record(kind, states) {
  const steps = [];
  let last = null;
  states.forEach((state, i) => {
    const now = snapshot(kind, state);
    const s = step(last, now, i * 1000);
    if (s) steps.push(s);
    last = now;
  });
  return steps;
}

test("a diff patched on gives the same, and leaves the old alone", () => {
  const a = { x: [1, null, { y: 2 }], z: { gone: 1, kept: [3] } };
  const b = { x: [1, { y: 3 }], z: { kept: [3, 4] }, w: "new" };
  const before = structuredClone(a);
  assert.deepEqual(patch(a, diff(a, b)), b);
  assert.deepEqual(a, before);
  assert.deepEqual(diff(a, structuredClone(a)), []);
});

test("an Okey round replays step by step as it was seen", () => {
  const states = round(5);
  const steps = record("okey", states);
  const seen = states
    .map((s) => snapshot("okey", s))
    .filter((s, i, all) => i === 0 || s.h !== all[i - 1].h);
  const replayed = replay(steps);
  assert.equal(replayed.length, seen.length);
  replayed.forEach((r, i) => assert.deepEqual(r.view, seen[i].view));
});

test("an Okey round's takes, claims and finish are counted as they happened", () => {
  for (const number of [1, 5]) {
    const states = round(number);
    const meta = { id: "g", kind: "okey", me: "u1" };
    const { players } = summarize(meta, record("okey", states));
    const end = states.at(-1);
    // the state's own tallies: a claim each, a side take each (the
    // tookDiscard it leaves), and the tile thrown to finish
    const took = sideTakes(states);
    for (const p of players) {
      assert.equal(
        p.claimed ?? 0,
        end.takes?.[p.seat] ?? 0,
        `claims ${p.seat}`,
      );
      assert.equal(p.took ?? 0, took[p.seat] ?? 0, `takes ${p.seat}`);
    }
    const fed = players.reduce((n, p) => n + (p.fed ?? 0), 0);
    const taken = players.reduce(
      (n, p) => n + (p.took ?? 0) + (p.claimed ?? 0),
      0,
    );
    assert.equal(fed, taken);
    // "P2 finished round 5": the round's message names who finished it
    const finisher = end.message.match(/^P(\d) finished/)?.[1];
    assert.deepEqual(
      players.filter((p) => p.finished).map((p) => String(p.seat)),
      finisher ? [finisher] : [],
    );
  }
});

// wrong calls as each one's count went up (okey.catchDiscard), the jump
// over a missed step too
test("a seat played for its player meanwhile stays theirs", () => {
  const states = round(1);
  const ali = { id: "w1", name: "Ali" };
  // from halfway on, Ali plays seat 2 for its player (okey.handOver)
  const lent = states.map((s, i) =>
    i < states.length / 2
      ? s
      : {
          ...s,
          players: s.players.map((p) =>
            p.id === 2
              ? { ...p, away: p.user.id, awayName: p.user.name, user: ali }
              : p,
          ),
        },
  );
  const meta = { id: "g", kind: "okey", me: "u1" };
  const whole = summarize(meta, record("okey", states)).players;
  const { players } = summarize(meta, record("okey", lent));
  assert.isUndefined(players.find((p) => p.ids.includes("w1")));
  const of = (list) => list.find((p) => p.seat === 2);
  assert.deepEqual(
    [of(players).ids, of(players).name],
    [of(whole).ids, of(whole).name],
  );
});

test("an Okey round's wrong calls are counted by who made them", () => {
  const states = round(1);
  const n = states.length;
  const calls = (s, wrong) => ({
    ...s,
    players: s.players.map((p) =>
      p.id === 3 ? { ...p, calls: { wrong, tile: "x", at: 0 } } : p,
    ),
  });
  const marked = states.map((s, i) =>
    i < n / 4 ? s : calls(s, i < n / 2 ? 1 : 3),
  );
  const meta = { id: "g", kind: "okey", me: "u1" };
  const { players } = summarize(meta, record("okey", marked));
  assert.deepEqual(
    players.map((p) => p.wrong ?? 0),
    [0, 0, 3, 0],
  );
});

test("a second tab's copy of the steps is passed over", () => {
  const steps = record("okey", round(5));
  const twice = steps.flatMap((s) => [s, { ...s }]);
  assert.deepEqual(replay(twice), replay(steps));
});

test("after a gap, the game starts over whole and nothing is counted across it", () => {
  const states = round(5);
  const steps = record("okey", states);
  const cut = Math.floor(steps.length / 2);
  // the page closed for ten steps, then came back to the game as it was
  const back = snapshot(
    "okey",
    (() => {
      const later = replay(steps)[cut + 10];
      return states.find((s) => snapshot("okey", s).h === later.h);
    })(),
  );
  const gapped = [
    ...steps.slice(0, cut),
    step(null, back, 0),
    ...steps.slice(cut + 11),
  ];
  const replayed = replay(gapped);
  assert.isTrue(replayed[cut].gap);
  assert.deepEqual(replayed.at(-1).view, replay(steps).at(-1).view);
  const full = summarize({ id: "g", kind: "okey" }, steps).players;
  const less = summarize({ id: "g", kind: "okey" }, gapped).players;
  const count = (ps) => ps.reduce((n, p) => n + (p.fed ?? 0), 0);
  assert.isAtMost(count(less), count(full));
});

test("everyone gets a title, each one player's: where they stand out most", () => {
  const titles = (...players) =>
    withTitles(players.map((p, i) => ({ id: `${i}`, ...p }))).map(
      (p) => p.title,
    );
  // however narrowly; more of a thing stands out more than once of another
  assert.deepEqual(titles({ first: 1, took: 8 }, { first: 1, took: 1 }), [
    "took",
    "first",
  ]);
  // the most of nothing: the one they come nearest in, no one else's
  assert.deepEqual(titles({ took: 5, fed: 4 }, { took: 1 }, { fed: 3 }), [
    "took",
    null,
    "fed",
  ]);
  // the quickest and the slowest by their average turn, bots in neither
  assert.deepEqual(
    titles(
      { turns: 10, turnMs: 50000 },
      { turns: 2, turnMs: 60000 },
      { turns: 10, turnMs: 1000, bot: true, late: 1 },
    ),
    ["quick", "slow", "late"],
  );
  // eight players, all with something: eight titles, none twice
  const eight = titles(
    ...Array.from({ length: 8 }, (_, i) => ({
      took: i,
      fed: 8 - i,
      heavy: 100 + i,
      turns: 9,
      turnMs: 9000 * (i + 1),
      late: 1,
      okeys: i % 3,
      moved: 50 + i,
      built: i % 2,
    })),
  );
  assert.equal(new Set(eight).size, 8);
  assert.notInclude(eight, null);
});

test("a round's turns, okeys, melds and score sheet are counted as they happened", () => {
  for (const number of [1, 5, 13]) {
    const states = round(number);
    const { players } = summarize(
      { id: "g", kind: "okey", me: "u1" },
      record("okey", states),
    );
    const end = states.at(-1);
    const passes = states.filter(
      (s, i) =>
        i &&
        states[i - 1].gameState === "play" &&
        (s.currentPlayer !== states[i - 1].currentPlayer ||
          s.gameState !== "play"),
    ).length;
    assert.equal(
      players.reduce((n, p) => n + (p.turns ?? 0), 0),
      passes,
    );
    for (const p of players) {
      const { hand } = game.seat(end, p.seat);
      const okeys = hand.filter((x) => x && isOkey(x, end.okeyTile)).length;
      assert.equal(p.hoarded ?? 0, okeys, `okeys left ${p.seat}`);
      const late = !okey.isElden(end) && !end.opened[p.seat];
      assert.equal(p.late ?? 0, late ? 1 : 0, `unopened ${p.seat}`);
      assert.equal(p.heavy, Math.max(...end.scores[p.seat], 0));
      // what's on others' melds that this seat didn't lay: none negative
      assert.isAtLeast(p.built ?? 0, 0);
      assert.equal(p.climbed, 0);
    }
  }
});

test("places climbed: from the lowest a total stood to the end", () => {
  const states = round(1);
  const scores = {
    1: [100, 0, 0],
    2: [10, 50, 50],
    3: [20, 5, 90],
    4: [0, 90, 0],
  };
  const { players } = summarize(
    { id: "g", kind: "okey", me: "u1" },
    record("okey", [...states, { ...states.at(-1), scores }]),
  );
  // the totals after each round: 100 10 20 0, 100 60 25 90, 100 110 115 90
  assert.deepEqual(
    players.map((p) => p.climbed),
    [2, 0, 0, 2],
  );
});

test("a finish that was there and thrown away is missed, a bot's isn't", () => {
  // Elden, the whole hand at once from the rack, till a round of it is won
  // and not the pile run out
  let states;
  do states = round(13);
  while (!states.at(-1).finishTile);
  const last = states.findLast((s) => s.gameState === "play" && s.drawn);
  const p = last.currentPlayer;
  assert.isTrue(couldFinish(snapshot("okey", last).view));
  const thrown = okey.discardTile(
    last,
    p,
    game.seat(last, p).hand.find(Boolean),
    Number.MAX_SAFE_INTEGER,
  );
  const before = { ...last, drawn: false };
  const missed = (user) => {
    const as = (s) => ({
      ...s,
      players: s.players.map((q) =>
        q.id === p ? { ...q, user: { ...q.user, ...user } } : q,
      ),
    });
    return summarize(
      { id: "g", kind: "okey", me: "u1" },
      record("okey", [before, last, thrown].map(as)),
    ).players.find((q) => q.seat === p).missed;
  };
  assert.equal(missed({}), 1);
  assert.isUndefined(missed({ bot: true }));
});

test("knocks, drinks, spun okeys and time away are counted by who did them", () => {
  const states = round(1);
  const n = states.length;
  const marked = states.map((s, i) => ({
    ...s,
    gameId: "g",
    life: i < n / 2 ? {} : { 2: { game: "g", knocks: 3, pours: 1 } },
    players:
      i < 5 || i > 7
        ? s.players
        : s.players.map((p) =>
            p.id === 3
              ? { ...p, user: null, away: p.user.id, awayName: p.user.name }
              : p,
          ),
  }));
  const { players } = summarize(
    { id: "g", kind: "okey", me: "u1" },
    record("okey", marked),
  );
  const of = (seat) => players.find((p) => p.seat === seat);
  assert.deepEqual([of(2).knocks, of(2).pours], [3, 1]);
  assert.equal(of(3).awayMs, 3000);
  assert.isUndefined(of(1).awayMs);
});

// a game of Tic-tac-toe, X winning, as a table records it: the game and
// who sits in each seat at each mark (`seats` by mark)
function ttt(seats) {
  let s = tictactoe.newGame(null, ["a", "b"], "classic");
  const marks = [
    [0, 0],
    [1, 3],
    [0, 1],
    [1, 4],
    [0, 2],
  ];
  const states = [{ ...s, seats: seats(0) }];
  marks.forEach(([seat, cell], i) => {
    s = tictactoe.mark(s, seat, cell);
    states.push({ ...s, seats: seats(i + 1) });
  });
  return summarize(
    { id: "t", kind: "tictactoe", me: "a" },
    record("tictactoe", states),
  );
}
const ayse = { id: "a", name: "Ayşe" };

test("a table game's summary: who played, and who won", () => {
  const summary = ttt(() => [ayse, { id: "b", name: "Bora" }]);
  assert.deepEqual(
    summary.players.map((p) => [p.name, p.ids, p.result]),
    [
      ["Ayşe", ["a"], "won"],
      ["Bora", ["b"], "lost"],
    ],
  );
  assert.equal(summary.ms, 5000);
});

test("a player who sits back down on another device is one person; someone else isn't", () => {
  // Bora stands after two marks and sits again on his phone, another id
  const phone = ttt((i) => [
    ayse,
    i < 2
      ? { id: "b", name: "Bora" }
      : i === 2
        ? null
        : { id: "b2", name: "bora " },
  ]);
  assert.deepEqual(
    phone.players.map((p) => [p.ids, p.result]),
    [
      [["a"], "won"],
      [["b", "b2"], "lost"],
    ],
  );
  // Can takes his seat instead: Bora left before the end
  const other = ttt((i) => [
    ayse,
    i < 2 ? { id: "b", name: "Bora" } : { id: "c", name: "Can" },
  ]);
  assert.deepEqual(
    other.players.map((p) => [p.name, p.result]),
    [
      ["Ayşe", "won"],
      ["Bora", null],
      ["Can", "lost"],
    ],
  );
  // one page in both seats: both sides played, no result
  const both = ttt(() => [ayse, ayse]);
  assert.deepEqual(
    both.players.map((p) => [p.name, p.result]),
    [["Ayşe", null]],
  );
});

test("a device switch seen once joins both devices' games, before and after", () => {
  const game = (...players) => ({
    players: players.map((ids) => ({ ids })),
  });
  const all = [
    game(["a"], ["b"]), // Bora on his laptop
    game(["a"], ["b", "b2"]), // switching to his phone mid-game
    game(["c"], ["b2"]), // on his phone, against Can
  ];
  const who = identities(all);
  assert.equal(who({ ids: ["b"] }), who({ ids: ["b2"] }));
  assert.notEqual(who({ ids: ["a"] }), who({ ids: ["b"] }));
  assert.notEqual(who({ ids: ["c"] }), who({ ids: ["b2"] }));
});

test("counts carry across rounds, and tiles dealt into a new round count nothing", () => {
  const first = round(1);
  const second = play(okey.nextRound(first.at(-1)));
  const { players } = summarize(
    { id: "g", kind: "okey" },
    record("okey", [...first, ...second]),
  );
  const took = [sideTakes(first), sideTakes(second)];
  for (const p of players) {
    const claims = (s) => s.at(-1).takes?.[p.seat] ?? 0;
    assert.equal(
      p.claimed ?? 0,
      claims(first) + claims(second),
      `claims ${p.seat}`,
    );
    assert.equal(
      p.took ?? 0,
      (took[0][p.seat] ?? 0) + (took[1][p.seat] ?? 0),
      `takes ${p.seat}`,
    );
  }
});

test("backgammon: rolls and doubles by who rolled, the mars, who won", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  let s = backgammon.newGame(null, ["a", "b"]);
  const states = [{ ...s, seats }];
  while (!s.winner)
    states.push({ ...(s = backgammonBot.play(s, s.turn)), seats });
  const summary = summarize(
    { id: "bg", kind: "backgammon", me: "a" },
    record("backgammon", states),
  );
  const rolls = (seat) =>
    states.filter(
      (x, i) => i > 0 && x.rolled !== states[i - 1].rolled && x.by === seat,
    );
  summary.players.forEach((p) => {
    assert.equal(p.rolls, rolls(p.seat).length);
    assert.equal(
      p.doubles ?? 0,
      rolls(p.seat).filter((x) => x.dice[0] === x.dice[1]).length,
    );
    assert.equal(p.result, p.seat === s.winner.seat ? "won" : "lost");
  });
  assert.equal(summary.mars, s.winner.points === 2);
});

test("batak: a match of four, won by the most points", () => {
  const seats = [ayse, ...["b", "c", "d"].map((id) => ({ id, name: id }))];
  let s = batak.newGame(null, ["a", "b", "c", "d"], "4");
  const states = [{ ...s, seats }];
  while (s.turn !== null)
    states.push({ ...(s = batakBot.play(s, s.turn)), seats });
  const summary = summarize(
    { id: "bk", kind: "batak", me: "a" },
    record("batak", states),
  );
  assert.lengthOf(summary.players, 4);
  const top = Math.max(...s.score);
  summary.players.forEach((p) =>
    assert.equal(p.result, s.score[p.seat] === top ? "won" : "lost"),
  );
});

// an endless match, ended in ⋯ after two deals: counted, won by the lead
test("batak: an endless match ended in ⋯ counts, won by the most points", () => {
  const seats = [ayse, ...["b", "c", "d"].map((id) => ({ id, name: id }))];
  let s = batak.newGame(null, ["a", "b", "c", "d"], "0");
  const states = [{ ...s, seats }];
  while ((s.rows?.length ?? 0) < 2 || s.phase !== "over")
    states.push({ ...(s = batakBot.play(s, s.turn)), seats });
  states.push({ ...(s = batak.endMatch(s)), seats });
  const summary = summarize(
    { id: "bk", kind: "batak", me: "a" },
    record("batak", states),
  );
  assert.lengthOf(summary.players, 4);
  const top = Math.max(...s.score);
  summary.players.forEach((p) =>
    assert.equal(p.result, s.score[p.seat] === top ? "won" : "lost"),
  );
});

test("pages' summaries put together: the most each counted, alike on every page", () => {
  const player = (id, seat, counts) => ({
    id,
    name: id,
    seat,
    result: "lost",
    ...counts,
  });
  // Ayşe's page saw all three tiles she caught; Bora's missed them (a gap)
  const ayse = [
    player("a", 1, { caught: 3, took: 1 }),
    player("b", 2, { took: 2 }),
    player("c", 3, {}),
  ];
  const bora = [
    player("a", 1, { took: 1, title: null }),
    player("b", 2, { took: 4 }),
    player("c", 3, {}),
  ];
  const one = together([
    ["g/a", ayse],
    ["g/b", bora],
  ]);
  const other = together([
    ["g/b", bora],
    ["g/a", ayse],
  ]);
  assert.deepEqual(one, other);
  const byId = Object.fromEntries(one.map((p) => [p.id, p]));
  assert.equal(byId.a.caught, 3);
  assert.equal(byId.b.took, 4);
  assert.equal(byId.a.title, "caught");
  assert.equal(byId.b.title, "took");
  assert.isNull(byId.c.title);
});

describe("sameObjects", () => {
  const hand = [{ id: "red7-0" }, null];
  const turn = { melds: [], drawn: true };
  const read = () => ({
    ...turn,
    players: [
      { id: 1, hand },
      { id: 2, hand: [] },
    ].map((p) => ({ ...p })),
  });

  test("is the same game read again: only the outer objects rebuilt", () => {
    const a = read();
    a.players[1].hand = hand;
    const b = read();
    b.players[1].hand = hand;
    expect(sameObjects(a, b)).toBe(true);
  });

  test("isn't, once a value is written anew, even with the same contents", () => {
    const a = read();
    const b = { ...read(), melds: [] };
    expect(sameObjects(a, b)).toBe(false);
    expect(sameObjects(read(), read())).toBe(false); // each [] its own
  });

  test("isn't, with a player more or a key less", () => {
    const a = { players: [1] };
    expect(sameObjects(a, { players: [1, 2] })).toBe(false);
    expect(sameObjects({ x: 1, y: 2 }, { x: 1 })).toBe(false);
  });

  test("takes anything: nothing yet, strings", () => {
    expect(sameObjects(null, { x: 1 })).toBe(false);
    expect(sameObjects({ m: "a" }, { m: "b" })).toBe(false);
    expect(sameObjects({ m: "a" }, { m: "a" })).toBe(true);
  });
});

test("the games never finished dropped are all but the latest two of each kind", () => {
  const games = [
    { id: "a", kind: "okey", at: 1 },
    { id: "b", kind: "okey", at: 3 },
    { id: "c", kind: "okey", at: 2 },
    { id: "d", kind: "go", at: 1 },
    { id: "e", kind: "okey", at: 0, over: true },
  ];
  assert.deepEqual(
    unfinishedGone(games).map((g) => g.id),
    ["a"],
  );
});
