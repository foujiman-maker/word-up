/* Word Up — pure logic, shared by the browser (window.Core) and Node tests. */
(function (root, f) { typeof module === "object" && module.exports ? module.exports = f() : root.Core = f(); })(this, function () {
  const dkey = (d = new Date()) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // frozen: days kept by a streak freeze; they count like practised days
  function streak(days, today = new Date(), frozen = {}) {
    const on = k => days[k] || frozen[k];
    let n = 0; const d = new Date(today);
    if (!on(dkey(d))) d.setDate(d.getDate() - 1);
    while (on(dkey(d))) { n++; d.setDate(d.getDate() - 1); }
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

  /* ---- speaking grade: stars from where the word was heard, how sure the recogniser was, and the sounds ---- */
  // P: word -> sounds ("TH IH NG K", or a list of variants) from data/phones.json (CMUdict); null if not loaded.
  function phonesOf(text, P) {
    if (!P) return null;
    const toks = String(text).toLowerCase().split(/[^a-z']+/).filter(Boolean);
    if (!toks.length) return null;
    let out = [[]];
    for (const t of toks) {
      const v = P[t]; if (!v) return null;
      const vs = (Array.isArray(v) ? v : [v]).map(s => s.split(" "));
      out = out.flatMap(o => vs.map(s => o.concat(s))).slice(0, 8);
    }
    return out;
  }
  // Align two sound lists; diffs: { want, got } with null for a missing/extra sound.
  function phoneDiff(got, want) {
    const n = got.length, m = want.length, D = [...Array(n + 1)].map((_, i) => [i]);
    for (let j = 1; j <= m; j++) D[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (got[i - 1] === want[j - 1] ? 0 : 1));
    const diffs = [];
    for (let i = n, j = m; i > 0 || j > 0;) {
      // a missing sound is placed as late as possible, so a dropped ending reads as the ending
      if (j > 0 && D[i][j] === D[i][j - 1] + 1) { diffs.unshift({ want: want[j - 1], got: null, at: j - 1 }); j--; }
      else if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (got[i - 1] === want[j - 1] ? 0 : 1)) {
        if (got[i - 1] !== want[j - 1]) diffs.unshift({ want: want[j - 1], got: got[i - 1], at: j - 1 });
        i--; j--;
      } else { diffs.unshift({ want: null, got: got[i - 1], at: j }); i--; }
    }
    return { score: 1 - D[n][m] / Math.max(n, m, 1), diffs, len: m };
  }
  // The difference worth a tip: the first swapped sound, else the first missing/extra one.
  // atEnd: a missing sound with nothing heard after it (a dropped ending or final cluster).
  function firstDiff(d) {
    const i = d.diffs.findIndex(e => e.want && e.got), x = d.diffs[i >= 0 ? i : 0];
    if (!x) return null;
    const atEnd = !!(x.want && !x.got) && d.diffs.filter(e => e.want && !e.got && e.at >= x.at).length === d.len - x.at;
    return { want: x.want, got: x.got, atEnd };
  }
  // Sounds as a Thai learner reads them.
  const SOUND = { AA: "อา", AE: "แอ", AH: "อะ", AO: "ออ", AW: "อาว", AY: "ไอ", EH: "เอะ", ER: "เออร์", EY: "เอ", IH: "อิ", IY: "อี", OW: "โอ", OY: "ออย", UH: "อุ", UW: "อู",
    TH: "th", DH: "th (ก้อง)", SH: "sh", CH: "ch", JH: "j", ZH: "zh", NG: "ng", HH: "h" };
  const soundName = s => SOUND[s] || s.toLowerCase();
  const SOUND_TIP = {
    TH: "แตะปลายลิ้นที่ฟันบน แล้วเป่าลมออก (ไม่ใช่ ซ ท หรือ ฟ)",
    DH: "แตะปลายลิ้นที่ฟันบน แล้วเปล่งเสียงก้อง (ไม่ใช่ ด หรือ ซ)",
    V: "ฟันบนแตะริมฝีปากล่าง แล้วเปล่งเสียงก้อง (ไม่ใช่ ว หรือ บ)",
    F: "ฟันบนแตะริมฝีปากล่าง แล้วเป่าลมออก",
    R: "ม้วนปลายลิ้นไปข้างหลังเล็กน้อย ลิ้นไม่แตะเพดาน",
    L: "ปลายลิ้นแตะปุ่มเหงือกหลังฟันบน",
    Z: "เสียง ซ แบบก้อง มีเสียงหึ่งในคอ",
    S: "เสียง ซ ชัดๆ ลมออกระหว่างฟัน",
    SH: "ห่อปาก ปล่อยลมยาวๆ เหมือนบอกให้เงียบ (ไม่ใช่ ช)",
    CH: "เสียง ช สั้นและแรง",
    JH: "เสียง จ แบบก้อง",
    ZH: "เหมือน sh แต่มีเสียงก้อง",
    W: "ห่อปากกลมก่อน แล้วค่อยเปล่งเสียง",
    G: "เสียง ก แบบก้อง",
    NG: "เสียง ง ออกทางจมูก",
    HH: "เป่าลมออกเบาๆ เหมือนเสียง ฮ",
    Y: "เหมือนเสียง ย ต้นคำ",
  };
  function soundTip(want, got, atEnd) {
    if (want && !got) return `ขาดเสียง "${soundName(want)}"${atEnd ? " ท้ายคำ" : ""} — 💡 ${atEnd ? "อย่าลืมออกเสียงท้ายคำให้ได้ยิน" : SOUND_TIP[want] || "ฟังช้าๆ แล้วออกเสียงนี้ให้ชัด"}`;
    if (!want && got) return `มีเสียง "${soundName(got)}" เกินมา — 💡 ฟังช้าๆ แล้วพูดให้สั้นลง`;
    return `เสียง "${soundName(want)}" ออกเป็น "${soundName(got)}" — 💡 ${SOUND_TIP[want] || "ฟังช้าๆ แล้วเน้นเสียงนี้"}`;
  }
  const normWords = s => String(s).toLowerCase().replace(/[^a-z' ]/g, " ").replace(/\s+/g, " ").trim();
  // Whole numbers 0–999999 as words: "24" → "twenty four" (no "and").
  const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
  const TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
  function numberWords(d) {
    const n = Number(d); if (!Number.isInteger(n) || n < 0 || n > 999999) return String(d);
    const under100 = x => x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? " " + ONES[x % 10] : "");
    const under1000 = x => x >= 100 ? ONES[Math.floor(x / 100)] + " hundred" + (x % 100 ? " " + under100(x % 100) : "") : under100(x);
    if (n < 1000) return under1000(n);
    return under1000(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? " " + under1000(n % 1000) : "");
  }
  // "21" → "twenty first", "12" → "twelfth"
  const ORD_IRR = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  function ordinalWords(d) {
    const w = numberWords(d); if (/\d/.test(w)) return null;
    const parts = w.split(" "), last = parts.pop();
    parts.push(ORD_IRR[last] || (last.endsWith("y") ? last.slice(0, -1) + "ieth" : last + "th"));
    return parts.join(" ");
  }
  // What recognisers write → plain words: "3:00" → "three o'clock", "2nd" → "second", "1,500" → "one thousand five hundred",
  // "$5" → "five dollars", "50%" → "fifty percent", OK → okay.
  function spokenText(s) {
    return String(s).toLowerCase()
      .replace(/(\d),(?=\d{3}\b)/g, "$1")
      .replace(/\$(\d+)/g, "$1 dollars")
      .replace(/(\d+)\s?%/g, "$1 percent")
      .replace(/\b(\d{1,2}):00\b/g, (_, h) => numberWords(h) + " o'clock")
      .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => numberWords(h) + " " + numberWords(m))
      .replace(/\b(\d+)(st|nd|rd|th)\b/g, (x, n) => ordinalWords(n) || x)
      .replace(/\d+/g, n => " " + numberWords(n) + " ")
      .replace(/\bok\b/g, "okay");
  }
  // Words that flip what a sentence means: numbers and "not". A sentence said with any of them changed is a different sentence.
  const NEG = new Set("not no never cannot cant dont doesnt didnt wont isnt arent wasnt werent havent hasnt hadnt couldnt shouldnt wouldnt mustnt aint neednt".split(" "));
  const NUM = new Set(ONES.concat(TENS.slice(2), ["hundred", "thousand"],
    [...Array(20).keys()].slice(1).concat([20, 30, 40, 50, 60, 70, 80, 90]).map(ordinalWords)));
  const keyWords = toks => toks.map(t => NEG.has(t) ? "not" : t).filter(t => t === "not" || NUM.has(t)).sort().join(" ");
  // A sentence heard close to the target still means it: same numbers and negations, and every longer word (4+ letters) said.
  function sameMeaning(heardFlat, targetFlat) {
    const h = heardFlat.split(" "), t = targetFlat.split(" "), joined = h.join("");
    if (keyWords(h) !== keyWords(t)) return false;
    return t.every(w => w.length < 4 || NEG.has(w) || NUM.has(w) || joined.includes(w) || h.some(x => sim(x, w) >= .75));
  }
  // letters only: compares sentences whatever the punctuation, apostrophes or digits
  const flatWords = s => normWords(spokenText(s)).replace(/'/g, "");
  // key of a recorded clip in data/audio/index.json (scripts/build-audio.py makes the same): case and spacing ignored
  const audioKey = t => String(t).trim().toLowerCase().split(/\s+/).join(" ");
  const SURE = .75;
  // alts: recogniser guesses in order, { t: text, c: confidence (0/undefined when the browser gives none) }.
  // Words: pass (2+ stars) whenever the old letter rule passes, so grading is never stricter than before.
  // Sentences of 3+ words: a near miss must also keep the meaning (sameMeaning), and earns at most 2 stars.
  function gradeSpeech(alts, target, P) {
    alts = (alts || []).filter(a => a && a.t);
    if (!alts.length) return { stars: 0, pass: false, heard: "", score: 0, tip: null };
    const want = phonesOf(target, P);
    const sounds = a => phonesOf(spokenText(a.t), P);
    const ft = flatWords(target);
    // Sentences (3+ words): a near miss passes only if it keeps the meaning, and at most 2 stars. Words and 2-word items keep the old rule.
    const sentence = ft.split(" ").length >= 3;
    const exact = a => normWords(a.t) === normWords(target) || flatWords(a.t) === ft ||
      flatWords(a.t).replace(/ /g, "") === ft.replace(/ /g, "") ||   // "wifi" = "Wi-Fi", "checkin" = "check-in"
      (want && (sounds(a) || []).some(g => want.some(w => g.join(" ") === w.join(" "))));
    const close = a => (sim(a.t, target) >= .8 || sim(flatWords(a.t), ft) >= .8) && (!sentence || sameMeaning(flatWords(a.t), ft));
    const matches = a => exact(a) || close(a);
    const heard = alts[0].t;
    const hit = alts.findIndex(matches);
    if (hit === 0) { const c = alts[0].c, full = !sentence || exact(alts[0]); return { stars: full && (!c || c >= SURE) ? 3 : 2, pass: true, heard, score: 1, tip: null }; }
    if (hit > 0) return { stars: 2, pass: true, heard, score: 1, tip: null };
    // missed: closeness by letters or sounds sets the stars; the closest sound match gives the tip
    let best = 0, tipScore = -1, tip = null;
    for (const a of alts) {
      best = Math.max(best, sim(a.t, target), sim(flatWords(a.t), ft));
      const got = sounds(a);
      if (want && got) for (const g of got) for (const w of want) {
        const d = phoneDiff(g, w);
        best = Math.max(best, d.score);
        if (d.score > tipScore) {
          tipScore = d.score;
          const x = firstDiff(d);
          tip = x ? { want: x.want, got: x.got, text: soundTip(x.want, x.got, x.atEnd) } : null;
        }
      }
    }
    const stars = best >= .5 ? 1 : 0;
    return { stars, pass: false, heard, score: best, tip: stars ? tip : null };
  }

  const freshToday = () => ({ date: null, cards: {}, quiz: {}, practiced: {}, reviewed: {} });
  const fresh = () => ({ box: {}, due: {}, days: {}, xp: 0, spoken: {}, phrases: {}, welcomed: false, lastCelebrated: null, done: {}, skipped: {}, today: freshToday(), bonus: { lessons: {}, levels: {} }, climb: { best: 0, ranked: 0, v: 2 }, lvSeen: 1, freezes: 0, freezeLv: 0, frozen: {}, gear: null, tips: {} });
  const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};

  function migrate(raw) {
    let s; try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!s || typeof s !== "object" || s.sample) return fresh();
    const xp = Number.isFinite(s.xp) ? s.xp : 0, lv = levelOf(xp).lv;
    const int = (v, d) => Number.isInteger(v) && v >= 0 ? v : d;
    return Object.assign(base(s), {
      // saves from before levels: their current level counts as already celebrated, no freezes back-paid
      lvSeen: int(s.lvSeen, lv),
      freezes: Math.min(FREEZE_MAX, int(s.freezes, 0)),
      freezeLv: int(s.freezeLv, Math.floor(lv / 5) * 5),
      frozen: obj(s.frozen),
      gear: typeof s.gear === "string" && gearOk(s.gear, lv) ? s.gear : null,
      // saves from before the guide: what they already did counts as seen
      tips: s.tips === undefined ? seedTips(s) : cleanTips(s.tips)
    });
  }
  function base(s) {
    return {
      box: obj(s.box), due: obj(s.due), days: obj(s.days), spoken: obj(s.spoken), phrases: obj(s.phrases), done: obj(s.done), skipped: obj(s.skipped),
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
    else if (ok && kind === "phrase") { if (!state.phrases[id]) { state.phrases[id] = 1; xp = XP.speak; } }
    else if (ok && (kind === "cards" || kind === "quiz") && !t[kind][id]) { t[kind][id] = 1; xp = XP[kind]; }
    state.xp += xp;
    return xp;
  }
  function lessonBonus(state, lesson) {
    if (state.bonus.lessons[lesson]) return 0;
    state.bonus.lessons[lesson] = 1; state.xp += XP.lesson; return XP.lesson;
  }
  /* ---- levels: XP → Lv., the growing mascot, gear, titles, streak freezes ---- */
  // XP from Lv.n to n+1 is 100 + 50(n-1); this is the running total to reach lv
  const xpForLevel = lv => 100 * (lv - 1) + 25 * (lv - 1) * (lv - 2);
  function levelOf(xp) {
    let lv = 1;
    while (xpForLevel(lv + 1) <= xp) lv++;
    return { lv, into: xp - xpForLevel(lv), need: 100 + 50 * (lv - 1) };
  }
  const STAGES = [{ id: "paper", from: 1, name: "กระดาษแผ่นเดียว" }, { id: "notebook", from: 10, name: "สมุดบาง" }, { id: "book", from: 25, name: "หนังสือปกแข็ง" }, { id: "golden", from: 50, name: "หนังสือทองมีปีก" }];
  const stageOf = lv => STAGES.filter(x => lv >= x.from).pop().id;
  const GEAR = [
    { id: "headband", lv: 3, slot: "head", name: "ผ้าคาดหัว" }, { id: "pencil", lv: 6, slot: "ear", name: "ดินสอ" },
    { id: "glasses", lv: 8, slot: "face", name: "แว่นกลม" }, { id: "scarf", lv: 12, slot: "neck", name: "ผ้าพันคอ" },
    { id: "cap", lv: 15, slot: "top", name: "หมวกบัณฑิต" }, { id: "medal", lv: 20, slot: "chest", name: "เหรียญทอง" },
    { id: "cape", lv: 30, slot: "back", name: "กระเป๋าเป้" }, { id: "crown", lv: 40, slot: "top", name: "มงกุฎ" }];
  const gearOk = (id, lv) => GEAR.some(g => g.id === id && lv >= g.lv);
  const TITLES = [[1, "มือใหม่หัดปีน"], [5, "นักเก็บคำ"], [10, "นักล่าคำศัพท์"], [15, "หนอนหนังสือ"], [20, "นักพูดตัวยง"], [25, "ปรมาจารย์คำศัพท์"], [35, "ตำนานบันได"], [50, "เซียนภาษา"]];
  const titleOf = lv => TITLES.filter(t => lv >= t[0]).pop()[1];
  const FREEZE_MAX = 2;
  // New levels since the last celebration, once: what they brought. Gives a freeze at each multiple of 5 (cap 2).
  function claimLevels(state) {
    const from = state.lvSeen, to = levelOf(state.xp).lv;
    if (to <= from) return null;
    let freezes = 0;
    for (let l = Math.floor(state.freezeLv / 5) * 5 + 5; l <= to; l += 5) if (state.freezes < FREEZE_MAX) { state.freezes++; freezes++; }
    state.freezeLv = Math.max(state.freezeLv, Math.floor(to / 5) * 5);
    state.lvSeen = to;
    return {
      from, to, freezes,
      gear: GEAR.filter(g => g.lv > from && g.lv <= to),
      stage: stageOf(to) !== stageOf(from) ? stageOf(to) : null,
      title: titleOf(to) !== titleOf(from) ? titleOf(to) : null
    };
  }
  // Missed days between the last practised (or kept) day and yesterday are kept with freezes —
  // only when there is a streak to keep and enough freezes for the whole gap. Returns how many were used.
  function useFreezes(state, today = new Date()) {
    const on = k => state.days[k] || state.frozen[k];
    const d = new Date(today), gap = [];
    d.setDate(d.getDate() - 1);
    while (!on(dkey(d)) && gap.length <= FREEZE_MAX) { gap.push(dkey(d)); d.setDate(d.getDate() - 1); }
    if (!gap.length || !on(dkey(d)) || gap.length > state.freezes) return 0;
    gap.forEach(k => { state.frozen[k] = 1; });
    state.freezes -= gap.length;
    return gap.length;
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

  /* ---- guided tips: one hint per feature, shown the first time the learner reaches it ---- */
  // order matters: the first eligible tip of a screen wins
  const TIP_IDS = ["start", "steps", "card", "xp", "streak", "speak", "climb", "backup"];
  const TIP_FLAGS = TIP_IDS.concat("off");
  function cleanTips(t) { const o = {}; for (const k of TIP_FLAGS) if (obj(t)[k] === true) o[k] = true; return o; }
  function seedTips(s) {
    s = obj(s);
    const has = v => Object.keys(obj(v)).length > 0, played = s.xp > 0 || has(s.box), o = {};
    if (played) { o.start = true; o.xp = true; }
    if (has(s.box) || has(s.done)) o.steps = true;
    if (has(s.box)) o.card = true;
    if (has(s.days)) o.streak = true;
    if (has(s.spoken)) o.speak = true;
    if (obj(s.climb).best > 0 || obj(s.climb).ranked > 0) o.climb = true;
    return o;
  }
  function seeTip(state, id) { if (TIP_FLAGS.includes(id)) state.tips[id] = true; }
  function resetTips(state) { state.tips = {}; }
  // the tip to show on this screen now, or null
  function nextTip(state, view) {
    const t = state.tips;
    if (t.off) return null;
    const days = Object.keys(state.days).length, played = state.xp > 0 || Object.keys(state.box).length > 0;
    const ok = {
      start: view === "home" && !played,
      steps: view === "lesson",
      card: view === "cards",
      xp: view === "home" && state.xp > 0,
      streak: view === "home" && days >= 1 && t.xp === true,
      speak: view === "speak",
      climb: view === "quiz",
      backup: view === "home" && days >= 3 && t.streak === true
    };
    return TIP_IDS.find(id => ok[id] && !t[id]) || null;
  }

  /* ---- backup file: progress + settings as one JSON file (never includes the leaderboard device id) ---- */
  const BACKUP_MAX = 2 * 1024 * 1024;
  const backupName = (d = new Date()) => "word-up-" + dkey(d) + ".json";
  function exportBackup(state, settings, now = new Date()) {
    return { app: "word-up", version: 1, savedAt: now.toISOString(), state, settings };
  }
  // text of a backup file -> { ok, state, settings, summary } or { ok:false, error }.
  // The state goes through migrate(), so a damaged or older file is cleaned the same way as a saved game.
  function parseBackup(text) {
    if (typeof text !== "string" || text.length > BACKUP_MAX) return { ok: false, error: "too_big" };
    let j; try { j = JSON.parse(text); } catch (e) { return { ok: false, error: "not_json" }; }
    if (!j || typeof j !== "object" || Array.isArray(j) || j.app !== "word-up") return { ok: false, error: "not_backup" };
    if (!Number.isInteger(j.version) || j.version > 1) return { ok: false, error: j.version > 1 ? "too_new" : "not_backup" };
    if (!j.state || typeof j.state !== "object" || Array.isArray(j.state)) return { ok: false, error: "no_state" };
    const state = migrate(JSON.stringify(j.state)), settings = loadSettings(JSON.stringify(j.settings || null));
    return { ok: true, state, settings, summary: {
      xp: state.xp, lv: levelOf(state.xp).lv, lessons: Object.keys(state.done).length, streakDays: Object.keys(state.days).length,
      savedAt: typeof j.savedAt === "string" ? j.savedAt : null
    } };
  }


  /* ---- gentle reminders: back up (phone lost) or install (iPhone may clear a browser tab's data) ---- */
  const NUDGE_BACKUP_DAYS = 14, NUDGE_SNOOZE_DAYS = 7;
  const snoozeUntil = (now = new Date()) => dkey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + NUDGE_SNOOZE_DAYS));
  // "install" | "backup" | null. platform comes from platformHint().
  function backupNudge({ state, lastBackup, snoozeUntil: snz, platform, now = new Date() }) {
    const days = Object.keys(obj(state.days)).length;
    if (days < 2) return null;
    if (typeof snz === "string" && /^\d{4}-\d{2}-\d{2}$/.test(snz) && snz >= dkey(now)) return null;
    if (platform === "ios" || platform === "inapp") return "install";
    const tips = obj(state.tips);
    if (days < 3 || !(tips.backup || tips.off)) return null;
    const t = new Date(lastBackup).getTime();
    return Number.isFinite(t) && now.getTime() - t < NUDGE_BACKUP_DAYS * 864e5 ? null : "backup";
  }

  // The feedback form link set by the owner: only a plain https address is ever used (never javascript: or data:).
  const feedbackLink = u => typeof u === "string" && /^https:\/\/[^\s\/$.?#][^\s]*$/.test(u.trim()) ? u.trim() : null;

  return { feedbackLink, backupNudge, snoozeUntil, TIP_IDS, seedTips, seeTip, resetTips, nextTip, BACKUP_MAX, backupName, exportBackup, parseBackup, REVIEW_CAP, REVIEW_DAYS, rateWord, markReviewed, reviewQueue, lessonFromLink, CLIMB_HEARTS, climbTypeEndless, climbBand, climbPool, questionView, climbStart, climbAnswer, climbPick, climbFinish, XP, practise, lessonBonus, levelBonus, xpForLevel, levelOf, STAGES, stageOf, GEAR, gearOk, TITLES, titleOf, FREEZE_MAX, claimLevels, useFreezes, optionsFor, passMark, isDone, lessonStatus, unlockedWords, currentLesson, skipLevel, pickDistractors, seenCount, quizTypes, platformHint, dkey, shuffle, streak, rateBox, sim, phonesOf, phoneDiff, firstDiff, soundTip, gradeSpeech, numberWords, spokenText, audioKey, migrate, RATES, defaultSettings, loadSettings, mastered, goalProgress, shouldCelebrate };
});
