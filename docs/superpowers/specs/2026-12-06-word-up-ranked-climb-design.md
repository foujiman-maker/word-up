# Word Up — endless ranked climb with an online leaderboard (design)

Date: 2026-12-06 · Status: draft for owner approval (builder check done; my calls marked)

## Why
The owner runs a TikTok channel that teaches English with AI-made videos; Word Up is where viewers
practise for free. The owner wants the quiz to become an endless staircase where players race for
the highest step on a shared online leaderboard — a reason to come back and to compete, which feeds
the channel ("this week's top climbers").

## Decided (owner)
- Quiz = **endless climb** (no step 10 finish), words keep coming at random.
- **Online leaderboard inside the app** (not just share cards).
- Backend on **Cloudflare** (free tier) with **server-side judging** and the 4 anti-cheat layers:
  1. server sends each question and judges each answer, so scores cannot be edited or faked;
  2. server-side 10 s answer timer and "too fast to be human" flags;
  3. Cloudflare Turnstile (free, mostly invisible) before a ranked run + run rate limits;
  4. owner admin page to remove scores and ban names/devices; suspicious runs flagged.
- No sign-in (Google login rejected: TikTok viewers and kids would drop off).

## Goals
- Anyone with the link can climb and appear on this week's board within one run.
- Normal players and curious kids cannot cheat; determined bot authors get flagged and removed.
- Stays free; the app keeps working (unranked) offline or before the backend is set up.

## Non-goals
Accounts, friends lists, prizes, real-time multiplayer, chat, stopping a skilled bot author
completely (the word list is public by design, so answers can always be looked up — the defence is
judging + timing + flags + owner removal).

## Anti-goals (would make it a failure even if it works)
- Offensive nicknames visible to children.
- A board topped by obviously fake scores with no way to remove them.
- Learning features (lessons, flashcards, speaking) gated behind being online.
- Any cost to the owner.

## Approaches (backend)
1. **Supabase** — hosted database, phone runs the game and submits a score. Easiest, but the score
   comes from the phone, so it can be faked; free projects pause after 7 idle days.
2. **Cloudflare Worker + D1** — server runs the game state and judges answers. More code, needs
   internet for ranked play. **Picked by owner**, because a public TikTok board will attract cheating.
3. Firebase — like Supabase with weaker validation rules. Dropped.

## How it works

### Game rules (both ranked and offline)
- 3 hearts; correct → up one step; wrong or timeout → lose a heart, stay; 0 hearts → run over.
- Question type by step (1-based): 1–3 อังกฤษ→ไทย · 4–6 ไทย→อังกฤษ · 7–8 ฟังแล้วเลือก (ไทย→อังกฤษ if
  the phone has no voice) · 9–10 เติมคำ · from 11 on: a random mix of the four types.
- Word difficulty rises with height: steps 1–10 level 1 words, 11–25 levels 1–2, 26+ all levels.
  No word repeats in a run until its pool is used up. Wrong options follow the existing fair-choice
  rules (`Core.optionsFor`).
- **Ranked runs use all 300 words** (everyone climbs the same ladder, regardless of lessons).
  **Offline runs** use the same rules locally, unranked, with **unlocked words only** (offline is
  practice of what the learner has opened); a height band with no unlocked words falls back to the
  whole unlocked pool. *(my call)*

### Ranked run (online)
- Phone → `POST /api/run/start {device, nick, voice, turnstile}`; server checks Turnstile, ban list,
  nickname and rate limit, creates a run, returns run id + first question.
- A question carries only what the screen needs (prompt text, 4 option labels, emoji, example
  sentence, a speak-word for listening) — never which option is right.
- Phone → `POST /api/run/answer {run, choice}`; server judges, records server time taken, returns
  correct option, word id (for XP/memory box), step, hearts, and — if the run is over — the final
  result (step reached, weekly rank, personal best, new-record flag).
- Phone → `POST /api/run/next {run}` when the player taps "ต่อไป →"; only then does the server send
  the next question and **start its timer**, so reading the feedback never costs time. *(my call)*
- Timer: 10 s per question measured on the server (13 s for listening questions, to cover speech
  playback), +2 s grace for slow networks; late = wrong. Flags use the same server times.
- One active run per device; starting a new one ends the old one. Max 30 runs per hour per device;
  max 300 per hour per IP (Thai mobile networks and classrooms share one IP — Turnstile is the main
  bot defence). IP stored only as a salted hash. An abandoned run counts at the step it reached. *(my call)*

### Leaderboard
- **Weekly board**, resets Monday 00:00 Thailand time; shows the **top 50** (nickname, best step,
  climber emoji) plus **your own rank** even if outside the top 50.
- Each device keeps its best step this week; ties → whoever reached it first ranks higher.
- **All-time personal best** (ranked) comes from the server and is shown to the player (not a public
  all-time board). Offline runs keep a separate local "สถิติฝึก". The old 10-step record is not
  carried over: the endless climb is a new game. *(my call)*
- Lives in the quiz tab start screen: big "เริ่มปีน" button, this week's board, your rank,
  "รีเซ็ตทุกวันจันทร์".

### Nicknames
- Asked once before the first ranked run (prefilled from the share-card nickname); 2–16 characters,
  Thai/English letters, digits, space, _ and -; no emoji or links.
- Checked on the server against a Thai + English bad-word list; refused names get a friendly retry.
- Device keeps its name; it can be changed in settings (max once a day).
- **Names are unique** (case- and space-insensitive), so nobody can pose as a leader the owner
  announces on TikTok. A name is released after 30 days without a ranked run, or when the owner
  bans it. *(my call)*

### Anti-cheat flags (layer 2/4)
A run is flagged (shown with ⚠️ on the admin page, still listed until removed) when any of:
median answer time < 0.8 s over 15+ answers · 10+ answers in a row under 0.5 s · answer times
nearly identical (standard deviation < 0.15 s over 20+ answers).

### Owner admin page
`admin.html` (not linked in the app, not cached offline): enter the admin password (a Worker
secret) → this week's board with flags, delete a score, ban a device or a nickname, unban.

### Supporter perks
A supporter's chosen climber emoji is shown next to their name on the board (cosmetic, keeps the
support idea consistent). Sent with the run; validated against the climber list. Like the perks
themselves this is honour-system: the server cannot know who supported. *(accepted — cosmetic only)*

### XP and memory
Correct ranked answers pay quiz XP once per word per day (existing `Core.practise`) and update the
memory box, exactly like other quizzes — **but only for words in lessons the player has unlocked**.
Words from locked lessons give no XP and leave the memory box alone, so a ranked run never marks
unopened lessons as "seen" or inflates "จำแม่น". *(my call)* The old "+20 XP for reaching step 10" is retired.

### Before the backend exists / offline
`js/online.js` holds `API_URL` and `TURNSTILE_SITEKEY`. Empty or unreachable → the quiz tab plays
the offline endless climb and says "ต่อเน็ตเพื่อขึ้นตารางอันดับ". Nothing else in the app changes.

## Constraints
- Free tiers only: Workers (100k requests/day), D1, Turnstile.
- No new dependencies in the app; the Worker reuses `js/core.js` and the same `data/*.csv`
  (copied into the Worker build by a script; README explains re-deploying after word edits).
- The owner creates the Cloudflare account, logs in once (`wrangler login`), and creates the
  Turnstile widget; Claude never handles their password. Downloading `wrangler` and deploying
  happen only with the owner's go-ahead.
- Server logic is tested locally in Node with an in-memory store (no Cloudflare account needed to
  build); D1 is used only behind a small storage interface.

## Left to the builder
File layout under `worker/`, the D1 schema, the bad-word list contents (starter list; owner can
extend), exact UI layout of the board within style A, error copy.
