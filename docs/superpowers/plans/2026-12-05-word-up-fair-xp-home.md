# Fair XP + home screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Stop XP/goal farming and add a home screen as the first tab.
**Architecture:** XP rules as pure functions in `js/core.js` (Node-tested); `js/app.js` calls them from flashcards, tests, speaking; new `v-home` view and a 5th tab in `index.html`.
**Tech Stack:** vanilla JS, `node:test`.
**Spec:** `docs/superpowers/specs/2026-12-05-word-up-fair-xp-home-design.md`

## Global Constraints
- XP: cards "จำได้" +5 once per word per day; tests/quiz correct +10 once per word per day (shared); wrong/"ยังจำไม่ได้" 0; lesson first pass +50; skip test pass +100 once per level; speaking +8 once per word ever.
- Daily goal and `days[date]` = number of distinct words practised today.
- Leitner boxes still move on every rating/answer.
- No regressions of earlier behaviour; free, static, no build.

## Review Focus
1. Day change while the app stays open → next action counts toward the new day, XP available again. Test: `practise` with two dates in Task 1.
2. Old saved state without `today` → loads, works. Test: migrate case in Task 1.
3. Re-passing a lesson or re-skipping a level → no second bonus. Test: Task 1 bonus cases.
4. Goal lowered below today's distinct count → bar full, celebrate once (existing rule). Covered by existing tests + Task 2 check.
5. Home screen when all lessons are done / no nickname → sensible text, no "undefined". Task 2 browser check.

---

### Task 1: XP rules in core
**Files:** `js/core.js`, `tests/xp.test.js`
**Produces:** `migrate` adds `today: {date:null, cards:{}, quiz:{}, practiced:{}}` (validated objects) and `bonus: {lessons:{}, levels:{}}`;
`practise(state, kind: "cards"|"quiz"|"speak", id, ok, today=new Date()) => xpGained` — resets `state.today` when `date` ≠ `dkey(today)`, marks `practiced[id]`, sets `state.days[dkey]` = practised count, awards per Global Constraints (speak: +8 if ok and `!state.spoken[id]`, sets `spoken[id]`), adds to `state.xp`;
`lessonBonus(state, lesson) => 50|0`, `levelBonus(state, level) => 100|0` (record in `bonus`, add to `xp`).
- [ ] Tests: cards ok twice same day → 5 then 0; cards not-ok → 0 but counted practised; quiz ok → 10, then cards ok same word → 5 (separate kinds); next day → 5 again and `days` for new date = 1; same word practised 3 times → `days[date]===1`; three words → 3; speak twice → 8 then 0; lessonBonus twice → 50 then 0; levelBonus twice → 100 then 0; migrate old state without today/bonus → defaults; xp total adds up.
- [ ] Run → FAIL; implement; run → PASS; commit.

### Task 2: App wiring + home screen
**Files:** `index.html`, `js/app.js`
- [ ] Replace `addXp` uses: flashcard `rate` → `practise("cards")`; test answers → `practise("quiz")`; speaking `passed` → `practise("speak")`; one helper `afterPractise()` saves, updates header, celebration check using `days[today]`. Lesson `onPass` adds `lessonBonus`; skip `onPass` adds `levelBonus`. Results show earned XP (sum of returns + bonus).
- [ ] Home view `v-home` + first tab "หน้าหลัก" (house icon); default view home; welcome finish → home; header `.hi`/`.goal` hidden on home. Content per spec; quick actions: ทบทวน → review deck of unlocked words, แบบทดสอบ → quiz tab, ฝึกพูด → speak tab; progress card → stats. "เรียนต่อ" card → current lesson (or "ผ่านครบทุกบทแล้ว" card → path).
- [ ] Browser verify at 375×812: farming 20 ratings of the same card adds 5 XP once and goal +1; quiz retake gives 0 XP for already-earned words; lesson pass +50 once; home renders fresh / mid-progress / all done; nickname shown when set; no console errors; no horizontal scroll; `npm test` green. Commit.

### Task 3: Final review (fresh reviewer), one fix pass, commit.
