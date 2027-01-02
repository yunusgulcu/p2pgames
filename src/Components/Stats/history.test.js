import { assert, describe, expect, test } from "vitest";
import { isEqual } from "lodash-es";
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
import * as checkers from "../Checkers/rules";
import * as chess from "../Chess/rules";
import * as mangala from "../Mangala/rules";
import * as memory from "../Memory/rules";
import * as ludo from "../Ludo/rules";
import * as snakes from "../Snakes/rules";
import * as seabattle from "../SeaBattle/rules";
import * as yacht from "../Yacht/rules";
import * as pisyedili from "../PisYedili/rules";
import * as dominoes from "../Dominoes/rules";
import { JOKER } from "../WordTiles/letters";
import * as words from "../WordTiles/rules";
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
import { could, tilesById } from "./missed";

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
    // a claim seen only once it's on the rack is a claim all the same
    const late = states.filter(
      (s) => s.gameState !== "play" || !s.players.some((p) => p.inbox?.length),
    );
    for (const p of summarize(meta, record("okey", late)).players) {
      assert.equal(p.claimed ?? 0, end.takes?.[p.seat] ?? 0);
      assert.equal(p.took ?? 0, took[p.seat] ?? 0);
    }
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
  // the quickest by their average turn, the slowest by their longest, bots in
  // neither
  assert.deepEqual(
    titles(
      { turns: 10, turnMs: 50000 },
      { turns: 2, turnMs: 60000, longest: 40000 },
      { turns: 10, turnMs: 1000, bot: true, late: 1 },
    ),
    ["quick", "slow", "late"],
  );
  // all the same isn't anyone's
  assert.deepEqual(titles({ big: 8, late: 1 }, { big: 8 }), ["late", "big"]);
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
  assert.isTrue(could(snapshot("okey", last).view).finish);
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

test("a turn's time is what's past the others' wait to claim, and none of a ready check's", () => {
  const s = { ...round(1)[0], currentPlayer: 1, drawn: false };
  const drawn = { ...s, drawn: true };
  const time = (...states) => {
    let last = null;
    const steps = states.map(([state, secs]) => {
      const now = snapshot("okey", state);
      const next = step(last, now, secs * 1000);
      last = now;
      return next;
    });
    const { players } = summarize({ id: "g", kind: "okey", me: "u1" }, steps);
    const { turnMs, longest, turns } = players.find((p) => p.seat === 1);
    return [turnMs, longest, turns];
  };
  const thrown = { ...s, currentPlayer: 2 };
  assert.equal(s.rules.claimWaitSeconds, 8);
  assert.deepEqual(time([s, 0], [drawn, 5], [thrown, 12]), [4000, 4000, 1]);
  assert.deepEqual(
    time([s, 0], [{ ...s, held: true }, 2], [s, 90], [thrown, 100]),
    [4000, 4000, 1],
  );
  // sooner than the wait (a discard taken from the side): no time at all
  assert.deepEqual(
    time([s, 0], [thrown, 3], [s, 10], [thrown, 30]),
    [12000, 12000, 2],
  );
});

// a round dealt as `dealt`, as it's recorded: `tiles` where each is at each
// step, the rest as given
const moves = (dealt, ...views) => {
  const s = {
    ...dealt,
    ...{ gameState: "play", drawn: true, opened: {}, melds: [] },
    ...{ drawPile: [], currentPlayer: 1 },
  };
  const byId = tilesById(s.rules);
  const put = ({ tiles, ...rest }) => {
    const at = (where) =>
      Object.keys(tiles)
        .filter((id) => tiles[id] === where)
        .map((id) => byId.get(id));
    return {
      ...s,
      ...rest,
      drawPile: at("p"),
      finishTile: at("f")[0] ?? null,
      players: s.players.map((p) => ({
        ...p,
        inbox: [],
        hand: at(`h${p.id}`),
        discardPile: at(`d${p.id}`),
      })),
    };
  };
  const { players } = summarize(
    { id: "g", kind: "okey", me: "u1" },
    record("okey", views.map(put)),
  );
  return (seat, k) => players.find((p) => p.seat === seat)[k] ?? 0;
};

test("a round finished on a tile just taken: who threw it, who was a tile or two short, the okey it ended with", () => {
  const dealt = round(1)[0];
  const { okeyTile, rules } = dealt;
  const all = [...tilesById(rules).values()];
  const [joker] = all.filter((t) => isOkey(t, okeyTile)).map((t) => t.id);
  const [a, b, c] = all.filter((t) => !isOkey(t, okeyTile)).map((t) => t.id);
  const opened = { 1: true, 3: true, 4: true };
  const now = { opened, drawn: false };
  const n = moves(
    dealt,
    { ...now, tiles: { [a]: "d4", [joker]: "h1", [b]: "h3" } },
    { ...now, drawn: true, tiles: { [a]: "h1", [joker]: "h1", [b]: "h3" } },
    {
      ...now,
      gameState: "roundEnd",
      tiles: { [joker]: "f", [b]: "h3", [c]: "h2" },
    },
  );
  assert.equal(n(4, "crowned"), 1);
  assert.equal(n(1, "flourish"), 1);
  assert.equal(n(3, "close"), 1);
  // never opened: not close
  assert.equal(n(2, "close"), 0);
});

test("an okey thrown away, and the twin drawn of a tile on your own discards", () => {
  const dealt = round(1)[0];
  const { okeyTile, rules } = dealt;
  const all = [...tilesById(rules).values()];
  const joker = all.find((t) => isOkey(t, okeyTile)).id;
  const plain = all.find((t) => !isOkey(t, okeyTile));
  const twin = all.find(
    (t) =>
      t.id !== plain.id && t.color === plain.color && t.rank === plain.rank,
  );
  // of its colour, but another number: no twin
  const next = all.find(
    (t) => t.color === plain.color && ![plain.rank, "👌"].includes(t.rank),
  );
  const other = { [joker]: "h1" };
  const n = moves(
    dealt,
    { drawn: false, tiles: { ...other, [plain.id]: "d1", [twin.id]: "p" } },
    { tiles: { ...other, [plain.id]: "d1", [twin.id]: "h1" } },
    {
      currentPlayer: 2,
      drawn: false,
      tiles: { [joker]: "d1", [plain.id]: "d1", [twin.id]: "h1" },
    },
  );
  assert.equal(n(1, "again"), 1);
  const none = moves(
    dealt,
    { drawn: false, tiles: { [plain.id]: "d1", [next.id]: "p" } },
    { tiles: { [plain.id]: "d1", [next.id]: "h1" } },
  );
  assert.equal(none(1, "again"), 0);
  assert.equal(n(1, "burned"), 1);
});

test("an opening held back is counted each turn it could have been made", () => {
  // up to a turn a bot opened on, which it throws from instead
  let states, i;
  do {
    states = round(1);
    i = states.findIndex(
      (s, k) =>
        k &&
        !Object.keys(states[k - 1].opened).length &&
        Object.keys(s.opened).length,
    );
  } while (i < 0);
  const last = states.slice(0, i).findLast((s) => s.drawn);
  const p = last.currentPlayer;
  const thrown = okey.discardTile(
    last,
    p,
    game.seat(last, p).hand.find((t) => t && !isOkey(t, last.okeyTile)),
    Number.MAX_SAFE_INTEGER,
  );
  const { players } = summarize(
    { id: "g", kind: "okey", me: "u1" },
    record("okey", [{ ...last, drawn: false }, last, thrown]),
  );
  assert.equal(players.find((q) => q.seat === p).held, 1);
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
  // each checker sent to the bar, by who sent it
  const sent = (seat) =>
    states.reduce((n, x, i) => {
      if (!i || x.last.kind !== "move" || x.by !== seat) return n;
      const bar = (v) => v.checkers[1 - seat][backgammon.BAR];
      return n + bar(x) - bar(states[i - 1]);
    }, 0);
  summary.players.forEach((p) => assert.equal(p.hits ?? 0, sent(p.seat)));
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
  // every deal's thirteen tricks, and its bid, made or missed
  const all = (k) => summary.players.reduce((n, p) => n + (p[k] ?? 0), 0);
  assert.equal(all("tricks"), 13 * 4);
  assert.equal(all("made") + all("broke"), 4);
  for (const p of summary.players) {
    const bids = s.rows.filter((r) => r.bidder === p.seat);
    assert.equal(p.high ?? 0, Math.max(0, ...bids.map((r) => r.contract)));
  }
  // a title each, no two alike
  const titles = summary.players.map((p) => p.title);
  assert.isTrue(titles.every(Boolean));
  assert.equal(new Set(titles).size, 4);
});

test("checkers: pieces taken and kings made, a move taken back not counted", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  for (const mode of ["checkers", "dama"]) {
    let s = checkers.newGame(null, ["a", "b"], mode);
    const states = [s];
    while (s.turn !== null) {
      const by = s.turn;
      const all = checkers.plays(s);
      const p = all[(states.length * 7) % all.length];
      states.push((s = checkers.hop(s, by, p.from, p.hops[0].to)));
      // the first moves taken back, then made again
      const back =
        states.length < 60 && s.turn !== null && checkers.undo(s, by);
      if (back) states.push(back, s);
    }
    const { players } = summarize(
      { id: "ck", kind: "backgammon", mode, me: "a" },
      record(
        "backgammon",
        states.map((x) => ({ ...x, seats })),
      ),
    );
    const count = (v, seat) => v.cells.filter((p) => p?.seat === seat).length;
    for (const p of players) {
      const gone = count(states[0], 1 - p.seat) - count(s, 1 - p.seat);
      assert.equal(p.taken ?? 0, gone, mode);
      assert.notProperty(p, "rolls");
    }
  }
});

test("chess: pieces taken, checks given and pawns promoted, a move taken back not counted", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  const at = (sq) => (8 - sq[1]) * 8 + sq.charCodeAt(0) - 97;
  let s = chess.newGame(null, ["a", "b"]);
  const states = [s];
  const go = (line) => {
    for (const m of line.split(" ")) {
      s = chess.hop(s, s.turn, at(m), at(m.slice(2)));
      states.push(s);
    }
  };
  // a pawn takes its way to a queen, from b7 onto a8; the check it gives on
  // the way is taken back once, then made again
  go("e2e4 d7d5 e4d5 c7c6 d5c6 d8d2");
  states.push((s = chess.undo(s, 1)));
  go("d8d2 c1d2 a7a6 c6b7 a6a5 b7a8");
  s = chess.resign(s, 1);
  states.push(s);
  const { players } = summarize(
    { id: "ch", kind: "chess", mode: null, me: "a" },
    record(
      "chess",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  const [a, b] = players;
  assert.deepEqual([a.taken, a.promoted, a.checks ?? 0], [5, 1, 0]);
  assert.deepEqual([b.taken, b.promoted ?? 0, b.checks], [1, 0, 1]);
  assert.equal(a.result, "won");
  assert.isTrue(players.every((p) => p.title));
});

test("mangala: stones taken and turns won again, a sowing taken back not counted", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  let s = mangala.newGame(null, ["a", "b"]);
  let id = 0;
  const pits = [2, 0, 1, 0, 0, 1, 18, 6, 0, 0, 6, 0, 1, 13].map((n) =>
    Array.from({ length: n }, () => id++),
  );
  s = { ...s, pits };
  const states = [s];
  const go = (next) => states.push((s = next));
  go(mangala.sow(s, 0, 5)); // into the store: again
  go(mangala.undo(s, 0));
  go(mangala.sow(s, 0, 5));
  // into the empty 1, none of the other's across: nothing taken
  go(mangala.sow(s, 0, 0));
  go(mangala.sow(s, 1, 12)); // into the store: again
  go(mangala.sow(s, 1, 10)); // round to 1, two there now: taken
  go(mangala.sow(s, 0, 2)); // to 3, empty, none across: nothing taken
  while (s.turn !== null) go(mangala.sow(s, s.turn, playable(s)));
  const { players } = summarize(
    { id: "mg", kind: "mangala", mode: null, me: "a" },
    record(
      "mangala",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  // counted again from the sowings that stood
  const stood = states.filter((_, i) => i !== 1 && i !== 2);
  for (const { seat, taken = 0, extra = 0 } of players) {
    const by = (x) => stood[stood.indexOf(x) - 1]?.turn;
    const sown = stood.filter((x) => x.last.kind === "sow");
    assert.equal(
      extra,
      sown.filter((x) => by(x) === seat && x.last.again).length,
    );
    const stones = sown.flatMap(({ last }) => [...last.took, ...last.swept]);
    const theirs = new Set(
      stones.filter(([, pit]) => mangala.seatOf(pit) !== seat).map(([x]) => x),
    );
    const store = s.pits[mangala.storeOf(seat)];
    assert.equal(taken, store.filter((x) => theirs.has(x)).length);
  }
  assert.isTrue(players.every((p) => p.title));
});

test("memory: pairs found, by luck or remembered, the most in a turn, and those missed", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  const [a, b, ...rest] = memory.PICTURES.slice(0, 18);
  const cards = [a, a, b, ...rest, b, ...rest];
  let s = { ...memory.newGame(null, ["a", "b"]), cards };
  const states = [s];
  const go = (at) => states.push((s = memory.turn(s, s.turn, at)));
  const third = 3;
  (go(0), go(1)); // a, neither seen: luck
  (go(2), go(third)); // no pair
  (go(third + 1), go(2)); // Bora's: no pair, its twin not seen
  (go(third + 17), go(third)); // Ayşe's: seen before, remembered
  (go(third + 2), go(third + 3)); // no pair
  (go(third + 18), go(third + 2)); // Bora's twin seen, and not found
  const { players } = summarize(
    { id: "mm", kind: "memory", mode: null, me: "a" },
    record(
      "memory",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  const of = ({ pairs, luck, recalled, run, forgot }) => ({
    ...{ pairs, luck, recalled, run, forgot },
  });
  assert.deepEqual(of(players.find((p) => p.seat === 0)), {
    ...{ pairs: 2, luck: 1, recalled: 1, run: 1, forgot: undefined },
  });
  assert.deepEqual(of(players.find((p) => p.seat === 1)), {
    ...{ pairs: undefined, luck: undefined, recalled: undefined },
    ...{ run: undefined, forgot: 1 },
  });
});

test("memory: a seat closed at its turn hands on neither its run nor its wait, and one who joined is counted", () => {
  const who = (id) => ({ id, name: id });
  const [a, b, c, ...rest] = memory.PICTURES.slice(0, 18);
  const cards = [a, a, b, b, c, c, ...rest, ...rest];
  let s = { ...memory.newGame(null, ["a", "b", null]), cards };
  const states = [{ ...s, seats: [who("a"), who("b"), null] }];
  const add = (next, seats) => states.push({ ...(s = next), seats });
  const all = [who("a"), who("b"), who("c")];
  add(memory.joinSeat(s, 2, "c"), all);
  for (const at of [0, 1]) add(memory.turn(s, 0, at), all);
  add(memory.closeSeat(s, 0), [null, ...all.slice(1)]);
  for (const at of [2, 3, 6, 7]) {
    add(memory.turn(s, 1, at), [null, ...all.slice(1)]);
  }
  for (const at of [4, 5, 8, 9]) {
    add(memory.turn(s, 2, at), [null, ...all.slice(1)]);
  }
  const { players } = summarize(
    { id: "mm", kind: "memory", mode: null, me: "b" },
    record("memory", states),
  );
  const of = (id) => players.find((p) => p.id === id || p.ids.includes(id));
  assert.deepEqual([of("b").run, of("c").run], [1, 1]);
  assert.isUndefined(of("a").turns);
  assert.equal(of("b").turns, 1);
  // at the table and not in the game: neither won nor lost
  const over = { ...s, turn: null, winners: [1], winner: { seat: 1 } };
  const end = summarize(
    { id: "mm", kind: "memory", mode: null, me: "b" },
    record("memory", [...states, { ...over, seats: all }]),
  );
  const results = end.players.map((p) => [p.id, p.result]);
  assert.deepEqual(results, [
    ["a", null],
    ["b", "won"],
    ["c", "lost"],
  ]);
});

test("ludo: pieces sent back, by whom and whose, sixes, and rolls that moved nothing", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  let s = ludo.newGame(null, ["a", "b"]);
  s = {
    ...s,
    pieces: [
      [19, -1, -1, -1],
      [5, -1, -1, -1],
    ],
  };
  const states = [s];
  const go = (next) => states.push((s = next));
  go(ludo.roll(s, 0, 6)); // one out
  go(ludo.move(s, 0, 1));
  go(ludo.roll(s, 0, 4)); // the one on her start has to move
  go(ludo.move(s, 0, 1));
  go(ludo.roll(s, 1, 2));
  go(ludo.move(s, 1, 0));
  s = { ...s, pieces: s.pieces.with(0, [24, 4, -1, -1]) };
  go(ludo.roll(s, 0, 3)); // onto his, seven from his start
  go(ludo.move(s, 0, 0));
  go(ludo.roll(s, 1, 2)); // nothing out, a try
  const { players } = summarize(
    { id: "ld", kind: "ludo", mode: null, me: "a" },
    record(
      "ludo",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  const [a, b] = [0, 1].map((seat) => players.find((p) => p.seat === seat));
  assert.deepEqual([a.sent, a.sixes, a.returned], [1, 1, undefined]);
  assert.deepEqual([b.returned, b.stuck, b.sent], [1, 1, undefined]);
});

test("pis yedili: cards drawn for 7s, aces and jacks, rounds won", () => {
  const states = [];
  const go = (s) => states.push(s) && s;
  const of = (s) => ({
    ...s,
    seats: ["a", "b"].map((id) => ({ id, name: id })),
  });
  let s = pisyedili.newGame(null, ["a", "b"], "1", { starter: 0 });
  // 7♠ A♠ J♥ 2♦, 4♠ 5♦ and the 9♠ on the table
  const deck = [20, 21, 22, 23, 24, 25, 26, 27];
  s = go(
    of({
      ...s,
      hands: [
        [5, 12, 22 + 0, 39],
        [2, 42],
      ],
      pile: [7],
      suit: 0,
      deck,
    }),
  );
  s = go(of(pisyedili.play(s, 0, 5)));
  s = go(of(pisyedili.draw(s, 1)));
  s = go(of(pisyedili.play(s, 0, 12)));
  s = go(of(pisyedili.play(s, 0, 22, 3)));
  s = go(of(pisyedili.play(s, 1, 42)));
  go(of(pisyedili.play(s, 0, 39)));
  const { players } = summarize(
    { id: "py", kind: "pisyedili", mode: "1", me: "a" },
    record("pisyedili", states),
  );
  const [a, b] = players;
  assert.deepEqual([a.stung, a.aces, a.jacks, a.finished], [3, 1, 1, 1]);
  assert.deepEqual([b.eaten, b.handful], [3, 5]);
});

test("dominoes: doubles, tiles drawn, turns blocked, the most won at once", () => {
  const states = [];
  const go = (s) => states.push(s) && s;
  const of = (s) => ({
    ...s,
    seats: ["a", "b"].map((id) => ({ id, name: id })),
  });
  let s = dominoes.newGame(null, ["a", "b"], "50", { starter: 0 });
  // 1-1 and 1-2, then 0-0 on its own, with 6-6 to draw
  s = go(of({ ...s, hands: [[7, 8, 13], [0]], yard: [27] }));
  s = go(of(dominoes.play(s, 0, 7, 1)));
  s = go(of(dominoes.draw(s, 1)));
  s = go(of(dominoes.play(s, 0, 8, 1)));
  s = go(of(dominoes.play(s, 0, 13, 1)));
  // and another round hers, for less: the most is still the first's
  const row = { by: 0, points: [5, 0] };
  const last = { n: s.last.n + 1, kind: "play", seat: 0, tile: 1 };
  go(of({ ...s, last, rows: [...s.rows, row] }));
  const { players } = summarize(
    { id: "dm", kind: "dominoes", mode: "50", me: "a" },
    record("dominoes", states),
  );
  const [a, b] = players;
  assert.deepEqual([a.twins, a.blocked, a.jackpot], [2, 1, 12]);
  assert.equal(b.drawn, 1);
});

test("the games played in rounds: bots' whole games give their titles", async () => {
  const games = {
    king: [await import("../King/rules"), await import("../King/bot"), 4],
    pisti: [await import("../Pisti/rules"), await import("../Pisti/bot"), 4],
    poker: [await import("../Poker/rules"), await import("../Poker/bot"), 6],
    twentyone: [
      await import("../TwentyOne/rules"),
      await import("../TwentyOne/bot"),
      6,
    ],
    oldmaid: [
      await import("../OldMaid/rules"),
      await import("../OldMaid/bot"),
      6,
    ],
    wallrace: [
      await import("../WallRace/rules"),
      await import("../WallRace/bot"),
      4,
    ],
    mahjong: [
      await import("../Mahjong/rules"),
      await import("../Mahjong/bot"),
      4,
    ],
  };
  for (const [kind, [rules, bot, seated]] of Object.entries(games)) {
    const ids = Array.from({ length: seated }, (_, i) => `p${i}`);
    const seats = ids.map((id) => ({ id, name: id, bot: true }));
    let s = { ...rules.newGame(null, ids), seats };
    const states = [s];
    for (let i = 0; i < 4000 && s.turn !== null && !s.winner; i++) {
      const next =
        s.phase === "over"
          ? (rules.dealNext ?? rules.betNext)(s)
          : await bot.default.play(s, s.turn);
      assert.ok(next, `${kind} goes on`);
      states.push((s = { ...next, seats }));
    }
    const { players } = summarize(
      { id: kind, kind, mode: s.mode, me: "p0" },
      record(kind, states),
    );
    // fewer than at a table of people: a bot has no pace of its own
    const titled = players.filter((p) => p.title).length;
    assert.isAtLeast(titled, kind === "wallrace" ? 1 : 3, kind);
    if (kind !== "wallrace") continue;
    const plays = players.reduce(
      (n, p) => n + (p.walls ?? 0) + (p.steps ?? 0),
      0,
    );
    assert.equal(plays, states.length - 1);
  }
});

test("yacht: yachts, straights, places for 0, first rolls, the best mark", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  let s = yacht.newGame(null, ["a", "b"]);
  const states = [s];
  const go = (next) => states.push((s = next));
  const turn = (dice, place) => {
    const left = [...dice];
    go(yacht.roll(s, s.turn, () => left.shift()));
    go(yacht.mark(s, s.turn, place));
  };
  turn([4, 4, 4, 4, 4], 11);
  turn([1, 2, 3, 4, 5], 8);
  turn([1, 2, 2, 4, 5], 9); // no straight, 0
  go(yacht.roll(s, 1));
  turn([1, 1, 1, 1, 1], 0); // at the second roll
  const { players } = summarize(
    { id: "yt", kind: "yacht", mode: null, me: "a" },
    record(
      "yacht",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  const [a, b] = [0, 1].map((seat) => players.find((p) => p.seat === seat));
  assert.deepEqual([a.yachts, a.zeros, a.firsts, a.topmark], [1, 1, 2, 50]);
  assert.deepEqual([b.straights, b.firsts, b.topmark], [1, 1, 15]);
  assert.deepEqual([a.score, b.score], s.score);
});

test("a score's kept for who played it from the start, not for one come in the middle", () => {
  let s = yacht.newGame(null, ["a", "b", null]);
  const seats = [ayse, { id: "x", name: "Tonton", bot: true }];
  const states = [{ ...s, seats }];
  const go = (next, who = states.at(-1).seats) =>
    states.push({ ...(s = next), seats: who });
  for (const seat of [0, 1]) {
    go(yacht.roll(s, seat, () => 6));
    go(yacht.mark(s, seat, 5));
  }
  // Bora in the bot's place, and Can in a new one
  const both = [ayse, { id: "b", name: "Bora" }, { id: "c", name: "Can" }];
  go(yacht.joinSeat(s, 2, "c"), both);
  const { players } = summarize(
    { id: "yj", kind: "yacht", mode: null, me: "a" },
    record("yacht", states),
  );
  const scores = players.map((p) => [p.name, p.score]);
  assert.deepInclude(scores, ["Ayşe", 30]);
  assert.deepInclude(scores, ["Bora", undefined]);
  assert.deepInclude(scores, ["Can", undefined]);
});

test("seabattle: shots that hit, in the water, and the longest run of hits", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  const rows = seabattle.SHIPS.map((_, i) => ({ at: i * 10, down: false }));
  let s = seabattle.newGame(null, ["a", "b"]);
  const states = [s];
  const go = (next) => states.push((s = next));
  go(seabattle.place(s, 0, rows));
  go(seabattle.place(s, 1, rows));
  // Ayşe hits, hits, misses, hits; Bora only misses
  [0, 99, 1, 98, 97, 96, 2, 95].forEach((at, k) =>
    go(seabattle.fire(s, k % 2, at)),
  );
  const { players } = summarize(
    { id: "bs", kind: "seabattle", mode: null, me: "a" },
    record(
      "seabattle",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  const [a, b] = [0, 1].map((seat) => players.find((p) => p.seat === seat));
  assert.deepEqual([a.struck, a.splash, a.volley], [3, 1, 2]);
  assert.deepEqual([b.struck, b.splash], [undefined, 4]);
});

test("snakes and ladders: ladders, snakes, the longest slide, sixes", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  let s = { ...snakes.newGame(null, ["a", "b"]), score: [15, 1] };
  const states = [s];
  const go = (die) => states.push((s = snakes.roll(s, s.turn, die)));
  go(6); // Ayşe's to 21, again
  go(6); // to 27, a snake down to 5, again
  go(1);
  go(3); // Bora's to 4, a ladder
  s = { ...s, score: [38, 25] };
  go(2); // Ayşe's to 40, a snake down to 3
  const { players } = summarize(
    { id: "sn", kind: "snakes", mode: null, me: "a" },
    record(
      "snakes",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  const [a, b] = [0, 1].map((seat) => players.find((p) => p.seat === seat));
  assert.deepEqual([a.sixes, a.slides, a.fall], [2, 2, 37]);
  assert.deepEqual([b.climbs, b.slides], [1, undefined]);
});

test("word tiles: points, words, letters, stars and turns without one", () => {
  const seats = [ayse, { id: "b", name: "Bora" }];
  let s = words.newGame(null, ["a", "b"], "en");
  const mid = words.middleOf(s.board);
  s = { ...s, turn: 0, hands: [[..."catxyz", JOKER], [..."dogxyzq"]] };
  const states = [s];
  const placed = ["c", "a", "t", "s"].map((l, i) => ({
    l,
    at: mid - 1 + i,
    joker: l === "s",
  }));
  states.push((s = words.play(s, 0, placed, () => true)));
  states.push((s = words.swap(s, 1, [])));
  const { players } = summarize(
    { id: "wt", kind: "wordtiles", mode: "en", me: "a" },
    record(
      "wordtiles",
      states.map((x) => ({ ...x, seats })),
    ),
  );
  const [a, b] = players;
  assert.equal(a.best, s.moves[0].points);
  assert.deepEqual([a.words, a.long, a.jokers, a.idle], [1, 4, 1, undefined]);
  assert.deepEqual([b.words, b.idle], [undefined, 1]);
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

// the first pit there's anything to sow from
function playable({ pits, turn }) {
  return mangala.pitsOf(turn).find((i) => pits[i].length);
}
