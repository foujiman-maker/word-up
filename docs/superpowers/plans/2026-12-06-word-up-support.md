# Supporter perks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Add a PromptPay support sheet with honour-system cosmetic perks, a TikTok in-app hint and `?lesson=N` links.
**Architecture:** Pure perk rules in new `js/support.js` (UMD, Node-tested); link + platform rules in `js/core.js`; UI wiring in `js/app.js`; card frame in `js/share.js`; theme CSS in `index.html`.
**Spec:** `docs/superpowers/specs/2026-12-06-word-up-support-design.md`

## Global Constraints
- No server, no new dependencies, stays free. Learning content never locked.
- Perks key `wordup-perks-v1`, separate from progress; reset progress keeps perks.
- Themes: default, sakura, mint, grape, gold. Climbers: 🧗 🐱 🦊 🐼 🤖 🦄. Suggested amount 39 ฿.
- New files must be added to `sw.js` ASSETS and CACHE bumped to `wordup-v3`.

## Review Focus
1. Non-supporter (or tampered save) picks a perk → stays default. Test: `choose` rejects.
2. Corrupt / missing perks save → defaults, no crash. Test: `loadPerks`.
3. `?lesson=` with locked, unknown, non-number values → current lesson / ignored. Test: `lessonFromLink`.
4. Missing `icons/promptpay.png` would break SW install → placeholder file ships. Test: sw ASSETS test still passes (file exists).
5. Dark mode + colour theme stays readable (accent on dark bg). Browser check.

### Task 1: support.js rules
**Produces:** `Support.PERKS = {themes:[{id,name,color,dark}], climbers:[...]}`, `Support.SUPPORT = {qrReady, qr, amount}`, `loadPerks(raw) => {supporter, since, theme, climber, frame}`, `unlock(perks, today) => perks`, `choose(perks, kind, value) => boolean`.
- [ ] tests/support.test.js → FAIL → implement → PASS → commit.

### Task 2: core link + TikTok
**Produces:** `Core.lessonFromLink(state, data, search) => {lesson, locked} | null`; `platformHint` returns "inapp" for TikTok UAs.
- [ ] tests (core.test.js additions) → FAIL → implement → PASS → commit.

### Task 3: UI
- [ ] Support sheet, settings panel, home button, badge, theme attr + CSS, climber emoji, share frame/badge, link handling, INAPP text mentions TikTok, placeholder QR, sw ASSETS + CACHE, README section; browser checks for Review Focus 5; commit.

### Task 4: Final review, one fix pass, commit.
