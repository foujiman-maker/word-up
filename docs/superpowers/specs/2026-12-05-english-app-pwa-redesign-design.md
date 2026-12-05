# English vocab app — style A redesign + installable PWA

Date: 2026-12-05 · Status: draft for approval

## Intent and the why

The app (`english-app/index.html`, one file, ~370 lines of vanilla HTML/CSS/JS)
teaches Thai beginners English vocabulary through flashcards (Leitner boxes),
a 10-question quiz, listen-and-speak practice and a progress screen. It is
currently a working prototype seeded with fake progress, published only as a
private claude.ai artifact.

The owner will hand it to **students / customers of mixed ages (kids to
adults)**, who open it **on their own phones from a link the owner sends**.
This round is about making it **look good and feel smooth** — enough that a
paying customer sees a real, trustworthy app, not a demo.

Success: a student taps the link, adds it to their home screen, opens it
full-screen with an app icon, and every interaction (flip, answer, switch
tab) feels fluid and polished on a phone.

## Goals

1. Visual redesign in **style A — "bright and friendly"** (chosen by the owner
   from three mockups): cobalt `#2747d6` header band with rounded bottom
   corners, white raised cards on a pale `#f4f6fb` background, sunny yellow
   `#ffd23f` progress accents, soft blue tags, primary buttons filled cobalt,
   secondary buttons white with a coloured outline. Reference mockup:
   `.superpowers/brainstorm/820-1796455969/content/visual-style.html`, option A.
2. **Mobile-first layout**: bottom tab bar (บัตรคำ / แบบทดสอบ / ฟัง-พูด / สถิติ)
   with icons, primary actions within thumb reach, 44px+ touch targets, safe-area
   insets for notched phones. Still usable on tablet/desktop (centred column).
3. **Feels like a native app**: smooth card flip, press feedback on buttons,
   gentle screen transitions, a small celebration on correct answers and on
   hitting the daily goal, haptic tap via `navigator.vibrate` where supported.
   All motion respects `prefers-reduced-motion`.
4. **Installable PWA**: web app manifest (Thai name, theme colour cobalt,
   `display: standalone`, portrait), app icons (192, 512, maskable, Apple touch
   icon), a service worker that caches the app shell so it opens offline.
5. **Clean first run for real users**: remove the seeded fake progress; new
   users start at 0. A short welcome screen on first launch (what the app does,
   a hint to add it to the home screen) — shown once.
6. Readable for all ages: large English word, clear Thai text, sufficient
   contrast.
7. **An emoji for every word** (owner added): each of the 40 words gets one
   fitting emoji, shown large on the flashcard front, in the speak tab, and as
   a visual cue in quiz options where it doesn't give the answer away (never on
   th→en / en→th answer choices). Stored as an `emo` field on each word.
8. **Sound effects** (owner added): correct, wrong, card flip, goal reached.
   Generated with the Web Audio API (no audio files, works offline), short and
   soft. On by default, mutable in settings; mute state also mutes vibration.
9. **Settings screen** (owner added), reached from a gear in the header:
   speech speed (slow / normal / fast), sound effects on/off, daily goal
   10 / 20 / 30 (default 20), theme light / dark / follow system. Reset progress
   moves here, behind a confirm step. Settings persist in localStorage.
   Because theme is a setting, style A gets a dark variant (deep navy
   background, same cobalt / yellow accents).
10. **Shareable progress card** (owner added): a button on the stats screen
    builds an image (canvas, ~1080×1350) in style A with the Word Up name,
    streak, XP, words mastered (box ≥ 4, the same measure the stats screen
    already uses, so the two numbers never disagree) / 40, and today's date, plus an
    optional student nickname typed at share time (remembered for next time).
    Shared through the Web Share API with the image file where supported
    (LINE, Facebook, etc.); otherwise downloaded as a PNG. Purpose: students
    send it to the teacher, and it doubles as word-of-mouth advertising.

## Non-goals

- More vocabulary, new categories, sentences or lessons (content stays the 40
  words / 6 categories; planned as the very next round: 300–500 words in
  levels with daily lessons).
- Accounts, login, cloud sync, teacher dashboard. Progress stays per device in
  localStorage.
- Rebuilding in a framework (React etc.) or adding a build step.
- Native app-store apps.

## Anti-goals

- Looking childish to adults or dull to kids (that is why A was picked over the
  game-like and dark options).
- Fake numbers in front of customers.
- Breaking the existing learning features while restyling them.
- Motion that slows down learning or makes anyone queasy.

## Constraints

- **Everything free (owner decided):** no paid services, APIs, libraries,
  fonts or hosting, and no server or database. Anything that would cost money
  (accounts, teacher dashboard, custom domain) waits for a later round, only if
  the app does well.

- Plain HTML/CSS/JS, no dependencies, no build step — the owner must be able to
  upload the folder as-is to free static hosting.
- Must work on Android Chrome and iOS Safari, installed and in-browser.
- Speech recognition is unavailable on iOS and in some contexts; the existing
  self-rating fallback must keep working everywhere.
- Fonts currently come from Google Fonts; offline use needs them cached or
  self-hosted (builder's call which).
- Thai UI language throughout.

## Approaches considered

1. **Single file, restyled, shared as a public claude.ai artifact.** Simplest,
   nothing to sign up for, but cannot be installed to the home screen, no
   offline, wrapped in claude.ai's frame.
2. **PWA on free static hosting (GitHub Pages or Netlify)** — **chosen by the
   owner.** Installable, full-screen, offline, own URL; the owner must create a
   hosting account and upload (we provide files and step-by-step Thai
   instructions).
3. Framework rewrite — dropped: large, adds a build step, no visual benefit.

The same `index.html` should still render correctly if published as an
artifact for preview (service worker simply won't register there).

## Decided by the owner

- Audience: students/customers, mixed ages. Device: their own phones via link.
- Priority this round: look and smoothness.
- Visual direction: A.
- Delivery: PWA (approach 2).

## My calls (owner can override)

- Recommend **GitHub Pages** as the host in the instructions, with Netlify
  drag-and-drop as the alternative (no Git knowledge needed).
- Keep localStorage key compatible (`eng-vocab-v1`) but drop the `sample`
  seed; a stored sample state is reset on first run of the new version.
- Daily goal stays 20 actions.
- Welcome screen asks nothing (no name entry) — two or three swipeable/tappable
  panels and a "เริ่มเลย" button.
- File layout: `index.html`, `manifest.webmanifest`, `sw.js`, `icons/`,
  optionally `fonts/`, plus `README-ติดตั้ง.md` with hosting steps.

### Settled after the builder check (my calls unless noted)

- **Existing data:** no real users exist yet, only the owner's prototype copy.
  Detect the seeded state (`sample: true`) and wipe it once; real progress
  (no `sample` flag) is kept.
- **Features that must not regress:** flashcards with category filter, flip
  (tap / Space), ← → rating, Leitner boxes 0–5 and box indicator; quiz of 10
  questions with types en→th, th→en, listen and fill-blank, feedback, +10 XP,
  end-of-quiz review list; speak tab with normal/slow TTS, mic recognition with
  Levenshtein ≥ 0.8 pass and the self-rating fallback, +8 XP once per word;
  stats (KPIs, 7-day chart, box distribution, per-category progress); streak,
  XP, daily count (goal 20); reset. Markup and JS may be restructured freely as
  long as these behave the same.
- **Hosting paths:** all URLs relative (`./`), manifest `start_url` and `scope`
  `./`, so it works at a domain root or a GitHub Pages sub-path. The README
  warns that changing the URL later resets students' progress (progress is per
  site address).
- **Audio:** speech uses the device's built-in `speechSynthesis`; no audio files.
  When no English voice exists, show a short Thai note and keep the rest usable.
  Offline the app opens and works; TTS works when the device voice does.
- **Updates:** the service worker waits; the app shows a small Thai banner
  "มีเวอร์ชันใหม่ · แตะเพื่ออัปเดต" and reloads only when tapped — never mid-quiz.
- **Install hint:** Android/Chrome gets an install button (`beforeinstallprompt`);
  iOS Safari gets Thai step-by-step (Share → เพิ่มไปยังหน้าจอโฮม); hidden when
  already running installed.
- **Thai copy:** drafted by me; the owner reviews it when testing before release.
- **App name and icon (owner decided the name):** "Word Up". Manifest
  `name`: "Word Up · ฝึกคำศัพท์อังกฤษ", `short_name`: "Word Up"; page title
  the same. Icon (my call): a white word card with "Aa" on cobalt `#2747d6`,
  small sunny-yellow `#ffd23f` dot; maskable variant with safe-zone padding.

## Left to the builder

- Exact component styling, icon set (inline SVG preferred), animation timings.
- How the icon PNGs are produced (from an SVG design in the style A palette).
- Font strategy for offline (self-host subsets vs. service-worker runtime cache).
- Service worker cache naming/versioning so updates reach installed users.
- Choice of the 40 emoji, sound-effect waveforms, share-card layout details.
