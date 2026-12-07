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
