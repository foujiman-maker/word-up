const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCSV, loadData } = require("../js/csv.js");

const LESSONS = "lesson,level,title,emo\n1,1,ทักทาย,👋\n2,1,สี,🎨\n";
const H = "id,lesson,en,say,th,ex,exth,emo";
const row = (id, lesson, en, th = "แปล") => `${id},${lesson},${en},อ่าน,${th},I like ${en}.,ฉันชอบ,⭐`;

test("parseCSV handles BOM, CRLF, quoted commas, escaped quotes, newlines and blank lines", () => {
  assert.deepEqual(parseCSV('﻿a,b\r\n1,"x, y"\r\n2,"say ""hi""\nthere"\n\n'),
    [["a", "b"], ["1", "x, y"], ["2", 'say "hi"\nthere']]);
});

test("parseCSV drops rows that are completely empty", () => {
  assert.deepEqual(parseCSV("a,b\n,\n1,2\n"), [["a", "b"], ["1", "2"]]);
});

test("loadData keeps valid rows, reports bad ones and hides empty lessons", () => {
  const words = [H, row(0, 1, "a"), row(1, 1, "b"), row(2, 1, "c"), row(3, 1, "d"), row(4, 1, "e"),
    row("abc", 1, "f"), "5,1,g,อ่าน,,ex,exth,⭐", row(6, 9, "h"), row(3, 1, "dup")].join("\n");
  const d = loadData(words, LESSONS);
  assert.equal(d.W.length, 5);
  assert.equal(d.problems.length, 4);
  assert.equal(d.lessons.length, 1);
  assert.deepEqual(d.lessons[0].words, [0, 1, 2, 3, 4]);
  assert.equal(typeof d.W[0].id, "number");
  assert.deepEqual(d.levels, [{ level: 1, lessons: [1] }]);
});

test("a lesson needs at least 4 valid words to be shown", () => {
  const three = [H, row(0, 1, "a"), row(1, 1, "b"), row(2, 1, "c"), row(3, 2, "d"), row(4, 2, "e"), row(5, 2, "f"), row(6, 2, "g")].join("\n");
  const d = loadData(three, LESSONS);
  assert.deepEqual(d.lessons.map(l => l.lesson), [2]);
  assert.ok(d.W.every(w => w.lesson === 2), "words of hidden lessons are dropped");
});

test("columns can be in any order", () => {
  const words = "en,id,lesson,th,say,ex,exth,emo\n" + ["a", "b", "c", "d"].map((e, i) => `${e},${i},1,แปล,อ่าน,ex,exth,⭐`).join("\n");
  const d = loadData(words, LESSONS);
  assert.equal(d.W.length, 4);
  assert.equal(d.W[2].en, "c");
});

test("each word carries its lesson's level", () => {
  const d = loadData([H, row(0, 1, "a"), row(1, 1, "b"), row(2, 1, "c"), row(3, 1, "d")].join("\n"),
    "lesson,level,title,emo\n1,2,บท,📘\n");
  assert.equal(d.W[0].level, 2);
  assert.equal(d.lessons[0].title, "บท");
});

test("rows garbled by a non-UTF-8 save (U+FFFD) are reported and skipped", () => {
  const words = [H, row(0, 1, "a"), row(1, 1, "b"), row(2, 1, "c"), row(3, 1, "d"), "4,1,e,��,���,ex,exth,?"].join("\n");
  const d = loadData(words, LESSONS);
  assert.equal(d.W.length, 4);
  assert.ok(d.problems.some(p => /UTF-8/.test(p)), d.problems.join("; "));
});
