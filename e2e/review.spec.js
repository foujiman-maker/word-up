// Daily review ("ทบทวนวันนี้"): learned words come back on home when due, at most 12 a day.
const { test, expect } = require("@playwright/test");
const { D, openWelcomed, readState } = require("./helpers");

const lesson1 = D.lessons.find(L => L.lesson === 1).words;

test("daily review: due words show on home, reviewing them marks the day done", async ({ page }) => {
  await openWelcomed(page);
  const btn = page.locator("#qkReview");
  await expect(btn).toContainText("ทบทวนวันนี้");
  await expect(btn).toContainText("เริ่มบทที่ 1 ก่อน");

  // learn lesson 1: every word is now due tomorrow, nothing reviewed today
  await page.locator("#homeGo").click();
  await page.locator("#stCards").click();
  for (let i = 0; i < 10; i++) await page.locator("#cYes").click();
  await page.locator("#deckBack").click();
  await page.getByRole("tab", { name: "หน้าหลัก" }).click();
  await expect(btn).toContainText("0 คำ");

  // a week later (simulated): every lesson-1 word is overdue
  await page.evaluate(ids => {
    const s = JSON.parse(localStorage.getItem("eng-vocab-v1"));
    for (const id of ids) s.due[id] = "2026-01-01";
    s.today.cards = {};   // as if back after a week: reviewing these words earns XP again
    localStorage.setItem("eng-vocab-v1", JSON.stringify(s));
  }, lesson1);
  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await expect(btn).toContainText("10 คำ");

  await btn.click();
  await expect(page.locator("#v-cards")).toBeVisible();
  await expect(page.locator("#cardPos")).toHaveText("บัตรที่ 1 จาก 10");
  for (let i = 0; i < 10; i++) await page.locator("#cYes").click();
  // the last card ends the session: back on home, the done message is the one left showing
  await expect(page.locator("#v-home")).toBeVisible();
  await expect(page.locator("#toast")).toContainText("ทบทวนวันนี้ครบแล้ว ✓");
  await expect(page.locator("#toast")).toContainText("+5 XP");
  await expect(btn).toContainText("ครบแล้ว ✓");
  await expect(btn).toHaveClass(/\bdone\b/);
  const st = await readState(page);
  expect(Object.keys(st.today.reviewed)).toHaveLength(10);
  const today = await page.evaluate(() => Core.dkey());
  expect(lesson1.every(id => st.due[id] > today)).toBe(true);
});
