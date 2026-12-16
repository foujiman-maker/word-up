// When to remind a learner to back up or install, so a lost phone or a cleared browser doesn't cost them their progress.
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");

const NOW = new Date("2026-12-20T09:00:00");
const days = n => Object.fromEntries([...Array(n).keys()].map(i => ["2026-12-" + String(i + 1).padStart(2, "0"), 5]));
const st = (n, tips = { backup: true }) => Object.assign(C.migrate(null), { days: days(n), xp: 100, tips });
const ask = (o = {}) => C.backupNudge(Object.assign({ state: st(5), lastBackup: null, snoozeUntil: null, platform: "none", now: NOW }, o));

test("a brand-new learner is never nagged", () => {
  assert.equal(ask({ state: st(0), platform: "ios" }), null);
  assert.equal(ask({ state: st(1), platform: "ios" }), null);
  assert.equal(ask({ state: st(2) }), null);
});
test("on an iPhone (or inside LINE/TikTok) that has not installed the app, from day 2: suggest installing", () => {
  assert.equal(ask({ state: st(2, {}), platform: "ios" }), "install");
  assert.equal(ask({ state: st(2, {}), platform: "inapp" }), "install");
});
test("installed or Android/desktop browsers get no install nudge", () => {
  for (const platform of ["installed", "android", "none"]) assert.equal(ask({ platform, lastBackup: NOW.toISOString() }), null, platform);
});
test("never backed up, a few days in: suggest a backup (after the one-time tip was seen or tips are off)", () => {
  assert.equal(ask(), "backup");
  assert.equal(ask({ state: st(5, { off: true }) }), "backup");
  assert.equal(ask({ state: st(5, {}) }), null);
  assert.equal(ask({ state: st(2) }), null);
});
test("a recent backup is left alone; one older than 14 days is not", () => {
  assert.equal(ask({ lastBackup: "2026-12-10T09:00:00" }), null);
  assert.equal(ask({ lastBackup: "2026-12-05T09:00:00" }), "backup");
  assert.equal(ask({ lastBackup: "2026-12-06T08:00:00" }), "backup");
});
test("a junk backup date counts as never backed up", () => {
  assert.equal(ask({ lastBackup: "not a date" }), "backup");
});
test("installing comes before backing up", () => {
  assert.equal(ask({ platform: "ios" }), "install");
});
test("'later' snoozes it for 7 days, then it returns", () => {
  assert.equal(C.snoozeUntil(NOW), "2026-12-27");
  assert.equal(ask({ snoozeUntil: "2026-12-27" }), null);
  assert.equal(ask({ snoozeUntil: "2026-12-20" }), null);
  assert.equal(ask({ snoozeUntil: "2026-12-19" }), "backup");
  assert.equal(ask({ snoozeUntil: "garbage" }), "backup");
});

test("feedbackLink accepts only a plain https address", () => {
  assert.equal(C.feedbackLink("https://forms.gle/abc123"), "https://forms.gle/abc123");
  assert.equal(C.feedbackLink("  https://forms.gle/abc123 "), "https://forms.gle/abc123");
  for (const bad of ["", null, undefined, 5, "http://x.com", "javascript:alert(1)", "data:text/html,hi", "//evil.com", "forms.gle/abc", "https://", "https://a b.com"]) assert.equal(C.feedbackLink(bad), null, String(bad));
});
