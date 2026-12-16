// Beta label in settings, with a working feedback button that opens the form.
const { test, expect } = require("@playwright/test");
const { openWelcomed } = require("./helpers");

test("settings shows the Beta note and a feedback button that points to the Google Form", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#openSettings").click();
  await expect(page.locator("#betaPanel")).toContainText("Beta");
  await expect(page.locator("#betaPanel")).toContainText("ไฟล์สำรอง");
  const fb = page.locator("#setFeedback");
  await expect(fb).toBeVisible();
  await expect(fb).toHaveAttribute("href", /^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform$/);
  await expect(fb).toHaveAttribute("target", "_blank");
  await expect(fb).toHaveAttribute("rel", /noopener/);
});
