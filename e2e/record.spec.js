// Self-record on the speaking page: record, replay, compare; the clip never outlives its word.
const { test, expect } = require("@playwright/test");
const { openWelcomed, readState } = require("./helpers");

// Fake mic + recorder + audio player the test can inspect.
const fakeRecorder = (page, { deny = false, noRecorder = false } = {}) => page.addInitScript(({ deny, noRecorder }) => {
  window.__t = { gum: 0, stopped: 0, recStopped: 0, played: [], revoked: 0, sr: 0 };
  navigator.mediaDevices.getUserMedia = async () => {
    window.__t.gum++;
    if (deny) { const e = new Error("denied"); e.name = "NotAllowedError"; throw e; }
    return { getTracks: () => [{ stop() { window.__t.stopped++; } }] };
  };
  if (noRecorder) { delete window.MediaRecorder; window.MediaRecorder = undefined; }
  else window.MediaRecorder = class {
    constructor(stream) { this.stream = stream; this.state = "inactive"; }
    start() { this.state = "recording"; }
    stop() {
      if (this.state === "inactive") return;
      this.state = "inactive"; window.__t.recStopped++;
      this.ondataavailable && this.ondataavailable({ data: new Blob(["x"], { type: "audio/webm" }) });
      this.onstop && this.onstop();
    }
  };
  const rv = URL.revokeObjectURL.bind(URL);
  URL.revokeObjectURL = u => { window.__t.revoked++; rv(u); };
  HTMLMediaElement.prototype.play = function () { window.__t.played.push(this.src.startsWith("blob:") ? "mine" : this.src); return Promise.resolve(); };
  window.SpeechRecognition = class { constructor() { window.__t.sr++; } start() {} stop() {} abort() {} };
}, { deny, noRecorder });

const T = page => page.evaluate(() => window.__t);
const toSpeak = page => page.getByRole("tab", { name: "ฟัง-พูด" }).click();

test("record, stop, replay: no XP, mic released", async ({ page }) => {
  await fakeRecorder(page);
  await openWelcomed(page);
  await toSpeak(page);
  const before = await readState(page);
  const rec = page.locator("#spRec");
  await expect(rec).toHaveText(/อัดเสียงตัวเอง/);
  await rec.click();
  await expect(rec).toHaveAttribute("aria-pressed", "true");
  await expect(rec).toHaveText(/หยุดอัด/);
  await rec.click();
  await expect(rec).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#spMine")).toBeVisible();
  expect((await T(page)).stopped).toBe(1);
  await page.locator("#spMinePlay").click();
  expect((await T(page)).played).toEqual(["mine"]);
  const after = await readState(page);
  expect(after.xp).toBe(before.xp);
  expect(after.spoken).toEqual(before.spoken);
});

test("recording stops by itself after 5 seconds", async ({ page }) => {
  await page.clock.install();
  await fakeRecorder(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spRec").click();
  await page.clock.runFor(2000);
  await expect(page.locator("#spRec")).toHaveText(/0:02/);
  await page.clock.runFor(3500);
  await expect(page.locator("#spRec")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#spMine")).toBeVisible();
  expect((await T(page)).stopped).toBe(1);
});

test("the clip is dropped on the next word and when leaving", async ({ page }) => {
  await fakeRecorder(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spRec").click(); await page.locator("#spRec").click();
  await expect(page.locator("#spMine")).toBeVisible();
  await page.locator("#spNext").click();
  await expect(page.locator("#spMine")).toBeHidden();
  expect((await T(page)).revoked).toBe(1);

  // leaving mid-recording stops the mic and keeps nothing
  await page.locator("#spRec").click();
  await page.getByRole("tab", { name: "สถิติ" }).click();
  expect((await T(page)).stopped).toBe(2);
  await toSpeak(page);
  await expect(page.locator("#spMine")).toBeHidden();
  await expect(page.locator("#spRec")).toHaveAttribute("aria-pressed", "false");
});

test("denied mic permission explains what to do", async ({ page }) => {
  await fakeRecorder(page, { deny: true });
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spRec").click();
  await expect(page.locator("#spFb")).toContainText("ยังไม่ได้อนุญาตไมโครโฟน");
  await expect(page.locator("#spRec")).toHaveAttribute("aria-pressed", "false");
});

test("the speech-check mic stops a recording first", async ({ page }) => {
  await fakeRecorder(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spRec").click();
  await expect(page.locator("#spRec")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#spMic").click();
  const t = await T(page);
  expect(t.recStopped).toBe(1);
  expect(t.stopped).toBe(1);
  expect(t.sr).toBe(1);
  await expect(page.locator("#spRec")).toHaveAttribute("aria-pressed", "false");
});

test("compare plays the model voice, then the learner's clip", async ({ page }) => {
  await fakeRecorder(page);
  await openWelcomed(page);
  await toSpeak(page);
  await page.locator("#spRec").click(); await page.locator("#spRec").click();
  // model voice ends right away
  await page.evaluate(() => { window.__said = 0; speechSynthesis.speak = u => { window.__said++; setTimeout(() => u.onend && u.onend(), 10); }; });
  await page.locator("#spCompare").click();
  await expect.poll(() => page.evaluate(() => window.__t.played)).toEqual(["mine"]);
  expect(await page.evaluate(() => window.__said)).toBe(1);
});

test("no recorder in this browser: the controls are hidden", async ({ page }) => {
  await fakeRecorder(page, { noRecorder: true });
  await openWelcomed(page);
  await toSpeak(page);
  await expect(page.locator("#spWord")).toBeVisible();
  await expect(page.locator("#spRecBox")).toBeHidden();
});
