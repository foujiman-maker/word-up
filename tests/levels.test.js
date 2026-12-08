// Levels from XP, the growing mascot (stages, gear, titles) and streak freezes.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");

const day = s => new Date(s + "T12:00:00");

test("level curve: XP needed matches the design table", () => {
  const table = { 1: 0, 2: 100, 3: 250, 5: 700, 10: 2700, 25: 16200, 50: 63700 };
  for (const [lv, xp] of Object.entries(table)) assert.equal(C.xpForLevel(Number(lv)), xp, "Lv." + lv);
  assert.deepEqual(C.levelOf(0), { lv: 1, into: 0, need: 100 });
  assert.equal(C.levelOf(99).lv, 1);
  assert.deepEqual(C.levelOf(100), { lv: 2, into: 0, need: 150 });
  assert.deepEqual(C.levelOf(300), { lv: 3, into: 50, need: 200 });
  assert.equal(C.levelOf(3000).lv, 10);
  assert.equal(C.levelOf(63700).lv, 50);
});

test("stages change at 10, 25 and 50", () => {
  const at = { 1: "paper", 9: "paper", 10: "notebook", 24: "notebook", 25: "book", 49: "book", 50: "golden", 80: "golden" };
  for (const [lv, id] of Object.entries(at)) assert.equal(C.stageOf(Number(lv)), id, "Lv." + lv);
});

test("titles and gear unlock by level", () => {
  assert.equal(C.titleOf(1), "มือใหม่หัดปีน");
  assert.equal(C.titleOf(9), "นักเก็บคำ");
  assert.equal(C.titleOf(50), "เซียนภาษา");
  assert.deepEqual(C.GEAR.map(g => [g.id, g.lv]), [["headband", 3], ["pencil", 6], ["glasses", 8], ["scarf", 12], ["cap", 15], ["medal", 20], ["cape", 30], ["crown", 40]]);
  assert.equal(C.gearOk("headband", 3), true);
  assert.equal(C.gearOk("headband", 2), false);
  assert.equal(C.gearOk("crown", 39), false);
  assert.equal(C.gearOk("hat", 99), false);
});

test("claimLevels: one level, nothing to claim twice", () => {
  const s = C.migrate(JSON.stringify({ xp: 0 }));
  assert.equal(C.claimLevels(s), null);
  s.xp = 260;   // Lv.3
  const r = C.claimLevels(s);
  assert.equal(r.from, 1); assert.equal(r.to, 3);
  assert.deepEqual(r.gear.map(g => g.id), ["headband"]);
  assert.equal(r.stage, null); assert.equal(r.title, null); assert.equal(r.freezes, 0);
  assert.equal(s.lvSeen, 3);
  assert.equal(C.claimLevels(s), null);
});

test("claimLevels: a big jump gives one result, freezes capped at 2", () => {
  const s = C.migrate(JSON.stringify({ xp: 0 }));
  s.xp = C.xpForLevel(16);   // passes 5, 10, 15
  const r = C.claimLevels(s);
  assert.equal(r.to, 16);
  assert.equal(r.stage, "notebook");
  assert.equal(r.title, "หนอนหนังสือ");
  assert.deepEqual(r.gear.map(g => g.id), ["headband", "pencil", "glasses", "scarf", "cap"]);
  assert.equal(r.freezes, 2);
  assert.equal(s.freezes, 2);
  assert.equal(s.freezeLv, 15);
  s.xp = C.xpForLevel(20);   // Lv.20 earns one, but the cap holds
  const r2 = C.claimLevels(s);
  assert.equal(r2.freezes, 0); assert.equal(s.freezes, 2); assert.equal(s.freezeLv, 20);
});

test("migrate: old saves get their level without retro rewards; progress unchanged", () => {
  const old = { xp: 3000, box: { 1: 3 }, days: { "2026-12-01": 5 }, done: { 1: true }, climb: { best: 4, ranked: 2, v: 2 } };
  const s = C.migrate(JSON.stringify(old));
  assert.equal(s.lvSeen, 10); assert.equal(s.freezeLv, 10); assert.equal(s.freezes, 0);
  assert.deepEqual(s.frozen, {}); assert.equal(s.gear, null);
  assert.equal(s.xp, 3000); assert.deepEqual(s.box, old.box); assert.deepEqual(s.days, old.days); assert.deepEqual(s.done, old.done);
  assert.equal(C.claimLevels(s), null);
  const kept = C.migrate(JSON.stringify(Object.assign({}, old, { lvSeen: 9, freezes: 5, freezeLv: 5, frozen: { "2026-11-30": 1 }, gear: "glasses" })));
  assert.equal(kept.lvSeen, 9); assert.equal(kept.freezes, 2); assert.equal(kept.gear, "glasses"); assert.deepEqual(kept.frozen, { "2026-11-30": 1 });
  assert.equal(C.migrate(JSON.stringify(Object.assign({}, old, { gear: "crown" }))).gear, null);   // not unlocked at Lv.10
  assert.equal(C.migrate(JSON.stringify(Object.assign({}, old, { gear: "<b>" }))).gear, null);
  const fresh = C.migrate(null);
  assert.equal(fresh.lvSeen, 1); assert.equal(fresh.freezes, 0); assert.equal(fresh.gear, null);
});

test("useFreezes: covers a 1-day gap, never a gap it can't fill", () => {
  const s = C.migrate(JSON.stringify({ xp: 0, days: { "2026-12-04": 3, "2026-12-05": 2 } }));
  s.freezes = 1;
  assert.equal(C.useFreezes(s, day("2026-12-07")), 1);   // missed 12-06
  assert.deepEqual(s.frozen, { "2026-12-06": 1 }); assert.equal(s.freezes, 0);
  assert.equal(C.streak(s.days, day("2026-12-07"), s.frozen), 3);
  assert.equal(C.useFreezes(s, day("2026-12-07")), 0);   // idempotent

  const t = C.migrate(JSON.stringify({ xp: 0, days: { "2026-12-04": 3 } }));
  t.freezes = 1;
  assert.equal(C.useFreezes(t, day("2026-12-07")), 0);   // 2 missed days, 1 freeze: keep it
  assert.equal(t.freezes, 1); assert.deepEqual(t.frozen, {});

  const two = C.migrate(JSON.stringify({ xp: 0, days: { "2026-12-04": 3 } }));
  two.freezes = 2;
  assert.equal(C.useFreezes(two, day("2026-12-07")), 2);
  assert.equal(C.streak(two.days, day("2026-12-07"), two.frozen), 3);

  const none = C.migrate(JSON.stringify({ xp: 0 }));
  none.freezes = 2;
  assert.equal(C.useFreezes(none, day("2026-12-07")), 0);   // no streak to save

  const ok = C.migrate(JSON.stringify({ xp: 0, days: { "2026-12-06": 1 } }));
  ok.freezes = 1;
  assert.equal(C.useFreezes(ok, day("2026-12-07")), 0);   // practised yesterday
});

test("streak without frozen days is unchanged", () => {
  const days = { "2026-12-05": 1, "2026-12-06": 1 };
  assert.equal(C.streak(days, day("2026-12-07")), 2);
  assert.equal(C.streak(days, day("2026-12-07"), {}), 2);
});
