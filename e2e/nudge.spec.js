// Gentle home-screen reminder: back up, or install on an iPhone. "later" snoozes it.
const { test, expect } = require("@playwright/test");
const { quietSpeech } = require("./helpers");

const DAYS = { "2026-11-01": 5, "2026-11-02": 6, "2026-11-03": 7, "2026-11-04": 5 };
async function openWith(page, save) {
  await quietSpeech(page);
  await page.addInitScript(s => {
    localStorage.setItem("wordup-nudge-test", "1");        // automated browsers skip the reminder unless asked
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("eng-vocab-v1", JSON.stringify(s)); sessionStorage.setItem("seeded", "1"); }
  }, Object.assign({ welcomed: true, tips: { off: true } }, save));
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
}
const banner = page => page.locator("#homeNudge");

test("a learner with progress who never backed up is reminded; backing up from the banner clears it", async ({ page }) => {
  await openWith(page, { days: DAYS, xp: 120 });
  await expect(banner(page)).toBeVisible();
  await expect(banner(page)).toContainText("ยังไม่เคยสำรอง");
  const dl = page.waitForEvent("download");
  await page.locator("#nudgeYes").click();
  expect((await dl).suggestedFilename()).toMatch(/^word-up-\d{4}-\d{2}-\d{2}\.json$/);
  await expect(banner(page)).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("wordup-lastbackup"))).toBeTruthy();
  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await expect(banner(page)).toBeHidden();
});

test("'later' hides it and it stays hidden after a reload", async ({ page }) => {
  await openWith(page, { days: DAYS, xp: 120 });
  await page.locator("#nudgeLater").click();
  await expect(banner(page)).toBeHidden();
  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await expect(banner(page)).toBeHidden();
});

test("someone who just started is not nagged", async ({ page }) => {
  await openWith(page, { days: { "2026-11-01": 3 }, xp: 10 });
  await expect(page.locator("#homeSearch")).toBeVisible();
  await expect(banner(page)).toBeHidden();
});

test.describe("iPhone, not installed", () => {
  test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1" });
  test("suggests installing from day 2, and shows the steps", async ({ page }) => {
    await openWith(page, { days: { "2026-11-01": 4, "2026-11-02": 6 }, xp: 60 });
    await expect(banner(page)).toContainText("iPhone");
    await page.locator("#nudgeYes").click();
    await expect(page.locator("#sheet")).toContainText("เพิ่มไปยังหน้าจอโฮม");
  });
});
