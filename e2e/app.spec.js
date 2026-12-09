// End-to-end tests of the main learner journeys, run in the real Chrome at phone size.
const { test, expect } = require("@playwright/test");
const { D, openFresh, openWelcomed, answerCorrectly, answerWrongly, readState } = require("./helpers");

const lesson = n => D.lessons.find(L => L.lesson === n);

test("first visit shows the welcome screens; skipping lands on home and is remembered", async ({ page }) => {
  await openFresh(page);
  await expect(page.locator("#welcome")).toBeVisible();
  await expect(page.locator("#welBody h2")).toHaveText("สวัสดี ยินดีที่ได้รู้จักนะ");
  await expect(page.locator("#welBody")).toContainText("นักศึกษาสามคน");

  await page.locator("#welNext").click();
  await expect(page.locator("#welBody h2")).toHaveText("วันละนิด ทีละ 10 คำ");
  await page.locator("#welSkip").click();

  await expect(page.locator("#welcome")).toBeHidden();
  await expect(page.locator("#v-home")).toBeVisible();
  await expect(page.locator("#homeGo")).toContainText(`บทที่ 1 ${lesson(1).title}`);

  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await expect(page.locator("#welcome")).toBeHidden();
});

test("welcome tells the makers' story, climbs a step per screen and ends with their letter", async ({ page }) => {
  await openFresh(page);
  const titles = [];
  for (let i = 0; i < 8; i++) {
    const h = await page.locator("#welBody h2").textContent();
    titles.push(h);
    // the climber stands on the step for this screen
    await expect(page.locator("#welcome .dots i").nth(i)).toHaveClass(/on/);
    await expect(page.locator("#welcome .dots i.on img")).toHaveCount(1);
    if (await page.locator("#welNext").textContent() === "เริ่มปีนกันเลย") break;
    await page.locator("#welNext").click();
  }
  expect(titles.slice(0, 3)).toEqual(["สวัสดี ยินดีที่ได้รู้จักนะ", "วันละนิด ทีละ 10 คำ", "นี่คือเพื่อนร่วมปีนของคุณ"]);
  expect(titles[titles.length - 1]).toBe("ถึงเพื่อนที่เพิ่งมาถึง");
  await expect(page.locator("#welBody .wel-letter")).toContainText("จากเราสามคน");
  await expect(page.locator("#welSkip")).toHaveCount(0);
  // no fixed word count anywhere: the list keeps growing
  for (const t of titles) expect(t).not.toMatch(/\d{3} คำ/);
  await page.locator("#welNext").click();
  await expect(page.locator("#welcome")).toBeHidden();
  await expect(page.locator("#v-home")).toBeVisible();
});

test("lesson 1 flashcards: flip to see the meaning, rate all 10 words", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#homeGo").click();
  await expect(page.locator("#v-lesson")).toBeVisible();
  await expect(page.locator("#lessonBody .lhead h2")).toHaveText(`บทที่ 1 ${lesson(1).title}`);

  await page.locator("#stCards").click();
  await expect(page.locator("#v-cards")).toBeVisible();
  await expect(page.locator("#cardPos")).toHaveText("บัตรที่ 1 จาก 10");

  // flip: the back shows the Thai meaning of the word on the front
  const en = (await page.locator("#cardFront .word").innerText()).trim();
  const word = D.W.find(w => w.en === en && w.lesson === 1);
  expect(word, `front word "${en}" belongs to lesson 1`).toBeTruthy();
  await page.locator("#card").click();
  await expect(page.locator("#card")).toHaveClass(/flipped/);
  await expect(page.locator("#cardBack .mean")).toHaveText(word.th);
  // the back face fills the card (the back-arrow button's ".back" style must not shrink it)
  const cardBox = await page.locator("#card").boundingBox(), backBox = await page.locator("#cardBack").boundingBox();
  expect(backBox.width).toBeGreaterThan(cardBox.width * 0.9);

  for (let i = 1; i <= 10; i++) {
    await expect(page.locator("#cardPos")).toHaveText(`บัตรที่ ${i} จาก 10`);
    await page.locator("#cYes").click();
  }
  await expect(page.locator("#cardPos")).toHaveText("บัตรที่ 1 จาก 10");   // back to the start
  await expect(page.locator("#sXp")).not.toHaveText("0");

  const st = await readState(page);
  expect(lesson(1).words.every(id => st.box[id] >= 1)).toBe(true);

  // the flow button leads on to speaking; back returns to the lesson with step 1 ticked
  await expect(page.locator("#deckNext")).toBeVisible();
  await page.locator("#deckBack").click();
  await expect(page.locator("#stCards")).toHaveClass(/done/);
  await expect(page.locator("#lessonBody .lhead p")).toHaveText("เห็นแล้ว 10/10 คำ");
});

test("lesson 2 stays locked until lesson 1 is passed", async ({ page }) => {
  await openWelcomed(page);
  await page.getByRole("tab", { name: "บทเรียน" }).click();
  const row2 = page.locator('#pathBody .lrow[data-open="2"]');
  await expect(row2).toHaveClass(/locked/);
  await expect(row2).toHaveAttribute("aria-disabled", "true");
  // aria-disabled rows still answer a tap with a hint; Playwright would wait for "enabled", so force it
  await row2.click({ force: true });
  await expect(page.locator("#toast")).toContainText("ปลดล็อก");
  await expect(page.locator("#v-path")).toBeVisible();
});

test("lesson test: failing asks to try again; passing opens lesson 2", async ({ page }) => {
  await openWelcomed(page);
  await page.locator("#homeGo").click();
  const body = page.locator("#testBody");
  const next = body.locator(".qnext button");

  // fail: every answer wrong
  await page.locator("#stTest").click();
  await expect(page.locator("#testTitle")).toHaveText("สอบท้ายบทที่ 1");
  for (let i = 1; i <= 10; i++) {
    await expect(body.locator(".qtop span").first()).toHaveText(`ข้อ ${i} จาก 10`);
    await answerWrongly(page, body);
    await next.click();
  }
  await expect(body.locator(".big")).toHaveText("0/10");
  await expect(body).toContainText("อีกนิด!");

  // pass: retry and answer everything right
  await page.locator("#tAgain").click();
  for (let i = 1; i <= 10; i++) {
    await expect(body.locator(".qtop span").first()).toHaveText(`ข้อ ${i} จาก 10`);
    await answerCorrectly(page, body);
    await expect(body.locator(".fb")).toContainText("ถูกต้อง!");
    await next.click();
  }
  await expect(body.locator(".big")).toHaveText("10/10");
  await expect(body).toContainText("ผ่านแล้ว!");
  expect((await readState(page)).done["1"]).toBe(true);
  // 10 right answers + the lesson bonus pass 100 XP: the Lv.2 celebration comes first
  await expect(page.locator("#sheet")).toContainText("Lv.2");
  await page.locator("#lvupOk").click();

  await expect(page.locator("#tDone")).toHaveText("ไปบทถัดไป →");
  await page.locator("#tDone").click();
  await expect(page.locator("#lessonBody .lhead h2")).toHaveText(`บทที่ 2 ${lesson(2).title}`);

  await page.getByRole("tab", { name: "บทเรียน" }).click();
  await expect(page.locator('#pathBody .lrow[data-open="1"]')).toHaveClass(/done/);
  await expect(page.locator('#pathBody .lrow[data-open="2"]')).toHaveClass(/open/);
});

test("practice climb: right answers climb a step, three misses end the run", async ({ page }) => {
  await openWelcomed(page);
  await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
  await expect(page.locator("#quiz h2")).toHaveText("ปีนบันได");
  await page.locator("#climbGo").click();

  const quiz = page.locator("#quiz");
  const bar = quiz.locator(".climb-bar");
  const next = quiz.locator(".qnext button");
  for (let step = 1; step <= 3; step++) {
    await expect(bar.locator("b")).toHaveText(`ขั้น ${step} · ฝึก`);
    await answerCorrectly(page, quiz);
    await next.click();
  }
  await expect(bar.locator("b")).toHaveText("ขั้น 4 · ฝึก");
  await expect(bar.locator("span").first()).toHaveText("❤️❤️❤️");

  for (let miss = 1; miss <= 3; miss++) {
    await answerWrongly(page, quiz);
    if (miss < 3) await next.click();
  }
  await expect(next).toHaveText("ดูผล");
  await next.click();
  await expect(quiz.locator(".big")).toHaveText("ขั้น 3");
  await expect(quiz).toContainText("สถิติฝึกใหม่");
  await expect(quiz.locator(".miss li")).toHaveCount(3);
  expect((await readState(page)).climb.best).toBe(3);

  await page.locator("#climbHome").click();
  await expect(quiz.locator(".climb-meta")).toContainText("ขั้น 3");
});

test("practice climb draws from the whole level-1 band, but only opened words earn memory", async ({ page }) => {
  await openWelcomed(page);
  await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
  await page.locator("#climbGo").click();
  const quiz = page.locator("#quiz"), next = quiz.locator(".qnext button");
  const l1 = lesson(1).words.map(id => D.W.find(w => w.id === id));
  const inL1 = label => l1.some(w => w.en === label || w.th === label);
  const labels = [];
  for (let i = 0; i < 8; i++) { labels.push(await answerCorrectly(page, quiz)); await next.click(); }
  // a new learner has only lesson 1 open (10 words); 8 answers all from it would mean the old 10-word loop
  expect(labels.filter(l => !inL1(l)).length).toBeGreaterThan(0);
  const st = await readState(page);
  expect(Object.keys(st.box).every(id => lesson(1).words.includes(Number(id)))).toBe(true);
});

test("theme setting switches dark/light/system and survives a reload", async ({ page }) => {
  await openWelcomed(page);
  const html = page.locator("html");
  await page.locator("#openSettings").click();
  await expect(page.locator("#v-settings")).toBeVisible();

  await page.locator('#setTheme button[data-v="dark"]').click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(page.locator('#setTheme button[data-v="dark"]')).toHaveAttribute("aria-pressed", "true");
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  await page.reload();
  await expect(page.locator("#boot")).toBeHidden();
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.locator("#openSettings").click();
  await page.locator('#setTheme button[data-v="light"]').click();
  await expect(html).toHaveAttribute("data-theme", "light");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(darkBg);

  await page.locator('#setTheme button[data-v="system"]').click();
  await expect(html).not.toHaveAttribute("data-theme", /.*/);
});

test.describe("practice climb countdown", () => {
  async function startPractice(page) {
    await page.clock.install();
    await openWelcomed(page);
    await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
    await page.locator("#climbGo").click();
  }

  test("each question has a 10 s bar that drains and flags the last 3 s", async ({ page }) => {
    await startPractice(page);
    const bar = page.locator("#quiz #qtBar");
    await expect(bar).toBeVisible();
    await expect.poll(() => bar.evaluate(e => parseFloat(e.style.width))).toBeGreaterThan(95);
    await page.clock.runFor(5200);
    const half = await bar.evaluate(e => parseFloat(e.style.width));
    expect(half).toBeGreaterThan(40); expect(half).toBeLessThan(60);
    await page.clock.runFor(2500);
    await expect(bar).toHaveClass(/low/);
  });

  test("running out of time counts as a miss and shows the answer; the bar stops when answered", async ({ page }) => {
    await startPractice(page);
    const quiz = page.locator("#quiz");
    await page.clock.runFor(10500);
    await expect(quiz.locator(".fb .bad")).toHaveText("หมดเวลา");
    await expect(quiz.locator(".opts button.r")).toHaveCount(1);
    await quiz.locator(".qnext button").click();
    await expect(quiz.locator(".climb-bar span").first()).toHaveText("❤️❤️🤍");
    // a new question starts with a full bar; answering stops it
    await answerCorrectly(page, quiz);
    const w = await quiz.locator("#qtBar").evaluate(e => e.style.width);
    await page.clock.runFor(6000);
    expect(await quiz.locator("#qtBar").evaluate(e => e.style.width)).toBe(w);
    await expect(quiz.locator(".fb .good")).toBeVisible();
  });

  test("the clock waits while the learner is on another tab", async ({ page }) => {
    await startPractice(page);
    await page.clock.runFor(4000);
    await page.getByRole("tab", { name: "หน้าหลัก" }).click();
    await page.clock.runFor(20000);
    await page.getByRole("tab", { name: "แบบทดสอบ" }).click();
    await expect(page.locator("#quiz .fb .bad")).toHaveCount(0);
    const w = await page.locator("#quiz #qtBar").evaluate(e => parseFloat(e.style.width));
    expect(w).toBeGreaterThan(45);
  });
});
