// Daily review: due date per word and the "ทบทวนวันนี้" queue.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");
const D1 = new Date(2026, 11, 5, 9), D2 = new Date(2026, 11, 6, 9);
const fresh = () => C.migrate(null);
const words = n => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));

test("rateWord: correct sets box and due by REVIEW_DAYS", () => {
  const s = fresh();
  C.rateWord(s, 1, true, D1);
  assert.equal(s.box[1], 1); assert.equal(s.due[1], "2026-12-06");
  s.box[2] = 3; C.rateWord(s, 2, true, D1);
  assert.equal(s.box[2], 4); assert.equal(s.due[2], "2026-12-12");
  s.box[3] = 4; C.rateWord(s, 3, true, D1);
  assert.equal(s.box[3], 5); assert.equal(s.due[3], "2026-12-19");
  s.box[4] = 5; C.rateWord(s, 4, true, D1);
  assert.equal(s.box[4], 5); assert.equal(s.due[4], "2026-12-19");
});

test("rateWord: wrong lowers box and is due tomorrow", () => {
  const s = fresh();
  s.box[1] = 3; C.rateWord(s, 1, false, D1);
  assert.equal(s.box[1], 2); assert.equal(s.due[1], "2026-12-06");
});

test("reviewQueue: only seen and due words", () => {
  const s = fresh();
  s.box[1] = 2; s.due[1] = "2026-12-04";   // overdue
  s.box[2] = 2;                             // seen, no due date: due today
  s.box[3] = 2; s.due[3] = "2026-12-06";   // tomorrow
  // word 4 never seen
  assert.deepEqual(C.reviewQueue(s, words(4), D1).map(w => w.id), [1, 2]);
});

test("reviewQueue: most overdue first, then lowest box", () => {
  const s = fresh();
  s.box[1] = 1; s.due[1] = "2026-12-05";
  s.box[2] = 4; s.due[2] = "2026-12-01";
  s.box[3] = 0; s.due[3] = "2026-12-05";
  s.box[4] = 3; s.due[4] = "2026-12-03";
  assert.deepEqual(C.reviewQueue(s, words(4), D1).map(w => w.id), [2, 4, 3, 1]);
});

test("reviewQueue: capped at 12", () => {
  const s = fresh();
  for (const w of words(30)) s.box[w.id] = 1;
  assert.equal(C.REVIEW_CAP, 12);
  assert.equal(C.reviewQueue(s, words(30), D1).length, 12);
});

test("reviewQueue: words reviewed today count toward the cap", () => {
  const s = fresh();
  for (const w of words(30)) s.box[w.id] = 1;
  for (const id of [1, 2, 3, 4, 5]) C.markReviewed(s, id, D1);
  const q = C.reviewQueue(s, words(30), D1).map(w => w.id);
  assert.equal(q.length, 7);
  assert.ok(q.every(id => id > 5));
});

test("markReviewed: same word twice counts once", () => {
  const s = fresh();
  for (const w of words(30)) s.box[w.id] = 1;
  C.markReviewed(s, 1, D1); C.markReviewed(s, 1, D1);
  assert.equal(C.reviewQueue(s, words(30), D1).length, 11);
});

test("new day resets reviewed", () => {
  const s = fresh();
  for (const w of words(30)) s.box[w.id] = 1;
  for (const w of words(12)) C.markReviewed(s, w.id, D1);
  assert.equal(C.reviewQueue(s, words(30), D1).length, 0);
  assert.equal(C.reviewQueue(s, words(30), D2).length, 12);
});

test("migrate keeps due and today.reviewed; bad values become {}", () => {
  const good = C.migrate(JSON.stringify({ box: { 1: 2 }, due: { 1: "2026-12-05" }, today: { date: "2026-12-05", reviewed: { 1: 1 } } }));
  assert.deepEqual(good.due, { 1: "2026-12-05" });
  assert.deepEqual(good.today.reviewed, { 1: 1 });
  const bad = C.migrate(JSON.stringify({ box: { 1: 2 }, due: [], today: { date: "2026-12-05", reviewed: "x" } }));
  assert.deepEqual(bad.due, {});
  assert.deepEqual(bad.today.reviewed, {});
  assert.deepEqual(C.reviewQueue(bad, words(1), D1).map(w => w.id), [1]);   // no due date: due today
});

test("migrate: a non-string due value is treated as due today", () => {
  const s = C.migrate(JSON.stringify({ box: { 1: 2 }, due: { 1: 42 } }));
  assert.deepEqual(C.reviewQueue(s, words(1), D1).map(w => w.id), [1]);
});

test("fresh state has due {} and today.reviewed {}", () => {
  const s = fresh();
  assert.deepEqual(s.due, {});
  assert.deepEqual(s.today.reviewed, {});
});
