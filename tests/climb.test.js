const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");
const D1 = new Date(2026, 11, 5, 9);
const words = n => [...Array(n)].map((_, i) => ({ id: i, en: "w" + i, th: "ท" + i, lesson: 1 }));

test("question type climbs with the step", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(s => C.climbType(s, true)),
    ["en2th", "en2th", "en2th", "th2en", "th2en", "th2en", "listen", "listen", "blank", "blank"]);
  assert.equal(C.climbType(7, false), "th2en");
  assert.equal(C.climbType(8, false), "th2en");
});

test("correct answers climb, wrong answers cost a heart without sliding down", () => {
  const r = C.climbStart(), w = { id: 1 };
  C.climbAnswer(r, w, true); C.climbAnswer(r, { id: 2 }, true);
  assert.equal(r.step, 2); assert.equal(r.combo, 2);
  C.climbAnswer(r, { id: 3 }, false);
  assert.equal(r.step, 2); assert.equal(r.hearts, 2); assert.equal(r.combo, 0);
  assert.deepEqual(r.miss.map(x => x.id), [3]);
  assert.deepEqual(r.used, [1, 2, 3]);
});

test("three wrong answers end the climb", () => {
  const r = C.climbStart();
  [1, 2, 3].forEach(id => C.climbAnswer(r, { id }, false));
  assert.equal(r.over, true); assert.equal(r.won, false);
});

test("reaching step 10 wins", () => {
  const r = C.climbStart();
  for (let i = 0; i < 10; i++) C.climbAnswer(r, { id: i }, true);
  assert.equal(r.won, true); assert.equal(r.over, true); assert.equal(r.step, 10);
});

test("climbPick avoids used words, then allows repeats when all are used", () => {
  const pool = words(3), s = C.migrate(null);
  for (let i = 0; i < 20; i++) assert.notEqual(C.climbPick(pool, s, [0, 1]).id, 0);
  assert.ok([0, 1, 2].includes(C.climbPick(pool, s, [0, 1, 2]).id));
});

test("climbPick prefers weak words", () => {
  const pool = words(10), s = C.migrate(null);
  pool.forEach(w => (s.box[w.id] = 5)); s.box[7] = 0;
  let hits = 0; for (let i = 0; i < 40; i++) if (C.climbPick(pool, s, []).id === 7) hits++;
  assert.ok(hits >= 20, "weakest word picked " + hits + "/40");
});

test("climbFinish saves the best step, pays the win bonus once per day", () => {
  const s = C.migrate(null);
  const lose = Object.assign(C.climbStart(), { step: 4, over: true });
  assert.deepEqual(C.climbFinish(s, lose, D1), { bonus: 0, newRecord: true });
  const win = Object.assign(C.climbStart(), { step: 10, over: true, won: true });
  assert.deepEqual(C.climbFinish(s, win, D1), { bonus: 20, newRecord: true });
  assert.deepEqual(C.climbFinish(s, win, D1), { bonus: 0, newRecord: false });
  assert.equal(s.climb.best, 10); assert.equal(s.climb.wins, 2); assert.equal(s.xp, 20);
});

test("old saves get default climb stats", () => {
  assert.deepEqual(C.migrate(JSON.stringify({ box: {} })).climb, { best: 0, wins: 0, winDay: null });
});
