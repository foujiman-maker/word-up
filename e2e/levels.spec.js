// Levels: the header shows Lv., the mascot screen lets you wear unlocked items, level-ups show once.
const { test, expect } = require("@playwright/test");
const { quietSpeech, answerCorrectly, readState } = require("./helpers");

// Start with this save (once: a reload keeps what the app saved since).
async function openWith(page, save) {
  await quietSpeech(page);
  await page.addInitScript(s => {
    if (!sessionStorage.getItem("seeded")) { localStorage.setItem("eng-vocab-v1", JSON.stringify(s)); sessionStorage.setItem("seeded", "1"); }
  }, Object.assign({ welcomed: true }, save));
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
}
const sheet = page => page.locator("#sheet");

test("an old save with 3000 XP opens at Lv.10 with no celebration", async ({ page }) => {
  await openWith(page, { xp: 3000 });
  await expect(page.locator("#sLv")).toHaveText("10");
  await expect(page.locator("#homeMascot")).toContainText("Lv.10");
  await expect(page.locator("#homeMascot")).toContainText("นักล่าคำศัพท์");
  await page.waitForTimeout(800);
  await expect(sheet(page)).toBeHidden();
  const s = await readState(page);
  expect(s.xp).toBe(3000);
  expect(s.lvSeen).toBe(10);
  expect(s.freezes).toBe(0);
});

test("the mascot screen wears an unlocked item; it shows on the stairs; locked items can't be worn", async ({ page }) => {
  await openWith(page, { xp: 3000 });
  await page.locator("#lvPill").click();
  await expect(page.locator("#v-mascot")).toBeVisible();
  const band = page.locator('#mascotBody .gear-grid button[data-g="headband"]');
  await band.click();
  await expect(band).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('#mascotBody .gear-grid button[data-g="crown"]')).toBeDisabled();
  expect((await readState(page)).gear).toBe("headband");
  await page.locator("#mascotBack").click();
  await expect(page.locator("#v-home")).toBeVisible();
  await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
  await expect(page.locator('#quiz .stairs .mc img[src*="-headband.webp"]')).toHaveCount(1);
  await expect(page.locator('#quiz .stairs .mc[data-stage="notebook"]')).toHaveCount(1);
});

test("reaching Lv.2 mid-test: the celebration waits for 'next', shows once, not again after reload", async ({ page }) => {
  await openWith(page, { xp: 95 });
  await expect(page.locator("#sLv")).toHaveText("1");
  await page.locator("#homeGo").click();
  await page.locator("#stTest").click();
  const body = page.locator("#testBody");
  await answerCorrectly(page, body);
  await expect(page.locator("#sLv")).toHaveText("2");
  await page.waitForTimeout(700);
  await expect(sheet(page)).toBeHidden();   // a question is still on screen
  await body.locator(".qnext button").click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page)).toContainText("Lv.2");
  await page.locator("#lvupOk").click();
  await expect(sheet(page)).toBeHidden();
  expect((await readState(page)).lvSeen).toBe(2);
  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await page.waitForTimeout(800);
  await expect(sheet(page)).toBeHidden();
});

test("reduced motion: the level-up still shows its text and gear can be worn from it", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openWith(page, { xp: 245 });   // 10 more → Lv.3, which brings the headband
  await page.locator("#homeGo").click();
  await page.locator("#stTest").click();
  const body = page.locator("#testBody");
  await answerCorrectly(page, body);
  await body.locator(".qnext button").click();
  await expect(sheet(page)).toContainText("เลเวลอัป!");
  await expect(sheet(page)).toContainText("Lv.3");
  await page.locator('#sheetBody .lvup-gear button[data-g="headband"]').click();
  await expect(page.locator('#sheetBody .lvup-gear button[data-g="headband"]')).toContainText("สวมแล้ว");
  expect((await readState(page)).gear).toBe("headband");
});
