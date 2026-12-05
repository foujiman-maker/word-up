// Checks the real word lists the app ships with.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { loadData } = require("../js/csv.js");

const read = f => { try { return fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8"); } catch (e) { return ""; } };
const d = loadData(read("words.csv"), read("lessons.csv"));
const OLD = ["hello","goodbye","thank you","sorry","please","friend","morning","rice","water","egg","chicken","fruit","hungry","delicious","mother","father","brother","sister","baby","grandmother","red","blue","green","yellow","black","white","one","three","five","ten","twenty","hundred","wake up","eat","sleep","study","work","read","walk","shower"];
const OLD_LESSON = { 1: [0,1,2,3,4,5,6,26,27,28], 2: [20,21,22,23,24,25,29,30,31,18], 3: [14,15,16,17,19,7,8,9,10,11], 4: [32,33,34,35,36,37,38,39,12,13] };

test("the word lists load without problems", () => assert.deepEqual(d.problems, []));
test("there are 300 words with ids 0-299", () => {
  assert.equal(d.W.length, 300);
  assert.deepEqual(d.W.map(w => w.id).sort((a, b) => a - b), [...Array(300).keys()]);
});
test("3 levels of 10 lessons of 10 words", () => {
  assert.equal(d.levels.length, 3);
  d.levels.forEach(l => assert.equal(l.lessons.length, 10, "level " + l.level));
  assert.equal(d.lessons.length, 30);
  d.lessons.forEach(L => assert.equal(L.words.length, 10, "lesson " + L.lesson));
});
test("every word has a reading, example, translation and emoji", () => {
  d.W.forEach(w => ["say", "ex", "exth", "emo"].forEach(k => assert.ok(w[k], `${w.id} ${w.en} missing ${k}`)));
});
test("old words keep their ids and sit in lessons 1-4", () => {
  const byId = new Map(d.W.map(w => [w.id, w]));
  OLD.forEach((en, id) => assert.equal(byId.get(id).en, en, "id " + id));
  Object.entries(OLD_LESSON).forEach(([l, ids]) => ids.forEach(id => assert.equal(byId.get(id).lesson, Number(l), "id " + id)));
});
test("no English word appears twice", () => {
  const seen = new Set();
  d.W.forEach(w => { const k = w.en.toLowerCase(); assert.ok(!seen.has(k), "duplicate " + w.en); seen.add(k); });
});
test("at least 95% of examples contain their word (for fill-the-blank)", () => {
  const ok = d.W.filter(w => w.ex.toLowerCase().includes(w.en.toLowerCase())).length;
  assert.ok(ok / d.W.length >= 0.95, `${ok}/${d.W.length}`);
});

test("no two words in a lesson share a Thai meaning", () => {
  for (const L of d.lessons) {
    const seen = new Map();
    for (const id of L.words) {
      const w = d.W.find(x => x.id === id);
      for (const part of w.th.split("/").map(s => s.trim())) {
        assert.ok(!seen.has(part), `lesson ${L.lesson}: "${part}" in ${seen.get(part)} and ${w.en}`);
        seen.set(part, w.en);
      }
    }
  }
});
