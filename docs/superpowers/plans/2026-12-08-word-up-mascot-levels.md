# Word Up mascot levels — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (chosen: native, owner said "เริ่มสร้างเลย"). Steps use checkbox (`- [ ]`) syntax.

**Goal:** XP becomes a level ("Lv."), the Word Up mascot grows through 4 stages, earns 8 wearable items and titles, and every 5 levels a streak freeze.

**Architecture:** Pure rules in `js/core.js` (level curve, stage/gear/title tables, claim rewards, streak freeze, migrate). UI in `js/app.js` (header Lv pill, home mascot card, new `v-mascot` view, level-up sheet, mascot-with-gear renderer used by `climberHTML`). Art already in `icons/` (`climber`, `stage-*`, `gear-*` .webp).

**Tech Stack:** vanilla JS, CSS, node:test, Playwright (Pixel 7, channel chrome).

**Spec:** `docs/superpowers/specs/2026-12-08-word-up-mascot-levels-design.md`

## Global Constraints

- Storage key `eng-vocab-v1`; old saves keep xp/box/days/done/climb unchanged; no retro celebrations, no retro freezes.
- Need for Lv n→n+1 = `100 + 50*(n-1)`; cumulative `xpForLevel(L) = 100*(L-1) + 25*(L-1)*(L-2)`.
- Stages: paper 1–9, notebook 10–24, book 25–49, golden 50+.
- Gear: headband 3, pencil 6, glasses 8, scarf 12, cap 15, medal 20, cape 30, crown 40. One worn at a time.
- Titles: 1 มือใหม่หัดปีน, 5 นักเก็บคำ, 10 นักล่าคำศัพท์, 15 หนอนหนังสือ, 20 นักพูดตัวยง, 25 ปรมาจารย์คำศัพท์, 35 ตำนานบันได, 50 เซียนภาษา.
- Freeze: +1 at each level divisible by 5, max 2; auto-used only when the whole gap fits.
- Supporter perks untouched; emoji climbers show without gear; ranked still sends the emoji.
- Reduced motion: no animation, same text. Bump `sw.js` CACHE, add new icons to ASSETS.

## Review Focus

1. Old save with big XP opens → no sheet, correct Lv (e2e: xp 3000 → Lv.10, no sheet).
2. Jump of several levels at once (lesson/level bonus) → one sheet, freezes counted per multiple of 5, cap 2 (unit).
3. Gap of 2 missed days with 1 freeze → nothing used, streak breaks, freeze kept (unit).
4. Saved `gear` not unlocked or unknown → treated as none (unit: migrate).
5. Level-up during a quiz question → sheet waits for the next button (e2e: sheet hidden right after answering, visible after next).

---

### Task 1: Core rules

**Files:** Modify `js/core.js`; Test `tests/levels.test.js`

**Interfaces — Produces (exported from Core):**
- `xpForLevel(lv: number) → number`; `levelOf(xp) → { lv, into, need }`
- `STAGES: [{id, from}]`, `stageOf(lv) → id`
- `GEAR: [{id, lv, slot, name}]`, `gearOk(id, lv) → boolean`
- `TITLES: [[lv, text]]`, `titleOf(lv) → text`
- `FREEZE_MAX = 2`; `claimLevels(state) → null | { from, to, gear: GEAR[], stage: id|null, title: text|null, freezes: n }` (sets `lvSeen`, `freezeLv`, `freezes`)
- `useFreezes(state, today?) → n` (marks `state.frozen`, lowers `state.freezes`)
- `streak(days, today?, frozen?)` — frozen dates count
- `migrate` / `fresh` add `lvSeen, freezes, freezeLv, frozen, gear`

- [ ] Write tests: curve table values (Lv.2 100, Lv.3 250, Lv.5 700, Lv.10 2700, Lv.25 16200, Lv.50 63700; xp 0 → lv 1; xp 99 → 1, 100 → 2); stage edges 9/10, 24/25, 49/50; titleOf; gearOk; claimLevels single and multi-level (xp 0→5000: one result, freezes min(2, count of 5,10,…≤to)); migrate old save (xp 3000 → lvSeen 10, freezeLv 10, freezes 0, gear null, xp/box/days equal), bad gear → null; useFreezes (1 gap + 1 freeze → used; 2 gaps + 1 → none; no history → none; idempotent); streak counts frozen.
- [ ] Run `node --test tests/levels.test.js` → FAIL (not defined)
- [ ] Implement in core.js
- [ ] Run `node --test` → all pass
- [ ] Commit

### Task 2: UI — mascot renderer, header, home card, mascot screen

**Files:** Modify `js/app.js`, `index.html`, `sw.js`; Test `e2e/levels.spec.js`

**Interfaces — Consumes:** Task 1 exports. **Produces:** `mascotHTML({ lv?, gear?, plain? }) → html`; `climberHTML(c, other?)`; view `mascot`; header `#lvPill` (with hidden `#sXp` kept), `#sLv`.

- [ ] Tests: old save xp 3000 → `#sLv` "10", no `#sheet`; open mascot screen from `#lvPill`, wear headband → stairs `.mc` has `gear-headband` image.
- [ ] Run → FAIL; implement; run → PASS; full e2e suite green; commit.

### Task 3: UI — level-up sheet, freeze notice

**Files:** Modify `js/app.js`, `index.html`; Test `e2e/levels.spec.js`

- [ ] Tests: save xp 95 → answer one lesson-test question right → sheet hidden until next pressed → sheet shows "Lv.2", reload → no sheet; reduced motion → sheet still shows text.
- [ ] Run → FAIL; implement `showLevelUp(r)`, queue while in a question; freeze toast; run → PASS; full suites; commit.
