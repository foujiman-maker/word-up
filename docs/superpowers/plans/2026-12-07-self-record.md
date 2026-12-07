# Self-record Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Learners record themselves on the speaking page and replay or compare with the model voice.
**Architecture:** UI-only feature in `js/app.js` + markup/CSS in `index.html`. Uses `getUserMedia` + `MediaRecorder`; the clip is an in-memory object URL.
**Tech Stack:** vanilla JS, Playwright e2e with a fake recorder.
**Spec:** `docs/superpowers/specs/2026-12-07-self-record-design.md`

## Global Constraints
- Free; no new dependency. Bump `sw.js` CACHE to `wordup-v21`.
- XP, review, unlock and existing-user progress must not change.

## Review Focus
1. Leaving the view or changing word while `getUserMedia` is still pending: the late stream must be stopped and no clip shown.
2. Mic tracks always stopped (auto-stop, manual stop, cancel, error).
3. Speech-check mic pressed while recording.
4. Compare when TTS never fires `onend`: own voice still plays (fallback).
5. Browser without MediaRecorder: controls hidden, no errors.

### Task 1: Record, replay, compare
**Files:** `index.html` (markup after `#spFb`, CSS, reduced-motion rule), `js/app.js` (speak gains `onend`; recorder logic; hooks in `spDraw`, `spBuild`, `go`, `#spMic`), `sw.js`, `e2e/record.spec.js`.

**Interfaces — Produces:** `#spRecBox`, `#spRec` (`aria-pressed`), `#spMine` row with `#spMinePlay`, `#spCompare`; `recCancel()` (stop + discard), `clipDrop()`; `speak(text, rate, onend)`.

- [ ] Step 1: write `e2e/record.spec.js` with a fake `getUserMedia`/`MediaRecorder`/`Audio.play`:
  - record → stop → `#spMine` visible, play count 1, tracks stopped, `xp` and `spoken` unchanged
  - auto-stop after 5 s (`page.clock`)
  - next word → `#spMine` hidden
  - permission denied → message shown, `#spRec` idle
  - speech-check mic while recording → recorder stopped, recognition started
  - compare → speak called, then own clip plays
  - no `MediaRecorder` → `#spRecBox` hidden
- [ ] Step 2: run `npx playwright test e2e/record.spec.js`. Expected: FAIL (no `#spRec`).
- [ ] Step 3: implement.
- [ ] Step 4: run `npx playwright test` and `node --test`. Expected: all pass.
- [ ] Step 5: commit.
