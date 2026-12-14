// Things a small phone gets wrong that a normal click test can't see (Playwright scrolls before it clicks).
const { test, expect } = require("@playwright/test");
const { openWelcomed } = require("./helpers");

test.use({ viewport: { width: 360, height: 640 } });

const box = loc => loc.evaluate(e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });

test("after answering, the next button is on screen above the menu, and so is the next question", async ({ page }) => {
  await openWelcomed(page);
  await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
  await page.locator("#climbGo").click();
  const quiz = page.locator("#quiz"), next = quiz.locator(".qnext button"), nav = page.getByRole("tablist");

  for (let i = 0; i < 2; i++) {
    await quiz.locator(".opts button").first().click();
    await expect.poll(async () => (await box(next)).bottom - (await box(nav)).top, { message: "next button above the menu" }).toBeLessThanOrEqual(0);
    // dispatch: a real tap without Playwright scrolling first
    await next.dispatchEvent("click");
    await expect.poll(async () => (await box(quiz.locator(".climb-bar"))).top, { message: "hearts and step in view" }).toBeGreaterThanOrEqual(-1);   // scroll positions round to sub-pixels
  }
});

test("climb start does not blame the network when the leaderboard is not set up", async ({ page }) => {
  await openWelcomed(page);
  await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
  await expect(page.locator("#quiz .climb-start")).toContainText("ตารางอันดับออนไลน์ยังไม่เปิด");
  await expect(page.locator("#quiz .climb-start")).not.toContainText("ต่อเน็ต");
});

test("settings switches sit at the right edge of their row", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#setBtn, [aria-label*='ตั้งค่า']").first().click();
  for (const id of ["#setSound", "#setVibrate"]) {
    const input = await box(page.locator(id));
    const row = await box(page.locator(".set-row", { has: page.locator(id) }));
    expect(row.right - input.right, id + " is flush right").toBeLessThanOrEqual(2);
  }
});
