// Backup file: save progress to a file and restore it (e.g. on a new phone).
const { test, expect } = require("@playwright/test");
const { quietSpeech, readState } = require("./helpers");

async function openWith(page, save) {
  await quietSpeech(page);
  await page.addInitScript(s => {
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("eng-vocab-v1", JSON.stringify(s)); sessionStorage.setItem("seeded", "1"); }
  }, Object.assign({ welcomed: true }, save));
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
  await page.getByRole("button", { name: "ตั้งค่า" }).click();
  await expect(page.locator("#v-settings")).toBeVisible();
}
const file = obj => ({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(typeof obj === "string" ? obj : JSON.stringify(obj)) });
const backup = state => ({ app: "word-up", version: 1, savedAt: "2026-12-01T10:00:00.000Z", state, settings: { goal: 30 } });

test("download backup: a dated .json with the learner's progress", async ({ page }) => {
  await openWith(page, { xp: 3000, done: { 1: true, 2: true, 3: true } });
  const dl = page.waitForEvent("download");
  await page.locator("#setExport").click();
  const d = await dl;
  expect(d.suggestedFilename()).toMatch(/^word-up-\d{4}-\d{2}-\d{2}\.json$/);
  const j = JSON.parse(require("node:fs").readFileSync(await d.path(), "utf8"));
  expect(j.app).toBe("word-up");
  expect(j.state.xp).toBe(3000);
  expect(Object.keys(j.state.done)).toEqual(["1", "2", "3"]);
  await expect(page.locator("#backupNote")).toContainText("สำรองล่าสุด");
});

test("restore: shows what is in the file, then replaces this device's progress", async ({ page }) => {
  await openWith(page, { xp: 50 });
  await page.locator("#setImportFile").setInputFiles(file(backup({ xp: 3000, done: { 1: true, 2: true }, welcomed: true })));
  const sheet = page.locator("#sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Lv.10");
  await expect(sheet).toContainText("3,000 XP");
  await expect(sheet).toContainText("2 บท");
  await expect(sheet).toContainText("จะถูกแทนที่");
  expect((await readState(page)).xp).toBe(50);           // nothing changed yet
  await sheet.locator("#bkYes").click();
  await expect(page.locator("#boot")).toBeHidden();
  await expect(page.locator("#sLv")).toHaveText("10");
  expect((await readState(page)).xp).toBe(3000);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("eng-vocab-settings-v1"))).goal).toBe(30);
});

test("restore: cancel keeps the current progress", async ({ page }) => {
  await openWith(page, { xp: 50 });
  await page.locator("#setImportFile").setInputFiles(file(backup({ xp: 3000 })));
  await page.locator("#sheet #bkNo").click();
  await expect(page.locator("#sheet")).toBeHidden();
  expect((await readState(page)).xp).toBe(50);
});

test("restore: a wrong file is refused with a reason and nothing changes", async ({ page }) => {
  await openWith(page, { xp: 50 });
  for (const [f, text] of [["hello", "ไม่ใช่ไฟล์สำรองของ Word Up"], ['{"app":"other","version":1,"state":{}}', "ไม่ใช่ไฟล์สำรองของ Word Up"],
    ['{"app":"word-up","version":9,"state":{}}', "เวอร์ชันใหม่กว่า"]]) {
    await page.locator("#setImportFile").setInputFiles(file(f));
    await expect(page.locator("#backupNote")).toContainText(text);
    await expect(page.locator("#sheet")).toBeHidden();
  }
  expect((await readState(page)).xp).toBe(50);
});
