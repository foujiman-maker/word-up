# "ใช้จริง" phrase box — short design

**Why:** learners want to talk with real people, in Thailand and abroad. Words alone don't show how to use them; ready-to-say sentences per situation do.

**Approved (user, 2026-12-08):** a separate box on the home screen. The content is the user's reviewed file: 500 sentences in 20 situations, each with a Thai meaning and a Thai description of when to use it (`situation_th`). Gender particles (ครับ/ค่ะ/คะ) are removed so one meaning fits every learner.

## Behaviour
- **Home:** a full-width card "💬 ประโยคใช้จริง" showing "20 สถานการณ์ · พูดผ่านแล้ว N/500". It is open from the start (no unlock).
- **Situation list:** each situation shows its icon, name and "passed/total".
- **Practice:** reuses the speaking card: listen, slow, mic (stars + sound tip + own take), compare, prev/next within the situation. It shows the situation description above the sentence and the Thai meaning below. A chip leads back to the situation list.
- **XP:** a sentence passed by speaking gives 8 XP once ever (`state.phrases[id]`), like a spoken word. Practising a sentence counts toward today's practice (streak and daily goal), like a word does.
- **No change** to lessons, unlocks, review, the word speaking counts, or existing saves. Old saves gain `phrases: {}`.
- **Sentence grading** uses the same rule as words, plus tolerance for what recognisers write: punctuation, apostrophes, digits ("3" = three, "24" = twenty-four, "3:00"), ordinals, and ok/okay. It is never stricter than before.
- The phrase list loads on first open, is cached by the service worker, and works offline after the first visit.
- Recording without a speech check is capped at 8 s for sentences (5 s for words).

## Data
- `data/phrases.csv` with columns `id,group,emo,en,th,situation_th`. The owner can edit it; bad rows are skipped and reported.
- `scripts/build-phones.cjs` also covers phrase words.
