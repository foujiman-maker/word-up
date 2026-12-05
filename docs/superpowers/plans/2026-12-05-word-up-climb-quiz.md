# Climb quiz Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Replace the quiz tab with a 10-step "ปีนบันได" climb with 3 hearts and a best record.
**Architecture:** Pure climb rules in `js/core.js` (Node-tested); quiz-tab UI in `js/app.js` reusing the question renderer style and `Core.optionsFor`; styles in `index.html`.
**Spec:** `docs/superpowers/specs/2026-12-05-word-up-climb-quiz-design.md`

## Global Constraints
- 10 steps, 3 hearts; correct → +1 step; wrong → −1 heart, same step; 0 hearts → over; step 10 → win.
- Question type by the step being attempted (1-based): 1–3 en2th · 4–6 th2en · 7–8 listen (th2en without voice) · 9–10 blank.
- Words from unlocked words, weakest box first with randomness, no repeat within a climb while others remain.
- XP: correct answers via `practise("quiz")`; win +20 once per day. Save `climb = {best, wins, winDay}`; `migrate` defaults `{best:0, wins:0, winDay:null}`.
- Lesson/skip tests unchanged; no regressions.

## Review Focus
1. Fewer unlocked words than 10 (only lesson 1 = 10 words, wrong answers need new words) → repeats allowed once all used, never crashes. Test: `climbPick` with exhausted pool.
2. Win twice in a day → bonus once. Test: `climbFinish`.
3. Old save without `climb` → defaults. Test: migrate.
4. No English voice → steps 7–8 become th2en. Test: `climbType(7,false)`.
5. Leaving the tab mid-climb and coming back → climb continues (not restarted, no crash). Task 2 browser check.

### Task 1: Climb rules (core)
**Produces:** `climbType(step, ttsOk)`, `climbStart() => {step:0, hearts:3, combo:0, used:[], miss:[], over:false, won:false}`, `climbAnswer(run, word, ok)` (mutates + returns run), `climbPick(pool, state, used) => word`, `climbFinish(state, run, today) => {bonus, newRecord}`.
- [ ] Tests (tests/climb.test.js) → FAIL → implement → PASS → commit.

### Task 2: Climb UI in the quiz tab
- [ ] Start screen, climb screen (mini staircase + 🧗, hearts, step x/10, combo), result screen per spec; home quick action "แบบทดสอบ" opens it; browser checks for Review Focus 5, a full win, a loss, best record, new-record celebration, no-voice steps; commit.

### Task 3: Final review, one fix pass, commit.
