# Guided tips for first-time learners (design)

## Intent
New learners meet the app's features one at a time, at the moment they reach each one, instead of one slide tour up front.
The welcome story (who made Word Up and why) stays; tips teach how to use it.

## Goals / non-goals
- Goal: the first lesson walks the core loop (start lesson -> 3 steps -> flip card), later features explain themselves the first time they are reached.
- Goal: existing learners never see a tip about something they have already done.
- Non-goal: dimming overlay, focus trap, forced path. A tip never blocks the screen; the learner can ignore it.
- Anti-goal: a tip that stacks on another, covers the thing it explains, or comes back after "understood".

## Approaches considered (user picked 3)
1. Tour slides at first open: easy, but people skip it. Rejected.
2. Scripted forced first lesson: teaches the loop, but rigid and long to build.
3. Context tips + a light first-lesson chain (chosen): same engine drives both; the first lesson is just the first three tips in order.

## Design
- State: `state.tips = { <id>: true, off: true }` (saved, in backups). Missing key in an old save -> seeded from evidence (xp, box, days, spoken, climb, done) so finished things are not explained again. `backup` tip is not seeded.
- Tips (id -> screen -> anchor): start (home, #homeGo, only while xp=0 and no words seen), steps (lesson, #stCards), card (cards, #card), xp (home, #homeMascot, once xp>0), streak (home, first stat, after xp seen), speak (speak, #spMic, text depends on speech support), climb (quiz, stairs), backup (home, #openSettings, after 3+ practice days and streak seen).
- At most one tip per screen visit, first eligible in the order above. Shown after the screen settles; skipped while a sheet, level-up or welcome is open.
- UI: small bubble next to the anchor with an arrow and a pulsing ring on the anchor (ring pulse only when motion is allowed). Buttons: "เข้าใจแล้ว" (marks seen) and "ข้ามไกด์ทั้งหมด" (sets off). Tapping the anchor itself also marks it seen and lets the tap through.
- Settings: "ไกด์แนะนำ" row with "ดูไกด์อีกครั้ง" (clears tips and off).
- XP, review, unlock and progress rules are untouched.
