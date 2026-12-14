const { test, expect } = require("@playwright/test");
const { openWelcomed } = require("./helpers");

test("search in Thai from home, hear it, practise saying it, and come back", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#homeSearch").click();
  const q = page.locator("#seQ"), res = page.locator("#seRes");
  await expect(q).toBeFocused();
  await q.fill("ห้องน้ำ");
  const first = res.locator(".se-item").first();
  await expect(first).toContainText("ห้องน้ำ");
  await expect(first.locator('button[aria-label^="ฟังเสียง"]')).toBeVisible();
  await first.locator('button[aria-label^="ฝึกพูด"]').click();
  await expect(page.locator("#v-speak")).toBeVisible();
  const said = await page.locator("#spWord").innerText();
  await page.locator("#spBack").click();
  await expect(page.locator("#v-search")).toBeVisible();
  await expect(q).toHaveValue("ห้องน้ำ");
  await expect(res).toContainText(said.trim());
  // the ordinary speaking tab has no way back to the search
  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await expect(page.locator("#spBack")).toHaveCount(0);
});

test("a word from a lesson not opened yet can be practised too", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#homeSearch").click();
  await page.locator("#seQ").fill("thank you");
  await page.locator("#seQ").fill("restaurant");
  await page.locator('#seRes .se-item button[aria-label="ฝึกพูด restaurant"]').click();
  await expect(page.locator("#spWord")).toHaveText("restaurant");
});

test("nothing found: says so and offers Google Translate with the typed text", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#homeSearch").click();
  await page.locator("#seQ").fill("ฟหกดสาว่สก");
  await expect(page.locator("#seRes")).toContainText("ไม่เจอ");
  const link = page.locator("#seGoogle");
  await expect(link).toHaveAttribute("href", "https://translate.google.com/?sl=th&tl=en&op=translate&text=" + encodeURIComponent("ฟหกดสาว่สก"));
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await page.locator("#seQ").fill("<img src=x onerror=1>");
  await expect(page.locator("#seRes img")).toHaveCount(0);
});
