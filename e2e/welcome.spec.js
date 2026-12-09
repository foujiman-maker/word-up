// The first-visit welcome screens: motion, swipe and the closing letter.
const { test, expect } = require("@playwright/test");
const { openFresh } = require("./helpers");

const title = page => page.locator("#welBody h2");
// Everything that animates inside the welcome overlay right now.
const welAnims = page => page.evaluate(() => document.getAnimations()
  .filter(a => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest("#welcome")).length);

async function swipe(page, dx) {
  const box = await page.locator("#welBody .wel-panel").boundingBox();
  const y = box.y + box.height / 2, x = box.x + box.width / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y, { steps: 3 });
  await page.mouse.move(x + dx, y, { steps: 3 });
  await page.mouse.up();
}

test("swipe left goes to the next screen, swipe right goes back", async ({ page }) => {
  await openFresh(page);
  await expect(title(page)).toHaveText("สวัสดี ยินดีที่ได้รู้จักนะ");
  await swipe(page, 150);                       // nothing before the first screen
  await expect(title(page)).toHaveText("สวัสดี ยินดีที่ได้รู้จักนะ");
  await swipe(page, -150);
  await expect(title(page)).toHaveText("วันละนิด ทีละ 10 คำ");
  await expect(page.locator("#welcome .dots i").nth(1)).toHaveClass(/on/);
  await swipe(page, 150);
  await expect(title(page)).toHaveText("สวัสดี ยินดีที่ได้รู้จักนะ");
  await expect(page.locator("#welcome .dots i").nth(0)).toHaveClass(/on/);
  await swipe(page, -20);                       // a small drag is not a swipe
  await expect(title(page)).toHaveText("สวัสดี ยินดีที่ได้รู้จักนะ");
});

test("reduced motion: the welcome screens are still and the letter is fully shown at once", async ({ page }) => {
  // playwright.config sets reducedMotion: "reduce"
  await openFresh(page);
  await expect(page.locator("#welcome")).toBeVisible();
  expect(await welAnims(page)).toBe(0);
  while (await page.locator("#welNext").textContent() !== "เริ่มปีนกันเลย") await page.locator("#welNext").click();
  expect(await welAnims(page)).toBe(0);
  for (const ln of await page.locator(".wel-letter .ln").all()) await expect(ln).toBeVisible();
  await expect(page.locator(".wel-letter .wel-sign")).toBeVisible();
});

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("each screen animates in and settles fully visible; the letter writes itself out", async ({ page }) => {
    await openFresh(page);
    for (let i = 0; i < 8; i++) {
      // the entrance has finished: every block on the screen is fully opaque and in place
      await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("#welBody .wel-panel > *")]
        .every(el => getComputedStyle(el).opacity === "1")), { timeout: 3000 }).toBe(true);
      if (await page.locator("#welNext").textContent() === "เริ่มปีนกันเลย") break;
      const was = await title(page).textContent();
      await page.locator("#welNext").click();
      await expect(title(page)).not.toHaveText(was);   // wait for the screen to change: a click during the swap is ignored
    }
    await expect(title(page)).toHaveText("ถึงเพื่อนที่เพิ่งมาถึง");
    // every line of the letter ends up fully written (not clipped)
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll(".wel-letter .ln, .wel-letter .wel-sign")]
      .every(el => !/100%/.test(getComputedStyle(el).clipPath) && getComputedStyle(el).opacity === "1")), { timeout: 20000 }).toBe(true);
    await page.locator("#welNext").click();
    await expect(page.locator("#welcome")).toBeHidden();
    await expect(page.locator("#v-home")).toBeVisible();
  });

  test("tapping next twice quickly moves only one screen", async ({ page }) => {
    await openFresh(page);
    await page.locator("#welNext").dblclick();
    await expect(title(page)).toHaveText("วันละนิด ทีละ 10 คำ");
    await page.waitForTimeout(800);
    await expect(title(page)).toHaveText("วันละนิด ทีละ 10 คำ");
  });

  test("the buddy screen shows the mascot growing through all four stages", async ({ page }) => {
    await openFresh(page);
    await page.locator("#welNext").click();
    await expect(title(page)).toHaveText("วันละนิด ทีละ 10 คำ");
    await page.locator("#welNext").click();
    await expect(title(page)).toHaveText("นี่คือเพื่อนร่วมปีนของคุณ");
    const srcs = await page.locator(".wel-grow img").evaluateAll(els => els.map(e => e.getAttribute("src")));
    expect(srcs).toEqual(["./icons/climber.webp", "./icons/stage-notebook.webp", "./icons/stage-book.webp", "./icons/stage-golden.webp"]);
    await expect(page.locator(".wel-grow-labels span")).toHaveText(["กระดาษ", "สมุด", "หนังสือ", "ทองคำ"]);
  });
});
