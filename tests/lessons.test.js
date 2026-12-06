const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");

// 3 lessons in level 1, 2 lessons in level 2, 4 words each
function fixture(lessonNos = [1, 2, 3, 4, 5]) {
  const lessons = lessonNos.map(n => ({ lesson: n, level: n <= 3 ? 1 : 2, title: "L" + n, emo: "📘", words: [0, 1, 2, 3].map(k => n * 10 + k) }));
  const W = lessons.flatMap(L => L.words.map(id => ({ id, lesson: L.lesson, level: L.level, en: "w" + id, th: "ท" + id })));
  const lv = {}; lessons.forEach(L => (lv[L.level] = lv[L.level] || []).push(L.lesson));
  const levels = Object.keys(lv).map(Number).sort().map(level => ({ level, lessons: lv[level] }));
  return { lessons, W, levels, problems: [] };
}
const st = (o = {}) => Object.assign(C.migrate(null), o);
const statuses = (s, d) => C.lessonStatus(s, d).map(x => x.status);

test("fresh state: only the first lesson is open", () => {
  const d = fixture(), s = st();
  assert.deepEqual(statuses(s, d), ["open", "locked", "locked", "locked", "locked"]);
  assert.equal(C.currentLesson(s, d).lesson, 1);
  assert.deepEqual(C.unlockedWords(s, d).map(w => w.id), [10, 11, 12, 13]);
});

test("passing a lesson opens the next one", () => {
  const d = fixture();
  assert.deepEqual(statuses(st({ done: { 1: true } }), d), ["done", "open", "locked", "locked", "locked"]);
});

test("skipping level 2 marks levels 1 and 2 done", () => {
  const d = fixture(), s = C.skipLevel(st(), d, 2);
  const ls = C.lessonStatus(s, d);
  assert.ok(ls.every(x => x.status === "done" && x.skipped));
  assert.equal(C.currentLesson(s, d), null);
});

test("skipping level 1 opens the first lesson of level 2", () => {
  const d = fixture(), s = C.skipLevel(st(), d, 1);
  assert.deepEqual(statuses(s, d), ["done", "done", "done", "open", "locked"]);
});

test("a hidden lesson never blocks the next one", () => {
  const d = fixture([1, 3, 4]);
  assert.deepEqual(statuses(st({ done: { 1: true } }), d), ["done", "open", "locked"]);
});

test("passMark is 80% rounded up", () => {
  assert.equal(C.passMark(10), 8);
  assert.equal(C.passMark(5), 4);
  assert.equal(C.passMark(20), 16);
});

test("migrate keeps old progress and adds lesson fields", () => {
  const s = C.migrate(JSON.stringify({ box: { 3: 2 }, xp: 40 }));
  assert.equal(s.box[3], 2); assert.equal(s.xp, 40);
  assert.deepEqual(s.done, {}); assert.deepEqual(s.skipped, {});
  const t = C.migrate(JSON.stringify({ box: {}, done: { 1: true }, skipped: { 2: true } }));
  assert.deepEqual(t.done, { 1: true }); assert.deepEqual(t.skipped, { 2: true });
});

test("pickDistractors gives distinct words without the answer or its meaning", () => {
  const word = { id: 1, en: "red", th: "สีแดง" };
  const pool = [word, { id: 2, en: "blue", th: "สีฟ้า" }, { id: 3, en: "crimson", th: "สีแดง" }, { id: 4, en: "green", th: "สีเขียว" }, { id: 5, en: "black", th: "สีดำ" }];
  const p = C.pickDistractors(word, pool, 3);
  assert.equal(p.length, 3);
  assert.ok(!p.some(x => x.id === 1 || x.th === "สีแดง"));
  assert.equal(new Set(p.map(x => x.id)).size, 3);
  assert.equal(C.pickDistractors(word, pool.slice(0, 3), 3).length, 1);
});

test("seenCount counts lesson words with any box entry, even box 0", () => {
  assert.equal(C.seenCount({ box: { 1: 0, 2: 3 } }, { words: [1, 2, 3] }), 2);
});

test("pickDistractors rejects words that share any '/' meaning with the answer", () => {
  const word = { id: 1, en: "want", th: "ต้องการ / อยาก", say: "ว็อนท์" };
  const pool = [word, { id: 2, en: "need", th: "จำเป็นต้อง / ต้องการ", say: "นีด" }, { id: 3, en: "like", th: "ชอบ", say: "ไลค์" }, { id: 4, en: "know", th: "รู้", say: "โน" }];
  const p = C.pickDistractors(word, pool, 3);
  assert.ok(!p.some(x => x.id === 2), "need shares ต้องการ");
});

test("optionsFor: fill-the-blank wrong choices come from outside the word's lesson", () => {
  const word = { id: 1, en: "left", th: "ซ้าย", lesson: 29, say: "เลฟท์" };
  const same = [word, { id: 2, en: "right", th: "ขวา", lesson: 29, say: "ไรท์" }, { id: 3, en: "up", th: "ขึ้น", lesson: 29, say: "อัพ" }];
  const other = [{ id: 4, en: "dog", th: "สุนัข", lesson: 6, say: "ด็อก" }, { id: 5, en: "red", th: "สีแดง", lesson: 2, say: "เรด" }, { id: 6, en: "bus", th: "รถบัส", lesson: 12, say: "บัส" }];
  for (let i = 0; i < 20; i++) {
    const opts = C.optionsFor(word, "blank", [same, same.concat(other)]);
    assert.equal(opts.length, 3);
    assert.ok(opts.every(o => o.lesson !== 29), "blank distractor from the same lesson: " + opts.map(o => o.en));
  }
});

test("optionsFor: listening wrong choices never sound the same as the answer", () => {
  const word = { id: 1, en: "right", th: "ขวา", lesson: 29, say: "ไรท์" };
  const pool = [word, { id: 2, en: "write", th: "เขียน", lesson: 19, say: "ไรท์" }, { id: 3, en: "up", th: "ขึ้น", lesson: 29, say: "อัพ" }, { id: 4, en: "dog", th: "สุนัข", lesson: 6, say: "ด็อก" }, { id: 5, en: "red", th: "สีแดง", lesson: 2, say: "เรด" }];
  for (let i = 0; i < 20; i++) assert.ok(!C.optionsFor(word, "listen", [pool]).some(o => o.en === "write"));
});

test("optionsFor: other question types use the first pool, then the fallback", () => {
  const word = { id: 1, en: "a", th: "ก", lesson: 1, say: "เอ" };
  const lesson = [word, { id: 2, en: "b", th: "ข", lesson: 1, say: "บี" }];
  const level = lesson.concat([{ id: 3, en: "c", th: "ค", lesson: 2, say: "ซี" }, { id: 4, en: "d", th: "ง", lesson: 3, say: "ดี" }]);
  const opts = C.optionsFor(word, "en2th", [lesson, level]);
  assert.equal(opts.length, 3);
  assert.ok(opts.some(o => o.id === 2));
});

test("lessonFromLink opens an open or passed lesson", () => {
  const d = fixture(), s = st({ done: { 1: true } });
  assert.deepEqual(C.lessonFromLink(s, d, "?lesson=2"), { lesson: d.lessons[1], locked: false });
  assert.deepEqual(C.lessonFromLink(s, d, "?x=1&lesson=1"), { lesson: d.lessons[0], locked: false });
});
test("lessonFromLink sends a locked lesson to the current lesson", () => {
  const d = fixture(), s = st();
  assert.deepEqual(C.lessonFromLink(s, d, "?lesson=4"), { lesson: d.lessons[0], locked: true });
});
test("lessonFromLink ignores missing, unknown and junk values", () => {
  const d = fixture(), s = st();
  for (const q of ["", "?", "?lesson=", "?lesson=99", "?lesson=abc", "?lesson=2.5", "?lesson=-1", "?other=2"])
    assert.equal(C.lessonFromLink(s, d, q), null, q);
});
