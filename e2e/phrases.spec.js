// "ใช้จริง": a separate box of real-life sentences by situation; speaking a sentence gives XP once and never touches lessons.
const { test, expect } = require("@playwright/test");
const { openWelcomed, readState } = require("./helpers");

const fakeSR = page => page.addInitScript(() => {
  window.MediaRecorder = undefined;
  window.SpeechRecognition = class { constructor() { window.__rec = this; } start() {} stop() {} abort() {} };
});
const say = (page, t) => page.evaluate(t => { const r = window.__rec; r.onresult({ results: [[{ transcript: t, confidence: .95 }]] }); r.onend(); }, t);

test("home box → situations → practise a sentence: 3 stars, XP once, lessons untouched", async ({ page }) => {
  await fakeSR(page);
  await openWelcomed(page);
  const before = await readState(page);
  await page.locator("#homePhrases").click();
  await expect(page.locator("#v-phrases")).toBeVisible();
  const rows = page.locator("#phList button");
  await expect(rows).toHaveCount(20);
  await expect(rows.first()).toContainText("ทักทาย แนะนำตัว");
  await expect(rows.first()).toContainText("0/25");

  await rows.first().click();
  const sents = page.locator("#phList .phr-sent");
  await expect(sents).toHaveCount(25);
  await expect(sents.first()).toContainText("Hello, nice to meet you.");
  await expect(sents.first()).toContainText("สวัสดี ยินดีที่ได้รู้จัก");
  await sents.first().click();
  await expect(page.locator("#v-speak")).toBeVisible();
  await expect(page.locator("#spWord")).toHaveText("Hello, nice to meet you.");
  await expect(page.locator("#spSit")).toContainText("เพื่อนแนะนำให้รู้จักคนใหม่");
  await expect(page.locator("#spMean")).toHaveText("สวัสดี ยินดีที่ได้รู้จัก");
  await expect(page.locator("#spPos")).toHaveText("ประโยคที่ 1 จาก 25");
  await expect(page.locator("#spMicLabel")).toHaveText("กดแล้วพูดประโยคนี้");

  await page.locator("#spMic").click();
  await say(page, "hello nice to meet you");
  await expect(page.getByRole("img", { name: "3 ดาว" })).toBeVisible();
  let s = await readState(page);
  expect(s.phrases).toEqual({ p1: 1 });
  expect(s.xp).toBe(before.xp + 8);
  expect(s.spoken).toEqual(before.spoken);
  expect(s.done).toEqual(before.done);

  // the same sentence again pays nothing
  await page.locator("#spMic").click();
  await say(page, "hello nice to meet you");
  expect((await readState(page)).xp).toBe(before.xp + 8);

  // back to the sentence list shows it passed, then back to all situations
  await page.locator("#phBack").click();
  await expect(sents.first()).toHaveClass(/done/);
  await expect(sents.nth(1)).not.toHaveClass(/done/);
  await page.locator("#phListBack").click();
  await expect(page.locator("#phList .phr-row").first()).toContainText("1/25");
});

test("next/previous stay inside the situation; the speak tab returns to words", async ({ page }) => {
  await fakeSR(page);
  await openWelcomed(page);
  await page.locator("#homePhrases").click();
  await page.locator("#phList button").nth(3).click();   // ร้านอาหาร
  await page.locator("#phList .phr-sent").first().click();
  await expect(page.locator("#spWord")).toHaveText("A table for two, please.");
  await page.locator("#spPrev").click();
  await expect(page.locator("#spPos")).toHaveText("ประโยคที่ 25 จาก 25");
  await page.locator("#spNext").click();
  await expect(page.locator("#spPos")).toHaveText("ประโยคที่ 1 จาก 25");

  // settings keeps the sentence
  await page.locator("#openSettings").click();
  await page.locator("#closeSettings").click();
  await expect(page.locator("#spWord")).toHaveText("A table for two, please.");

  await page.getByRole("tab", { name: "ฟัง-พูด" }).click();
  await expect(page.locator("#spWord")).toHaveText("hello");
  await expect(page.locator("#spSit")).toBeHidden();
  await expect(page.locator("#spPos")).toHaveText("คำที่ 1 จาก 10");
  await expect(page.locator("#spMicLabel")).toHaveText("กดแล้วพูดคำนี้");
});

test("a sentence said with digits passes", async ({ page }) => {
  await fakeSR(page);
  await openWelcomed(page);
  await page.locator("#homePhrases").click();
  await page.locator("#phList button").nth(1).click();   // ไม่เข้าใจ ขอให้พูดซ้ำ
  await page.locator("#phList .phr-sent").nth(10).click();   // pick any sentence straight from the list
  await expect(page.locator("#spPos")).toHaveText("ประโยคที่ 11 จาก 25");
  await expect(page.locator("#spWord")).toHaveText("Did you say fifteen or fifty?");
  await page.locator("#spMic").click();
  await say(page, "did you say 15 or 50");
  await expect(page.locator("#spFb")).toContainText("บันทึกแล้ว");
});
