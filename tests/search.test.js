// "อยากพูดว่า…": finding words and sentences from what the learner types in Thai or English.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const Csv = require("../js/csv.js");
const Search = require("../js/search.js");

const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const W = Csv.loadData(read("data/words.csv"), read("data/lessons.csv")).W;
const P = Csv.loadPhrases(read("data/phrases.csv")).groups.flatMap((g, gi) => g.items.map((p, i) => ({ ...p, gi, i })));
const find = q => Search.find(q, W, P);

test("a Thai word finds the English word first", () => {
  assert.strictEqual(find("สวัสดี").words[0].en, "hello");
  assert.ok(find("สวัสดี").phrases.every(p => p.th.includes("สวัสดี") || p.sit.includes("สวัสดี")));
});

test("an English word works too", () => {
  assert.strictEqual(find("Hello").words[0].en, "hello");
  assert.ok(find("how are you").phrases[0].en.toLowerCase().includes("how are you"));
});

test("a Thai sentence, filler words and all, finds sentences sharing its real words", () => {
  const r = find("อยากถามว่าห้องน้ำอยู่ที่ไหน ภาษาอังกฤษพูดยังไง");
  assert.ok(r.phrases.length, "found something");
  assert.ok(r.phrases[0].th.includes("ห้องน้ำ"), r.phrases[0].th);
});

test("empty, filler-only and nonsense queries find nothing", () => {
  for (const q of ["", "   ", "อยากพูดว่า", "ครับ", "ฟหกดสาว่สก", "zzqx", "a"]) {
    const r = find(q);
    assert.deepStrictEqual([r.words.length, r.phrases.length], [0, 0], JSON.stringify(q));
  }
});

test("results are capped and special characters are just text", () => {
  assert.ok(find("ไม่").phrases.length <= 20);
  assert.ok(find("the").words.length <= 20);
  assert.doesNotThrow(() => find("(.*)[?]+\\"));
});
