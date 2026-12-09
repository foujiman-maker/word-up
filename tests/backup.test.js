// Backup file: export the learner's progress, import it on another device.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");

const sample = () => {
  const s = C.migrate(null);
  s.xp = 3000; s.welcomed = true; s.done = { 1: true, 2: true }; s.box = { 5: 3 }; s.days = { "2026-12-01": 4 };
  return s;
};
const NOW = new Date("2026-12-09T08:00:00Z");

test("exportBackup: names the app and version, carries progress and settings, dated", () => {
  const b = C.exportBackup(sample(), C.defaultSettings(), NOW);
  assert.equal(b.app, "word-up");
  assert.equal(b.version, 1);
  assert.equal(b.savedAt, "2026-12-09T08:00:00.000Z");
  assert.equal(b.state.xp, 3000);
  assert.deepEqual(b.state.done, { 1: true, 2: true });
  assert.equal(b.settings.goal, C.defaultSettings().goal);
});

test("backup round trip: parseBackup gives back the same progress", () => {
  const text = JSON.stringify(C.exportBackup(sample(), C.defaultSettings(), NOW));
  const r = C.parseBackup(text);
  assert.equal(r.ok, true);
  assert.deepEqual(r.state, C.migrate(JSON.stringify(sample())));
  assert.equal(r.state.xp, 3000);
  assert.equal(r.state.box[5], 3);
  assert.equal(r.summary.xp, 3000);
  assert.equal(r.summary.lessons, 2);
  assert.equal(r.summary.lv, C.levelOf(3000).lv);
  assert.equal(r.summary.savedAt, "2026-12-09T08:00:00.000Z");
});

test("parseBackup rejects things that are not a Word Up backup, with a reason", () => {
  const bad = {
    "": "not_json", "not json at all": "not_json", "[]": "not_backup", "42": "not_backup", "null": "not_backup",
    '{"hello":1}': "not_backup",
    '{"app":"other","version":1,"state":{}}': "not_backup",
    '{"app":"word-up","version":1}': "no_state",
    '{"app":"word-up","version":1,"state":"x"}': "no_state",
    '{"app":"word-up","version":99,"state":{}}': "too_new"
  };
  for (const [text, why] of Object.entries(bad)) {
    const r = C.parseBackup(text);
    assert.equal(r.ok, false, text);
    assert.equal(r.error, why, text);
  }
});

test("parseBackup cleans a damaged state instead of trusting it", () => {
  const t = JSON.stringify({ app: "word-up", version: 1, state: { xp: "lots", done: [1, 2], box: null, gear: "crown", days: "x" } });
  const r = C.parseBackup(t);
  assert.equal(r.ok, true);
  assert.equal(r.state.xp, 0);
  assert.equal(r.state.gear, null);              // crown is Lv.40: not worn at Lv.1
  assert.deepEqual(r.state.box, {});
  assert.deepEqual(r.state.days, {});
});

test("parseBackup ignores a __proto__ trick and oversize text", () => {
  const r = C.parseBackup('{"app":"word-up","version":1,"state":{"__proto__":{"polluted":1},"xp":5}}');
  assert.equal(r.ok, true);
  assert.equal({}.polluted, undefined);
  assert.equal(r.state.polluted, undefined);
  assert.equal(C.parseBackup("x".repeat(3 * 1024 * 1024)).error, "too_big");
});

test("backupName: dated file name", () => {
  assert.equal(C.backupName(new Date(2026, 11, 9, 8)), "word-up-2026-12-09.json");
});
