# Round 1 — keep learners in their task — design

Source: the user's brief "งานปรับ Word Up สำหรับ Claude", round 1 (5 fixes). Web PWA only; no new dependencies.

## Why
Learners lose their place or get wrong results in five spots: leaving settings, speaking practice, overlay panels, reduced motion, and sound/vibration settings. Goal: they always come back to what they were doing, and feedback matches what they just did.

## Non-goals / anti-goals
- No visual redesign (that is round 2). No swipe gestures. No changes to XP, review, unlock, or saved progress rules.
- Anti-goal: an old save losing data or a setting changing meaning after the update.

## 1. Return from settings
- `go("settings")` from any view stores `{ view, scrollY }` of the view it left, unless the current view is already settings (re-opening keeps the first origin).
- `#closeSettings` returns to the stored view without rebuilding the parts the learner was in: lesson view keeps the open lesson (`lessonCtx`), cards keep `deck` and `ci`, stats re-renders (stateless), then restores `scrollY`. Home/path/quiz re-render as today.
- Words not loaded yet: keep today's behaviour.
- Accept: from lesson 1 → settings → back shows lesson 1; from card 3 → back shows "บัตรที่ 3 จาก 10"; from stats → back shows stats.

## 2. Speaking practice
- Each mic press starts a round `{ token, wordId, recognizer }`. A second press while a round is live is ignored.
- `spDraw` for a different word, `spBuild`, `#spPrev/#spNext`, and `go()` to another view abort the live round (`recognizer.abort()`) and drop its token.
- Result, error and end handlers do nothing unless their token is the current one and the shown word is still `wordId`. `passed(wordId)` takes the word explicitly.
- Self-assessment (`#spSelf`) shows whenever the mic is unavailable or errors, as today.
- Accept: start on word A, move to word B, late result arrives → nothing recorded for A or B, B's screen unchanged.

## 3. Overlay panels (`#sheet`, `#shareSheet`, `#welcome`)
- One helper: `openDialog(overlay, { labelledBy, cancellable })` / `closeDialog(overlay)`.
  - Remembers the opener (`document.activeElement`), marks `header.hd`, `main`, `nav.tabs` with `inert` (and `aria-hidden="true"` as fallback), moves focus to the first focusable control in the panel.
  - Tab / Shift+Tab cycle inside the panel.
  - Escape closes cancellable panels (`#sheet`, `#shareSheet`). `#welcome` is not cancellable by Escape; its skip button stays.
  - Close restores `inert`/`aria-hidden`, then focus to the opener if it is still in the page.
- Every panel has `role="dialog"`, `aria-modal="true"` and a name: `#sheet` uses its first heading (id assigned on open), `#shareSheet` keeps `shareTitle`, `#welcome` uses its panel heading.
- Accept: with the keyboard only, open/close the share panel, rename, and confirm a skip-level test; the welcome screen still has "ข้าม".

## 4. Reduced motion
- Under `prefers-reduced-motion: reduce`: `.mic.live` has no pulse but keeps its colour and the "กำลังฟัง… พูดเลย" label; `.dots i` and `.qtimer i` have no transition (the timer bar still shows the real remaining time); card in/out and confetti already stop (keep). Results and XP toasts appear at once (already no count-up; verify).

## 5. Sound effects and vibration
- New setting `vibrate` (boolean). `loadSettings`: missing → copy the old `sound` value. `buzz` checks `vibrate`; `sfx` checks `sound`. Word pronunciation (`speak`) depends on neither.
- Settings: two switches, "เสียงเอฟเฟกต์" and "การสั่น". If `navigator.vibrate` is missing, the vibrate switch shows a note "เครื่องนี้สั่นไม่ได้" and is disabled.
- Vibrate only on meaningful events (my call): wrong answers (cards "ยังจำไม่ได้", quizzes, climbs), speaking pass, celebrations (goal, lesson pass, record), and as a preview when switching vibration on. Correct taps and perk changes no longer vibrate. On-screen text feedback stays for every event.

## Tests
- Unit: `loadSettings` vibrate migration (missing → sound value; explicit value kept).
- E2E: settings return (lesson, card 3, stats); speaking late result with a stubbed SpeechRecognition; keyboard dialog flows (share, rename, skip-level confirm, Escape, focus return); reduced motion (mic label, no animation on `.mic.live`); sound off + vibrate on persists after reload, and pronunciation still calls `speechSynthesis.speak`.
- Real phones: listed for the user to try (mic, vibration, VoiceOver/TalkBack).
