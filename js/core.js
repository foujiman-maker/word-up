/* Word Up — pure logic, shared by the browser (window.Core) and Node tests. */
(function (root, f) { typeof module === "object" && module.exports ? module.exports = f() : root.Core = f(); })(this, function () {
  const dkey = (d = new Date()) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function streak(days, today = new Date()) {
    let n = 0; const d = new Date(today);
    if (!days[dkey(d)]) d.setDate(d.getDate() - 1);
    while (days[dkey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  const rateBox = (box, ok) => ok ? Math.min(5, box + 1) : Math.max(0, box - 1);

  function sim(a, b) {
    a = a.toLowerCase().replace(/[^a-z ]/g, "").trim(); b = b.toLowerCase().trim();
    if (a === b) return 1;
    const m = [...Array(a.length + 1)].map((_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return 1 - m[a.length][b.length] / Math.max(a.length, b.length, 1);
  }

  const freshToday = () => ({ date: null, cards: {}, quiz: {}, practiced: {}, reviewed: {} });
  const fresh = () => ({ box: {}, due: {}, days: {}, xp: 0, spoken: {}, welcomed: false, lastCelebrated: null, done: {}, skipped: {}, today: freshToday(), bonus: { lessons: {}, levels: {} }, climb: { best: 0, ranked: 0, v: 2 } });
  const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};

  function migrate(raw) {
    let s; try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!s || typeof s !== "object" || s.sample) return fresh();
    return {
      box: obj(s.box), due: obj(s.due), days: obj(s.days), spoken: obj(s.spoken), done: obj(s.done), skipped: obj(s.skipped),
      today: (t => ({ date: typeof t.date === "string" ? t.date : null, cards: obj(t.cards), quiz: obj(t.quiz), practiced: obj(t.practiced), reviewed: obj(t.reviewed) }))(obj(s.today)),
      // v2 = endless climb; records from the old 10-step climb don't carry over
      climb: (k => k.v === 2
        ? { best: Number.isFinite(k.best) ? k.best : 0, ranked: Number.isFinite(k.ranked) ? k.ranked : 0, v: 2 }
        : { best: 0, ranked: 0, v: 2 })(obj(s.climb)),
      // saves from before bonuses existed: lessons already passed / levels already skipped count as paid
      bonus: s.bonus ? (b => ({ lessons: obj(b.lessons), levels: obj(b.levels) }))(obj(s.bonus))
                     : { lessons: Object.assign({}, obj(s.done)), levels: Object.assign({}, obj(s.skipped)) },
      xp: Number.isFinite(s.xp) ? s.xp : 0,
      welcomed: s.welcomed === true,
      lastCelebrated: typeof s.lastCelebrated === "string" ? s.lastCelebrated : null
    };
  }

  const RATES = { slow: 0.6, normal: 0.9, fast: 1.1 };
  const defaultSettings = () => ({ rate: "normal", sound: true, vibrate: true, goal: 20, theme: "system", nickname: "" });
  function loadSettings(raw) {
    const d = defaultSettings(); let s;
    try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!s || typeof s !== "object") return d;
    return {
      rate: s.rate in RATES ? s.rate : d.rate,
      sound: typeof s.sound === "boolean" ? s.sound : d.sound,
      // vibration used to share the sound switch: older saves keep what they had
      vibrate: typeof s.vibrate === "boolean" ? s.vibrate : typeof s.sound === "boolean" ? s.sound : d.vibrate,
      goal: [10, 20, 30].includes(s.goal) ? s.goal : d.goal,
      theme: ["light", "dark", "system"].includes(s.theme) ? s.theme : d.theme,
      nickname: typeof s.nickname === "string" ? s.nickname.slice(0, 30) : d.nickname
    };
  }

  const mastered = (state, words) => words.filter(w => (state.box[w.id] || 0) >= 4).length;
  const goalProgress = (count, goal) => Math.min(1, count / goal);
  const shouldCelebrate = (state, count, goal, today = new Date()) => count >= goal && state.lastCelebrated !== dkey(today);

  // Listening questions need a working voice; without one, ask meaning questions instead.
  const quizTypes = ttsOk => ttsOk ? ["en2th", "th2en", "listen", "blank"] : ["en2th", "th2en", "en2th", "blank"];

  // Where is the app open? Drives the install hint. In-app browsers (LINE, Facebook) cannot install.
  function platformHint({ ua, standalone, canPrompt }) {
    if (standalone) return "installed";
    if (/\bLine\/|FBAN|FBAV|Instagram|musical_ly|BytedanceWebview|TikTok/i.test(ua)) return "inapp";
    if (canPrompt) return "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
    return "none";
  }

  /* ---- lessons ---- */
  const passMark = n => Math.ceil(0.8 * n);
  const isDone = (state, L) => !!(state.done[L.lesson] || state.skipped[L.level]);

  // Lock chain over visible lessons: open if first, if the previous visible lesson is done, or its level was skipped.
  function lessonStatus(state, data) {
    let prevDone = true;
    return data.lessons.map(L => {
      const done = isDone(state, L);
      const status = done ? "done" : prevDone ? "open" : "locked";
      prevDone = done;
      return { lesson: L.lesson, level: L.level, status, skipped: done && !state.done[L.lesson] && !!state.skipped[L.level] };
    });
  }
  function unlockedWords(state, data) {
    const open = new Set(lessonStatus(state, data).filter(x => x.status !== "locked").map(x => x.lesson));
    return data.W.filter(w => open.has(w.lesson));
  }
  function currentLesson(state, data) {
    const s = lessonStatus(state, data).find(x => x.status === "open");
    return s ? data.lessons.find(L => L.lesson === s.lesson) : null;
  }
  function skipLevel(state, data, level) {
    data.levels.forEach(l => { if (l.level <= level) state.skipped[l.level] = true; });
    return state;
  }
  // Meanings are written "a / b"; two words clash when they share any part.
  const meanings = th => String(th).split("/").map(s => s.trim()).filter(Boolean);
  function pickDistractors(word, pool, k = 3, extraReject = () => false) {
    const out = [], usedTh = new Set(meanings(word.th)), usedEn = new Set([word.en.toLowerCase()]);
    for (const w of shuffle(pool)) {
      if (out.length >= k) break;
      const ms = meanings(w.th);
      if (w.id === word.id || ms.some(m => usedTh.has(m)) || usedEn.has(w.en.toLowerCase()) || extraReject(w)) continue;
      out.push(w); ms.forEach(m => usedTh.add(m)); usedEn.add(w.en.toLowerCase());
    }
    return out;
  }
  // Wrong answer choices for one question. pools: [primary, fallback?].
  // Fill-the-blank: words from other lessons, so a same-kind word can't also fit the sentence.
  // Listening: never a word that sounds the same (same คำอ่าน).
  function optionsFor(word, type, pools, k = 3) {
    const all = [...new Map(pools.flat().map(w => [w.id, w])).values()];
    let reject = () => false, order = pools;
    if (type === "blank") { reject = w => w.lesson === word.lesson; order = [all]; }
    if (type === "listen") reject = w => !!word.say && w.say === word.say;
    let out = [];
    for (const p of order) {
      if (out.length >= k) break;
      out = out.concat(pickDistractors(word, p.filter(w => !out.includes(w)), k - out.length, w => reject(w) || out.some(o => meanings(o.th).some(m => meanings(w.th).includes(m)))));
    }
    return out;
  }
  // Direct link "?lesson=N" (put under a video). Locked → the current lesson instead; junk → null.
  function lessonFromLink(state, data, search) {
    const m = /[?&]lesson=(\d+)(?:&|$)/.exec(search || "");
    const L = m && data.lessons.find(x => x.lesson === Number(m[1]));
    if (!L) return null;
    const s = lessonStatus(state, data).find(x => x.lesson === L.lesson);
    if (s.status !== "locked") return { lesson: L, locked: false };
    const cur = currentLesson(state, data);
    return cur ? { lesson: cur, locked: true } : null;
  }
  const seenCount = (state, L) => L.words.filter(id => id in state.box).length;

  /* ---- daily review: a due date per word, at most REVIEW_CAP words a day ---- */
  const REVIEW_CAP = 12;
  const REVIEW_DAYS = [1, 1, 2, 4, 7, 14];   // days until the next review, by memory box after a correct answer
  const addDays = (today, n) => { const d = new Date(today); d.setDate(d.getDate() + n); return dkey(d); };
  // Every rating of a word goes through here: memory box up/down, and when to see it again.
  function rateWord(state, id, ok, today = new Date()) {
    const box = rateBox(state.box[id] || 0, ok);
    state.box[id] = box;
    state.due[id] = addDays(today, ok ? REVIEW_DAYS[box] : 1);
  }
  function markReviewed(state, id, today = new Date()) {
    const k = dkey(today);
    if (state.today.date !== k) state.today = Object.assign(freshToday(), { date: k });
    state.today.reviewed[id] = 1;
  }
  // Seen words that are due and not yet reviewed today: most overdue first, then weakest.
  function reviewQueue(state, words, today = new Date(), cap = REVIEW_CAP) {
    const k = dkey(today), reviewed = state.today.date === k ? state.today.reviewed : {};
    const left = Math.max(0, cap - Object.keys(reviewed).length);
    const dueOf = id => typeof state.due[id] === "string" ? state.due[id] : k;
    return words.filter(w => w.id in state.box && dueOf(w.id) <= k && !reviewed[w.id])
      .sort((a, b) => dueOf(a.id) < dueOf(b.id) ? -1 : dueOf(a.id) > dueOf(b.id) ? 1 : (state.box[a.id] || 0) - (state.box[b.id] || 0))
      .slice(0, left);
  }

  /* ---- XP: once per word per day ---- */
  const XP = { cards: 5, quiz: 10, speak: 8, lesson: 50, level: 100 };
  // Records one practice of word id and returns the XP it earned.
  function practise(state, kind, id, ok, today = new Date()) {
    const k = dkey(today);
    if (state.today.date !== k) state.today = Object.assign(freshToday(), { date: k });
    const t = state.today;
    t.practiced[id] = 1;
    state.days[k] = Object.keys(t.practiced).length;
    let xp = 0;
    if (ok && kind === "speak") { if (!state.spoken[id]) { state.spoken[id] = 1; xp = XP.speak; } }
    else if (ok && (kind === "cards" || kind === "quiz") && !t[kind][id]) { t[kind][id] = 1; xp = XP[kind]; }
    state.xp += xp;
    return xp;
  }
  function lessonBonus(state, lesson) {
    if (state.bonus.lessons[lesson]) return 0;
    state.bonus.lessons[lesson] = 1; state.xp += XP.lesson; return XP.lesson;
  }
  function levelBonus(state, level) {
    if (state.bonus.levels[level]) return 0;
    state.bonus.levels[level] = 1; state.xp += XP.level; return XP.level;
  }

  /* ---- climb quiz (ปีนบันได): endless, shared by the offline climb and the ranked server ---- */
  const CLIMB_HEARTS = 3, CLIMB_TYPES = ["en2th", "th2en", "listen", "blank"];
  // Question type by the step being attempted (1-based): fixed order to 10, then a random mix.
  function climbTypeEndless(step, ttsOk, rand = Math.random) {
    let t;
    if (step <= 3) t = "en2th";
    else if (step <= 6) t = "th2en";
    else if (step <= 8) t = "listen";
    else if (step <= 10) t = "blank";
    else t = CLIMB_TYPES[Math.min(3, Math.floor(rand() * 4))];
    return t === "listen" && !ttsOk ? "th2en" : t;
  }
  // Highest word level allowed at a step.
  const climbBand = step => step <= 10 ? 1 : step <= 25 ? 2 : Infinity;
  // Candidate words: inside the band, not used yet; band used up → whole band again; empty band → everything.
  function climbPool(words, step, used) {
    const max = climbBand(step);
    let band = words.filter(w => (w.level || 1) <= max);
    if (!band.length) band = words;
    const fresh = band.filter(w => !used.includes(w.id));
    return fresh.length ? fresh : band;
  }
  // What a question screen shows — no ids, no hint which label is right.
  function questionView(w, t, opts) {
    if (t === "blank") {
      const i = String(w.ex || "").toLowerCase().indexOf(String(w.en).toLowerCase());
      if (i < 0) t = "th2en";
      else return { t, prompt: { before: w.ex.slice(0, i), after: w.ex.slice(i + w.en.length), exth: w.exth || "", emo: w.emo || "" }, labels: opts.map(o => o.en) };
    }
    const prompt = t === "en2th" ? { en: w.en } : t === "listen" ? { say: w.en } : { th: w.th };
    return { t, prompt, labels: opts.map(o => t === "en2th" ? o.th : o.en) };
  }
  const climbStart = () => ({ step: 0, hearts: CLIMB_HEARTS, combo: 0, used: [], miss: [], over: false });
  function climbAnswer(run, word, ok) {
    run.used.push(word.id);
    if (ok) { run.step++; run.combo++; }
    else { run.hearts--; run.combo = 0; run.miss.push(word); if (run.hearts <= 0) run.over = true; }
    return run;
  }
  // Weakest words first (lowest memory box), with randomness; no repeats while unused words remain.
  function climbPick(pool, state, used) {
    const fresh = pool.filter(w => !used.includes(w.id));
    const cand = fresh.length ? fresh : pool;
    const scored = shuffle(cand).map(w => ({ w, s: (state.box[w.id] || 0) + Math.random() * 1.5 }));
    scored.sort((a, b) => a.s - b.s);
    return scored[0].w;
  }
  // Offline (practice) record.
  function climbFinish(state, run) {
    const newRecord = run.step > state.climb.best;
    if (newRecord) state.climb.best = run.step;
    return { newRecord };
  }

  return { REVIEW_CAP, REVIEW_DAYS, rateWord, markReviewed, reviewQueue, lessonFromLink, CLIMB_HEARTS, climbTypeEndless, climbBand, climbPool, questionView, climbStart, climbAnswer, climbPick, climbFinish, XP, practise, lessonBonus, levelBonus, optionsFor, passMark, isDone, lessonStatus, unlockedWords, currentLesson, skipLevel, pickDistractors, seenCount, quizTypes, platformHint, dkey, shuffle, streak, rateBox, sim, migrate, RATES, defaultSettings, loadSettings, mastered, goalProgress, shouldCelebrate };
});
