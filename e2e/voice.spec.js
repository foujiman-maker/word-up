// Recorded voice (data/audio, Kokoro): every word and sentence plays its recording; the device voice is only a fallback.
const { test, expect } = require("@playwright/test");

// Record what plays instead of making sound. hold: the clip never ends by itself. fail: play() is refused.
// stall: the clip never starts (slow network). errorEvent: the clip fails while loading.
const fakeAudio = (page, { hold = false, fail = false, stall = false, errorEvent = false } = {}) => page.addInitScript(({ hold, fail, stall, errorEvent }) => {
  window.__played = []; window.__said = []; window.__paused = 0;
  HTMLMediaElement.prototype.play = function () {
    if (fail) return Promise.reject(new Error("NotAllowedError"));
    const mine = this.src.startsWith("blob:");
    window.__played.push({ src: mine ? "mine" : this.src, rate: this.playbackRate, at: performance.now() });
    if (!mine) window.__voiceEl = this;
    if (errorEvent && !mine) { setTimeout(() => this.dispatchEvent(new Event("error")), 10); return Promise.resolve(); }
    if (!stall) setTimeout(() => this.dispatchEvent(new Event("playing")), 5);
    if (!hold && !stall) setTimeout(() => this.dispatchEvent(new Event("ended")), 60);
    return Promise.resolve();
  };
  navigator.mediaDevices.getUserMedia = async () => ({ getTracks: () => [{ stop() {} }] });
  HTMLMediaElement.prototype.pause = function () { window.__paused++; };
  if (window.speechSynthesis) {
    speechSynthesis.getVoices = () => [];
    speechSynthesis.speak = u => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 10); };
    speechSynthesis.cancel = () => {};
  }
  window.MediaRecorder = class {
    constructor() { this.state = "inactive"; }
    start() { this.state = "recording"; }
    stop() { if (this.state === "inactive") return; this.state = "inactive";
      setTimeout(() => { this.ondataavailable && this.ondataavailable({ data: new Blob(["x"], { type: "audio/webm" }) }); this.onstop && this.onstop(); }, 20); }
  };
  window.SpeechRecognition = class { constructor() { window.__rec = this; } start() {} stop() {} abort() {} };
}, { hold, fail, stall, errorEvent });

async function open(page) {
  const index = page.waitForResponse(r => r.url().endsWith("/data/audio/index.json"));
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
  await index;
  await page.locator("#welSkip").click();
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await expect(page.locator("#spWord")).toHaveText("hello");
}

test("ฟังเสียง plays the word's recording, not the device voice; ฟังช้าๆ plays it slower", async ({ page }) => {
  await fakeAudio(page);
  await open(page);
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__played.length)).toBe(1);
  const [p] = await page.evaluate(() => window.__played);
  expect(p.src).toMatch(/\/data\/audio\/w\d+\.mp3\?v=/);   // versioned: another voice gets new URLs
  expect(p.rate).toBeCloseTo(1, 2);
  expect(await page.evaluate(() => window.__said)).toEqual([]);

  await page.locator("#spSlow").click();
  await expect.poll(() => page.evaluate(() => window.__played.length)).toBe(2);
  expect((await page.evaluate(() => window.__played))[1].rate).toBeCloseTo(.55 / .9, 2);
});

test("a sentence plays its own recording", async ({ page }) => {
  await fakeAudio(page);
  await open(page);
  await page.getByRole("tab", { name: "หน้าหลัก" }).click();
  await page.locator("#homePhrases").click();
  await page.locator("#phList .phr-row").first().click();
  await page.locator("#phList .phr-sent").first().click();
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__played.map(p => p.src.split("/").pop().split("?")[0]))).toEqual(["p1.mp3"]);
});

test("no recordings (e.g. offline before first use) → the device voice reads it", async ({ page }) => {
  await fakeAudio(page);
  await page.route("**/data/audio/index.json", r => r.fulfill({ status: 404, body: "" }));
  await open(page);
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__said)).toEqual(["hello"]);
  expect(await page.evaluate(() => window.__played.length)).toBe(0);
});

test("a recording that cannot play → the device voice reads it", async ({ page }) => {
  await fakeAudio(page, { fail: true });
  await open(page);
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__said)).toEqual(["hello"]);
});

test("pressing the mic stops the recording so it never ends up in the take", async ({ page }) => {
  await fakeAudio(page, { hold: true });
  await open(page);
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__played.length)).toBe(1);
  const before = await page.evaluate(() => window.__paused);
  await page.locator("#spMic").click();
  expect(await page.evaluate(() => window.__paused)).toBeGreaterThan(before);
});

test("offline → the device voice reads it at once, inside the tap", async ({ page, context }) => {
  await fakeAudio(page);
  await open(page);
  await context.setOffline(true);
  await page.locator("#spPlay").click();
  expect(await page.evaluate(() => window.__said)).toEqual(["hello"]);
  expect(await page.evaluate(() => window.__played.length)).toBe(0);
  await context.setOffline(false);
});

test("a clip that never starts (stalled network) → the device voice after a short wait", async ({ page }) => {
  await fakeAudio(page, { stall: true });
  await open(page);
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__said), { timeout: 6000 }).toEqual(["hello"]);
});

test("a clip that fails while loading → the device voice", async ({ page }) => {
  await fakeAudio(page, { errorEvent: true });
  await open(page);
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__said)).toEqual(["hello"]);
});

test("after the mic stops a clip, its late error does not start the device voice", async ({ page }) => {
  await fakeAudio(page, { hold: true });
  await open(page);
  await page.locator("#spPlay").click();
  await expect.poll(() => page.evaluate(() => window.__played.length)).toBe(1);
  await page.locator("#spMic").click();
  await page.evaluate(() => { window.__voiceEl.dispatchEvent(new Event("error")); window.__voiceEl.dispatchEvent(new Event("ended")); });
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__said)).toEqual([]);
});

test("🔁 compare: the recording plays first, the learner's take only after it ends", async ({ page }) => {
  await fakeAudio(page);
  await open(page);
  await page.locator("#spMic").click();
  await page.evaluate(() => { const r = window.__rec; r.onresult({ results: [[{ transcript: "hello", confidence: .95 }]] }); r.onend(); });
  await expect(page.locator("#spMine")).toBeVisible();
  await page.evaluate(() => { window.__played = []; });
  await page.locator("#spCompare").click();
  await expect.poll(() => page.evaluate(() => window.__played.map(p => p.src === "mine" ? "mine" : "model"))).toEqual(["model", "mine"]);
  const [a, b] = await page.evaluate(() => window.__played.map(p => p.at));
  expect(b - a).toBeGreaterThanOrEqual(50);   // waited for the model clip's "ended"
});

test("a right answer in the climb reads the word aloud; a wrong one stays quiet", async ({ page }) => {
  const { answerCorrectly, answerWrongly } = require("./helpers");
  await fakeAudio(page);
  const index = page.waitForResponse(r => r.url().endsWith("/data/audio/index.json"));
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
  await index;
  await page.locator("#welSkip").click();
  await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
  await page.locator("#climbGo").click();
  const quiz = page.locator("#quiz"), n = () => page.evaluate(() => window.__played.length);
  await answerCorrectly(page, quiz);
  await expect.poll(n).toBe(1);
  expect((await page.evaluate(() => window.__played))[0].src).toMatch(/\/data\/audio\/w\d+\.mp3/);
  await quiz.locator(".qnext button").click();
  await answerWrongly(page, quiz);
  await page.waitForTimeout(300);
  expect(await n()).toBe(1);
});

test("clips of the next cards are fetched ahead, so flipping reads at once", async ({ page }) => {
  await fakeAudio(page);
  const clips = [];
  page.on("request", r => { const m = r.url().match(/\/data\/audio\/(w\d+)\.mp3/); if (m) clips.push(m[1]); });
  const index = page.waitForResponse(r => r.url().endsWith("/data/audio/index.json"));
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
  await index;
  await page.locator("#welSkip").click();
  await page.locator("#homeGo").click();
  await page.locator("#stCards").click();
  await expect(page.locator("#cardPos")).toHaveText("บัตรที่ 1 จาก 10");
  await expect.poll(() => new Set(clips).size, { timeout: 4000 }).toBeGreaterThanOrEqual(3);
});
