// Round 1: learners stay in their task (settings return, speaking rounds, dialogs, motion, sound/vibration).
const { test, expect } = require("@playwright/test");
const { D, openWelcomed, readState } = require("./helpers");

const lesson1 = D.lessons.find(L => L.lesson === 1);

test("settings returns to where the learner was", async ({ page }) => {
  await openWelcomed(page);
  const open = () => page.locator("#openSettings").click(), back = () => page.locator("#closeSettings").click();

  // from the lesson view
  await page.locator("#homeGo").click();
  await expect(page.locator("#lessonBody .lhead h2")).toHaveText(`บทที่ 1 ${lesson1.title}`);
  await open(); await expect(page.locator("#v-settings")).toBeVisible();
  await page.locator('#setTheme button[data-v="dark"]').click();   // a change inside settings keeps the origin
  await back();
  await expect(page.locator("#v-lesson")).toBeVisible();
  await expect(page.locator("#lessonBody .lhead h2")).toHaveText(`บทที่ 1 ${lesson1.title}`);

  // from flashcard 3
  await page.locator("#stCards").click();
  await page.locator("#cYes").click(); await page.locator("#cYes").click();
  await expect(page.locator("#cardPos")).toHaveText("บัตรที่ 3 จาก 10");
  await open(); await back();
  await expect(page.locator("#v-cards")).toBeVisible();
  await expect(page.locator("#cardPos")).toHaveText("บัตรที่ 3 จาก 10");

  // from stats
  await page.getByRole("tab", { name: "สถิติ" }).click();
  await open(); await back();
  await expect(page.locator("#v-stats")).toBeVisible();
});

// A fake speech recogniser the test drives by hand (results arrive whenever the test says).
const fakeMic = page => page.addInitScript(() => {
  window.__recCount = 0;
  window.SpeechRecognition = class {
    constructor() { window.__recCount++; window.__rec = this; this.aborted = false; }
    start() {}
    stop() {}
    abort() { this.aborted = true; }
  };
});

test("a late speech result is not recorded for another word", async ({ page }) => {
  await fakeMic(page);
  await openWelcomed(page);
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await expect(page.locator("#spPos")).toHaveText("คำที่ 1 จาก 10");
  const wordA = (await page.locator("#spWord").innerText()).trim();

  await page.locator("#spMic").click();
  await page.locator("#spMic").click();   // a second press while listening starts nothing new
  expect(await page.evaluate(() => window.__recCount)).toBe(1);

  await page.locator("#spNext").click();   // move to word B while A is still listening
  await expect(page.locator("#spPos")).toHaveText("คำที่ 2 จาก 10");
  expect(await page.evaluate(() => window.__rec.aborted)).toBe(true);

  // A's result arrives late
  await page.evaluate(w => { const r = window.__rec; r.onresult && r.onresult({ results: [[{ transcript: w }]] }); r.onend && r.onend(); }, wordA);
  await expect(page.locator("#spFb")).toHaveText("");
  await expect(page.locator("#spHeard")).toHaveText("");
  expect(Object.keys((await readState(page)).spoken)).toHaveLength(0);

  // a fresh round on B still works
  await page.locator("#spMic").click();
  const wordB = (await page.locator("#spWord").innerText()).trim();
  await page.evaluate(w => { const r = window.__rec; r.onresult({ results: [[{ transcript: w }]] }); r.onend(); }, wordB);
  await expect(page.locator("#spFb")).toContainText("บันทึกแล้ว");
  expect(Object.keys((await readState(page)).spoken)).toHaveLength(1);
});
