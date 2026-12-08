// Shared helpers for the end-to-end tests.
const fs = require("node:fs");
const path = require("node:path");
const { expect } = require("@playwright/test");
const { loadData } = require("../js/csv.js");

const root = path.resolve(__dirname, "..");
const D = loadData(
  fs.readFileSync(path.join(root, "data/words.csv"), "utf8"),
  fs.readFileSync(path.join(root, "data/lessons.csv"), "utf8")
);
const W = D.W;

// Silence speech (no audio while testing) and report no English voice, so questions never use
// the "listen" type, whose answer can't be read from the screen.
// The recorded voice (data/audio) is switched off here so these tests keep checking the device voice;
// e2e/voice.spec.js covers the recordings.
async function quietSpeech(page) {
  await page.route("**/data/audio/**", r => r.fulfill({ status: 404, body: "" }));
  await page.addInitScript(() => {
    if (!window.speechSynthesis) return;
    const ss = window.speechSynthesis;
    try {
      ss.getVoices = () => [];
      ss.speak = () => {};
      ss.cancel = () => {};
    } catch (e) { /* ignore */ }
  });
}

// Fresh learner: open the app with empty storage and wait for the words to load.
async function openFresh(page) {
  await quietSpeech(page);
  await page.goto("/index.html");
  await expect(page.locator("#boot")).toBeHidden();
}

// Fresh learner who has already closed the welcome screens.
async function openWelcomed(page) {
  await openFresh(page);
  await expect(page.locator("#welcome")).toBeVisible();
  await page.locator("#welSkip").click();
  await expect(page.locator("#welcome")).toBeHidden();
}

const norm = s => s.replace(/\s+/g, " ").trim();

// Read the multiple-choice question shown inside `scope`: its option buttons, their labels, and
// the index of the correct option (worked out from the prompt and the word list).
async function readQuestion(scope) {
  const card = scope.locator(".qcard").last();
  const qtext = norm(await card.locator(".qtext").innerText());
  const sub = (await card.locator(".qsub").count()) ? norm(await card.locator(".qsub").first().innerText()) : "";
  const buttons = card.locator(".opts button");
  const labels = (await buttons.allInnerTexts()).map(t => norm(t).replace(/^[ABCD]\s*/, ""));
  let m, want = [];   // the label the correct option could have
  if ((m = qtext.match(/^(.+) แปลว่าอะไร\?$/))) want = W.filter(w => w.en === m[1]).map(w => w.th);
  else if ((m = qtext.match(/^“(.+)” ภาษาอังกฤษคือ\?$/))) want = W.filter(w => w.th === m[1]).map(w => w.en);
  else if ((m = qtext.match(/^(.+) คือคำใด\?$/))) want = W.filter(w => w.th === m[1]).map(w => w.en);
  else if (sub) want = W.filter(w => norm(w.exth) === sub).map(w => w.en);   // fill in the blank
  const right = labels.findIndex(l => want.includes(l));
  if (right < 0) throw new Error(`could not work out the answer to "${qtext}" (${sub}) from options ${labels.join(" | ")}`);
  return { buttons, labels, right };
}

async function answerCorrectly(page, scope = page) {
  const q = await readQuestion(scope);
  await q.buttons.nth(q.right).click();
  await expect(q.buttons.nth(q.right)).toHaveClass(/\br\b/);
  return q.labels[q.right];
}

async function answerWrongly(page, scope = page) {
  const q = await readQuestion(scope);
  const k = q.right === 0 ? 1 : 0;
  await q.buttons.nth(k).click();
  await expect(q.buttons.nth(k)).toHaveClass(/\bw\b/);
}

async function readState(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("eng-vocab-v1")));
}

module.exports = { D, W, openFresh, openWelcomed, answerCorrectly, answerWrongly, readState, quietSpeech };
