// The speech-check mic also records the learner; "ฟังเสียงฉัน" replays that take. The take never outlives its word.
const { test, expect } = require("@playwright/test");
const { openWelcomed, readState } = require("./helpers");

// Fake mic, recorder, recogniser and audio player the test can drive and inspect.
// Like real browsers, recorder events arrive a moment after stop(). hold: getUserMedia waits for window.__grant().
const fakeMic = (page, { deny = false, noRecorder = false, noSR = false, hold = false } = {}) => page.addInitScript(({ deny, noRecorder, noSR, hold }) => {
  window.__t = { gum: 0, stopped: 0, recStopped: 0, recStarts: 0, played: [], revoked: 0, sr: 0 };
  navigator.mediaDevices.getUserMedia = async () => {
    window.__t.gum++;
    if (deny) { const e = new Error("denied"); e.name = "NotAllowedError"; throw e; }
    if (hold) await new Promise(r => { window.__grant = r; });
    return { getTracks: () => [{ stop() { window.__t.stopped++; } }] };
  };
  if (noRecorder) window.MediaRecorder = undefined;
  else window.MediaRecorder = class {
    constructor() { this.state = "inactive"; }
    start() { this.state = "recording"; window.__t.recStarts++; }
    stop() {
      if (this.state === "inactive") return;
      this.state = "inactive"; window.__t.recStopped++;
      setTimeout(() => {
        this.ondataavailable && this.ondataavailable({ data: new Blob(["x"], { type: "audio/webm" }) });
        this.onstop && this.onstop();
      }, 200);
    }
  };
  const rv = URL.revokeObjectURL.bind(URL);
  URL.revokeObjectURL = u => { window.__t.revoked++; rv(u); };
  HTMLMediaElement.prototype.play = function () { window.__t.played.push(this.src.startsWith("blob:") ? "mine" : this.src); return Promise.resolve(); };
  if (noSR) { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; }
  else window.SpeechRecognition = class {
    constructor() { window.__t.sr++; window.__rec = this; this.stopped = false; this.aborted = false; }
    start() {} stop() { this.stopped = true; } abort() { this.aborted = true; }
  };
}, { deny, noRecorder, noSR, hold });

const T = page => page.evaluate(() => window.__t);
const toSpeak = page => page.getByRole("tab", { name: "ฟัง-พูด" }).click();
const srEnd = page => page.evaluate(() => { const r = window.__rec; r.onend && r.onend(); });
const recording = page => expect.poll(() => page.evaluate(() => window.__t.recStarts));

test("the mic checks and records at once; the take plays back; no XP from recording", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await expect(page.locator("#spRec")).toHaveCount(0);   // no separate record button
  const before = await readState(page);
  await page.locator("#spMic").click();
  await recording(page).toBe(1);
  expect((await T(page)).sr).toBe(1);
  await srEnd(page);   // the recogniser finished without hearing the word
  expect((await T(page)).stopped).toBe(1);
  await expect(page.locator("#spMine")).toBeVisible();
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
  await page.locator("#spMinePlay").click();
  expect((await T(page)).played).toEqual(["mine"]);
  const after = await readState(page);
  expect(after.xp).toBe(before.xp);
  expect(after.spoken).toEqual(before.spoken);
});

test("a recognised word passes once and the take is still kept", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  const word = (await page.locator("#spWord").innerText()).trim();
  await page.locator("#spMic").click();
  await recording(page).toBe(1);
  await page.evaluate(w => { const r = window.__rec; r.onresult({ results: [[{ transcript: w }]] }); r.onend(); }, word);
  await expect(page.locator("#spFb")).toContainText("บันทึกแล้ว");
  await expect(page.locator("#spMine")).toBeVisible();
  expect(Object.keys((await readState(page)).spoken)).toHaveLength(1);
});

test("a second press stops listening and recording", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await recording(page).toBe(1);
  await page.locator("#spMic").click();
  const t = await T(page);
  expect(t.sr).toBe(1);
  expect(t.stopped).toBe(1);
  expect(await page.evaluate(() => window.__rec.stopped || window.__rec.aborted)).toBe(true);
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
  await expect(page.locator("#spMine")).toBeVisible();
});

test("no speech check in this browser: the mic still records, stops after 5 s, self-check shows", async ({ page }) => {
  await page.clock.install();
  await fakeMic(page, { noSR: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await recording(page).toBe(1);
  await expect(page.locator("#spMic")).toHaveClass(/live/);
  await expect(page.locator("#spSelf")).toBeVisible();
  await page.clock.runFor(5500);
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
  await expect(page.locator("#spMine")).toBeVisible();
  expect((await T(page)).stopped).toBe(1);
});

test("the take is dropped on the next word, and leaving mid-round keeps nothing", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click(); await recording(page).toBe(1); await srEnd(page);
  await expect(page.locator("#spMine")).toBeVisible();
  await page.locator("#spNext").click();
  await expect(page.locator("#spMine")).toBeHidden();
  expect((await T(page)).revoked).toBe(1);

  await page.locator("#spMic").click(); await recording(page).toBe(2);
  await page.getByRole("tab", { name: "สถิติ" }).click();
  expect((await T(page)).stopped).toBe(2);
  await page.waitForTimeout(400);
  await toSpeak(page);
  await expect(page.locator("#spMine")).toBeHidden();
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
});

test("stopping while the mic permission is pending: the late stream is released", async ({ page }) => {
  await fakeMic(page, { hold: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await expect.poll(() => page.evaluate(() => typeof window.__grant)).toBe("function");
  await page.locator("#spMic").click();
  await page.evaluate(() => window.__grant());
  await page.waitForTimeout(100);
  const t = await T(page);
  expect(t.recStarts).toBe(0);
  expect(t.stopped).toBe(1);
});

test("recording refused: the speech check still runs and no take is offered", async ({ page }) => {
  await fakeMic(page, { deny: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  expect((await T(page)).sr).toBe(1);
  await srEnd(page);
  await expect(page.locator("#spMine")).toBeHidden();
});

test("recording refused and no speech check: explains the mic permission", async ({ page }) => {
  await fakeMic(page, { deny: true, noSR: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await expect(page.locator("#spFb")).toContainText("ยังไม่ได้อนุญาตไมโครโฟน");
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
});

test("compare plays the model voice, then the learner's take", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click(); await recording(page).toBe(1); await srEnd(page);
  await expect(page.locator("#spMine")).toBeVisible();
  await page.evaluate(() => { window.__said = 0; speechSynthesis.speak = u => { window.__said++; setTimeout(() => u.onend && u.onend(), 10); }; });
  await page.locator("#spCompare").click();
  await expect.poll(() => page.evaluate(() => window.__t.played)).toEqual(["mine"]);
  expect(await page.evaluate(() => window.__said)).toBe(1);
});

test("another sound interrupts compare: the take does not play over it", async ({ page }) => {
  await page.clock.install();
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click(); await recording(page).toBe(1); await srEnd(page);
  await page.clock.runFor(300);
  await expect(page.locator("#spMine")).toBeVisible();
  await page.evaluate(() => { let cur = null; speechSynthesis.speak = u => { cur = u; }; speechSynthesis.cancel = () => { if (cur) { const c = cur; cur = null; c.onerror && c.onerror({ error: "interrupted" }); } }; });
  await page.locator("#spCompare").click();
  await page.locator("#spPlay").click();
  await page.clock.runFor(10000);
  expect((await T(page)).played).toEqual([]);
});

test("switching away from the app mid-round turns the mic off", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click(); await recording(page).toBe(1);
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  expect((await T(page)).stopped).toBe(1);
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
});

test("no recorder: the speech check works as before and no take is offered", async ({ page }) => {
  await fakeMic(page, { noRecorder: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  expect((await T(page)).sr).toBe(1);
  await srEnd(page);
  await expect(page.locator("#spMine")).toBeHidden();
  expect((await T(page)).gum).toBe(0);
});

test("speech check blocked but recording works: the round keeps recording and offers the take", async ({ page }) => {
  await page.clock.install();
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await recording(page).toBe(1);
  await page.evaluate(() => { const r = window.__rec; r.onerror({ error: "not-allowed" }); r.onend(); });
  await expect(page.locator("#spMic")).toHaveClass(/live/);
  await expect(page.locator("#spSelf")).toBeVisible();
  await page.clock.runFor(5500);
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
  await expect(page.locator("#spMine")).toBeVisible();
});

test("pressing stop right after speaking still grades what was said", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  const word = (await page.locator("#spWord").innerText()).trim();
  await page.locator("#spMic").click(); await recording(page).toBe(1);
  await page.locator("#spMic").click();   // stop: the recogniser still sends its final result
  await page.evaluate(w => { const r = window.__rec; r.onresult({ results: [[{ transcript: w }]] }); r.onend(); }, word);
  await expect(page.locator("#spFb")).toContainText("บันทึกแล้ว");
  expect(Object.keys((await readState(page)).spoken)).toHaveLength(1);
  await expect(page.locator("#spMine")).toBeVisible();
});

test("the result stops the recording before the app's own chime plays", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click(); await recording(page).toBe(1);
  await page.evaluate(() => window.__rec.onresult({ results: [[{ transcript: "banana" }]] }));
  expect((await T(page)).recStopped).toBe(1);
});

test("the 5 s cap and the recogniser ending together keep the take", async ({ page }) => {
  await page.clock.install();
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click(); await recording(page).toBe(1);
  await page.clock.runFor(5100);   // cap reached; the take's stop event is still on its way
  await srEnd(page);
  await page.clock.runFor(500);
  await expect(page.locator("#spMine")).toBeVisible();
});

test("record-only round that cannot start recording does not stay live", async ({ page }) => {
  await fakeMic(page, { noSR: true });
  await page.addInitScript(() => { window.MediaRecorder = class { constructor() { throw new Error("no codec"); } }; });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
  await expect(page.locator("#spFb")).toContainText("อัดเสียงในเครื่องนี้ไม่ได้");
});

test("try again starts a new take instead of replaying the model voice", async ({ page }) => {
  await page.clock.install();
  await fakeMic(page, { noSR: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await recording(page).toBe(1);
  await page.clock.runFor(5500);
  await expect(page.locator("#spMic")).not.toHaveClass(/live/);
  const played = (await T(page)).played.length;
  await page.locator("#spAgain").click();
  await recording(page).toBe(2);
  await expect(page.locator("#spMic")).toHaveClass(/live/);
  expect((await T(page)).played.length).toBe(played);   // no model voice
});

test("no mic at all: the button says it only listens again, and why the mic is off", async ({ page }) => {
  await fakeMic(page, { noSR: true, noRecorder: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spMic").click();
  await expect(page.locator("#spSelf")).toBeVisible();
  await expect(page.locator("#spAgain")).toHaveText(/ฟังอีกครั้ง/);
  await expect(page.locator("#spFb")).toContainText("ไมค์");
});

test("no speech check: a visible notice says why there are no stars and what to do instead", async ({ page }) => {
  await fakeMic(page, { noSR: true });
  await openWelcomed(page);
  await toSpeak(page);
  const note = page.locator("#spNoScore");
  await expect(note).toBeVisible();
  await expect(note).toContainText("ให้คะแนนอัตโนมัติไม่ได้");
  await expect(note).toContainText("iPhone");
  await expect(note).toContainText("Chrome");
  await expect(page.locator("#spSelf")).toBeVisible();   // self-check stays available
});

test("with a speech check there is no such notice", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await toSpeak(page);
  await expect(page.locator("#spNoScore")).toBeHidden();
});
