const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");
const D1 = new Date(2026, 11, 5, 9), D2 = new Date(2026, 11, 6, 9);
const fresh = () => C.migrate(null);

test("cards: 'จำได้' gives 5 XP once per word per day", () => {
  const s = fresh();
  assert.equal(C.practise(s, "cards", 7, true, D1), 5);
  assert.equal(C.practise(s, "cards", 7, true, D1), 0);
  assert.equal(s.xp, 5);
});
test("cards: 'ยังจำไม่ได้' gives no XP but counts as practised", () => {
  const s = fresh();
  assert.equal(C.practise(s, "cards", 7, false, D1), 0);
  assert.equal(s.days[C.dkey(D1)], 1);
});
test("quiz and cards are separate: each pays once per word per day", () => {
  const s = fresh();
  assert.equal(C.practise(s, "quiz", 7, true, D1), 10);
  assert.equal(C.practise(s, "quiz", 7, true, D1), 0);
  assert.equal(C.practise(s, "cards", 7, true, D1), 5);
  assert.equal(C.practise(s, "quiz", 8, false, D1), 0);
});
test("a new day makes XP available again and starts a new count", () => {
  const s = fresh();
  C.practise(s, "cards", 7, true, D1);
  assert.equal(C.practise(s, "cards", 7, true, D2), 5);
  assert.equal(s.days[C.dkey(D2)], 1);
  assert.equal(s.days[C.dkey(D1)], 1);
});
test("the daily count is distinct words, not taps", () => {
  const s = fresh();
  for (let i = 0; i < 3; i++) C.practise(s, "cards", 7, i % 2 === 0, D1);
  assert.equal(s.days[C.dkey(D1)], 1);
  C.practise(s, "quiz", 8, true, D1); C.practise(s, "speak", 9, true, D1);
  assert.equal(s.days[C.dkey(D1)], 3);
});
test("speaking pays 8 XP once per word ever", () => {
  const s = fresh();
  assert.equal(C.practise(s, "speak", 9, true, D1), 8);
  assert.equal(C.practise(s, "speak", 9, true, D2), 0);
  assert.equal(s.spoken[9], 1);
});
test("lesson and level bonuses pay once", () => {
  const s = fresh();
  assert.equal(C.lessonBonus(s, 3), 50);
  assert.equal(C.lessonBonus(s, 3), 0);
  assert.equal(C.levelBonus(s, 2), 100);
  assert.equal(C.levelBonus(s, 2), 0);
  assert.equal(s.xp, 150);
});
test("old saved state without today/bonus loads with defaults", () => {
  const s = C.migrate(JSON.stringify({ box: { 1: 2 }, xp: 40, days: { "2026-12-04": 30 } }));
  assert.deepEqual(s.today, { date: null, cards: {}, quiz: {}, practiced: {}, reviewed: {} });
  assert.deepEqual(s.bonus, { lessons: {}, levels: {} });
  assert.equal(C.practise(s, "cards", 1, true, D1), 5);
  assert.equal(s.xp, 45);
});

test("lessons passed and levels skipped before the update don't pay their bonus again", () => {
  const s = C.migrate(JSON.stringify({ box: {}, xp: 100, done: { 1: true, 2: true }, skipped: { 1: true } }));
  assert.equal(C.lessonBonus(s, 1), 0);
  assert.equal(C.lessonBonus(s, 2), 0);
  assert.equal(C.levelBonus(s, 1), 0);
  assert.equal(C.lessonBonus(s, 3), 50);
  assert.equal(s.xp, 150);
});
