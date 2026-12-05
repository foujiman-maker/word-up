# Word Up — 300 words in lessons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Grow Word Up from 40 to 300 words, taught as 30 locked lessons in 3 levels with lesson tests and level skip tests, with the word list in owner-editable CSV files.

**Architecture:** Two new Node-testable modules (UMD pattern like `core.js`): `js/csv.js` parses and validates the CSV files into `{levels, lessons, W, problems}`; lesson/unlock rules are added to `js/core.js`. `js/app.js` starts asynchronously (fetches `data/*.csv`), replaces categories with lessons everywhere, and gains a lesson path, a lesson screen and a test runner shared by lesson tests, skip tests and the quiz tab. `js/words.js` is removed; the CSVs are the single source.

**Tech Stack:** Vanilla HTML/CSS/JS, no dependencies, Node 24 `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-05-word-up-300-words-lessons-design.md` (builds on `2026-12-05-english-app-pwa-redesign-design.md`)

## Global Constraints

- Everything free; static files only; no build step; relative URLs.
- Progress stays in localStorage `eng-vocab-v1`, keyed by numeric word `id`; old ids 0–39 keep their words; new ids 40–299.
- CSV: `data/words.csv` columns `id,lesson,en,say,th,ex,exth,emo`; `data/lessons.csv` columns `lesson,level,title,emo`; UTF-8 with or without BOM; RFC 4180 quoting.
- Row skipped when: `id` not a non-negative integer, missing `en` or `th`, unknown `lesson`, duplicate `id`. Lesson shown only with ≥ 4 valid words. Nothing ever crashes on bad data.
- Levels/lessons/totals are counted from data, never hard-coded (no literal 300 / 30 / 10 in UI logic).
- Lesson test: one question per lesson word (max 10), pass `ceil(0.8·n)`. Skip test: `min(20, level words)` questions, pass `ceil(0.8·n)`; passing opens every lesson of that level and all earlier levels, and those lessons count as done.
- Lock chain over visible lessons in `lesson` order; first visible lesson always open.
- Distractors: lesson test → same lesson, then same level; quiz tab → unlocked words; skip test → the tested level.
- Each attempt is a fresh shuffle; no cooldown.
- All earlier must-not-regress behaviour holds (flip/Space/Enter, ←/→, Leitner boxes, re-insert, quiz types incl. no-voice rule, speak + fallbacks, stats, settings, welcome, share, PWA update rule).
- Old-word lesson grouping (ids): L1 = 0–6, 26, 27, 28 · L2 = 20–25, 29, 30, 31, 18 · L3 = 14–17, 19, 7, 8, 9, 10, 11 · L4 = 32–39, 12, 13.

## Review Focus

1. **Owner edits the CSV in Excel** (BOM, CRLF, quoted commas/newlines in examples, an empty trailing line, a blank row) → loads correctly. Test: parser cases in Task 1.
2. **A lesson becomes short or hidden after an edit** → the next lesson is not blocked; pass mark scales. Test: Task 2 unlock cases with a hidden middle lesson and a 5-word lesson.
3. **Phone with old 40-word progress opens the new version** → boxes and XP kept, lessons 1–4 open as normal (lesson 1 open, others locked until passed). Test: Task 2 migrate case.
4. **First visit offline / CSV missing** → Thai error screen with retry, no blank page. Test: Task 4 browser check with the CSV request failing.
5. **Quiz tab before any lesson is passed** → quiz uses lesson 1's words only (always ≥ 10 unlocked). Test: Task 2 `unlockedWords` on fresh state.

---

### Task 1: CSV parser and data loader

**Files:** Create `js/csv.js`, `tests/csv.test.js`.

**Interfaces — Produces** (global `Csv` / `module.exports`):
- `parseCSV(text: string) => string[][]` — RFC 4180: BOM stripped, `\r\n` or `\n`, quoted fields with `""` escapes, commas and newlines inside quotes; blank lines dropped.
- `loadData(wordsText, lessonsText) => {levels, lessons, W, problems}` —
  `lessons: [{lesson:number, level:number, title, emo, words:number[] /*ids*/}]` (visible only, sorted by `lesson`),
  `levels: [{level:number, lessons:number[] /*lesson numbers*/}]` sorted,
  `W: [{id, lesson, level, en, say, th, ex, exth, emo}]` (valid rows of visible lessons),
  `problems: string[]` (Thai-free English messages like `"row 7: duplicate id 12"`). Header row matched by name, any column order.

- [ ] **Step 1: Failing tests** in `tests/csv.test.js`:
  - `parseCSV('﻿a,b\r\n1,"x, y"\r\n2,"say ""hi""\nthere"\n\n')` deep-equals `[["a","b"],["1","x, y"],["2",'say "hi"\nthere']]`.
  - `loadData` with lessons `1,1,ทักทาย,👋` / `2,1,สี,🎨` and words: 5 valid rows for lesson 1, row with `id` `abc`, row missing `th`, row with lesson `9`, a duplicate id → `W.length===5`, `problems.length===4`, `lessons.length===1` (lesson 2 has 0 words → hidden), `lessons[0].words` are the 5 ids as numbers.
  - A lesson with 3 valid words is hidden; one with 4 is shown.
  - Column order independence: header `en,id,lesson,th,say,ex,exth,emo` loads the same.
  - `W[0].level` comes from the lesson's level.
- [ ] **Step 2:** `npm test` → FAIL (`Cannot find module '../js/csv.js'`).
- [ ] **Step 3:** Implement `js/csv.js`.
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit `feat: CSV parser and validating data loader`.

### Task 2: Lesson and unlock rules

**Files:** Modify `js/core.js`, `tests/core.test.js`.

**Interfaces — Consumes:** Task 1 `data` shape. **Produces** (on `Core`):
- `migrate(raw)` now also returns `done: {[lesson]: true}`, `skipped: {[level]: true}` (objects, defaulting to `{}`).
- `passMark(n) => Math.ceil(0.8 * n)`
- `isDone(state, lessonObj) => boolean` — `state.done[lesson]` or `state.skipped[level]`.
- `lessonStatus(state, data) => [{lesson, status: "done"|"open"|"locked", skipped:boolean}]` — visible order; first open-or-earlier rule: a lesson is open if it is first, or the previous visible lesson is done, or its level is skipped.
- `unlockedWords(state, data) => W[]` — words of lessons whose status ≠ locked.
- `currentLesson(state, data) => lessonObj|null` — first lesson with status "open"; null when all done.
- `skipLevel(state, data, level) => state` — sets `skipped[l]` for `level` and every lower level.
- `pickDistractors(word, pool, k=3) => W[]` — `k` distinct words from `pool` excluding `word`, never duplicates of its `th` or `en`.
- `seenCount(state, lessonObj) => number` — lesson words with any `box` entry (rated or answered).
- `quizTypes` unchanged.

- [ ] **Step 1: Failing tests** (build a small fixture `data` with 3 lessons in level 1, 2 in level 2):
  - fresh state → statuses `open, locked, locked, locked, locked`; `currentLesson` = lesson 1; `unlockedWords` = lesson 1 words only.
  - `done[1]=true` → `done, open, locked…`.
  - `skipLevel(state,data,2)` → every lesson of levels 1 and 2 `done` with `skipped:true`; `currentLesson` null.
  - Hidden middle lesson: fixture lessons `1,3` only (2 missing) and `done[1]` → lesson 3 `open`.
  - `passMark(10)===8`, `passMark(5)===4`, `passMark(20)===16`.
  - `migrate(JSON.stringify({box:{3:2},xp:40}))` → `box[3]===2`, `xp 40`, `done {}`, `skipped {}`.
  - `pickDistractors` returns 3 distinct, excludes the word, excludes same-`th` words; pool of 2 others → returns 2.
  - `seenCount({box:{1:0,2:3}}, {words:[1,2,3]})===2` (a box of 0 still counts as seen).
- [ ] **Step 2:** `npm test` → FAIL (functions undefined).
- [ ] **Step 3:** Implement in `js/core.js`; `seenCount` treats `id in state.box` as seen.
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit `feat: lesson unlock rules`.

### Task 3: The 300-word content

**Files:** Create `data/lessons.csv`, `data/words.csv`, `scripts/check-words.cjs`, `tests/data.test.js`. Delete `js/words.js`, `tests/words.test.js`.

**Interfaces — Consumes:** `Csv.loadData`. **Produces:** the two data files.

- [ ] **Step 1: Failing test** `tests/data.test.js` (reads the real files via `loadData`): `problems` empty; `W.length===300`; ids are exactly 0–299; 3 levels × 10 lessons; every lesson has 10 words; every row has non-empty `say`, `ex`, `exth`, `emo`; old ids 0–39 keep their `en` from the old list (`hello`…`shower`, inline array in the test) and sit in the lessons listed in Global Constraints; no duplicate `en` (case-insensitive); `ex` contains `en` (case-insensitive, so fill-the-blank works) for at least 95% of words.
- [ ] **Step 2:** `npm test` → FAIL (files missing).
- [ ] **Step 3:** Write `lessons.csv` (30 lessons with Thai titles and an emoji, levels per spec themes) and `words.csv`: the 40 old rows copied with their ids, then 260 new A1-level words useful in Thailand, concrete before abstract, คำอ่าน in the existing hyphenated style, one short example + Thai translation, one emoji. `scripts/check-words.cjs` prints the loader's problems and per-lesson counts (owner can run it after editing).
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit `feat: 300 words in 30 lessons (draft for owner review)`.

### Task 4: App — lessons, tests and reworked screens

**Files:** Modify `index.html`, `js/app.js`, `js/share.js`, `sw.js`, `README-ติดตั้ง.md`.

**Interfaces — Consumes:** Task 1 `Csv.loadData`, Task 2 `Core.*`. **Produces:** UI only.

- [ ] **Step 1:** Start-up: show a small loading state; `fetch("./data/words.csv")` + `lessons.csv` → `Csv.loadData` → render. On failure: Thai screen "โหลดคำศัพท์ไม่ได้ · ตรวจการเชื่อมต่อแล้วลองใหม่" with a retry button. `console.warn` the `problems` list.
- [ ] **Step 2:** บัตรคำ tab = lesson path (levels as sections with progress "x/10 บท", lessons as rows ✅/▶️/🔒 with title + emoji, "เรียนต่อ" on the current lesson, "สอบข้ามระดับ" button on each level that still has locked lessons), plus a "ทบทวนคำที่เรียนแล้ว" card opening the existing flashcard deck over `unlockedWords`.
- [ ] **Step 3:** Lesson screen (back arrow to the path): header with lesson title and "เห็นแล้ว x/n"; three step buttons บัตรคำ → ฝึกพูด → สอบท้ายบท; flashcards and speak reuse the existing components scoped to the lesson's words; "ขั้นต่อไป" button after the last card.
- [ ] **Step 4:** One test runner `runTest({words, pool, count, pass, onPass, title})` reused by: lesson test (`count = n`, distractors from the lesson then level), skip test (`count = min(20, n)`, pool = level words), quiz tab (`count = 10`, pool = unlocked words). Results screen shows score, pass/fail ("ผ่านแล้ว! เปิดบทต่อไป 🎉" + celebration, or "อีกนิด! ต้องได้ x ข้อ" + words to review + "สอบอีกครั้ง"). Quiz tab answers still move Leitner boxes and XP as before; lesson/skip tests do too.
- [ ] **Step 5:** Speak tab filter chips become lessons of unlocked words ("ทั้งหมด" + each open/done lesson). Category code (`CATS`, `catBar` by category) removed.
- [ ] **Step 6:** Stats: KPIs mastered `x/total`, lessons done `x/visible`, streak, XP; level progress bars replace category bars. Share card: `mastered/total` and "ผ่าน x บท". Welcome panel 2 copy mentions lessons.
- [ ] **Step 7:** `sw.js`: add `./js/csv.js`, `./data/words.csv`, `./data/lessons.csv`; remove `./js/words.js`; bump `CACHE` to `wordup-v2`. `index.html`: load `csv.js` instead of `words.js`. README: section "แก้คำศัพท์เอง" (Google Sheets → Download CSV → upload over `data/words.csv` → bump CACHE; never change/reuse `id`; new words get new ids; run `node scripts/check-words.cjs` if possible).
- [ ] **Step 8: Verify** in the browser at 375×812: fresh state shows path with lesson 1 open; complete lesson 1 cards; lesson test pass (answer correctly via JS) → lesson 2 opens + celebration; fail → retry with new shuffle; skip test level 2 pass → levels 1–2 ✅ "ผ่านแบบข้ามระดับ", stats lessons count includes them; quiz tab uses only unlocked words; speak chips list unlocked lessons; old 40-word state (box/xp) loads with progress kept; CSV request blocked (fetch stub) → Thai error + retry works; no console errors; no horizontal scroll; `npm test` green; SW tests green with new ASSETS.
- [ ] **Step 9:** Commit `feat: lesson path, lesson tests and level skip tests`.

### Task 5: Final review and preview

- [ ] **Step 1:** `npm test` green; full walkthrough light/dark.
- [ ] **Step 2:** Whole-branch review (fresh reviewer, most capable model) per executing-plans; one fix pass.
- [ ] **Step 3:** Commit.
