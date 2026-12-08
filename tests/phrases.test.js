// "ใช้จริง" phrases: reading data/phrases.csv, XP for a spoken sentence, and sentence-tolerant grading.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const C = require("../js/core.js");
const Csv = require("../js/csv.js");
const P = require("../data/phones.json");
const D1 = new Date(2026, 11, 8, 9);

const CSV = "﻿id,group,emo,en,th,situation_th\r\n" +
  "1,ทักทาย,👋,\"Hello, nice to meet you.\",สวัสดี,เจอคนใหม่\r\n" +
  "2,ทักทาย,👋,Good morning.,สวัสดีตอนเช้า,ตอนเช้า\r\n" +
  "3,ร้านอาหาร,🍜,Check please.,เช็กบิล,จะจ่ายเงิน\r\n" +
  "x,ร้านอาหาร,🍜,Bad id.,ผิด,ผิด\r\n" +
  "4,ร้านอาหาร,🍜,,ไม่มีอังกฤษ,ผิด\r\n" +
  "1,ร้านอาหาร,🍜,Duplicate.,ซ้ำ,ซ้ำ\r\n";

test("loadPhrases: groups in file order, ids prefixed, bad rows reported", () => {
  const r = Csv.loadPhrases(CSV);
  assert.deepEqual(r.groups.map(g => [g.name, g.emo, g.items.length]), [["ทักทาย", "👋", 2], ["ร้านอาหาร", "🍜", 1]]);
  assert.deepEqual(r.groups[0].items[0], { id: "p1", en: "Hello, nice to meet you.", th: "สวัสดี", sit: "เจอคนใหม่", emo: "👋", group: 0 });
  assert.equal(r.problems.length, 3);
});

test("the shipped file: 500 sentences in 20 situations, no problems, no gender particles", () => {
  const r = Csv.loadPhrases(fs.readFileSync(path.join(__dirname, "../data/phrases.csv"), "utf8"));
  assert.deepEqual(r.problems, []);
  assert.equal(r.groups.length, 20);
  assert.equal(r.groups.reduce((n, g) => n + g.items.length, 0), 500);
  const all = r.groups.flatMap(g => g.items);
  assert.ok(all.every(p => p.sit), "every sentence has a situation");
  assert.deepEqual(all.filter(p => /ครับ|ค่ะ|คะ/.test(p.th + p.sit)).map(p => p.id), []);
});

test("a spoken sentence pays 8 XP once ever and counts as today's practice", () => {
  const s = C.migrate(null);
  assert.deepEqual(s.phrases, {});
  assert.equal(C.practise(s, "phrase", "p3", true, D1), 8);
  assert.equal(C.practise(s, "phrase", "p3", true, D1), 0);
  assert.equal(C.practise(s, "phrase", "p4", false, D1), 0);
  assert.deepEqual(s.phrases, { p3: 1 });
  assert.deepEqual(s.spoken, {}, "word speaking count unchanged");
  assert.equal(s.days[C.dkey(D1)], 2);
  assert.equal(s.xp, 8);
});

test("old saves gain an empty phrase record; bad values are reset", () => {
  assert.deepEqual(C.migrate(JSON.stringify({ xp: 40, spoken: { 3: 1 } })).phrases, {});
  assert.deepEqual(C.migrate(JSON.stringify({ phrases: [1, 2] })).phrases, {});
  assert.deepEqual(C.migrate(JSON.stringify({ phrases: { p9: 1 } })).phrases, { p9: 1 });
});

const g = (t, target, c = .9) => C.gradeSpeech([{ t, c }], target, P);

test("sentences: punctuation, apostrophes and capitals don't matter", () => {
  assert.equal(g("hello nice to meet you", "Hello, nice to meet you.").stars, 3);
  assert.equal(g("Im fine thank you and you", "I'm fine, thank you. And you?").pass, true);
});

test("sentences: digits written by the recogniser count as the words", () => {
  assert.equal(g("it's 3 o'clock", "It's three o'clock.").stars, 3);
  assert.equal(g("did you say 15 or 50", "Did you say fifteen or fifty?").stars, 3);
  assert.equal(g("it's open 24 hours a day", "It's open twenty-four hours a day.").stars, 3);
  assert.equal(g("how about 300 baht", "How about three hundred baht?").stars, 3);
  assert.equal(g("go up to the 2nd floor", "Go up to the second floor.").stars, 3);
  assert.equal(g("how about 3:00", "How about three o'clock?").pass, true);
  assert.equal(g("are you OK", "Are you okay?").stars, 3);
});

test("sentences: a clearly different sentence does not pass", () => {
  const r = g("where is the bathroom", "Can I see the menu, please?");
  assert.equal(r.pass, false);
});

test("numberWords: 0 to 9999", () => {
  assert.equal(C.numberWords("7"), "seven");
  assert.equal(C.numberWords("24"), "twenty four");
  assert.equal(C.numberWords("300"), "three hundred");
  assert.equal(C.numberWords("1000"), "one thousand");
  assert.equal(C.numberWords("115"), "one hundred fifteen");
});

test("sentences: a changed number, a negation or a dropped content word does not pass", () => {
  assert.equal(g("the normal price is fifteen baht", "The normal price is fifty baht.").pass, false);
  assert.equal(g("the normal price is 15 baht", "The normal price is fifty baht.").pass, false);
  assert.equal(g("can i have a wake up call at eleven please", "Can I have a wake-up call at seven, please?").pass, false);
  assert.equal(g("i can't come", "I can come.").pass, false);
  assert.equal(g("i can come", "I can't come.").pass, false);
  assert.equal(g("what kind of do you like", "What kind of music do you like?").pass, false);
});

test("sentences: a small slip passes with 2 stars, the exact sentence with 3", () => {
  const r = g("can i see menu please", "Can I see the menu, please?");
  assert.equal(r.pass, true);
  assert.equal(r.stars, 2);
  assert.equal(g("i cannot come", "I can't come.").pass, true, "can't and cannot are the same meaning");
  assert.equal(g("can i see the menu please", "Can I see the menu, please?").stars, 3);
});

test("spokenText: commas in thousands, big numbers, ordinals above ten, $ and %", () => {
  assert.equal(C.spokenText("1,500 baht").replace(/\s+/g, " ").trim(), "one thousand five hundred baht");
  assert.equal(C.spokenText("10000").trim(), "ten thousand");
  assert.equal(C.spokenText("the 21st floor").replace(/\s+/g, " "), "the twenty first floor");
  assert.equal(C.spokenText("the 12th").replace(/\s+/g, " "), "the twelfth");
  assert.equal(C.spokenText("$5").replace(/\s+/g, " ").trim(), "five dollars");
  assert.equal(C.spokenText("50%").replace(/\s+/g, " ").trim(), "fifty percent");
});

test("sentences: joined spellings (wifi, checkin, wakeup) count as exact", () => {
  assert.equal(g("is there free wifi here", "Is there free Wi-Fi here?").stars, 3);
  assert.equal(g("where is the checkin counter", "Where is the check-in counter?").stars, 3);
  assert.equal(g("it's open twentyfour hours a day", "It's open twenty-four hours a day.").stars, 3);
});
