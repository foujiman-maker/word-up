// Guards what students already saved: ids must stay put, and old saves must still open.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Csv = require("../js/csv.js");
const C = require("../js/core.js");

const read = f => fs.readFileSync(path.join(__dirname, "..", "data", f), "utf8");
const locked = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "ids.json"), "utf8"));
const data = Csv.loadData(read("words.csv"), read("lessons.csv"));
const phrases = Csv.loadPhrases(read("phrases.csv"));

test("every word id students may have saved still exists with the same English word", () => {
  const now = new Map(data.W.map(w => [String(w.id), w.en]));
  const bad = Object.entries(locked.words).filter(([id, en]) => now.get(id) !== en).map(([id, en]) => `${id}: ${en} -> ${now.get(id)}`);
  assert.deepEqual(bad, []);
});

test("every sentence id students may have saved still exists in the same situation", () => {
  const now = new Map();
  phrases.groups.forEach(g => g.items.forEach(i => now.set(i.id, g.name)));
  const bad = Object.entries(locked.phrases).filter(([id, group]) => now.get(id) !== group).map(([id, group]) => `${id}: ${group} -> ${now.get(id)}`);
  assert.deepEqual(bad, []);
});

test("new words and sentences are listed in the locked ids (append them to fixtures/ids.json)", () => {
  const words = data.W.map(w => String(w.id)).filter(id => !(id in locked.words));
  const sentences = phrases.groups.flatMap(g => g.items).map(i => i.id).filter(id => !(id in locked.phrases));
  assert.deepEqual({ words, sentences }, { words: [], sentences: [] });
});

// a save written by the very first public version: only the basics, no later fields
const OLDEST = JSON.stringify({ box: { 0: 4, 1: 2, 7: 1 }, due: { 0: "2026-12-20", 1: "2026-12-18" }, days: { "2026-12-01": 12 }, xp: 640 });

test("the oldest save keeps all progress and gains every later field", () => {
  const s = C.migrate(OLDEST);
  assert.deepEqual(s.box, { 0: 4, 1: 2, 7: 1 });
  assert.deepEqual(s.due, { 0: "2026-12-20", 1: "2026-12-18" });
  assert.deepEqual(s.days, { "2026-12-01": 12 });
  assert.equal(s.xp, 640);
  for (const k of Object.keys(C.migrate(null))) assert.ok(k in s, "missing field " + k);
});

test("opening a save, saving it, and opening it again changes nothing", () => {
  const once = C.migrate(OLDEST);
  assert.deepEqual(C.migrate(JSON.stringify(once)), once);
});

test("a damaged save (wrong types, nulls, extra fields) opens without crashing", () => {
  const junk = [
    { box: [1, 2], due: "x", days: null, xp: "many", phrases: 5, done: [], today: "no", climb: 3, bonus: "b", tips: 7, gear: 9, frozen: [] },
    { box: { 1: 2 }, futureFeature: { a: 1 } },
    [], "text", 42, null
  ];
  junk.forEach(j => {
    const s = C.migrate(JSON.stringify(j));
    assert.ok(s && typeof s === "object" && Number.isFinite(s.xp), JSON.stringify(j));
  });
});

test("old settings keep their choices and gain new defaults", () => {
  const s = C.loadSettings(JSON.stringify({ rate: "slow", sound: false }));
  assert.equal(s.rate, "slow");
  assert.equal(s.sound, false);
  assert.equal(s.vibrate, false);
  assert.equal(s.goal, 20);
  assert.deepEqual(C.loadSettings("{bad"), C.loadSettings(null));
});
