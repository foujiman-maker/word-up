// Builds data/phones.json (word -> sounds) for the speaking check, from the CMU Pronouncing Dictionary.
// Keeps the words of the app (data/words.csv and data/phrases.csv) plus every dictionary word one sound away from one of them
// (what the browser's recogniser is likely to hear instead, e.g. think -> sink).
// Usage (from the app folder), after downloading cmudict.dict from github.com/cmusphinx/cmudict:
//   node scripts/build-phones.cjs path/to/cmudict.dict
// Re-run after editing data/words.csv or data/phrases.csv. CMUdict licence: data/CMUDICT-LICENSE.txt
const fs = require("fs"), path = require("path");
const { loadData } = require("../js/csv.js");
const root = path.join(__dirname, "..");
const src = process.argv[2];
if (!src) { console.error("usage: node scripts/build-phones.cjs path/to/cmudict.dict"); process.exit(1); }

// word -> list of pronunciations, stress marks dropped ("TH IH1 NG K" -> "TH IH NG K")
const dict = new Map();
for (const line of fs.readFileSync(src, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([a-z][a-z'.-]*)(?:\(\d+\))? ([A-Z0-9 ]+?)(?:\s*#.*)?$/);
  if (!m) continue;
  const ph = m[2].replace(/\d/g, "").trim();
  const list = dict.get(m[1]) || [];
  if (!list.includes(ph)) list.push(ph);
  dict.set(m[1], list);
}

const d = loadData(fs.readFileSync(path.join(root, "data/words.csv"), "utf8"), fs.readFileSync(path.join(root, "data/lessons.csv"), "utf8"));
const tokens = new Set();
const ph = require("../js/csv.js").loadPhrases(fs.readFileSync(path.join(root, "data/phrases.csv"), "utf8"));
const texts = d.W.map(w => w.en).concat(ph.groups.flatMap(g => g.items.map(p => p.en)));
for (const en of texts) for (const t of en.toLowerCase().split(/[^a-z']+/)) if (t) tokens.add(t);

// symmetric-delete index: every pronunciation and each copy with one sound removed
const keys = ph => { const s = ph.split(" "), out = [ph]; for (let i = 0; i < s.length; i++) out.push(s.filter((_, j) => j !== i).join(" ")); return out; };
const wanted = new Set();
for (const t of tokens) for (const ph of dict.get(t) || []) for (const k of keys(ph)) wanted.add(k);

const out = {}, missing = [];
for (const t of [...tokens].sort()) { const p = dict.get(t); if (p) out[t] = p.length === 1 ? p[0] : p; else missing.push(t); }
for (const [word, list] of dict) {
  if (out[word] || !/^[a-z]+$/.test(word)) continue;
  if (list.some(ph => keys(ph).some(k => wanted.has(k)))) out[word] = list.length === 1 ? list[0] : list;
}
const file = path.join(root, "data/phones.json");
fs.writeFileSync(file, JSON.stringify(out));
console.log(`phones.json: ${Object.keys(out).length} words, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
if (missing.length) console.log(`not in CMUdict (${missing.length}): ${missing.join(", ")}`);
