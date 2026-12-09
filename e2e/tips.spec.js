// Guided tips: one hint per feature, the first time the learner reaches it.
const { test, expect } = require("@playwright/test");
const { quietSpeech, readState } = require("./helpers");

async function openWith(page, save) {
  await quietSpeech(page);
  await page.addInitScript(s => {
    localStorage.setItem("wordup-tips-test", "1");        // automated browsers skip tips unless asked
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("eng-vocab-v1", JSON.stringify(s)); sessionStorage.setItem("seeded", "1"); }
  }, Object.assign({ welcomed: true }, save));
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
}
const tip = page => page.locator("#gtip");

test("first visit: the home screen points at the first lesson, once", async ({ page }) => {
  await openWith(page, {});
  await expect(tip(page)).toBeVisible();
  await expect(tip(page)).toContainText("เริ่มจากตรงนี้");
  await expect(page.locator("#homeGo")).toHaveClass(/gt-on/);
  const a = await page.locator("#homeGo").boundingBox(), b = await tip(page).boundingBox();
  expect(b.y >= a.y + a.height - 1 || b.y + b.height <= a.y + 1).toBe(true);     // bubble does not cover what it explains
  await page.locator("#gtOk").click();
  await expect(tip(page)).toBeHidden();
  await expect(page.locator("#homeGo")).not.toHaveClass(/gt-on/);
  expect((await readState(page)).tips).toEqual({ start: true });
  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await page.waitForTimeout(1200);
  await expect(tip(page)).toBeHidden();
});

test("the first lesson chain: start -> 3 steps -> flip the card", async ({ page }) => {
  await openWith(page, {});
  await expect(tip(page)).toContainText("เริ่มจากตรงนี้");
  await page.locator("#homeGo").click();                       // tapping what the tip points at also dismisses it
  await expect(tip(page)).toContainText("3 ขั้น");
  await expect(page.locator("#stCards")).toHaveClass(/gt-on/);
  await page.locator("#stCards").click();
  await expect(tip(page)).toContainText("แตะบัตร");
  await page.locator("#card").click();
  await expect(tip(page)).toBeHidden();
  expect(Object.keys((await readState(page)).tips).sort()).toEqual(["card", "start", "steps"]);
});

test("skip all: nothing shows anywhere; 'ดูไกด์อีกครั้ง' in settings brings them back", async ({ page }) => {
  await openWith(page, {});
  await expect(tip(page)).toBeVisible();
  await page.locator("#gtSkip").click();
  await expect(tip(page)).toBeHidden();
  expect((await readState(page)).tips.off).toBe(true);
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await page.waitForTimeout(1200);
  await expect(tip(page)).toBeHidden();
  await page.getByRole("button", { name: "ตั้งค่า" }).click();
  await page.locator("#setTips").click();
  expect((await readState(page)).tips).toEqual({});
  await page.locator("#closeSettings").click();
  await expect(tip(page)).toContainText("เริ่มจากตรงนี้");
});

test("an existing learner is not told about what they already did", async ({ page }) => {
  await openWith(page, { xp: 3000, box: { 1: 3 }, done: { 1: true }, spoken: { 1: 2 }, days: { "2026-12-01": 5 }, climb: { best: 6, ranked: 0, v: 2 } });
  await page.waitForTimeout(1200);
  await expect(tip(page)).toBeHidden();
  for (const name of ["บทเรียน", "ฟัง-พูด", "แบบทดสอบ"]) {
    await page.getByRole("tab", { name }).click();
    await page.waitForTimeout(1000);
    await expect(tip(page)).toBeHidden();
  }
});

test("speak tab: one tip, once; wording follows speech support", async ({ page }) => {
  await openWith(page, { xp: 50, box: { 1: 1 }, days: { "2026-12-01": 2 } });
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await expect(tip(page)).toBeVisible();
  await expect(tip(page)).toContainText(/ไมค์|ให้ดาวอัตโนมัติไม่ได้/);
  await page.locator("#gtOk").click();
  await page.getByRole("tab", { name: "หน้าหลัก" }).click();
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await page.waitForTimeout(1200);
  await expect(tip(page)).toBeHidden();
});

test("a tip never stacks with a sheet, and leaving the screen counts as seen", async ({ page }) => {
  await openWith(page, {});
  await expect(tip(page)).toBeVisible();
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await expect(page.locator("#gtip")).toContainText(/ไมค์|ให้ดาวอัตโนมัติไม่ได้/);   // speak's own tip replaces it
  expect((await readState(page)).tips.start).toBe(true);
});

test("xp tip after the first practice, streak tip on a later home visit", async ({ page }) => {
  await openWith(page, { xp: 10, box: { 1: 1 }, days: { "2026-12-01": 2 }, tips: { start: true } });   // explicit tips: not an old save, so nothing is seeded
  await expect(tip(page)).toContainText("ได้ XP แล้ว");
  await page.locator("#gtOk").click();
  await page.getByRole("tab", { name: "บทเรียน" }).click();
  await page.getByRole("tab", { name: "หน้าหลัก" }).click();
  await expect(tip(page)).toContainText("วันติดกัน");
});
