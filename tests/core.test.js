const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");
const W = [0, 1, 2, 3].map(id => ({ id }));

test("migrate(null) gives a fresh state", () => {
  const s = C.migrate(null);
  assert.equal(s.xp, 0);
  assert.equal(s.welcomed, false);
  assert.deepEqual(s.box, {});
  assert.deepEqual(s.days, {});
  assert.deepEqual(s.spoken, {});
  assert.equal(s.lastCelebrated, null);
});
test("migrate on invalid JSON gives a fresh state", () => {
  assert.equal(C.migrate("{bad").xp, 0);
});
test("migrate drops the seeded sample state", () => {
  const s = C.migrate(JSON.stringify({ box: { 1: 3 }, days: {}, xp: 430, sample: true }));
  assert.equal(s.xp, 0);
  assert.deepEqual(s.box, {});
});
test("migrate keeps real progress and fills missing fields", () => {
  const s = C.migrate(JSON.stringify({ box: { 1: 3 }, xp: 50 }));
  assert.equal(s.box[1], 3);
  assert.equal(s.xp, 50);
  assert.deepEqual(s.days, {});
  assert.deepEqual(s.spoken, {});
});
test("rateBox clamps between 0 and 5", () => {
  assert.equal(C.rateBox(5, true), 5);
  assert.equal(C.rateBox(0, false), 0);
  assert.equal(C.rateBox(2, true), 3);
  assert.equal(C.rateBox(2, false), 1);
});
test("streak counts consecutive days ending today or yesterday", () => {
  const d = new Date(2026, 11, 5);
  assert.equal(C.streak({ "2026-12-04": 3, "2026-12-05": 1 }, d), 2);
  assert.equal(C.streak({ "2026-12-04": 3 }, d), 1);
  assert.equal(C.streak({}, d), 0);
});
test("sim scores pronunciation similarity", () => {
  assert.equal(C.sim("Hello!", "hello"), 1);
  assert.ok(C.sim("helo", "hello") >= 0.8);
  assert.ok(C.sim("cat", "hello") < 0.8);
});
test("goalProgress is capped at 1", () => {
  assert.equal(C.goalProgress(25, 20), 1);
  assert.equal(C.goalProgress(5, 20), 0.25);
});
test("shouldCelebrate fires once per day when the goal is reached", () => {
  const d = new Date(2026, 11, 5);
  assert.equal(C.shouldCelebrate({ lastCelebrated: null }, 20, 20, d), true);
  assert.equal(C.shouldCelebrate({ lastCelebrated: C.dkey(d) }, 25, 20, d), false);
  assert.equal(C.shouldCelebrate({ lastCelebrated: null }, 19, 20, d), false);
});
test("loadSettings validates each field", () => {
  const s = C.loadSettings('{"goal":15,"rate":"fast"}');
  assert.equal(s.goal, 20);
  assert.equal(s.rate, "fast");
  assert.deepEqual(C.loadSettings(null), C.defaultSettings());
  assert.deepEqual(C.loadSettings("{bad"), C.defaultSettings());
});
test("RATES map speed names to speech rates", () => {
  assert.deepEqual(C.RATES, { slow: 0.6, normal: 0.9, fast: 1.1 });
});
test("mastered counts words at box 4 or above", () => {
  assert.equal(C.mastered({ box: { 0: 4, 1: 5, 2: 3 } }, W), 2);
});

test("quizTypes drops listening questions when the phone cannot speak", () => {
  assert.deepEqual(C.quizTypes(true), ["en2th", "th2en", "listen", "blank"]);
  assert.ok(!C.quizTypes(false).includes("listen"));
  assert.equal(C.quizTypes(false).length, 4);
});

test("platformHint recognises installed, Android, iPhone, in-app browsers and others", () => {
  const ios = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
  const lineIos = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari Line/13.20.0";
  const lineAndroid = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Line/13.20.0";
  const fb = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) [FBAN/FBIOS;FBAV/440.0]";
  assert.equal(C.platformHint({ ua: ios, standalone: true, canPrompt: false }), "installed");
  assert.equal(C.platformHint({ ua: lineIos, standalone: false, canPrompt: false }), "inapp");
  assert.equal(C.platformHint({ ua: lineAndroid, standalone: false, canPrompt: true }), "inapp");
  assert.equal(C.platformHint({ ua: fb, standalone: false, canPrompt: false }), "inapp");
  assert.equal(C.platformHint({ ua: lineAndroid.replace(" Line/13.20.0", ""), standalone: false, canPrompt: true }), "android");
  assert.equal(C.platformHint({ ua: ios, standalone: false, canPrompt: false }), "ios");
  assert.equal(C.platformHint({ ua: "Mozilla/5.0 (Windows NT 10.0) Chrome/120", standalone: false, canPrompt: false }), "none");
});

test("platformHint treats the TikTok in-app browser as in-app", () => {
  const ttAndroid = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 trill_330004 BytedanceWebview/d8a21c6";
  const ttIos = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 musical_ly_33.0.0 JsSdk/2.0 NetType/WIFI Channel/App Store";
  assert.equal(C.platformHint({ ua: ttAndroid, standalone: false, canPrompt: true }), "inapp");
  assert.equal(C.platformHint({ ua: ttIos, standalone: false, canPrompt: false }), "inapp");
});

test("loadSettings: vibrate follows the old sound value when missing", () => {
  assert.equal(C.loadSettings('{"sound":false}').vibrate, false);
  assert.equal(C.loadSettings('{"sound":true}').vibrate, true);
  assert.equal(C.loadSettings('{"sound":true,"vibrate":false}').vibrate, false);
  assert.equal(C.loadSettings('{"sound":false,"vibrate":"x"}').vibrate, false);
  assert.equal(C.loadSettings('{"vibrate":"x"}').vibrate, true);
  assert.equal(C.defaultSettings().vibrate, true);
});
