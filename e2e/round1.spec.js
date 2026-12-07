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

const inDialog = (page, sel) => page.evaluate(s => document.querySelector(s).contains(document.activeElement), sel);

test("share panel works with the keyboard", async ({ page }) => {
  await openWelcomed(page);
  await page.getByRole("tab", { name: "สถิติ" }).click();
  await page.locator("#openShare").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#shareSheet")).toBeVisible();
  expect(await inDialog(page, "#shareSheet")).toBe(true);
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  // the trap moves between real controls (an svg <use href> is not one)
  await page.locator("#shareGo").focus();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement !== document.body)).toBe(true);
  await page.locator("#nick").focus();
  await page.keyboard.press("Shift+Tab");
  await expect(page.locator("#nick")).not.toBeFocused();
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  expect(await inDialog(page, "#shareSheet")).toBe(true);
  await page.keyboard.press("Shift+Tab");
  expect(await inDialog(page, "#shareSheet")).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#shareSheet")).toBeHidden();
  await expect(page.locator("#openShare")).toBeFocused();
  await expect(page.locator("main")).not.toHaveAttribute("inert", /.*/);
});

test("confirm sheets: skip-level and reset work by keyboard", async ({ page }) => {
  await openWelcomed(page);
  await page.getByRole("tab", { name: "บทเรียน" }).click();
  const skip = page.locator("#pathBody .skip-btn").first();
  await skip.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: /สอบข้ามระดับ/ })).toBeVisible();
  expect(await inDialog(page, "#sheet")).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(skip).toBeFocused();

  // reset: Tab to "ยกเลิก" and press Enter — nothing is erased
  await page.locator("#homeGo").count();
  await page.locator("#openSettings").click();
  await page.locator("#setReset").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sheet")).toBeVisible();
  await expect(page.locator("#rsNo")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#sheet")).toBeHidden();
  await expect(page.locator("#setReset")).toBeFocused();
  expect((await readState(page)).welcomed).toBe(true);
});

test("welcome is a named dialog; Escape keeps it, skip closes it", async ({ page }) => {
  const { openFresh } = require("./helpers");
  await openFresh(page);
  await expect(page.getByRole("dialog", { name: "ยินดีต้อนรับสู่ Word Up" })).toBeVisible();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await expect(page.locator("#welNext")).toBeFocused();   // panel 1 has an svg logo before the button
  await page.keyboard.press("Tab");
  await expect(page.locator("#welSkip")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("#welcome")).toBeVisible();
  await page.locator("#welSkip").click();
  await expect(page.locator("#welcome")).toBeHidden();
  await expect(page.locator("main")).not.toHaveAttribute("inert", /.*/);
});

test("reduced motion: mic and welcome dots keep their state without animating", async ({ page }) => {
  // playwright.config sets reducedMotion: "reduce"
  await fakeMic(page);
  const { openFresh } = require("./helpers");
  await openFresh(page);
  const dotT = await page.evaluate(() => getComputedStyle(document.querySelector("#welcome .dots i")).transitionDuration);
  expect(dotT).toBe("0s");
  await page.locator("#welSkip").click();
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await page.locator("#spMic").click();
  await expect(page.locator("#spMicLabel")).toHaveText("กำลังฟัง… พูดเลย");
  await expect(page.locator("#spMic")).toHaveClass(/live/);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("#spMic")).animationName)).toBe("none");
  // the climb timer bar is drawn without easing
  const qt = await page.evaluate(() => { const i = document.createElement("i"); const d = document.createElement("div"); d.className = "qtimer"; d.append(i); document.body.append(d); const t = getComputedStyle(i).transitionDuration; d.remove(); return t; });
  expect(qt).toBe("0s");
});

test("sound off, vibration on survives reload; pronunciation still plays", async ({ page }) => {
  await page.addInitScript(() => {
    window.__vib = 0; window.__say = 0;
    navigator.vibrate = () => { window.__vib++; return true; };
    if (window.speechSynthesis) {
      const ss = window.speechSynthesis;
      ss.getVoices = () => [];   // no real voice object can be faked; speak() still calls speechSynthesis.speak
      ss.speak = () => { window.__say++; };
      ss.cancel = () => {};
    }
  });
  await openWelcomed(page);
  await page.locator("#openSettings").click();
  await page.locator('label[for="setSound"]').click();
  await expect(page.locator("#setSound")).not.toBeChecked();
  await expect(page.locator("#setVibrate")).toBeChecked();
  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await page.locator("#openSettings").click();
  await expect(page.locator("#setSound")).not.toBeChecked();
  await expect(page.locator("#setVibrate")).toBeChecked();
  await page.locator("#closeSettings").click();

  await page.locator("#homeGo").click();
  await page.locator("#stCards").click();
  // openWelcomed's quiet-speech stub runs after ours and replaces speak(); count calls from here on
  await page.evaluate(() => { window.__say = 0; speechSynthesis.speak = () => { window.__say++; }; });
  await page.locator("#cSpeak").click();
  expect(await page.evaluate(() => window.__say)).toBeGreaterThan(0);
  const v0 = await page.evaluate(() => window.__vib);
  await page.locator("#cYes").click();   // a correct tap does not vibrate
  expect(await page.evaluate(() => window.__vib)).toBe(v0);
  await page.locator("#cNo").click();    // a miss does
  expect(await page.evaluate(() => window.__vib)).toBe(v0 + 1);
});
