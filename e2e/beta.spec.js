// Beta label in settings; the feedback button stays hidden until the owner sets a link.
const { test, expect } = require("@playwright/test");
const { openWelcomed } = require("./helpers");

test("settings shows the Beta note and keeps the feedback button hidden without a link", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#openSettings").click();
  await expect(page.locator("#betaPanel")).toContainText("Beta");
  await expect(page.locator("#betaPanel")).toContainText("ไฟล์สำรอง");
  await expect(page.locator("#setFeedback")).toBeHidden();
});
