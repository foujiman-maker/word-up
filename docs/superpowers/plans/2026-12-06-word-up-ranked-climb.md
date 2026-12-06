# Endless ranked climb Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Endless climb with a server-judged weekly leaderboard on Cloudflare Workers + D1, plus an offline unranked climb.
**Architecture:** Shared pure rules in `js/core.js` (endless types, height bands, word pick, question view). Server game in `worker/src/game.cjs` (pure, takes a D1-like `db`, clock, random, turnstile verifier) behind `worker/src/index.js` (routing, CORS, env). Tests run the real SQL on Node's built-in `node:sqlite` through a tiny D1 adapter (`tests/helpers/fake-d1.cjs`). A local dev server (`scripts/dev-worker.mjs`) serves the Worker for browser checks without a Cloudflare account. App UI in `js/app.js`, API client + config in `js/online.js`.
**Tech Stack:** vanilla JS, Cloudflare Workers (ESM), D1 (SQLite), Turnstile, node:test.
**Spec:** `docs/superpowers/specs/2026-12-06-word-up-ranked-climb-design.md`

## Global Constraints
- 3 hearts; correct +1 step; wrong/late −1 heart; 0 hearts over. No win/top.
- Types: 1–3 en2th · 4–6 th2en · 7–8 listen (th2en without voice) · 9–10 blank · 11+ random of the 4 (listen→th2en without voice).
- Bands: steps 1–10 level 1 · 11–25 levels ≤2 · 26+ all. No repeat until the band pool is used up.
- Timer 10 s (listen 13 s) + 2 s grace, server time, starts at `/api/run/next` (and at start for question 1).
- Week resets Monday 00:00 Asia/Bangkok (UTC+7). Top 50 + own rank. Ties: earlier `reached_at` first.
- Names 2–16 chars `[ก-๙A-Za-z0-9 _-]`, unique case/space-insensitive, released after 30 days unused or on ban; rename max once per 24 h.
- Limits: 30 runs/h/device, 300 runs/h/IP (salted hash). One active run per device.
- Flags: median < 0.8 s over ≥15 answers · ≥10 consecutive < 0.5 s · stdev < 0.15 s over ≥20 answers.
- Ranked XP/memory box only for unlocked words. Old 10-step best not carried over (`climb.v = 2`).
- `js/online.js` empty `API_URL` → offline climb only. No new app dependencies. Free tier only.

## Review Focus
1. Reloading or switching tabs mid-question must not reset or extend the timer → `/next` with an open question returns the same question and remaining time. Test in game tests.
2. Answering twice / answering an over run / unknown run → rejected, no double step. Test.
3. Week boundary: run started Sunday 23:59 BKK scores in the week it started. Test `weekKey`.
4. Name taken by another device but unused 31 days → claimable; banned name never. Test.
5. Server unreachable mid-run → app shows retry, never a crash; run can resume via `/next`. Browser check with dev server stopped.

### Task 1: Core endless rules
**Produces:** `Core.climbTypeEndless(step, ttsOk, rand=Math.random)`, `Core.climbBand(step) => maxLevel|Infinity`, `Core.climbPool(words, step, used) => words` (band filter, then unused, fallback to band), `Core.questionView(w, t, opts) => {t, prompt:{en?,th?,ex?,exth?,emo?,say?}, labels:[4], blankOk}`, `climbAnswer` without win, `climbFinish(state, run) => {newRecord}` on `state.climb.best` (practice best), `migrate` climb `{best, ranked, v:2}` (old saves → best 0).
- [ ] Update tests/climb.test.js → FAIL → implement → PASS → commit.

### Task 2: Server game + database
**Files:** `worker/schema.sql`, `worker/src/game.cjs`, `worker/src/badwords.cjs`, `worker/src/words.generated.cjs` (from `scripts/build-worker-words.cjs`), `tests/helpers/fake-d1.cjs`, `tests/worker-game.test.js`.
**Produces:** `createGame({db, words, now, rand, verifyTurnstile, salt}) => {start, answer, next, board, rename, admin:{list, remove, ban, unban}}`; each returns `{status, body}`. `weekKey(ms)`, `checkName(s) => {ok, key, reason}`, `flagsOf(times)`.
- [ ] Tests for Review Focus 1–4, rate limits, flags, unique names, XP-free server → FAIL → implement → PASS → commit.

### Task 3: HTTP layer + dev server
**Files:** `worker/src/index.js`, `worker/wrangler.toml`, `worker/package.json`, `scripts/dev-worker.mjs`, `tests/worker-http.test.js`.
**Produces:** routes `POST /api/run/start|answer|next`, `GET /api/board`, `POST /api/name`, `GET|POST /api/admin/*` (header `x-admin-password`), CORS `*`, JSON errors.
- [ ] Tests (routing, CORS preflight, admin auth, bad JSON) → FAIL → implement → PASS → commit.

### Task 4: App
**Files:** `js/online.js` (config + API client + device id), `js/app.js`, `index.html`, `sw.js` (ASSETS + CACHE v4), `tests/online.test.js`.
- [ ] Quiz tab: start screen with board/rank/reset note, nickname sheet, ranked run with timer bar, retry on network error, result screen; offline endless climb; settings rename row; home button text; commit.

### Task 5: Admin page + deploy guide
- [ ] `admin.html` (standalone), README section "ตารางอันดับออนไลน์" with step-by-step Cloudflare setup; commit.

### Task 6: Browser end-to-end with dev server (Review Focus 5), Task 7: final review + one fix pass.
