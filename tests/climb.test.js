const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");
const words = n => [...Array(n)].map((_, i) => ({ id: i, en: "w" + i, th: "ท" + i, lesson: 1, level: 1 }));

test("question type: fixed order up to step 10, then a mix of all four", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(s => C.climbTypeEndless(s, true)),
    ["en2th", "en2th", "en2th", "th2en", "th2en", "th2en", "listen", "listen", "blank", "blank"]);
  assert.equal(C.climbTypeEndless(7, false), "th2en");
  const seen = new Set();
  for (let i = 0; i < 4; i++) seen.add(C.climbTypeEndless(11, true, () => i / 4 + 0.01));
  assert.deepEqual([...seen].sort(), ["blank", "en2th", "listen", "th2en"]);
  for (let i = 0; i < 4; i++) assert.notEqual(C.climbTypeEndless(40, false, () => i / 4 + 0.01), "listen");
});

test("word level rises with height", () => {
  assert.equal(C.climbBand(1), 1); assert.equal(C.climbBand(10), 1);
  assert.equal(C.climbBand(11), 2); assert.equal(C.climbBand(25), 2);
  assert.equal(C.climbBand(26), Infinity);
});

test("climbPool keeps the band, skips used words, refills when the band is used up", () => {
  const ws = [{ id: 1, level: 1 }, { id: 2, level: 1 }, { id: 3, level: 2 }, { id: 4, level: 3 }];
  assert.deepEqual(C.climbPool(ws, 1, []).map(w => w.id), [1, 2]);
  assert.deepEqual(C.climbPool(ws, 1, [1]).map(w => w.id), [2]);
  assert.deepEqual(C.climbPool(ws, 1, [1, 2]).map(w => w.id), [1, 2]);
  assert.deepEqual(C.climbPool(ws, 12, [1, 2]).map(w => w.id), [3]);
  assert.deepEqual(C.climbPool(ws, 30, []).map(w => w.id), [1, 2, 3, 4]);
  // no word in the band (a beginner offline): whole pool instead
  assert.deepEqual(C.climbPool([{ id: 9, level: 2 }], 1, []).map(w => w.id), [9]);
});

test("questionView carries what the screen needs and never the answer", () => {
  const w = { id: 5, en: "apple", th: "แอปเปิล", say: "แอป-เปิ้ล", ex: "I eat an Apple a day.", exth: "ฉันกินแอปเปิลวันละลูก", emo: "🍎" };
  const o = [{ id: 6, en: "dog", th: "หมา" }, w, { id: 7, en: "cat", th: "แมว" }, { id: 8, en: "sun", th: "ดวงอาทิตย์" }];
  const a = C.questionView(w, "en2th", o);
  assert.deepEqual(a, { t: "en2th", prompt: { en: "apple" }, labels: ["หมา", "แอปเปิล", "แมว", "ดวงอาทิตย์"] });
  assert.deepEqual(C.questionView(w, "th2en", o).prompt, { th: "แอปเปิล" });
  assert.deepEqual(C.questionView(w, "listen", o).prompt, { say: "apple" });
  const b = C.questionView(w, "blank", o);
  assert.deepEqual(b.prompt, { before: "I eat an ", after: " a day.", exth: "ฉันกินแอปเปิลวันละลูก", emo: "🍎" });
  assert.deepEqual(b.labels, ["dog", "apple", "cat", "sun"]);
  assert.ok(!JSON.stringify(a).includes('"id"'));
  // sentence without the word: falls back to a meaning question
  const nb = C.questionView(Object.assign({}, w, { ex: "No match here." }), "blank", o);
  assert.equal(nb.t, "th2en"); assert.deepEqual(nb.prompt, { th: "แอปเปิล" });
});

test("correct answers climb, wrong answers cost a heart, no finish line", () => {
  const r = C.climbStart();
  for (let i = 0; i < 40; i++) C.climbAnswer(r, { id: i }, true);
  assert.equal(r.step, 40); assert.equal(r.over, false); assert.equal(r.combo, 40);
  C.climbAnswer(r, { id: 99 }, false);
  assert.equal(r.step, 40); assert.equal(r.hearts, 2); assert.equal(r.combo, 0);
  C.climbAnswer(r, { id: 98 }, false); C.climbAnswer(r, { id: 97 }, false);
  assert.equal(r.over, true); assert.equal(r.miss.length, 3);
});

test("climbPick avoids used words, then allows repeats when all are used", () => {
  const s = C.migrate(null), pool = words(3);
  for (let i = 0; i < 20; i++) assert.notEqual(C.climbPick(pool, s, [0, 1]).id, 0);
  assert.ok([0, 1, 2].includes(C.climbPick(pool, s, [0, 1, 2]).id));
});

test("climbFinish keeps the best practice step", () => {
  const s = C.migrate(null);
  assert.deepEqual(C.climbFinish(s, Object.assign(C.climbStart(), { step: 14, over: true })), { newRecord: true });
  assert.deepEqual(C.climbFinish(s, Object.assign(C.climbStart(), { step: 9, over: true })), { newRecord: false });
  assert.equal(s.climb.best, 14);
});

test("climb stats: new saves and old 10-step saves start the endless climb at 0", () => {
  assert.deepEqual(C.migrate(null).climb, { best: 0, ranked: 0, v: 2 });
  assert.deepEqual(C.migrate(JSON.stringify({ box: {}, climb: { best: 10, wins: 3, winDay: "2026-12-05" } })).climb, { best: 0, ranked: 0, v: 2 });
  assert.deepEqual(C.migrate(JSON.stringify({ box: {}, climb: { best: 33, ranked: 41, v: 2 } })).climb, { best: 33, ranked: 41, v: 2 });
});
