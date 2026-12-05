# Word Up — 300 words in step-by-step lessons

Date: 2026-12-05 · Status: draft for approval
Builds on: `2026-12-05-english-app-pwa-redesign-design.md` (style A PWA, shipped on branch `word-up-redesign`)

## Intent and the why

Word Up has 40 words; a keen student finishes them in a few days and then has
nothing new, so customers drop off. This round grows the vocabulary to **300
beginner words** and changes how students move through them: **step by step,
with the app telling them what to learn next**, because the audience (Thai
beginners of mixed ages, on their own phones) mostly wants a guide rather than
a free choice. The owner will review all 300 words in a spreadsheet before
students see them, and wants to keep editing words later without touching
code.

Success: a new student opens the app, sees a lesson path, does lesson 1 today,
passes its test and sees lesson 2 open; an adult who already knows the basics
passes a level test and jumps ahead; the owner fixes a translation in Google
Sheets, re-uploads one file, and students get the fix.

## Goals

1. **300 words** in **30 lessons of 10 words**, grouped into **3 levels of 10
   lessons** (owner agreed to the shape):
   - ระดับ 1 คำรอบตัว (e.g. greetings, numbers, colours, family, food, body, animals…)
   - ระดับ 2 ชีวิตประจำวัน (home, school, travel, shopping, time…)
   - ระดับ 3 สื่อสารได้ (feelings, jobs, health, weather, common verbs…)
2. The **40 existing words become lessons 1–4** with their ids unchanged, so
   progress already stored on a phone still points at the right words.
3. **Lesson path** as the home of the บัตรคำ tab: levels with their lessons,
   ✅ done / ▶️ current (with words seen x/10) / 🔒 locked, "เรียนต่อ" on the
   current lesson.
4. **Inside a lesson**: flashcards for its 10 words → speaking practice for
   those words → **lesson test** (10 questions on the lesson's words, same
   four question types as the quiz, listening dropped when the phone has no
   voice). **Pass = 8/10 or better**; passing marks the lesson done and opens
   the next one. Failing shows the words to review and allows a retry
   immediately.
5. **Locking (owner decided): locked, plus a level skip test.** Lesson 1 is
   always open; lesson n opens when lesson n−1 is passed. Each locked level
   offers "สอบข้ามระดับ": 20 questions drawn from that level's 100 words;
   **16/20 (80%) or better** opens every lesson in that level and all levels
   before it. Failing changes nothing and can be retried any time.
6. Practice outside lessons uses **only unlocked words**: the free flashcard
   review ("ทบทวนคำที่เรียนแล้ว", Leitner order as today), the quiz tab (10
   questions from unlocked words; needs at least 10 unlocked words, which
   lesson 1 provides) and the speak tab (filter by lesson instead of category).
7. **Stats** move from categories to levels: mastered x/300, per-level
   progress, lessons done x/30; the share card shows x/300 and lessons done.
8. **Words live in spreadsheet files (owner decided: CSV)** that the app reads
   directly:
   - `data/words.csv` — columns: `id, lesson, en, say, th, ex, exth, emo`
   - `data/lessons.csv` — columns: `lesson, level, title, emo`
   - UTF-8 (with or without BOM), comma separated, quotes for fields with
     commas; opens in Excel and Google Sheets. The service worker caches both,
     so offline still works.
9. **Robust loading**: a malformed row (missing `id`/`en`/`th`, unknown lesson,
   duplicate `id`) is skipped, never crashing the app; if a lesson ends up with
   fewer than 4 valid words it is hidden. If the files cannot load at all
   (first visit offline), show a friendly Thai screen with a retry button.
10. **Owner's editing guide** added to `README-ติดตั้ง.md`: open in Google
    Sheets, edit, File → Download → CSV, upload over the old file, bump
    `CACHE` in `sw.js`; never change or reuse an `id` (progress is keyed by it);
    add new words with new ids at the end.

## Non-goals

- More than 300 words (structure allows it later by adding rows).
- Grammar lessons, sentences as learning items, audio files, pictures beyond emoji.
- Accounts, sync, teacher dashboard, anything paid (owner's "everything free" rule stands).
- An in-app word editor.

## Anti-goals

- A new student facing 300 cards at once.
- Testing students on words they have not been taught.
- Losing progress already on a phone, or after the owner edits the CSV.
- Wrong Thai readings or translations reaching paying customers unreviewed.

## Constraints

- Everything free; no server, no build step; static files only (as before).
- All previous must-not-regress behaviour holds (flip, ratings, Leitner boxes,
  quiz types, speak with fallback, stats, settings, welcome, share, PWA).
- Progress stays in localStorage key `eng-vocab-v1`, keyed by word `id`.
- Thai UI copy; mixed-age audience.

## Approaches considered (storage of the word list)

1. Words hard-coded in `js/words.js` (as today) — simplest, but the owner
   would have to edit code to fix a word.
2. **Spreadsheet (CSV) files the app reads at start-up — chosen by the
   owner.** Easy to review and edit in Excel / Google Sheets; small extra
   parsing and validation work in the app.
3. Per-level JSON files loaded on demand — dropped: 300 words are small enough
   to load at once, and JSON is not owner-editable.

## Decided by the owner

Step-by-step lessons; 3 levels × 10 lessons × 10 words; locked lessons plus a
level skip test; CSV storage; I draft the 300 words and the owner reviews them.

## My calls (owner can override)

- Lesson pass mark 8/10; level skip test 20 questions, pass 16/20.
- The 40 old words are regrouped into 4 lessons of 10 (ids kept) because their
  old categories have 6–8 words each.
- No automatic "done" for lessons 1–4 for phones with old progress (there are
  no real users yet); their word boxes are kept.
- Word choice: common beginner (CEFR A1-level) words that are useful in
  Thailand, concrete before abstract; Thai reading (คำอ่าน) in the same style
  as the existing words; one short, simple example sentence per word with a
  Thai translation; one emoji per word (repeats allowed).
- "Words seen x/10" on the current lesson counts words rated at least once.
- Category chips go away; lesson and level names replace categories everywhere.

### Settled after the builder check (my calls)

- **Ids:** integers. Old words keep 0–39; new words take 40–299 in order. The
  CSV `id` is parsed with `Number()` and must be a non-negative integer, else
  the row is skipped; progress keys stay numbers as today.
- **Old 40 → lessons 1–4 (regrouped, ids kept):** L1 ทักทาย (7 greeting words +
  `one`, `three`, `five`), L2 สีและตัวเลข (6 colours + `ten`, `twenty`,
  `hundred`, `baby`), L3 ครอบครัวและอาหาร (6 family words minus `baby` + 4 food
  words), L4 กิจวัตรประจำวัน (8 daily words + `hungry`, `delicious`). The rest
  of level 1 follows (body, animals, home basics…).
- **Levels and lessons are data-driven** from `lessons.csv` (no hard-coded
  3×10 or 300 in the UI: totals are counted). Lessons are ordered by `lesson`
  number; the lock chain runs over *visible* lessons only, so a hidden lesson
  never blocks the next one.
- **Short lessons:** a lesson needs ≥ 4 valid words to show. Its test has one
  question per word (max 10) and passes at `ceil(0.8 × n)`. A level skip test
  draws `min(20, words in level)` questions and passes at `ceil(0.8 × n)`.
- **Done state** is stored per lesson number; owner edits never take away a
  pass. New lessons added later start locked unless the previous visible
  lesson is done or their level was skipped.
- **Skipped levels:** their lessons show as ✅ "ผ่านแบบข้ามระดับ" and count as
  done in stats and on the share card (the student proved 80% of the level).
- **Distractors:** lesson test = other words from the same lesson (falling back
  to the same level); quiz tab = other unlocked words; skip test = other words
  from the level being tested (the student is choosing among that level's
  words, which is the point of the test).
- **Lesson flow is guided, not forced:** the lesson screen has three steps
  (บัตรคำ → ฝึกพูด → สอบท้ายบท) with a "next step" button; the test can be
  started at any time, and leaving mid-lesson resumes where they were. "Words
  seen x/10" counts words of that lesson with any rating or test answer.
- **Retries:** every attempt draws a fresh shuffle (new order, question types
  and distractors); no cooldown.
- **Content authoring:** I draft all 260 new entries (translation, คำอ่าน in
  the existing hyphenated style, example + Thai translation, emoji) and run a
  validation script over the CSV. Everything is clearly marked as a draft for
  the owner's review; release to students waits for that review (no in-app
  gate).
- **Screens reworked in place:** stats, share card and welcome copy switch
  from categories to levels/lessons; no new screens beyond the lesson path,
  lesson screen and test results.
- **Tests:** the existing `npm test` suite must keep passing and is extended:
  the CSV parser/validator, lesson unlocking, short-lesson pass marks and skip
  logic live in Node-testable modules (same pattern as `core.js`), plus a test
  that validates the real `data/*.csv` (300 rows, ids unique, every lesson has
  10 words, required fields filled).

## Left to the builder

- Exact 300-word list and lesson titles (within the level themes above), the
  lesson-path visual details in style A, CSV parser implementation,
  how the lesson flow screens are laid out, state field names for done lessons
  and skipped levels.
