// Leaderboard server game rules, run on real SQL (node:sqlite) through a D1 look-alike.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fakeD1 } = require("./helpers/fake-d1.cjs");
const G = require("../worker/src/game.cjs");
const WORDS = require("../worker/src/words.generated.cjs");

const MON = Date.UTC(2026, 11, 6, 17, 0, 0);   // Monday 7 Dec 2026 00:00 Bangkok
const HOUR = 3600e3, DAY = 24 * HOUR;
const devA = "dev-aaaaaaaaaaaaaaaa", devB = "dev-bbbbbbbbbbbbbbbb";

function make(opts = {}) {
  const db = fakeD1(), clock = { t: MON + HOUR };
  const game = G.createGame(Object.assign({ db, words: WORDS, now: () => clock.t, verifyTurnstile: async () => true, salt: "s" }, opts));
  return { db, clock, game };
}
const runState = async (db, id) => JSON.parse(await db.prepare("SELECT state FROM runs WHERE id = ?").bind(id).first("state"));
const right = async (db, id) => (await runState(db, id)).cur.answer;
async function startRun(g, device = devA, nick = "Ploy", extra = {}) {
  const r = await g.game.start(Object.assign({ device, nick, voice: true, climber: "🦊", turnstile: "t", ip: "1.2.3.4" }, extra));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
}
async function climb(g, run, n, device = devA, ms = 2000) {
  for (let i = 0; i < n; i++) {
    g.clock.t += ms;
    const a = await g.game.answer({ device, run, choice: await right(g.db, run) });
    assert.equal(a.body.ok, true);
    if (i < n - 1 || true) { const nx = await g.game.next({ device, run }); assert.equal(nx.status, 200); }
  }
}
async function lose(g, run, device = devA) {
  let last;
  for (let i = 0; i < 3; i++) {
    g.clock.t += 2000;
    const c = await right(g.db, run);
    last = await g.game.answer({ device, run, choice: (c + 1) % 4 });
    if (!last.body.over) await g.game.next({ device, run });
  }
  return last.body;
}

test("weekKey: the week starts Monday 00:00 in Bangkok", () => {
  assert.equal(G.weekKey(MON), "2026-12-07");
  assert.equal(G.weekKey(MON - 60e3), "2026-11-30");          // Sunday 23:59 Bangkok
  assert.equal(G.weekKey(MON + 7 * DAY - 1), "2026-12-07");
  assert.equal(G.weekEnds(MON + DAY), MON + 7 * DAY);
});

test("checkName: Thai/English names, length, characters, rude words", () => {
  assert.deepEqual(G.checkName("  พลอย  สุดเก่ง "), { ok: true, name: "พลอย สุดเก่ง", key: "พลอยสุดเก่ง" });
  assert.equal(G.checkName("Ploy_99").key, "ploy99");
  assert.equal(G.checkName("a").reason, "length");
  assert.equal(G.checkName("x".repeat(17)).reason, "length");
  assert.equal(G.checkName("Ploy🦊").reason, "chars");
  assert.equal(G.checkName("www.x.com").reason, "chars");
  assert.equal(G.checkName("FuCk_you").reason, "rude");
  assert.equal(G.checkName("f u c k").reason, "rude");
  assert.equal(G.checkName("sh1t").reason, "rude");
  assert.equal(G.checkName("ควาย").reason, "rude");
});

test("flagsOf: too fast, robotic streak, identical timing", () => {
  assert.equal(G.flagsOf(Array(14).fill(600)), false);   // fast but under 15 answers, no streak under 0.5 s
  assert.equal(G.flagsOf(Array(15).fill(700)), true);
  assert.equal(G.flagsOf([...Array(10).fill(400), ...Array(5).fill(3000)]), true);
  assert.equal(G.flagsOf(Array.from({ length: 20 }, (_, i) => 2000 + (i % 2) * 100)), true);
  assert.equal(G.flagsOf(Array.from({ length: 30 }, (_, i) => 1500 + (i * 737) % 2500)), false);
});

test("start gives the first question without the answer", async () => {
  const g = make();
  const b = await startRun(g);
  assert.ok(b.run); assert.equal(b.step, 0); assert.equal(b.hearts, 3);
  assert.equal(b.question.t, "en2th"); assert.equal(b.question.labels.length, 4); assert.equal(b.question.limit, 10000);
  assert.ok(!("answer" in b.question)); assert.ok(!JSON.stringify(b).includes('"answer"'));
  assert.equal(b.name, "Ploy");
});

test("right answers climb and score; wrong ones cost hearts; the end reports rank", async () => {
  const g = make();
  const { run } = await startRun(g);
  await climb(g, run, 4);
  const end = await lose(g, run);
  assert.equal(end.over, true); assert.equal(end.step, 4); assert.equal(end.hearts, 0);
  assert.deepEqual({ rank: end.result.rank, week: end.result.weekBest, all: end.result.allTime, nr: end.result.newRecord }, { rank: 1, week: 4, all: 4, nr: true });
  assert.equal(end.result.missed.length, 3);
  const b = await g.game.board({ device: devA });
  assert.deepEqual(b.body.top.map(r => [r.rank, r.name, r.best, r.climber]), [[1, "Ploy", 4, "🦊"]]);
  assert.deepEqual(b.body.me, { rank: 1, best: 4, allTime: 4, name: "Ploy" });
  assert.equal(b.body.week, "2026-12-07"); assert.equal(b.body.resetsAt, MON + 7 * DAY);
});

test("answering twice, answering after the end, unknown run, someone else's run", async () => {
  const g = make();
  const { run } = await startRun(g);
  const c = await right(g.db, run);
  assert.equal((await g.game.answer({ device: devA, run, choice: c })).status, 200);
  assert.equal((await g.game.answer({ device: devA, run, choice: c })).body.error, "no_question");
  assert.equal((await g.game.answer({ device: devA, run: "nope", choice: 0 })).status, 404);
  assert.equal((await g.game.answer({ device: devB, run, choice: 0 })).status, 404);
  assert.equal((await g.game.answer({ device: devA, run, choice: 7 })).status, 400);
  await g.game.next({ device: devA, run });
  await lose(g, run);
  assert.equal((await g.game.next({ device: devA, run })).body.error, "over");
});

test("reloading mid-question returns the same question with less time, never a fresh timer", async () => {
  const g = make();
  const { run, question } = await startRun(g);
  g.clock.t += 4000;
  const again = await g.game.next({ device: devA, run });
  assert.deepEqual(again.body.question.labels, question.labels);
  assert.equal(again.body.question.remaining, 6000);
});

test("a late answer counts as wrong even if it is right", async () => {
  const g = make();
  const { run } = await startRun(g);
  g.clock.t += 12001;
  const a = await g.game.answer({ device: devA, run, choice: await right(g.db, run) });
  assert.equal(a.body.ok, false); assert.equal(a.body.late, true); assert.equal(a.body.hearts, 2); assert.equal(a.body.step, 0);
});

test("the 2 s grace covers a slow network", async () => {
  const g = make();
  const { run } = await startRun(g);
  g.clock.t += 11900;
  assert.equal((await g.game.answer({ device: devA, run, choice: await right(g.db, run) })).body.ok, true);
});

test("listening questions get 13 s", async () => {
  const g = make();
  const { run } = await startRun(g);
  await climb(g, run, 6);
  const q = (await g.game.next({ device: devA, run })).body.question;
  assert.equal(q.t, "listen"); assert.equal(q.limit, 13000); assert.ok(q.prompt.say);
});

test("without a voice, listening becomes a meaning question", async () => {
  const g = make();
  const { run } = await startRun(g, devA, "Ploy", { voice: false });
  await climb(g, run, 6);
  assert.equal((await g.game.next({ device: devA, run })).body.question.t, "th2en");
});

test("board: ties go to whoever got there first; own rank shown outside the top 50", async () => {
  const g = make();
  for (let i = 0; i < 52; i++) {
    const d = "dev-" + String(i).padStart(16, "0");
    const { run } = await startRun(g, d, "P" + i, { ip: "9.9.9." + i });
    await climb(g, run, i < 51 ? 3 : 1, d);
  }
  const b = (await g.game.board({ device: "dev-" + String(51).padStart(16, "0") })).body;
  assert.equal(b.top.length, 50);
  assert.equal(b.top[0].name, "P0"); assert.equal(b.top[49].name, "P49");
  assert.deepEqual(b.me, { rank: 52, best: 1, allTime: 1, name: "P51" });
});

test("starting a new run closes the old one; the old one keeps its score", async () => {
  const g = make();
  const a = await startRun(g);
  await climb(g, a.run, 2);
  const b = await startRun(g);
  assert.notEqual(a.run, b.run);
  assert.equal((await g.game.answer({ device: devA, run: a.run, choice: 0 })).body.error, "over");
  assert.equal((await g.game.board({ device: devA })).body.me.best, 2);
});

test("names are unique; a name unused for 30 days can be taken; renaming waits a day", async () => {
  const g = make();
  await startRun(g, devA, "Ploy");
  let r = await g.game.start({ device: devB, nick: "ploy", voice: true, turnstile: "t", ip: "5.5.5.5" });
  assert.equal(r.status, 409); assert.equal(r.body.error, "name_taken");
  r = await g.game.rename({ device: devA, nick: "Ploy2" });
  assert.equal(r.status, 429); assert.equal(r.body.error, "rename_wait");
  g.clock.t += 31 * DAY;
  await startRun(g, devB, "PLOY");
  assert.equal((await g.game.board({ device: devB })).body.me.name, "PLOY");
  assert.equal((await g.game.board({ device: devA })).body.me.name, null, "the old owner no longer shows the name");
});

test("owner tools: flags are private, scores can be removed, devices and names banned", async () => {
  const g = make();
  const { run } = await startRun(g);
  await climb(g, run, 16, devA, 300);   // robot speed
  const pub = (await g.game.board({ device: devA })).body;
  assert.ok(!JSON.stringify(pub).includes("flag"));
  const list = (await g.game.admin.list({})).body;
  assert.equal(list.rows[0].flagged, 1); assert.equal(list.rows[0].device, devA);
  await g.game.admin.remove({ week: list.week, device: devA });
  assert.equal((await g.game.board({ device: devA })).body.top.length, 0);
  await g.game.admin.ban({ device: devA });
  assert.equal((await g.game.start({ device: devA, nick: "Ploy", voice: true, turnstile: "t", ip: "1.1.1.1" })).body.error, "banned");
  await g.game.admin.unban({ device: devA });
  await g.game.admin.ban({ name: "Ploy" });
  assert.equal((await g.game.start({ device: devB, nick: "ploy", voice: true, turnstile: "t", ip: "2.2.2.2" })).body.error, "name_banned");
  const r = await g.game.start({ device: devA, nick: "Ploy", voice: true, turnstile: "t", ip: "1.1.1.1" });
  assert.equal(r.body.error, "name_banned");
});

test("rate limits: 30 runs an hour per device, Turnstile must pass, bad input refused", async () => {
  const g = make();
  for (let i = 0; i < 30; i++) await startRun(g);
  const r = await g.game.start({ device: devA, nick: "Ploy", voice: true, turnstile: "t", ip: "1.2.3.4" });
  assert.equal(r.status, 429);
  g.clock.t += HOUR;
  await startRun(g);
  const h = make({ verifyTurnstile: async () => false });
  assert.equal((await h.game.start({ device: devA, nick: "Ploy", voice: true, turnstile: "x", ip: "1.2.3.4" })).body.error, "turnstile");
  assert.equal((await g.game.start({ device: "short", nick: "Ploy", turnstile: "t" })).status, 400);
  assert.equal((await g.game.start({ device: devB, nick: "ควาย", turnstile: "t", ip: "3.3.3.3" })).body.error, "name_rude");
});

test("the server sends word ids only after an answer (for XP on the phone)", async () => {
  const g = make();
  const { run } = await startRun(g);
  const s = await runState(g.db, run);
  const a = await g.game.answer({ device: devA, run, choice: s.cur.answer });
  assert.equal(a.body.wordId, s.cur.id); assert.equal(a.body.correct, s.cur.answer);
});

test("choice -1 means time ran out on the phone: always wrong", async () => {
  const g = make();
  const { run } = await startRun(g);
  g.clock.t += 10000;
  const a = await g.game.answer({ device: devA, run, choice: -1 });
  assert.equal(a.status, 200); assert.equal(a.body.ok, false); assert.equal(a.body.hearts, 2);
});

test("a name can only be set by a phone that has started a ranked climb", async () => {
  const g = make();
  const r = await g.game.rename({ device: devB, nick: "Squat" });
  assert.equal(r.status, 403); assert.equal(r.body.error, "play_first");
  assert.equal(await g.db.prepare("SELECT COUNT(*) AS n FROM names").first("n"), 0);
});

test("a right answer below your best writes only the run (saves the daily write quota)", async () => {
  const g = make();
  const a = await startRun(g); await climb(g, a.run, 3); await lose(g, a.run);
  const b = await startRun(g);
  const changes = []; const orig = g.db.prepare;
  g.db.prepare = sql => { const s = orig(sql), wrap = st => ({ ...st, bind: (...x) => wrap(st.bind(...x)), run: async () => { const r = await st.run(); if (r.meta.changes) changes.push(sql.trim().split(/\s+/).slice(0, 3).join(" ")); return r; } }); return wrap(s); };
  g.clock.t += 2000;
  const ans = await g.game.answer({ device: devA, run: b.run, choice: await right(g.db, b.run) });
  assert.equal(ans.body.ok, true);
  assert.deepEqual(changes, ["UPDATE runs SET"]);
});

test("banned phones and banned names don't push anyone down the ranking", async () => {
  const g = make();
  const a = await startRun(g, devA, "Top", { ip: "1.1.1.1" }); await climb(g, a.run, 5, devA);
  const c = await startRun(g, "dev-cccccccccccccccc", "Mid", { ip: "3.3.3.3" }); await climb(g, c.run, 4, "dev-cccccccccccccccc");
  const b = await startRun(g, devB, "Low", { ip: "2.2.2.2" }); await climb(g, b.run, 3, devB);
  assert.equal((await g.game.board({ device: devB })).body.me.rank, 3);
  await g.game.admin.ban({ device: devA });
  assert.equal((await g.game.board({ device: devB })).body.me.rank, 2);
  await g.game.admin.ban({ name: "Mid" });
  assert.equal((await g.game.board({ device: devB })).body.me.rank, 1);
});

test("cleanup drops old rate counters and finished runs, keeps live ones", async () => {
  const g = make();
  const old = await startRun(g); await lose(g, old.run);
  const live = await startRun(g, devB, "Bee", { ip: "2.2.2.2" });
  g.clock.t += 15 * DAY;
  await g.game.cleanup();
  const ids = (await g.db.prepare("SELECT id FROM runs").all()).results.map(r => r.id);
  assert.ok(!ids.includes(old.run)); assert.ok(!ids.includes(live.run), "a run left open for 15 days is gone too");
  assert.equal(await g.db.prepare("SELECT COUNT(*) AS n FROM rate").first("n"), 0);
  const fresh = await startRun(g, devB, "Bee", { ip: "2.2.2.2" });
  await g.game.cleanup();
  assert.ok(await g.db.prepare("SELECT id FROM runs WHERE id = ?").bind(fresh.run).first());
  assert.ok(await g.db.prepare("SELECT COUNT(*) AS n FROM rate").first("n") > 0);
});
