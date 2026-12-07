# Daily Review ("ทบทวนวันนี้") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the endless "ทบทวน" deck on home with a finishable daily review of at most 12 due words, using a due date per word.

**Architecture:** Pure scheduling logic in `js/core.js` (shared with Node tests): a due date per word, one rating function used everywhere a memory box changes, and a daily queue function. `js/app.js` only wires the home button and the flashcard deck to it.

**Tech Stack:** Vanilla JS (no build step), `node --test`, Playwright (`npm run e2e`, installed Chrome).

**Spec:** `docs/superpowers/specs/2026-12-07-daily-review-design.md`

## Global Constraints

- Daily cap: 12 words. Intervals after a correct rating, by the new box: 1 → 1 day, 2 → 2, 3 → 4, 4 → 7, 5 → 14. Wrong rating → due tomorrow (1 day). Box 0 after a correct rating cannot happen (correct always gives box ≥ 1).
- Dates are local `YYYY-MM-DD` strings from `C.dkey`.
- Old saves keep working; a seen word (key in `state.box`) without `due` is due today.
- XP, daily goal and streak rules are unchanged.
- Thai UI copy: button "ทบทวนวันนี้" with small text "N คำ"; done state small text "ครบแล้ว ✓"; nothing learned yet small text "เริ่มบทที่ 1 ก่อน".
- Path tab "🔁 ทบทวนคำที่เรียนแล้ว (all)" stays as it is.
- Bump `CACHE` in `sw.js` (currently `wordup-v14` → `wordup-v15`).

## Review Focus

- A learner opens the app after a week away with 80 words due: the button shows 12, not 80, and after 12 it says done. (Task 1 cap test.)
- A learner rates the same word wrong then right inside the daily deck: it counts once toward the 12. (Task 1 test "reviewed counts once".)
- Midnight rollover while the app is open: tomorrow's queue starts fresh because `today.reviewed` resets with `today`. (Task 1 test "new day resets reviewed".)
- A corrupt or old save where `due` is missing, an array, or has non-string values: no crash, word treated as due today. (Task 1 migrate test.)
- Ranked climb answers for words in open lessons also move the due date, so they do not reappear in review the same day. (Task 2 wiring, covered by grep check.)

---

### Task 1: Scheduling logic in core

**Files:**
- Modify: `js/core.js` (`freshToday`, `fresh`, `migrate`, new functions, export list)
- Test: `tests/review.test.js` (create)

**Interfaces:**
- Produces:
  - `C.REVIEW_CAP = 12`
  - `C.REVIEW_DAYS = [1, 1, 2, 4, 7, 14]` (index = box)
  - `C.rateWord(state, id, ok, today = new Date()) -> void` — sets `state.box[id]` via `rateBox`, sets `state.due[id] = dkey(today + days)` where days = `ok ? REVIEW_DAYS[newBox] : 1`.
  - `C.markReviewed(state, id, today = new Date()) -> void` — rolls `state.today` to today if needed (same rule as `practise`), sets `state.today.reviewed[id] = 1`.
  - `C.reviewQueue(state, words, today = new Date(), cap = REVIEW_CAP) -> word[]` — words whose id is in `state.box`, due (`state.due[id]` missing or `<= dkey(today)`), not in today's `reviewed`; sorted by due ascending (missing = today), then box ascending; length `max(0, cap - reviewedTodayCount)`. If `state.today.date !== dkey(today)`, reviewed count is 0.
  - State: `state.due` object, `state.today.reviewed` object.

- [ ] **Step 1: Write failing tests in `tests/review.test.js`** (style of `tests/xp.test.js`; `D1 = new Date(2026, 11, 5, 9)`)
  - `rateWord: correct sets box and due by REVIEW_DAYS` — box 0 ok → box 1, due `2026-12-06`; box 3 ok → box 4, due `2026-12-12`; box 4 ok → 5, due `2026-12-19`; box 5 ok → stays 5, due `2026-12-19`.
  - `rateWord: wrong lowers box and is due tomorrow` — box 3 wrong → box 2, due `2026-12-06`.
  - `reviewQueue: only seen and due words` — word not in box excluded; due tomorrow excluded; due yesterday and missing due included.
  - `reviewQueue: most overdue first, then lowest box`.
  - `reviewQueue: capped at 12` — 30 due words → 12.
  - `reviewQueue: words reviewed today count toward the cap` — mark 5 reviewed → max 7 returned and none of those 5.
  - `markReviewed: same word twice counts once`.
  - `new day resets reviewed` — mark 12 on D1 → queue empty on D1; on D2 queue non-empty.
  - `migrate keeps due and today.reviewed; bad values become {}` — `due: []` → `{}`; `today.reviewed: "x"` → `{}`; valid objects kept.
  - `fresh state has due {} and today.reviewed {}`.

- [ ] **Step 2: Run** `node --test tests/review.test.js` — Expected: FAIL (`C.rateWord is not a function`).

- [ ] **Step 3: Implement** in `js/core.js`: add `reviewed: {}` to `freshToday`, `due: {}` to `fresh`, keep both in `migrate` (with `obj(...)`), add the four exports above. Date math: `const d = new Date(today); d.setDate(d.getDate() + days); dkey(d)`.

- [ ] **Step 4: Run** `node --test` — Expected: all pass (119 old + new).

- [ ] **Step 5: Commit** `git add js/core.js tests/review.test.js && git commit -m "feat(review): due dates per word and daily review queue"`

### Task 2: Wire the app

**Files:**
- Modify: `js/app.js` — `rate()` (~line 297), quiz answer (~line 397), ranked answer (~line 637), `renderHome()` (~lines 160–186), `buildDeck` callers
- Modify: `sw.js` (CACHE `wordup-v15`)
- Test: `e2e/review.spec.js` (create)

**Interfaces:**
- Consumes: `C.rateWord`, `C.markReviewed`, `C.reviewQueue`, `C.REVIEW_CAP` from Task 1.

- [ ] **Step 1: Write failing e2e test `e2e/review.spec.js`** using `e2e/helpers.js`:
  - `daily review: due words show on home, reviewing them marks the day done` —
    1. `openWelcomed(page)`; `#qkReview` contains `เริ่มบทที่ 1 ก่อน`.
    2. Open lesson 1 cards (`#homeGo`, `#stCards`), press `#cYes` 10 times, back home.
    3. All 10 words are now due tomorrow and nothing was reviewed today: `#qkReview` contains `0 คำ`.
    4. Set every lesson-1 `due` to `2026-01-01` via `page.evaluate` on localStorage `eng-vocab-v1`, reload, wait `#boot` hidden.
    5. `#qkReview` contains `10 คำ`; click it; `#cardPos` is `บัตรที่ 1 จาก 10`; `#cYes` ×10.
    6. `#deckBack` → home; `#qkReview` contains `ครบแล้ว ✓`; stored state `today.reviewed` has 10 keys and every lesson-1 `due` is later than today.
- [ ] **Step 2: Run** `npx playwright test e2e/review.spec.js` — Expected: FAIL (button text still "ทบทวน").
- [ ] **Step 3: Replace** the three `state.box[w.id] = C.rateBox(...)` lines with `C.rateWord(state, w.id, ok)` (ranked: `a.ok`). After this, `grep -n "C.rateBox" js/app.js` must print nothing.
- [ ] **Step 4: Daily deck mode.** Add `let deckDaily = false;`. `buildDeck(words, title, backTo, daily = false)` sets it. In `rate()`, after `practised(...)`, if `deckDaily` call `C.markReviewed(state, w.id)`; when `C.reviewQueue(state, W).length === 0` and the deck was daily, toast `ทบทวนวันนี้ครบแล้ว ✓` once and set `deckDaily = false`.
- [ ] **Step 5: Home button.** In `renderHome`, `const due = C.reviewQueue(state, W), seen = Object.keys(state.box).length, reviewedToday = state.today.date === C.dkey() ? Object.keys(state.today.reviewed).length : 0;` Small text: `seen === 0` → `เริ่มบทที่ 1 ก่อน`; `due.length === 0 && reviewedToday > 0` → `ครบแล้ว ✓`; else `${due.length} คำ`. Label `ทบทวนวันนี้`. Click: `due.length` → `buildDeck(due, "ทบทวนวันนี้", "home", true); go("cards")`; else toast `seen ? "ไม่มีคำที่ต้องทบทวนตอนนี้ กลับมาพรุ่งนี้นะ" : "เริ่มเรียนบทที่ 1 ก่อนนะ"`.
- [ ] **Step 6: Bump** `sw.js` CACHE to `wordup-v15`.
- [ ] **Step 7: Run** `node --test` and `npx playwright test` — Expected: all unit tests pass; 7 e2e passed.
- [ ] **Step 8: Commit** `git add js/app.js sw.js e2e/review.spec.js && git commit -m "feat(review): home shows today's review, capped at 12 words"`
