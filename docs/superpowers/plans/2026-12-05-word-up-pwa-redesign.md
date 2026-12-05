# Word Up — style A redesign + PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the single-file vocab prototype into "Word Up": a polished, mobile-first, installable, offline-capable PWA in style A, with emoji per word, sound effects, settings and a shareable progress card.

**Architecture:** Split today's `index.html` into a static, build-free app: `index.html` (markup + CSS), pure logic in `js/core.js` and data in `js/words.js` (both loadable in the browser and in Node for tests), UI in `js/app.js`, with `js/sfx.js` and `js/share.js` as focused helpers. `sw.js` + `manifest.webmanifest` + `icons/` make it a PWA. All paths relative.

**Tech Stack:** Vanilla HTML/CSS/JS (no dependencies, no build), Web Speech API, Web Audio API, Canvas, Web Share API, Service Worker. Tests: Node 24 built-in `node:test`. UI checks: the in-app browser at mobile size (375×812).

**Spec:** `docs/superpowers/specs/2026-12-05-english-app-pwa-redesign-design.md`

## Global Constraints

- **Everything free (owner's rule):** no paid services, APIs, libraries, fonts or hosting; no server or database. Paid options (accounts, teacher dashboard, custom domain) only in later rounds if the app does well.
- No dependencies, no build step; folder uploads as-is to static hosting.
- Every URL relative (`./…`); manifest `start_url` and `scope` = `./`.
- Thai UI copy throughout. Name: `name` "Word Up · ฝึกคำศัพท์อังกฤษ", `short_name` "Word Up", page `<title>` "Word Up · ฝึกคำศัพท์อังกฤษ".
- Style A palette: cobalt `#2747d6`, background `#f4f6fb`, sunny yellow `#ffd23f`, tag tint `#e8edff`, wrong/coral `#d6455d`, cards white; dark variant: deep navy background, same cobalt/yellow accents.
- Touch targets ≥ 44px; safe-area insets; all motion off under `prefers-reduced-motion`.
- localStorage key stays `eng-vocab-v1`; settings key `eng-vocab-settings-v1`.
- Must not regress (spec "Features that must not regress"): flashcards + category filter, flip by tap/Space, ←/→ rating, Leitner boxes 0–5 + indicator, wrong card re-inserted 4 ahead, +5/+1 XP; quiz 10 Qs (en2th, th2en, listen, blank), +10 XP, review list; speak tab normal/slow TTS, mic + Levenshtein ≥ 0.8, self-rating fallback, +8 XP once per word; stats KPIs, 7-day chart, box distribution, per-category %; streak; reset.
- Defaults: daily goal 20, speech speed normal (0.9; slow 0.6, fast 1.1, the speak tab's "slow" button stays 0.55), sound on, theme follows system.
- Works in Android Chrome and iOS Safari, in browser and installed; still renders as a claude.ai artifact (SW just doesn't register).

## Review Focus

1. **Corrupt or old localStorage** (invalid JSON, missing `days`/`spoken`, the seeded `sample:true` state) → app opens with a valid state, never a blank screen. Test: `migrate` cases in Task 1.
2. **No English TTS voice / no speechSynthesis** (some Android devices, offline) → buttons still work silently and a Thai note explains it. Test: Task 3 browser check with `speechSynthesis` stubbed out.
3. **iOS: no SpeechRecognition, no `beforeinstallprompt`, Web Share without file support** → self-rating fallback shows, iOS install steps show, share falls back to PNG download. Tests: Task 4 and Task 5 checks.
4. **Updating an installed app mid-quiz** → no reload until the student taps the banner. Test: Task 6 check (update `CACHE` version, banner appears, quiz state intact until tapped).
5. **Daily goal changed after progress exists** (goal lowered below today's count, raised above it) → ring shows ≤ 100%, celebration fires once per day. Test: `goalProgress` + `shouldCelebrate` in Task 1.

---

### Task 1: Project setup, pure logic and word data

**Files:**
- Create: `.gitignore` (`.superpowers/`), `js/core.js`, `js/words.js`, `tests/core.test.js`, `tests/words.test.js`, `package.json` (`{"private":true,"scripts":{"test":"node --test tests/"}}`)

**Interfaces:**
- Produces (global `Core` in browser, `module.exports` in Node):
  - `dkey(d?: Date) => "YYYY-MM-DD"`
  - `shuffle(arr) => newArr`
  - `streak(days: {[dkey]: number}, today: Date) => number` (same rule as today: if today empty start yesterday)
  - `rateBox(box: number, ok: boolean) => number` (clamped 0–5, ±1)
  - `sim(heard: string, target: string) => number` (current Levenshtein code, unchanged)
  - `migrate(raw: string|null) => State` — `State = {box:{}, days:{}, xp:0, spoken:{}, welcomed:boolean, lastCelebrated:string|null}`; drops `sample:true` states to a fresh state; fills missing fields
  - `defaultSettings() => {rate:"normal", sound:true, goal:20, theme:"system", nickname:""}`; `loadSettings(raw) => Settings` (invalid → defaults, unknown values → default for that field)
  - `RATES = {slow:0.6, normal:0.9, fast:1.1}`
  - `mastered(state, words) => number` (box ≥ 4)
  - `goalProgress(todayCount, goal) => number` (0–1, capped at 1)
  - `shouldCelebrate(state, todayCount, goal, today) => boolean` (true only when count ≥ goal and `lastCelebrated !== dkey(today)`)
- Produces (global `WORDS` / `module.exports`): `{CATS, W}` — `CATS` as today (`[thaiName, colour]`), `W` items `{id, en, say, th, ex, exth, cat, emo}`.

- [ ] **Step 1:** `git init` in `english-app`, add `.gitignore`, commit the current prototype as baseline (`chore: baseline prototype`).
- [ ] **Step 2: Write failing tests** in `tests/core.test.js`:
  - `migrate(null)` → fresh state with `xp 0`, `welcomed false`.
  - `migrate("{bad")` → fresh state.
  - `migrate(JSON.stringify({box:{1:3},days:{},xp:430,sample:true}))` → `xp 0`, `box {}`.
  - `migrate(JSON.stringify({box:{1:3},xp:50}))` → keeps `box[1]===3`, `xp 50`, adds `days {}`, `spoken {}`.
  - `rateBox(5,true)===5`, `rateBox(0,false)===0`, `rateBox(2,true)===3`.
  - `streak({"2026-12-04":3,"2026-12-05":1}, new Date(2026,11,5))===2`; with only `"2026-12-04"` → `1`; empty → `0`.
  - `sim("Hello!","hello")===1`; `sim("helo","hello") >= 0.8`; `sim("cat","hello") < 0.8`.
  - `goalProgress(25,20)===1`, `goalProgress(5,20)===0.25`.
  - `shouldCelebrate({lastCelebrated:null},20,20,d)===true`; with `lastCelebrated: dkey(d)` → `false`; count 19 → `false`.
  - `loadSettings('{"goal":15,"rate":"fast"}')` → `goal 20, rate "fast"`; `loadSettings(null)` deep-equals `defaultSettings()`.
  - `mastered({box:{0:4,1:5,2:3}}, W)===2`.
- [ ] **Step 3:** `tests/words.test.js`: `W.length===40`; every word has non-empty `emo`; ids 0–39; every `cat` in `CATS`; no two words share an `emo`.
- [ ] **Step 4:** Run `npm test` → FAIL (modules missing).
- [ ] **Step 5:** Implement `js/core.js` and `js/words.js` (copy the 40 words verbatim from today's `index.html`, add one emoji each) with the wrapper `(function(root,f){typeof module==="object"?module.exports=f():root.X=f()})(this,()=>{…})`.
- [ ] **Step 6:** `npm test` → all pass.
- [ ] **Step 7:** Commit `feat: extract core logic and word data with tests`.

### Task 2: Style A shell — layout, theme, motion

**Files:**
- Modify: `index.html` (rewrite markup + CSS; remove inline script, load `js/words.js`, `js/core.js`, `js/sfx.js`, `js/share.js`, `js/app.js` with `defer`)
- Create: `js/app.js` (move UI code from the old inline script, adapted to `Core`/`WORDS`)

**Interfaces:**
- Consumes: Task 1 `Core`, `WORDS`.
- Produces in `js/app.js`: `state` (State), `settings` (Settings), `save()`, `saveSettings()`, `go(view: "cards"|"quiz"|"speak"|"stats"|"settings")`, `applyTheme()`, `speak(text, rate?)`, `toast(msg)`, `celebrate()` (confetti burst + `Sfx.play("goal")`), `buzz(ms)` (vibrate only when `settings.sound`).

- [ ] **Step 1:** Rebuild markup per the mockup (option A in `.superpowers/.../visual-style.html`): cobalt header with rounded bottom (streak, XP, gear button, greeting + daily-goal bar), content area, fixed bottom tab bar with inline SVG icons for บัตรคำ / แบบทดสอบ / ฟัง-พูด / สถิติ, `padding-bottom: env(safe-area-inset-bottom)`. Centred max-width 520px column on wide screens.
- [ ] **Step 2:** CSS tokens for light and dark (`:root[data-theme=dark]` plus `@media (prefers-color-scheme: dark)` when theme is system). Keep Mitr + IBM Plex Sans Thai.
- [ ] **Step 3:** Motion: 3D card flip (`transform: rotateY`, 450ms), button `:active` scale .96, view enter fade+slide 200ms, card swipe-out on rating; wrap all in `@media (prefers-reduced-motion: no-preference)`.
- [ ] **Step 4:** Port flashcards, quiz, speak and stats onto the new markup, showing `emo` large on the card front and speak tab; quiz shows the emoji only for `listen` and `blank` prompts. Remove the seed and the sample note; use `Core.migrate`.
- [ ] **Step 5: Verify** in the browser pane at 375×812 and at desktop: every must-not-regress feature in Global Constraints works by hand (flip by tap and Space, ←/→, box dots, re-insert, quiz 10 Qs with all 4 types and review list, speak tab both rates and fallback, stats all 4 panels); no console errors; no horizontal scroll (`scrollWidth === clientWidth`); dark theme readable.
- [ ] **Step 6:** Commit `feat: style A mobile-first redesign`.

### Task 3: Sound effects, haptics, settings screen

**Files:**
- Create: `js/sfx.js`
- Modify: `index.html` (settings view markup), `js/app.js`

**Interfaces:**
- Produces: global `Sfx = {play(name: "correct"|"wrong"|"flip"|"goal"), enabled: boolean}` — Web Audio oscillator tones, AudioContext created lazily on first user gesture, never throws.
- Consumes: `settings`, `saveSettings()`, `applyTheme()`, `Core.RATES`.

- [ ] **Step 1:** Implement `Sfx`: correct = two rising soft tones (~120ms), wrong = one low short tone, flip = tiny click, goal = 3-note arpeggio. Volume ≤ 0.15.
- [ ] **Step 2:** Wire: flip → `flip`; rating yes / quiz correct / speak pass → `correct` + `buzz(15)`; rating no / quiz wrong → `wrong` + `buzz([30,40,30])`; `shouldCelebrate` true → `celebrate()` and set `state.lastCelebrated`.
- [ ] **Step 3:** Settings view (gear opens, back arrow returns): segmented controls for speed (ช้า / ปกติ / เร็ว), toggle เสียงเอฟเฟกต์, goal 10 / 20 / 30, theme สว่าง / มืด / ตามเครื่อง; "ล้างความคืบหน้าทั้งหมด" with a confirm dialog in Thai. Changes apply instantly and persist.
- [ ] **Step 4:** `speak()` uses `Core.RATES[settings.rate]`; when no `speechSynthesis` or no English voice, show once per session the toast "เครื่องนี้ไม่มีเสียงอ่านภาษาอังกฤษ ลองเปิดใน Chrome หรือเปิดเน็ต".
- [ ] **Step 5: Verify:** toggle sound off → no tones, no vibration; goal 10 with today's count 12 → bar full, celebration fired once only, not again on reload; change goal to 30 → bar 40%, no celebration; theme switches immediately; reset asks to confirm then zeroes state; stub `delete window.speechSynthesis` via JS in the pane, reload → toast shows, no errors.
- [ ] **Step 6:** Commit `feat: sound effects, haptics and settings`.

### Task 4: First-run welcome and install hint

**Files:**
- Modify: `index.html`, `js/app.js`

**Interfaces:**
- Consumes: `state.welcomed`, `save()`.
- Produces: `showWelcome()`, `installHint()` — returns `"android"|"ios"|"installed"|"none"`.

- [ ] **Step 1:** Welcome overlay, 3 tappable panels (dots + "ถัดไป"): (1) Word Up ฝึกคำศัพท์วันละนิด (2) พลิกบัตร ทำแบบทดสอบ ฝึกพูด (3) install hint for the platform; final button "เริ่มเลย" sets `state.welcomed=true`. Shown only when `welcomed` is false.
- [ ] **Step 2:** `installHint()`: `matchMedia("(display-mode: standalone)")` or `navigator.standalone` → `"installed"`; captured `beforeinstallprompt` → `"android"` (button "ติดตั้งแอป" calls `prompt()`); iOS UA without standalone → `"ios"` (Thai steps: กดปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม, with share icon); else `"none"`. Same hint also available in settings ("ติดตั้งลงหน้าจอ").
- [ ] **Step 3: Verify:** clear storage → welcome shows, finish → not shown after reload; with iPhone UA override in the pane → iOS steps; desktop Chrome → no broken install button when the event never fires.
- [ ] **Step 4:** Commit `feat: welcome screen and install hint`.

### Task 5: Shareable progress card

**Files:**
- Create: `js/share.js`
- Modify: `index.html` (button on stats + nickname sheet), `js/app.js`

**Interfaces:**
- Produces: global `Share = {draw(canvas, data) => void, share(data) => Promise<"shared"|"downloaded"|"cancelled">}`; `data = {nickname, streak, xp, mastered, total, date: "5 ธ.ค. 2569"}` (Thai date via `toLocaleDateString("th-TH",{day:"numeric",month:"short",year:"numeric"})`).
- Consumes: `Core.mastered`, `Core.streak`, `settings.nickname`, `saveSettings()`.

- [ ] **Step 1:** `draw`: 1080×1350 canvas — cobalt top band with "Word Up" and the card icon, nickname line ("ความคืบหน้าของ <nickname>" or "ความคืบหน้าของฉัน"), three big stat tiles (🔥 วันติดกัน, ⭐ XP, 🏆 คำที่จำแม่น x/40), mastery ring, date and "ฝึกคำศัพท์อังกฤษกับ Word Up" footer. Wait for `document.fonts.ready` before drawing.
- [ ] **Step 2:** `share`: canvas → PNG blob; if `navigator.canShare?.({files:[file]})` → `navigator.share({files, title:"Word Up"})`; on `AbortError` → `"cancelled"`; otherwise download `word-up-<dkey>.png`.
- [ ] **Step 3:** Stats screen button "แชร์ความคืบหน้า" opens a sheet: nickname input (prefilled, saved), live preview image, "แชร์" button.
- [ ] **Step 4: Verify** in the pane: preview renders with Thai text correctly shaped, numbers match the stats KPIs; desktop (no file share) → PNG downloads; nickname persists across reload.
- [ ] **Step 5:** Commit `feat: shareable progress card`.

### Task 6: PWA — manifest, icons, service worker, update banner, hosting guide

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `icons/icon.svg`, `icons/icon-192.png`, `icons/icon-512.png`, `icons/maskable-512.png`, `icons/apple-touch-icon.png` (180), `scripts/make-icons.ps1`, `README-ติดตั้ง.md`
- Modify: `index.html` (manifest link, theme-color, apple meta tags), `js/app.js` (SW registration + update banner)

**Interfaces:**
- Produces: `sw.js` with `const CACHE = "wordup-v1"` and `ASSETS` (every app file + icons); bumping `CACHE` ships an update.
- Consumes: page-side `navigator.serviceWorker`.

- [ ] **Step 1:** Icon: `icons/icon.svg` = white rounded word card with "Aa" in cobalt on cobalt `#2747d6` background, small `#ffd23f` dot; `scripts/make-icons.ps1` renders the PNG sizes with System.Drawing (maskable: content within the central 80%).
- [ ] **Step 2:** Manifest: names from Global Constraints, `lang "th"`, `start_url "./"`, `scope "./"`, `display "standalone"`, `orientation "portrait"`, `background_color "#f4f6fb"`, `theme_color "#2747d6"`, icons with `purpose "any"` / `"maskable"`.
- [ ] **Step 3:** `sw.js`: install → cache `ASSETS` (no `skipWaiting`); activate → delete old `wordup-*` caches, `clients.claim()`; fetch → cache-first for same-origin, stale-while-revalidate for `fonts.googleapis.com` / `fonts.gstatic.com`; message `"skip"` → `skipWaiting()`.
- [ ] **Step 4:** Page: register `./sw.js` only on `http(s)` outside an iframe; when a new worker is `installed` while one controls the page, show banner "มีเวอร์ชันใหม่ · แตะเพื่ออัปเดต"; tap → post `"skip"`, reload on `controllerchange`. Never auto-reload.
- [ ] **Step 5:** `README-ติดตั้ง.md` in Thai: GitHub Pages steps (create account, new repo, upload folder contents, Settings → Pages), Netlify drop alternative, how students install on Android/iPhone, how to update (bump `CACHE` in `sw.js`, re-upload), and the warning not to change the URL later.
- [ ] **Step 6: Verify** with a local static server (`npx --yes http-server -p 8080 -c-1` or `python -m http.server 8080`) in the pane: DevTools-free checks via JS — `navigator.serviceWorker.controller` set after reload; `caches.keys()` contains `wordup-v1`; manifest fetch returns JSON with correct names; all icon URLs 200; stop the server → reload still loads the app (offline); bump `CACHE` to `wordup-v2`, restart server, mid-quiz → banner appears, quiz untouched until tapped. Also open `index.html` from the claude.ai artifact path (no SW) → app works.
- [ ] **Step 7:** Commit `feat: installable offline PWA with update banner`.

### Task 7: Final pass and preview publish

- [ ] **Step 1:** `npm test` → all pass.
- [ ] **Step 2:** Full walkthrough at 375×812 light and dark: welcome → cards → quiz → speak → stats → share → settings; zero console errors; no horizontal scroll on any view.
- [ ] **Step 3:** Republish the claude.ai artifact (slug `f0a22543-bf80-434d-9967-3f9f4c1084af`) with the new files via `publish_files` (all of `index.html`, `js/*`, `manifest.webmanifest`, `icons/*`) so the owner can preview; it stays private.
- [ ] **Step 4:** Commit `chore: final verification`.
