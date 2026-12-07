// Speaking grade: stars from where the word was heard, how sure the recogniser was, and the sounds (CMUdict).
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");
const P = require("../data/phones.json");

const g = (alts, target, phones = P) => C.gradeSpeech(alts.map(a => typeof a === "string" ? { t: a } : a), target, phones);

test("phonesOf: words and phrases to sounds; unknown word gives null", () => {
  assert.deepEqual(C.phonesOf("think", P), [["TH", "IH", "NG", "K"]]);
  assert.deepEqual(C.phonesOf("Thank you!", P)[0], ["TH", "AE", "NG", "K", "Y", "UW"]);
  assert.equal(C.phonesOf("zzqx", P), null);
  assert.equal(C.phonesOf("think", null), null);
});

test("heard first and sure: 3 stars", () => {
  const r = g([{ t: "think", c: .92 }], "think");
  assert.equal(r.stars, 3); assert.equal(r.pass, true); assert.equal(r.heard, "think");
});

test("heard first but not sure: 2 stars", () => {
  assert.equal(g([{ t: "think", c: .5 }], "think").stars, 2);
});

test("no confidence from the browser (Safari): heard first counts as 3 stars", () => {
  assert.equal(g([{ t: "think", c: 0 }], "think").stars, 3);
  assert.equal(g(["think"], "think").stars, 3);
});

test("heard only as the 2nd or 3rd guess: 2 stars, still a pass", () => {
  const r = g([{ t: "sink", c: .9 }, { t: "think" }], "think");
  assert.equal(r.stars, 2); assert.equal(r.pass, true);
});

test("a homophone passes (spelling differs, sounds the same)", () => {
  assert.ok(C.sim("their", "there") < .8);
  const r = g([{ t: "their", c: .9 }], "there");
  assert.equal(r.pass, true); assert.equal(r.stars, 3);
});

test("the old letter rule still passes (never stricter than before)", () => {
  assert.equal(g([{ t: "helo", c: .9 }], "hello").pass, true);
});

test("another word heard: 1 star and the wrong sound is named", () => {
  const r = g([{ t: "sink", c: .9 }], "think");
  assert.equal(r.pass, false); assert.equal(r.stars, 1);
  assert.deepEqual([r.tip.want, r.tip.got], ["TH", "S"]);
  assert.match(r.tip.text, /th/); assert.match(r.tip.text, /s/);
  assert.match(r.tip.text, /ลิ้น/);
});

test("a dropped final sound is named", () => {
  const r = g([{ t: "fry", c: .9 }], "fright");
  assert.equal(r.pass, false);
  assert.deepEqual([r.tip.want, r.tip.got], ["T", null]);
  assert.match(r.tip.text, /ท้ายคำ/);
});

test("nothing close: 0 stars, no tip", () => {
  const r = g([{ t: "banana", c: .9 }], "think");
  assert.equal(r.stars, 0); assert.equal(r.pass, false); assert.equal(r.tip, null);
});

test("without the sound dictionary: letters only, no tip", () => {
  const r = g([{ t: "sink", c: .9 }], "think", null);
  assert.equal(r.pass, false); assert.equal(r.stars, 1); assert.equal(r.tip, null);
  assert.equal(g([{ t: "think", c: .9 }], "think", null).stars, 3);
});

test("empty result is 0 stars", () => {
  assert.equal(C.gradeSpeech([], "think", P).stars, 0);
});

test("the tip comes from the sounds even when the letters look closer", () => {
  const r = g([{ t: "wit", c: .9 }], "with");
  assert.equal(r.stars, 1);
  assert.ok(r.tip, "a tip is given");
  assert.equal(r.tip.got, "T");
});

test("a dropped final cluster or repeated final sound is 'at the end'", () => {
  const a = C.firstDiff(C.phoneDiff(["K", "AE"], ["K", "AE", "T", "S"]));
  assert.equal(a.want, "T"); assert.equal(a.atEnd, true);
  const b = C.firstDiff(C.phoneDiff(["L", "IH", "L"], ["L", "IH", "L", "L"]));
  assert.equal(b.atEnd, true);
  const c = C.firstDiff(C.phoneDiff(["S", "IH", "NG", "K"], ["TH", "IH", "NG", "K"]));
  assert.deepEqual([c.want, c.got, c.atEnd], ["TH", "S", false]);
});

test("th and voiced th are told apart in tips", () => {
  const t = C.soundTip("TH", "DH");
  assert.match(t, /th \(ก้อง\)/);
});

test("every word in the app has sounds in phones.json", () => {
  const fs = require("fs"), path = require("path");
  const { loadData } = require("../js/csv.js");
  const root = path.join(__dirname, "..");
  const d = loadData(fs.readFileSync(path.join(root, "data/words.csv"), "utf8"), fs.readFileSync(path.join(root, "data/lessons.csv"), "utf8"));
  const missing = d.W.filter(w => !C.phonesOf(w.en, P)).map(w => w.en);
  assert.deepEqual(missing, [], "re-run: node scripts/build-phones.cjs path/to/cmudict.dict");
});
