# Word Up — "ปีนบันได" quiz (short design)

Date: 2026-12-05 · Status: approved in chat (owner picked option B from the sketch)

## Why
The quiz tab is 10 random questions with no sense of progress. The owner wants something
playful that anyone understands without explanation.

## Decided (owner)
Option B: one button starts a climb of **10 steps**; a correct answer climbs one step and the
next question gets a little harder; **3 hearts**, a wrong answer costs a heart; reaching step 10
wins; the app keeps a **best record**. XP keeps the once-per-word-per-day rule.

## My calls
- **Replaces the quiz tab content** (tab name stays แบบทดสอบ). The lesson tests and skip
  tests are unchanged.
- **Difficulty by step:** 1–3 อังกฤษ → ไทย · 4–6 ไทย → อังกฤษ · 7–8 ฟังแล้วเลือก (ไทย → อังกฤษ
  when the phone has no voice) · 9–10 เติมคำในประโยค. Always 4 choices (same fair-choice rules
  as tests).
- **Wrong answer:** lose a heart, stay on the same step (never slide down), next question is a
  different word. 0 hearts → climb over at the step reached.
- **Words:** from unlocked words, weakest (lowest memory box) first with some randomness; no
  word repeats within a climb while others are available.
- **Combo:** consecutive correct answers show "🔥 x3" — display only.
- **Rewards:** correct answers pay quiz XP (+10, once per word per day). Reaching the top
  pays **+20 XP once per day**. Best step and number of wins are saved; a new record gets a
  small celebration.
- **Screens:** start screen (staircase picture, best record, one big "เริ่มปีน" button, one line
  of rules) → climb screen (mini staircase with 🧗 on the current step, hearts, step x/10,
  combo, question) → result (reached step, record/new record, words to review, "ปีนอีกครั้ง").

## Not in scope
Timers, leaderboards, choosing difficulty, sharing climb results.
