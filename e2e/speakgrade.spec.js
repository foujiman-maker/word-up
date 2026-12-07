// Speaking grade on screen: stars, and the wrong sound named with a Thai tip.
const { test, expect } = require("@playwright/test");
const { openWelcomed, readState } = require("./helpers");

const fakeSR = page => page.addInitScript(() => {
  window.MediaRecorder = undefined;   // grading only
  window.SpeechRecognition = class { constructor() { window.__rec = this; } start() {} stop() {} abort() {} };
});
const say = (page, alts) => page.evaluate(alts => {
  const r = window.__rec;
  r.onresult({ results: [alts.map(([transcript, confidence]) => ({ transcript, confidence }))] });
  r.onend();
}, alts);
async function ready(page) {
  await fakeSR(page);
  const loaded = page.waitForResponse(r => r.url().includes("phones.json"));
  await openWelcomed(page);
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await loaded;
  await expect(page.locator("#spWord")).toHaveText("hello");
}

test("clear and sure: 3 stars and the word is recorded", async ({ page }) => {
  await ready(page);
  await page.locator("#spMic").click();
  await say(page, [["hello", .95]]);
  await expect(page.getByRole("img", { name: "3 ดาว" })).toBeVisible();
  await expect(page.locator("#spFb")).toContainText("บันทึกแล้ว");
  expect(Object.keys((await readState(page)).spoken)).toHaveLength(1);
});

test("passed but unsure: 2 stars, still recorded", async ({ page }) => {
  await ready(page);
  await page.locator("#spMic").click();
  await say(page, [["hello", .4]]);
  await expect(page.getByRole("img", { name: "2 ดาว" })).toBeVisible();
  expect(Object.keys((await readState(page)).spoken)).toHaveLength(1);
});

test("another word heard: 1 star, the wrong sound and a tip; nothing recorded", async ({ page }) => {
  await ready(page);
  await page.locator("#spMic").click();
  await say(page, [["yellow", .9]]);
  await expect(page.getByRole("img", { name: "1 ดาว" })).toBeVisible();
  await expect(page.locator("#spFb")).toContainText('เสียง "h" ออกเป็น "y"');
  await expect(page.locator("#spHeard")).toContainText("yellow");
  expect(Object.keys((await readState(page)).spoken)).toHaveLength(0);
});
