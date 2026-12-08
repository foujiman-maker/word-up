// Recorded voice (data/audio, Kokoro): every word and sentence plays its recording; the device voice is only a fallback.
const { test, expect } = require("@playwright/test");

// Record what plays instead of making sound. hold: the clip never ends by itself. fail: play() is refused.
const fakeAudio = (page, { hold = false, fail = false } = {}) => page.addInitScript(({ hold, fail }) => {
  window.__played = []; window.__said = []; window.__paused = 0;
  HTMLMediaElement.prototype.play = function () {
    if (fail) return Promise.reject(new Error("NotAllowedError"));
    window.__played.push({ src: this.src, rate: this.playbackRate });
    if (!hold) setTimeout(() => this.dispatchEvent(new Event("ended")), 20);
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function () { window.__paused++; };
  if (window.speechSynthesis) {
    speechSynthesis.getVoices = () => [];
    speechSynthesis.speak = u => { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 10); };
    speechSynthesis.cancel = () => {};
  }
  window.MediaRecorder = undefined;
  window.SpeechRecognition = class { constructor() { window.__rec = this; } start() {} stop() {} abort() {} };
}, { hold, fail });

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
  expect(p.src).toMatch(/\/data\/audio\/w\d+\.mp3$/);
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
  await expect.poll(() => page.evaluate(() => window.__played.map(p => p.src.split("/").pop()))).toEqual(["p1.mp3"]);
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
