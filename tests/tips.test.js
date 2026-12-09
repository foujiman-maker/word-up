// Guided tips: which tip a screen shows next, and who has already "seen" what.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");

const fresh = () => C.migrate(null);

test("a new learner: home -> start, lesson -> steps, cards -> card, others nothing", () => {
  const s = fresh();
  assert.equal(C.nextTip(s, "home"), "start");
  assert.equal(C.nextTip(s, "lesson"), "steps");
  assert.equal(C.nextTip(s, "cards"), "card");
  assert.equal(C.nextTip(s, "speak"), "speak");
  assert.equal(C.nextTip(s, "quiz"), "climb");
  assert.equal(C.nextTip(s, "stats"), null);
  assert.equal(C.nextTip(s, "settings"), null);
});

test("seeing a tip hides it; the next one on that screen comes up on the next visit", () => {
  const s = fresh();
  C.seeTip(s, "start");
  assert.equal(C.nextTip(s, "home"), null);        // xp is still 0: nothing else to say yet
  s.xp = 10;
  assert.equal(C.nextTip(s, "home"), "xp");
  C.seeTip(s, "xp");
  assert.equal(C.nextTip(s, "home"), null);        // no practice day yet
  s.days["2026-12-01"] = 3;
  assert.equal(C.nextTip(s, "home"), "streak");
  C.seeTip(s, "streak");
  assert.equal(C.nextTip(s, "home"), null);
  s.days["2026-12-02"] = 3; s.days["2026-12-03"] = 3;
  assert.equal(C.nextTip(s, "home"), "backup");
});

test("start only while nothing has been learned", () => {
  const s = fresh(); s.xp = 5;
  assert.notEqual(C.nextTip(s, "home"), "start");
  const t = fresh(); t.box = { 3: 1 };
  assert.notEqual(C.nextTip(t, "home"), "start");
});

test("off silences everything; resetTips brings it all back", () => {
  const s = fresh();
  C.seeTip(s, "off");
  for (const v of ["home", "lesson", "cards", "speak", "quiz"]) assert.equal(C.nextTip(s, v), null, v);
  C.resetTips(s);
  assert.equal(C.nextTip(s, "home"), "start");
  assert.deepEqual(s.tips, {});
});

test("an old save without tips is seeded from what the learner already did", () => {
  const old = { welcomed: true, xp: 3000, box: { 1: 4 }, days: { "2026-11-01": 5, "2026-11-02": 5, "2026-11-03": 5 }, spoken: { 1: 3 }, done: { 1: true }, climb: { best: 7, ranked: 0, v: 2 } };
  const s = C.migrate(JSON.stringify(old));
  for (const v of ["lesson", "cards", "speak", "quiz"]) assert.equal(C.nextTip(s, v), null, v);
  assert.equal(C.nextTip(s, "home"), "backup");    // the one thing they cannot have seen: backup
  const quiet = C.migrate(JSON.stringify({ welcomed: true, xp: 50, box: { 1: 1 } }));
  assert.equal(C.nextTip(quiet, "home"), null);    // streak not seeded without days, but xp seen; streak needs days
  assert.equal(C.nextTip(quiet, "cards"), null);
  assert.equal(C.nextTip(quiet, "speak"), "speak"); // never opened speak
});

test("a save that already has tips keeps them and drops unknown keys", () => {
  const s = C.migrate(JSON.stringify({ welcomed: true, xp: 0, tips: { start: true, bogus: true, card: "yes", off: false } }));
  assert.deepEqual(s.tips, { start: true });
});

test("tips travel in a backup", () => {
  const s = fresh(); C.seeTip(s, "start"); C.seeTip(s, "card");
  const r = C.parseBackup(JSON.stringify(C.exportBackup(s, C.defaultSettings(), new Date())));
  assert.deepEqual(r.state.tips, { start: true, card: true });
});

test("seeTip ignores ids it does not know", () => {
  const s = fresh(); C.seeTip(s, "__proto__"); C.seeTip(s, "nope");
  assert.deepEqual(s.tips, {});
});
