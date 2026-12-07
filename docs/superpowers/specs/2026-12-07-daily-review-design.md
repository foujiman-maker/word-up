# Daily review ("ทบทวนวันนี้") — design

## Why
The home "ทบทวน" button puts every unlocked word in one deck. After two weeks that is 100+ cards with no clear end, so learners (many arriving from TikTok) have no daily task they can finish. Goal: a small, finishable review each day that brings back the words closest to being forgotten, including well-known words now and then.

## Goals / non-goals
- Goal: each day, show at most 12 words that are due; when done, home shows "ทบทวนครบแล้ว ✓" until tomorrow.
- Goal: words never "graduate" forever; box 5 words return every 14 days.
- Non-goal: per-word ease factors (Anki/SM-2), reminders/notifications, new question types.
- Anti-goal: a review pile that keeps growing during the day; breaking old saves.

## Approaches
- **A. Store a due date per word (chosen by the user).** Interval by box after a rating: wrong → tomorrow; box 1 → 1 day, 2 → 2, 3 → 4, 4 → 7, 5 → 14.
- B. No new data, pick the 12 lowest-box words. Rejected: box 5 words would never come back.
- C. SM-2 style ease per word. Rejected: too complex for 700 words.

## Design
- **State:** `state.due = { [wordId]: "YYYY-MM-DD" }` and `state.today.reviewed = { [wordId]: 1 }`. `migrate` keeps both (object or empty). Old saves: a seen word (in `box`) with no `due` counts as due today.
- **One rating function in core:** `rateWord(state, id, ok, today)` sets `box` (existing `rateBox`) and `due` (interval above). Every place that changes `box` today uses it: flashcards, lesson/level test, practice climb, and ranked climb (the server judges the answer, but the app already updates the local box for words in open lessons).
- **Daily queue (core, pure):** `reviewQueue(state, words, today, cap = 12)`: seen words with `due <= today` that were not reviewed today, most overdue first, then lowest box; length = `min(cap - reviewedTodayCount, …)`, never below 0. A word counts as reviewed today when it is rated inside the daily-review deck.
- **Home:** the quick "🔁 ทบทวน" button becomes "ทบทวนวันนี้ · N คำ" and opens a flashcard deck of the queue (existing `buildDeck`). When N = 0 and something was reviewed today: "ทบทวนครบแล้ว ✓" (disabled look, tap shows a toast). When nothing has been learned yet: hide the count, keep a hint to start lesson 1.
- **Path tab:** keeps "ทบทวนคำที่เรียนแล้ว (all)" unchanged for learners who want more.
- **XP / goal / streak:** unchanged rules (cards XP once per word per day).
- **Cache:** bump `CACHE` in `sw.js`.

## Tests
- Unit (node --test): interval table, wrong → tomorrow, migrate of old save, queue order and cap, cap counts words already reviewed today, no `due` → due today.
- E2E (Playwright): learn lesson 1 cards, set due dates in the past via localStorage, reload, home shows "ทบทวนวันนี้ · 10 คำ", review all, home shows "ทบทวนครบแล้ว ✓".

## Left to the builder
Exact button styling, toast wording, and where the queue function lives inside `core.js`.
