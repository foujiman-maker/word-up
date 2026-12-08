// Recorded voice: every word and every sentence has a clip in data/audio, listed in data/audio/index.json.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs"), path = require("path");
const Csv = require("../js/csv.js");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const key = t => t.trim().toLowerCase().split(/\s+/).join(" ");   // same as audioKey() in js/app.js

test("every word and sentence has a recording on disk", () => {
  const index = JSON.parse(read("data/audio/index.json"));
  assert.match(index.voice, /Kokoro/);
  const d = Csv.loadData(read("data/words.csv"), read("data/lessons.csv"));
  const ph = Csv.loadPhrases(read("data/phrases.csv")).groups.flatMap(g => g.items);
  const texts = d.W.map(w => w.en).concat(ph.map(p => p.en));
  const missing = texts.filter(t => { const f = index.files[key(t)]; return !f || !fs.existsSync(path.join(root, "data/audio", f)); });
  assert.deepEqual(missing, []);
});
