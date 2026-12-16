/* Word Up — UI. Depends on Csv (csv.js), Core (core.js), Sfx (sfx.js), Share (share.js), Pwa (pwa.js), Support (support.js), Online (online.js).
   Words come from data/words.csv + data/lessons.csv (owner-editable). */
(function () {
"use strict";
const C = window.Core;
// support.js missing (bad upload)? keep the app working with plain looks and no perks
const S = window.Support || {
  SUPPORT: { qrReady: false, qr: "" }, PERKS: { themes: [], climbers: [] },
  loadPerks: () => ({ supporter: false, since: null, theme: "default", climber: "🧗", frame: false }),
  unlock: p => p, choose: () => false, themeOf: () => ({ id: "default", color: "#0a4fd0" })
};
const KEY = "eng-vocab-v1", SKEY = "eng-vocab-settings-v1";
const LEVEL_NAMES = { 1: "คำรอบตัว", 2: "ชีวิตประจำวัน", 3: "สื่อสารได้", 4: "ใช้งานจริง", 5: "ภาษาข่าวและสังคม" };
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- state ---------- */
let store = null;
try { store = window.localStorage; } catch (e) { /* storage blocked: run in memory */ }
const read = k => { try { return store && store.getItem(k); } catch (e) { return null; } };
const write = (k, v) => { try { store && store.setItem(k, v); } catch (e) { /* full or blocked */ } };

let state = C.migrate(read(KEY));
let settings = C.loadSettings(read(SKEY));
// supporter perks live under their own key, so "ล้างความคืบหน้า" keeps them
const PKEY = "wordup-perks-v1";
let perks = S.loadPerks(read(PKEY));
const savePerks = () => write(PKEY, JSON.stringify(perks));
const climber = () => perks.climber;
/* ---- the Word Up mascot: a cat that grows with the level and wears one item ---- */
const myLv = () => C.levelOf(state.xp).lv;
// one picture per stage and item (icons/cat/<stage>-<item>.webp); "cape" is the backpack, the id stays so saved outfits keep working
const catImg = (stage, item) => `./icons/cat/${stage}-${item || "plain"}.webp`;
// picker icons: the scarf and backpack have no separate item art, so show the cat wearing them
const gearIcon = id => id === "scarf" || id === "cape" ? catImg("paper", id) : `./icons/gear-${id}.webp`;
// lv/gear default to the learner's own; plain: the first-stage mascot with nothing on (other players on the board)
function mascotHTML({ lv = myLv(), gear = state.gear, plain = false } = {}) {
  const st = plain ? "paper" : C.stageOf(lv), g = !plain && gear && C.GEAR.find(x => x.id === gear);
  return `<span class="mc mascot" data-stage="${st}"><img class="body" src="${catImg(st, g && g.id)}" alt="" draggable="false"></span>`;
}
// the default climber (🧗) is drawn as the mascot; other picks stay emoji
const climberHTML = (c = climber(), other = false) => c === "🧗" ? mascotHTML({ plain: other }) : esc(c);
const streakNow = () => C.streak(state.days, new Date(), state.frozen);
const save = () => write(KEY, JSON.stringify(state));
const saveSettings = () => write(SKEY, JSON.stringify(settings));
save();
window.claude?.hot?.snapshot?.(() => state);

let D = null, W = [];            // loaded word data
const lessonByNo = n => D.lessons.find(L => L.lesson === n);
const wordsOf = L => L.words.map(id => W.find(w => w.id === id)).filter(Boolean);
const levelWords = lv => W.filter(w => w.level === lv);
const levelName = lv => LEVEL_NAMES[lv] || `ระดับ ${lv}`;
const todayCount = () => state.days[C.dkey()] || 0;
const doneCount = () => C.lessonStatus(state, D).filter(x => x.status === "done").length;

/* ---------- small helpers ---------- */
let toastTimer;
function toast(msg, ms = 2600) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
function toastXp(n) { toast(`+${n} XP`, 900); }
// "+n XP" flies from the answer to the XP counter in the header, which then counts up to the new total.
function xpFly(from, n) {
  const to = $("#lvPill"), ring = $("#lvRing");
  if (!n || !to || reduced()) return;
  const was = C.levelOf(state.xp - n), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  if (was.lv === myLv()) ring.style.setProperty("--lp", Math.round(was.into / was.need * 100));   // fill from where it was
  const done = () => { to.classList.remove("bump"); void to.offsetWidth; to.classList.add("bump"); head(); };
  if (b.bottom < 0 || b.top > innerHeight) return done();
  const f = document.createElement("div");
  f.className = "xpfly"; f.textContent = `+${n} XP`; f.setAttribute("aria-hidden", "true");
  f.style.left = (a.left + a.width / 2) + "px"; f.style.top = (a.top + a.height / 2) + "px";
  document.body.append(f);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  f.animate([
    { transform: "translate(-50%,-50%) scale(.6)", opacity: 0 },
    { transform: "translate(-50%,-50%) translateY(-26px) scale(1.15)", opacity: 1, offset: .25 },
    { transform: `translate(-50%,-50%) translate(${dx * .35}px,${dy * .35 - 50}px) scale(1)`, opacity: 1, offset: .55 },
    { transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) scale(.45)`, opacity: .3 }
  ], { duration: 950, easing: "cubic-bezier(.45,0,.3,1)" }).onfinish = () => { f.remove(); done(); };
}
/* ---- level-up: shown once per climb in level; waits while a question is on screen ---- */
let lvQueue = null;
const inQuestion = () => (current === "quiz" || current === "test") && !!$(`#${current === "quiz" ? "quiz" : "testBody"} .opts`);
function queueLevelUp(r) {
  lvQueue = !lvQueue ? r : { from: lvQueue.from, to: r.to, gear: lvQueue.gear.concat(r.gear), stage: r.stage || lvQueue.stage, title: r.title || lvQueue.title, freezes: lvQueue.freezes + r.freezes };
  if (!inQuestion()) setTimeout(flushLevelUp, 450);   // after the answer's own sound and the XP flight
}
// force: right after a "next" press — the new question has no timer, the sheet may cover it
function flushLevelUp(force) {
  if (!lvQueue || (!force && inQuestion()) || !$("#sheet").hidden) return;
  const r = lvQueue; lvQueue = null; showLevelUp(r);
}
function showLevelUp(r) {
  sfx("goal"); buzz([20, 60, 20, 60, 40]);
  const stg = r.stage && C.STAGES.find(s => s.id === r.stage);
  openSheet(`<div class="lvup">
    <div class="lvup-hero">${stg ? `<span class="lvup-old">${mascotHTML({ lv: r.from })}</span>` : ""}${mascotHTML()}</div>
    <p class="lvup-k">เลเวลอัป!</p><h2>Lv.${r.to}</h2>
    <p class="lvup-t">${r.title ? `ฉายาใหม่: <b>${esc(r.title)}</b>` : esc(C.titleOf(r.to))}</p>
    ${stg ? `<p class="lvup-new">✨ ร่างใหม่: <b>${esc(stg.name)}</b></p>` : ""}
    ${r.gear.length ? `<p class="lvup-new">ของตกแต่งใหม่</p><div class="lvup-gear">${r.gear.map(g => `<button data-g="${g.id}"><img src="${gearIcon(g.id)}" alt=""><small>${esc(g.name)}</small><span>สวมเลย</span></button>`).join("")}</div>` : ""}
    ${r.freezes ? `<p class="lvup-new">🧊 ได้กันสตรีคหาย +${r.freezes}</p>` : ""}
    <div class="actions"><button class="btn btn-main" id="lvupOk">เยี่ยม!</button></div></div>`);
  $$("#sheetBody .lvup-gear button").forEach(b => b.onclick = () => {
    wear(b.dataset.g);
    $("#sheetBody .lvup-hero").innerHTML = mascotHTML();
    $$("#sheetBody .lvup-gear button span").forEach(s => { s.textContent = s.parentNode === b ? "สวมแล้ว ✓" : "สวมเลย"; });
  });
  $("#lvupOk").onclick = closeSheet;
}
function wear(id) {
  state.gear = state.gear === id ? null : id;
  save(); sfx("flip");
  if (current === "home") renderHome();
}
// Vibrate only on meaningful events (misses, speaking pass, celebrations); text feedback always shows too.
function buzz(p) { if (settings.vibrate && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }
function sfx(name) { if (window.Sfx) { Sfx.enabled = settings.sound; Sfx.play(name); } }
function applyTheme() {
  const r = document.documentElement;
  if (settings.theme === "system") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", settings.theme);
  const t = S.themeOf(perks), plain = t.id === "default";
  [["--th", t.color], ["--thd", t.deep], ["--tha", t.dark]].forEach(([k, v]) => plain ? r.style.removeProperty(k) : r.style.setProperty(k, v));
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = t.color;
}

/* ---------- speech ---------- */
let voice = null, voiceWarned = false;
const hasTTS = !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function";
const voiceList = () => { try { return speechSynthesis.getVoices() || []; } catch (e) { return []; } };
function pickVoice() {
  const v = voiceList();
  voice = v.find(x => /en-US/i.test(x.lang)) || v.find(x => /^en/i.test(x.lang)) || null;
}
if (hasTTS) { pickVoice(); try { speechSynthesis.onvoiceschanged = pickVoice; } catch (e) {} }
const ttsOk = () => hasTTS && !!voice;
function warnNoVoice() {
  if (!voiceWarned) { voiceWarned = true; toast("เครื่องนี้ไม่มีเสียงอ่านภาษาอังกฤษ ลองเปิดใน Chrome หรือเปิดเน็ต", 4000); }
}
// onend (optional) runs once when the voice finishes, fails, or cannot play at all,
// but never after a newer speak() call has replaced this one (it was interrupted on purpose).
let speakSeq = 0;
// Recorded voice: data/audio/*.mp3 (Kokoro, made by scripts/build-audio.py), listed by text in data/audio/index.json.
// Anything without a clip, or a clip that cannot play (offline, blocked, stalled), is read by the device voice instead.
// Offline goes straight to the device voice, inside the tap: on iPhone a late fallback could stay silent.
let AUD = null, AUDV = "";   // text key -> file name; the voice, so another voice gets new URLs (no stale browser cache)
fetch("./data/audio/index.json").then(r => r.ok ? r.json() : null)
  .then(j => { AUD = j && j.files || null; AUDV = j && j.voice || ""; }).catch(() => {});
const voiceEl = typeof Audio === "function" ? new Audio() : null;
const CLIP_WAIT = 3000;   // ms for a clip to start before the device voice takes over
let voiceTimer = 0;
const voiceQuiet = () => {
  clearTimeout(voiceTimer);
  if (voiceEl) { voiceEl.onended = voiceEl.onerror = voiceEl.onplaying = null; try { voiceEl.pause(); } catch (e) {} }
};
// Stop whatever is reading aloud; its onend never runs.
function stopVoice() { speakSeq++; voiceQuiet(); try { speechSynthesis.cancel(); } catch (e) {} }
function speak(text, rate, onend) {
  const seq = ++speakSeq;
  let ended = false;
  const end = () => { if (onend && !ended && seq === speakSeq) { ended = true; onend(); } };
  const r = rate || C.RATES[settings.rate];
  voiceQuiet();
  const file = AUD && voiceEl && AUD[C.audioKey(text)];
  if (!file || navigator.onLine === false) return deviceSpeak(text, r, end);
  try { speechSynthesis.cancel(); } catch (e) {}
  let fell = false;
  const fallback = () => { if (fell || seq !== speakSeq) return; fell = true; voiceQuiet(); deviceSpeak(text, r, end); };
  voiceEl.onended = end; voiceEl.onerror = fallback;
  voiceEl.onplaying = () => clearTimeout(voiceTimer);
  voiceTimer = setTimeout(fallback, CLIP_WAIT);
  voiceEl.src = "./data/audio/" + file + "?v=" + encodeURIComponent(AUDV);
  voiceEl.defaultPlaybackRate = voiceEl.playbackRate = r / C.RATES.normal;   // the recording is at normal speed
  try { const p = voiceEl.play(); if (p && p.catch) p.catch(fallback); } catch (e) { fallback(); }
}
function deviceSpeak(text, rate, end) {
  if (!ttsOk()) { if (hasTTS) pickVoice(); if (!ttsOk()) { warnNoVoice(); if (!hasTTS) return end(); } }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = rate; if (voice) u.voice = voice;
    u.onend = end;
    u.onerror = e => { if (e && e.error !== "interrupted" && e.error !== "canceled") warnNoVoice(); end(); };
    speechSynthesis.speak(u);
  } catch (e) { end(); }
}

// Fetch the clips of words about to be read, so the first tap plays at once instead of waiting for the network.
// A plain fetch fills the browser cache; the player's own request is then answered from it.
const warmed = new Set();
function warmClips(texts) {
  if (!AUD || navigator.onLine === false) return;
  for (const t of texts) {
    const file = t && AUD[C.audioKey(t)];
    if (!file || warmed.has(file)) continue;
    if (warmed.size > 300) warmed.clear();
    warmed.add(file);
    fetch("./data/audio/" + file + "?v=" + encodeURIComponent(AUDV)).then(r => r.arrayBuffer()).catch(() => warmed.delete(file));
  }
}

/* ---------- header, XP, goal ---------- */
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "อรุณสวัสดิ์" : h < 17 ? "สวัสดีตอนบ่าย" : "สวัสดีตอนเย็น";
}
function head() {
  const used = C.useFreezes(state);
  if (used) { save(); setTimeout(() => toast(`ใช้กันสตรีคหาย ${used} อัน สตรีคยังอยู่ 🔥`, 3200), 600); }
  const r = C.claimLevels(state);
  if (r) { save(); queueLevelUp(r); }
  const n = todayCount(), g = settings.goal, p = C.goalProgress(n, g), L = C.levelOf(state.xp);
  $("#sStreak").textContent = streakNow();
  $("#sXp").textContent = state.xp;
  $("#sLv").textContent = L.lv;
  $("#lvRing").style.setProperty("--lp", Math.round(L.into / L.need * 100));
  $("#lvPill").setAttribute("aria-label", `Lv.${L.lv} ${C.titleOf(L.lv)} · ${state.xp} XP · ดูตัวการ์ตูน`);
  $("#greet").textContent = n >= g ? `ครบเป้าวันนี้แล้ว เก่งมาก! 🎉 (${n} คำ)` : `${greeting()}! วันนี้ฝึกไป ${n} / ${g} คำ`;
  $("#goalBar").style.width = (p * 100) + "%";
  $(".goal").setAttribute("aria-valuenow", Math.round(p * 100));
}
// One practice of a word: XP once per word per day (rules in Core.practise); goal = distinct words today.
function practised(kind, id, ok) {
  const xp = C.practise(state, kind, id, ok);
  const k = C.dkey(), celebrateNow = C.shouldCelebrate(state, state.days[k] || 0, settings.goal);
  if (celebrateNow) state.lastCelebrated = k;
  save(); head();
  if (celebrateNow) setTimeout(() => celebrate("ครบเป้าหมายวันนี้แล้ว เก่งมาก! 🎉"), 350);
  return xp;
}

/* ---------- celebration ---------- */
function celebrate(msg) {
  sfx("goal"); buzz([20, 60, 20, 60, 40]);
  if (msg) toast(msg, 3200);
  if (reduced()) return;
  const cv = $("#fx"), ctx = cv.getContext("2d"), dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cols = ["#0a4fd0", "#ffc81a", "#ff7a59", "#5ad18b", "#9b7bff"];
  const ps = [...Array(110)].map(() => ({
    x: innerWidth / 2 + (Math.random() - .5) * 80, y: innerHeight * .35,
    vx: (Math.random() - .5) * 11, vy: -Math.random() * 11 - 4,
    s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: cols[(Math.random() * cols.length) | 0]
  }));
  const t0 = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ps.forEach(p => { p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); ctx.restore(); });
    if (t - t0 < 2200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* ---------- navigation ---------- */
const TAB_OF = { mascot: "home", phrases: "home", search: "home", home: "home", path: "path", lesson: "path", cards: "path", test: "path", quiz: "quiz", speak: "speak", stats: "stats", settings: "" };
let current = "home";
let lessonCtx = null;   // the lesson being studied (guided flow), or null
const TAB_ORDER = ["home", "path", "quiz", "speak", "stats"];
function go(view) {
  if (!D && view !== "settings") return;   // words not loaded yet (or failed): screens need data
  if (view !== "speak") { spCancel(); recCancel(); clipDrop(); }   // leaving speaking ends a listening round and drops the clip
  const from = current;
  current = view;
  // slide between screens where the browser can (View Transitions); elsewhere the screen just swaps
  if (from !== view && document.startViewTransition && !reduced()) {
    const a = TAB_ORDER.indexOf(TAB_OF[from]), b = TAB_ORDER.indexOf(TAB_OF[view]);
    document.documentElement.dataset.vt = a >= 0 && b >= 0 && b < a ? "back" : "fwd";
    document.startViewTransition(() => show(view));
  } else show(view);
}
function show(view) {
  $$(".view").forEach(v => v.classList.toggle("on", v.id === "v-" + view));
  $$(".tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.v === TAB_OF[view])));
  document.body.classList.toggle("on-home", view === "home");
  if (view === "home" && D) renderHome();
  if (view === "path" && D) renderPath();
  if (view === "quiz" && D) showClimb();
  if (view === "stats" && D) stats();
  if (view === "phrases" && D) renderPhrases();
  if (view === "search" && D) renderSearch();
  if (view === "settings") renderSettings();
  if (view === "mascot") renderMascot();
  window.scrollTo({ top: 0 });
  flushLevelUp();
  tipHide(true);    // leaving a screen counts as having seen its tip
  tipSoon(view);
}
$$(".tabs button").forEach(b => b.onclick = () => {
  if (!D) return;
  if (b.dataset.v === "speak") { lessonCtx = null; spBuild(); }
  if (b.dataset.v === "path" || b.dataset.v === "home") lessonCtx = null;
  go(b.dataset.v);
});
// Settings remembers the view it was opened from (and its scroll) so "back" returns there.
// Lesson, cards and test views are not rebuilt by go(), so the open lesson / card / question survive.
let mascotFrom = null;
const openMascot = () => { if (current !== "mascot") mascotFrom = current || "home"; go("mascot"); };
$("#lvPill").onclick = () => D && openMascot();
$("#mascotBack").onclick = () => { const v = mascotFrom || "home"; mascotFrom = null; go(v); };
function renderMascot() {
  const L = C.levelOf(state.xp), st = C.stageOf(L.lv);
  $("#mascotBody").innerHTML = `
    <div class="panel mascot-hero">
      <div class="mglow">${mascotHTML()}</div>
      <h3>Lv.${L.lv} · ${esc(C.titleOf(L.lv))}</h3>
      <div class="track"><i style="width:${L.into / L.need * 100}%;background:var(--sun)"></i></div>
      <p class="qsub">${L.into} / ${L.need} XP ถึง Lv.${L.lv + 1} · สะสม ${state.xp} XP</p>
      <p class="frz">🧊 กันสตรีคหาย <b>${state.freezes}/${C.FREEZE_MAX}</b><small>ได้ทุก 5 เลเวล · ใช้เองเมื่อพลาดเรียนไป 1 วัน</small></p>
    </div>
    <div class="panel"><h3>ร่างของตัวการ์ตูน</h3><div class="stages">${C.STAGES.map(s => `<div class="stg${L.lv >= s.from ? "" : " locked"}${s.id === st ? " on" : ""}">${mascotHTML({ lv: s.from, gear: null })}<small>${esc(s.name)}<br>Lv.${s.from}+</small></div>`).join("")}</div></div>
    <div class="panel"><h3>ของตกแต่ง <small>สวมได้ทีละชิ้น</small></h3><div class="gear-grid">${C.GEAR.map(g => {
      const ok = L.lv >= g.lv;
      return `<button data-g="${g.id}" ${ok ? `aria-pressed="${state.gear === g.id}"` : "disabled"} aria-label="${esc(g.name)}${ok ? "" : ` ปลดล็อกที่ Lv.${g.lv}`}"><img src="${gearIcon(g.id)}" alt=""><small>${ok ? esc(g.name) : `🔒 Lv.${g.lv}`}</small></button>`;
    }).join("")}</div></div>
    <div class="panel"><h3>ฉายา</h3><ul class="titles">${C.TITLES.map(([lv, t]) => `<li class="${L.lv >= lv ? "got" : ""}"><span>Lv.${lv}</span>${esc(t)}</li>`).join("")}</ul></div>`;
  $$("#mascotBody .gear-grid button:not(:disabled)").forEach(b => b.onclick = () => { wear(b.dataset.g); renderMascot(); });
}
let settingsFrom = null;
$("#openSettings").onclick = () => {
  if (current !== "settings") settingsFrom = { view: current || "home", y: scrollY };
  go("settings");
};
$("#closeSettings").onclick = () => {
  if (!D) { $$(".view").forEach(v => v.classList.remove("on")); current = ""; return; }
  const f = settingsFrom || { view: "home", y: 0 }; settingsFrom = null;
  go(f.view); window.scrollTo({ top: f.y });
};

/* ---------- home ---------- */
// Gentle reminder on the home screen: install (iPhone may clear a tab's data) or back up. "later" snoozes it 7 days.
// (Automated browsers skip it so other tests are not covered; the nudge tests turn it on.)
const NUDGE_SNOOZE = "wordup-nudge-snooze";
const nudgeKind = () => navigator.webdriver && !read("wordup-nudge-test") ? null
  : C.backupNudge({ state, lastBackup: read(LKEY), snoozeUntil: read(NUDGE_SNOOZE), platform: installHint(), now: new Date() });
function nudgeHTML(kind) {
  if (!kind) return "";
  const last = read(LKEY), age = last ? Math.floor((Date.now() - new Date(last)) / 864e5) : null;
  const [emo, text, yes] = kind === "install"
    ? installHint() === "inapp"
      ? ["📲", "ตอนนี้เปิดอยู่ในแอปอื่น ความคืบหน้าอาจหายเมื่อปิด เปิดในเบราว์เซอร์แล้วติดตั้งลงหน้าจอโฮมจะปลอดภัยกว่า", "ดูวิธี"]
      : ["📲", "iPhone อาจล้างข้อมูลของเว็บที่ไม่ได้เปิดนาน ติดตั้ง Word Up ลงหน้าจอโฮมไว้ ความคืบหน้าจะปลอดภัยกว่า", "ดูวิธี"]
    : ["💾", age === null || isNaN(age) ? "ยังไม่เคยสำรองความคืบหน้า เผื่อเปลี่ยนมือถือหรือข้อมูลหาย ใช้เวลาไม่ถึงนาที" : "ไม่ได้สำรองมา " + age + " วันแล้ว สำรองไว้อีกครั้งเผื่อเปลี่ยนมือถือหรือข้อมูลหาย", "สำรองเลย"];
  return `<div class="panel nudge" id="homeNudge" role="note"><span class="ne" aria-hidden="true">${emo}</span><p>${text}</p>
    <div class="na"><button class="btn btn-soft" id="nudgeLater">ไว้ก่อน</button><button class="btn btn-main" id="nudgeYes">${yes}</button></div></div>`;
}
function bindNudge(kind) {
  if (!kind) return;
  $("#nudgeLater").onclick = () => { write(NUDGE_SNOOZE, C.snoozeUntil(new Date())); renderHome(); };
  $("#nudgeYes").onclick = () => {
    if (kind === "install") { showInstallSheet(); return; }
    exportBackupFile(); toast("ดาวน์โหลดไฟล์สำรองแล้ว เก็บไว้ในที่ปลอดภัยนะ"); renderHome();
  };
}
function renderHome() {
  const nudge = nudgeKind();
  const n = todayCount(), g = settings.goal, p = C.goalProgress(n, g), cur = C.currentLesson(state, D);
  const name = settings.nickname ? " " + esc(settings.nickname) : "";
  const done = doneCount(), total = D.lessons.length, m = C.mastered(state, W);
  const due = C.reviewQueue(state, W), seen = Object.keys(state.box).length;
  const reviewedToday = state.today.date === C.dkey() ? Object.keys(state.today.reviewed).length : 0;
  const dueText = !seen ? "เริ่มบทที่ 1 ก่อน" : !due.length && reviewedToday ? "ครบแล้ว ✓" : `${due.length} คำ`;
  const L = C.levelOf(state.xp);
  $("#homeBody").innerHTML = `
    <button class="panel mascot-card" id="homeMascot" aria-label="ตัวการ์ตูนของฉัน Lv.${L.lv}">${mascotHTML()}
      <span class="minfo"><b>Lv.${L.lv} <small>${esc(C.titleOf(L.lv))}</small></b>
        <span class="track"><i style="width:${L.into / L.need * 100}%;background:var(--sun)"></i></span>
        <small>${L.into} / ${L.need} XP ถึง Lv.${L.lv + 1}${state.freezes ? ` · 🧊 ×${state.freezes}` : ""}</small></span><span class="go">→</span></button>
    <div class="home-hi"><h2>${greeting()}${name} 👋${perks.supporter ? ` <span class="badge-sup">💛 ผู้สนับสนุน</span>` : ""}</h2><p>${n >= g ? "ครบเป้าวันนี้แล้ว เก่งมาก! 🎉" : n ? "วันนี้ไปได้สวย ฝึกต่ออีกนิดนะ" : "พร้อมเรียนคำใหม่วันนี้หรือยัง?"}</p></div>
    <div class="home-top">
      <div class="ring" style="--p:${Math.round(p * 100)}" role="img" aria-label="เป้าวันนี้ ${n} จาก ${g} คำ"><div><b>${n}</b><span>/${g} คำ</span></div></div>
      <div class="home-stats">
        <div><span aria-hidden="true">🔥</span><b>${streakNow()}</b><small>วันติดกัน</small></div>
        <div><span aria-hidden="true">⭐</span><b>${state.xp}</b><small>XP สะสม</small></div>
      </div>
    </div>
    <button class="panel se-cta" id="homeSearch"><span aria-hidden="true">🔍</span>อยากพูดว่า… <small>ค้นด้วยภาษาไทยได้</small></button>
    ${nudgeHTML(nudge)}
    ${cur ? `<button class="hero" id="homeGo"><span class="hemo" aria-hidden="true">${cur.emo}</span>
      <span><small>${C.seenCount(state, cur) ? "เรียนต่อ" : "บทต่อไป"} · ระดับ ${cur.level}</small><b>บทที่ ${cur.lesson} ${esc(cur.title)}</b><small>เห็นแล้ว ${C.seenCount(state, cur)}/${cur.words.length} คำ</small></span>
      <span class="go">เรียน →</span></button>`
      : `<button class="hero" id="homeGo"><span class="hemo">🏆</span><span><b>ผ่านครบทุกบทแล้ว!</b><small>ทบทวนต่อเพื่อให้จำได้แม่นขึ้น</small></span><span class="go">ดูบท →</span></button>`}
    <div class="quick">
      <button id="qkReview"${!due.length && reviewedToday ? ` class="done"` : ""}><span aria-hidden="true">🔁</span>ทบทวนวันนี้<small>${dueText}</small></button>
      <button id="qkQuiz"><span aria-hidden="true">${climberHTML()}</span>ปีนบันได<small>${state.climb.ranked || state.climb.best ? `สถิติ ขั้น ${Math.max(state.climb.ranked, state.climb.best)}` : "เล่นเลย"}</small></button>
      <button id="qkSpeak"><span aria-hidden="true">🎤</span>ฝึกพูด<small>${Object.keys(state.spoken).length} คำแล้ว</small></button>
    </div>
    <button class="panel phr-cta" id="homePhrases"><span class="hemo" aria-hidden="true">💬</span>
      <span><b>ประโยคใช้จริง</b><small>20 สถานการณ์ · พูดผ่านแล้ว ${Object.keys(state.phrases).length} ประโยค</small></span><span class="go">ฝึก →</span></button>
    <button class="panel home-prog" id="homeProg"><h3>ความคืบหน้า</h3>
      <div class="hrow"><span>บทเรียน</span><div class="track"><i style="width:${done / total * 100}%;background:var(--blue)"></i></div><span class="v">${done}/${total}</span></div>
      <div class="hrow"><span>จำแม่น</span><div class="track"><i style="width:${m / W.length * 100}%;background:var(--sun)"></i></div><span class="v">${m}</span></div>
      <small class="more">ดูสถิติทั้งหมด →</small></button>
    ${SUPPORT_UI ? `<button class="support-cta" id="homeSupport">${perks.supporter ? "💛 ของตกแต่งของคุณ" : "💛 ช่วยให้ Word Up ฟรีต่อไป"}</button>` : ""}`;
  $("#homeGo").onclick = () => cur ? openLesson(cur) : go("path");
  bindNudge(nudge);
  $("#homeMascot").onclick = openMascot;
  $("#homeSearch").onclick = () => { go("search"); setTimeout(() => $("#seQ").focus(), 60); };
  $("#qkReview").onclick = () => {
    if (!due.length) { toast(seen ? "ไม่มีคำที่ต้องทบทวนตอนนี้ กลับมาพรุ่งนี้นะ" : "เริ่มเรียนบทที่ 1 ก่อนนะ"); return; }
    lessonCtx = null; buildDeck(due, "ทบทวนวันนี้", "home", true); go("cards");
  };
  $("#qkQuiz").onclick = () => go("quiz");
  $("#qkSpeak").onclick = () => { lessonCtx = null; spBuild("all"); go("speak"); };
  $("#homeProg").onclick = () => go("stats");
  $("#homePhrases").onclick = () => { phGi = null; go("phrases"); };
  const hs = $("#homeSupport");
  if (hs) hs.onclick = () => {
    if (!perks.supporter) return showSupport();
    go("settings"); showPerks();
  };
}

/* ---------- lesson path ---------- */
function renderPath() {
  const st = C.lessonStatus(state, D), byNo = new Map(st.map(s => [s.lesson, s]));
  const cur = C.currentLesson(state, D), unlocked = C.unlockedWords(state, D);
  let html = "";
  if (cur) {
    const seen = C.seenCount(state, cur);
    html += `<button class="hero" data-open="${cur.lesson}"><span class="hemo" aria-hidden="true">${cur.emo}</span>
      <span><small>${seen ? "เรียนต่อ" : "บทต่อไป"} · ระดับ ${cur.level}</small><b>บทที่ ${cur.lesson} ${esc(cur.title)}</b><small>เห็นแล้ว ${seen}/${cur.words.length} คำ</small></span>
      <span class="go">เริ่ม →</span></button>`;
  } else {
    html += `<div class="hero"><span class="hemo">🏆</span><span><b>ผ่านครบทุกบทแล้ว!</b><small>ทบทวนต่อเพื่อให้จำได้แม่นขึ้น</small></span></div>`;
  }
  html += `<button class="review" id="openReview">🔁 ทบทวนคำที่เรียนแล้ว (${unlocked.length} คำ)</button>`;
  for (const lv of D.levels) {
    const ls = lv.lessons.map(lessonByNo), done = ls.filter(L => byNo.get(L.lesson).status === "done").length;
    const anyLocked = ls.some(L => byNo.get(L.lesson).status === "locked");
    html += `<div class="level"><div class="lv-head"><h3>ระดับ ${lv.level} · ${esc(levelName(lv.level))}<small>${done}/${ls.length} บท</small></h3>
      ${anyLocked ? `<button class="skip-btn" data-skip="${lv.level}">สอบข้ามระดับ</button>` : ""}</div><div class="lessons">`;
    for (const L of ls) {
      const s = byNo.get(L.lesson);
      const icon = s.status === "done" ? "✅" : s.status === "open" ? "▶️" : "🔒";
      const sub = s.status === "done" ? (s.skipped ? "ผ่านแบบข้ามระดับ" : "ผ่านแล้ว") : s.status === "open" ? `เห็นแล้ว ${C.seenCount(state, L)}/${L.words.length} คำ` : "ผ่านบทก่อนหน้าเพื่อปลดล็อก";
      html += `<button class="lrow ${s.status}" data-open="${L.lesson}" ${s.status === "locked" ? 'aria-disabled="true"' : ""}>
        <span class="le" aria-hidden="true">${L.emo}</span><span class="lt">บทที่ ${L.lesson} ${esc(L.title)}<small>${sub}</small></span><span class="ls" aria-hidden="true">${icon}</span></button>`;
    }
    html += `</div></div>`;
  }
  $("#pathBody").innerHTML = html;
  $$("#pathBody [data-open]").forEach(b => b.onclick = () => {
    const L = lessonByNo(Number(b.dataset.open));
    if (byNo.get(L.lesson).status === "locked") { toast("ผ่านบทก่อนหน้า หรือสอบข้ามระดับ เพื่อปลดล็อกบทนี้"); return; }
    openLesson(L);
  });
  $$("#pathBody [data-skip]").forEach(b => b.onclick = () => confirmSkip(Number(b.dataset.skip)));
  $("#openReview").onclick = () => { lessonCtx = null; buildDeck(unlocked, "ทบทวนคำที่เรียนแล้ว", "path"); go("cards"); };
}
function confirmSkip(lv) {
  const n = Math.min(20, levelWords(lv).length), pass = C.passMark(n);
  openSheet(`<h3>สอบข้ามระดับ ${lv} · ${esc(levelName(lv))}</h3>
    <p>${n} ข้อ จากคำในระดับนี้ ถ้าได้ ${pass} ข้อขึ้นไป จะเปิดทุกบทของระดับ ${lv}${lv > 1 ? " และระดับก่อนหน้า" : ""} ทันที</p>
    <div class="actions"><button class="btn btn-soft" id="skNo">ยกเลิก</button><button class="btn btn-main" id="skGo">เริ่มสอบ</button></div>`);
  $("#skNo").onclick = closeSheet;
  $("#skGo").onclick = () => { closeSheet(); startSkipTest(lv); };
}

/* ---------- lesson screen ---------- */
function openLesson(L) {
  lessonCtx = L;
  const ws = wordsOf(L), seen = C.seenCount(state, L), spoken = ws.filter(w => state.spoken[w.id]).length, done = C.isDone(state, L);
  $("#lessonBody").innerHTML = `<div class="deck-head"><button class="back" id="lessonBack" aria-label="กลับ"><svg><use href="#i-back"/></svg></button><h2>ระดับ ${L.level} · ${esc(levelName(L.level))}</h2></div>
    <div class="lhead"><div class="emo" aria-hidden="true">${L.emo}</div><h2>บทที่ ${L.lesson} ${esc(L.title)}</h2><p>${done ? "✅ ผ่านแล้ว" : `เห็นแล้ว ${seen}/${ws.length} คำ`}</p></div>
    <div class="steps3">
      <button class="step ${seen >= ws.length ? "done" : ""}" id="stCards"><span class="n">${seen >= ws.length ? "✓" : 1}</span><span><b>บัตรคำ</b><small>${ws.length} คำ · พลิกดูคำแปลและฟังเสียง</small></span></button>
      <button class="step ${spoken >= ws.length ? "done" : ""}" id="stSpeak"><span class="n">${spoken >= ws.length ? "✓" : 2}</span><span><b>ฝึกพูด</b><small>พูดผ่านแล้ว ${spoken}/${ws.length} คำ</small></span></button>
      <button class="step ${done ? "done" : ""}" id="stTest"><span class="n">${done ? "✓" : 3}</span><span><b>สอบท้ายบท</b><small>${ws.length} ข้อ · ต้องได้ ${C.passMark(ws.length)} ข้อ</small></span></button>
    </div>
    <div class="wlist">${ws.map(w => `<span>${w.emo} <span lang="en">${esc(w.en)}</span></span>`).join("")}</div>`;
  $("#lessonBack").onclick = () => { lessonCtx = null; go("path"); };
  $("#stCards").onclick = () => { buildDeck(ws, `บทที่ ${L.lesson} ${L.title}`, "lesson"); go("cards"); };
  $("#stSpeak").onclick = () => { spBuild(L.lesson); go("speak"); };
  $("#stTest").onclick = () => startLessonTest(L);
  go("lesson");
}

/* ---------- flashcards ---------- */
let deck = [], ci = 0, flipped = false, busy = false, deckBackTo = "path", deckDaily = false;
// daily = the "ทบทวนวันนี้" deck: each rated card counts toward today's review
function buildDeck(words, title, backTo, daily = false) {
  deckBackTo = backTo; deckDaily = daily;
  deck = C.shuffle(words).sort((a, b) => (state.box[a.id] || 0) - (state.box[b.id] || 0));
  ci = 0; flipped = false;
  $("#deckTitle").textContent = title;
  $("#deckFlow").hidden = !lessonCtx;
  drawCard();
}
$("#deckBack").onclick = () => { if (deckBackTo === "lesson" && lessonCtx) openLesson(lessonCtx); else go(deckBackTo === "home" ? "home" : "path"); };
$("#deckNext").onclick = () => { if (lessonCtx) { spBuild(lessonCtx.lesson); go("speak"); } };
function drawCard() {
  const w = deck[ci], L = lessonByNo(w.lesson);
  const tag = `<span class="tag">บทที่ ${w.lesson} · ${esc(L ? L.title : "")}</span>`;
  $("#cardFront").innerHTML = `${tag}<div class="mid"><div class="emo" aria-hidden="true">${w.emo}</div>
    <div class="word" lang="en">${esc(w.en)}</div><div class="say">อ่านว่า ${esc(w.say)}</div>
    <div class="hint"><svg width="16" height="16"><use href="#i-flip"/></svg>แตะเพื่อดูคำแปล</div></div>`;
  $("#cardBack").innerHTML = `${tag}<div class="mid"><div class="word" lang="en" style="font-size:30px">${esc(w.en)}</div>
    <div class="mean">${esc(w.th)}</div><div class="ex"><i lang="en">${esc(w.ex)}</i>${esc(w.exth)}</div></div>`;
  $("#card").classList.toggle("flipped", flipped);
  $("#card").setAttribute("aria-label", flipped ? `${w.en} แปลว่า ${w.th}` : `${w.en} แตะเพื่อดูคำแปล`);
  $("#cardPos").textContent = `บัตรที่ ${ci + 1} จาก ${deck.length}`;
  warmClips(deck.slice(ci, ci + 4).map(x => x.en));
  const b = state.box[w.id] || 0;
  $("#cardBox").innerHTML = [1, 2, 3, 4, 5].map(i => `<i class="${i <= b ? "f" : ""}"></i>`).join("");
}
function flip() {
  if (busy || !deck.length) return;
  flipped = !flipped; $("#card").classList.toggle("flipped", flipped);
  sfx("flip");
  const w = deck[ci]; $("#card").setAttribute("aria-label", flipped ? `${w.en} แปลว่า ${w.th}` : `${w.en} แตะเพื่อดูคำแปล`);
  if (flipped) speak(w.en);
}
function rate(ok) {
  if (busy || !deck.length) return;
  const w = deck[ci];
  C.rateWord(state, w.id, ok);
  if (ok) sfx("correct"); else { sfx("wrong"); buzz([30, 40, 30]); }
  if (deckDaily) C.markReviewed(state, w.id);   // before practised(), which saves
  const xp = practised("cards", w.id, ok);
  // today's review is finished: end the session (looping on would keep raising the memory boxes)
  if (deckDaily && !C.reviewQueue(state, W).length) {
    deckDaily = false; go("home");
    toast("ทบทวนวันนี้ครบแล้ว ✓" + (xp ? ` +${xp} XP` : ""));
    return;
  }
  if (xp) toastXp(xp);
  if (!ok) deck.splice(Math.min(deck.length, ci + 4), 0, w);
  const card = $("#card");
  const next = () => {
    ci = (ci + 1) % deck.length; flipped = false;
    card.classList.remove("out-l", "out-r");
    card.classList.add("no-anim"); drawCard(); void card.offsetWidth; card.classList.remove("no-anim");
    card.classList.add("in"); setTimeout(() => card.classList.remove("in"), 300);
    busy = false;
  };
  if (reduced()) return next();
  busy = true; card.classList.add(ok ? "out-r" : "out-l"); setTimeout(next, 270);
}
$("#card").onclick = flip;
$("#card").onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } };
$("#cSpeak").onclick = () => deck.length && speak(deck[ci].en);
$("#cYes").onclick = () => rate(true);
$("#cNo").onclick = () => rate(false);
document.addEventListener("keydown", e => {
  const t = e.target;
  if (current !== "cards" || (t.closest && t.closest("input,textarea")) || !$("#welcome").hidden || !$("#sheet").hidden || !$("#shareSheet").hidden) return;
  const onButton = t.closest && t.closest("button,[role=button]");
  if (e.key === " " && !onButton) { e.preventDefault(); flip(); }
  else if (e.key === "ArrowRight") rate(true);
  else if (e.key === "ArrowLeft") rate(false);
});

/* ---------- test runner (lesson test, level skip test, quiz tab) ---------- */
// opts: {el, words, pools: [primary, fallback], pass|null, title, onPass(), onRetry(), doneLabel, onDone()}
function runTest(opts) {
  if (hasTTS && !voice) pickVoice();
  const types = C.quizTypes(ttsOk());
  const T = { i: 0, score: 0, xp: 0, miss: [], items: opts.words.map((w, n) => {
    const t = types[n % 4];
    return { w, t, opts: C.shuffle([w, ...C.optionsFor(w, t, opts.pools.concat([W]))]) };
  }) };
  const el = opts.el;
  function result() {
    const n = T.items.length, pct = Math.round(T.score / n * 100);
    const passed = opts.pass != null && T.score >= opts.pass;
    if (passed) T.xp += opts.onPass() || 0;
    save(); head();
    const msg = opts.pass == null
      ? (pct >= 80 ? "เก่งมาก!" : pct >= 50 ? "ดีแล้ว ฝึกอีกนิดนะ" : "ไม่เป็นไร ลองทบทวนบัตรคำก่อน")
      : passed ? opts.passMsg : `อีกนิด! ต้องได้ ${opts.pass} ข้อ`;
    el.innerHTML = `<div class="qcard result"><div class="qtop"><span>${esc(opts.title)}</span><span>+${T.xp} XP</span></div>
      <div class="qemo" style="margin-top:10px">${passed ? "🎉" : pct >= 80 ? "🏆" : pct >= 50 ? "👍" : "💪"}</div>
      <div class="big">${T.score}/${n}</div>
      <p class="qsub" style="font-size:17px;margin:4px 0 0">${msg}</p>
      ${T.xp === 0 && T.score > 0 ? `<p class="qsub" style="font-size:13px;margin-top:4px">ได้ XP ของคำเหล่านี้ไปแล้ววันนี้ พรุ่งนี้มาฝึกใหม่ได้ XP อีก</p>` : ""}
      ${T.miss.length ? `<h3 style="font-size:17px;margin-top:18px;text-align:left">คำที่ควรทบทวน</h3><ul class="miss">${T.miss.map(w => `<li><span>${w.emo} <b lang="en">${esc(w.en)}</b> · ${esc(w.say)}</span><span>${esc(w.th)}</span></li>`).join("")}</ul>` : ""}
      <div class="actions">${passed ? "" : `<button class="btn btn-soft" id="tAgain">${opts.pass == null ? "ทำชุดใหม่" : "สอบอีกครั้ง"}</button>`}
        ${opts.doneLabel ? `<button class="btn btn-main" id="tDone">${opts.doneLabel(passed)}</button>` : ""}</div></div>`;
    const again = $("#tAgain"); if (again) again.onclick = opts.onRetry;
    const done = $("#tDone"); if (done) done.onclick = () => opts.onDone(passed);
    if (passed) setTimeout(() => celebrate(), 200);
  }
  function draw() {
    if (T.i >= T.items.length) return result();
    const header = `<div class="qtop"><span>ข้อ ${T.i + 1} จาก ${T.items.length}</span><span>ถูก ${T.score} ข้อ${opts.pass != null ? ` · ต้องได้ ${opts.pass}` : ""}</span></div>
      <div class="prog"><i style="width:${T.i / T.items.length * 100}%"></i></div>`;
    askQuestion(el, header, T.items[T.i], (ok, xp, w) => {
      if (ok) T.score++; else T.miss.push(w);
      T.xp += xp;
    }, "ข้อต่อไป →", () => { T.i++; draw(); });
  }
  draw();
}

// One multiple-choice question. item = {w, t, opts}. Updates memory box, sounds and XP, then
// calls onAnswered(ok, xpEarned, word) and shows a button that calls onNext.
function askQuestion(el, headerHTML, it, onAnswered, nextLabel, onNext) {
  const w = it.w;
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const blankOk = it.t !== "blank" || new RegExp(escRe(w.en), "i").test(w.ex);
  const prompt = {
    en2th: `<b lang="en">${esc(w.en)}</b> แปลว่าอะไร?`,
    th2en: `“${esc(w.th)}” ภาษาอังกฤษคือ?`,
    listen: `ฟังแล้วเลือกคำที่ได้ยิน`,
    blank: esc(w.ex).replace(new RegExp(escRe(esc(w.en)), "i"), "<u></u>")
  }[it.t];
  const showEmo = it.t === "listen" || it.t === "blank";
  const label = o => it.t === "en2th" ? o.th : o.en;
  el.innerHTML = `${headerHTML}
    <div class="qcard">
      ${showEmo ? `<div class="qemo" aria-hidden="true">${it.t === "listen" ? "🎧" : w.emo}</div>` : ""}
      <div class="qtext" ${it.t === "blank" && blankOk ? 'lang="en"' : ""}>${blankOk ? prompt : `<b>${esc(w.th)}</b> คือคำใด?`}</div>
      ${it.t === "blank" && blankOk ? `<p class="qsub">${esc(w.exth)}</p>` : ""}
      ${it.t === "listen" ? `<div class="row2" style="margin-top:6px"><button class="btn btn-soft" id="qPlay"><svg><use href="#i-speaker"/></svg>ฟังอีกครั้ง</button></div>` : ""}
      <div class="opts">${it.opts.map((o, k) => `<button data-k="${k}" ${it.t !== "en2th" ? 'lang="en"' : ""}><span class="k">${"ABCD"[k]}</span>${esc(label(o))}</button>`).join("")}</div>
      <div class="fb" role="status"></div>
      <div class="actions qnext" hidden><button class="btn btn-main">${nextLabel}</button></div>
    </div>`;
  showTop(el);
  warmClips([w.en]);
  if (it.t === "listen") { el.querySelector("#qPlay").onclick = () => speak(w.en); setTimeout(() => speak(w.en), 300); }
  // k = -1: time ran out (no option picked)
  const pick = k => {
    const b = k >= 0 ? el.querySelector(`.opts button[data-k="${k}"]`) : null;
    if (!el.querySelector(".opts button:not(:disabled)")) return;   // already answered
    const ok = !!b && it.opts[k].id === w.id;
    el.querySelectorAll(".opts button").forEach(x => { x.disabled = true; if (it.opts[x.dataset.k].id === w.id) x.classList.add("r"); });
    const learn = it.learn !== false;   // false: a word from a lesson not opened yet (climb) — no memory, no XP
    if (learn) C.rateWord(state, w.id, ok);
    if (ok) { sfx("correct"); speak(w.en); b.classList.add("win"); } else { if (b) b.classList.add("w"); sfx("wrong"); buzz([30, 40, 30]); }
    const xp = learn ? practised("quiz", w.id, ok) : 0;
    onAnswered(ok, xp, w);
    if (ok) xpFly(b, xp);
    el.querySelector(".fb").innerHTML = ok ? `<span class="good">ถูกต้อง!</span> ${esc(w.en)} = ${esc(w.th)}` : `<span class="bad">${b ? "ยังไม่ถูก" : "หมดเวลา"}</span> คำตอบคือ ${esc(w.en)} = ${esc(w.th)}`;
    const nx = el.querySelector(".qnext"); nx.hidden = false; showNext(nx);
    const nb = nx.querySelector("button"); nb.focus({ preventScroll: true });
    nb.onclick = () => { onNext(); flushLevelUp(true); };
  };
  el.querySelectorAll(".opts button").forEach(b => b.onclick = () => pick(Number(b.dataset.k)));
  return pick;
}
// scrolls only if the button is off screen; .qnext's scroll margin keeps it clear of the bottom menu
const showNext = nx => nx.scrollIntoView({ block: "nearest" });
// a new question starts at its top, even if the last answer left the page scrolled down
const showTop = el => { const t = el.firstElementChild; if (t.getBoundingClientRect().top < 0) t.scrollIntoView(); };
let testBack = null;
$("#testBack").onclick = () => testBack && testBack();
function startLessonTest(L) {
  const ws = wordsOf(L), pass = C.passMark(ws.length);
  $("#testTitle").textContent = `สอบท้ายบทที่ ${L.lesson}`;
  testBack = () => openLesson(L);
  const next = () => {
    const st = C.lessonStatus(state, D), idx = st.findIndex(s => s.lesson === L.lesson);
    const nxt = st.slice(idx + 1).find(s => s.status !== "done");
    return nxt ? lessonByNo(nxt.lesson) : null;
  };
  runTest({
    el: $("#testBody"), words: C.shuffle(ws), pools: [ws, levelWords(L.level)], pass,
    title: `บทที่ ${L.lesson} ${L.title}`,
    passMsg: "ผ่านแล้ว! เปิดบทต่อไปแล้ว 🎉",
    onPass: () => { state.done[L.lesson] = true; return C.lessonBonus(state, L.lesson); },
    onRetry: () => startLessonTest(L),
    doneLabel: passed => passed && next() ? "ไปบทถัดไป →" : "กลับหน้าบทเรียน",
    onDone: passed => { const n = passed && next(); if (n) openLesson(n); else { lessonCtx = null; go("path"); } }
  });
  go("test");
}
function startSkipTest(lv) {
  const pool = levelWords(lv), n = Math.min(20, pool.length);
  $("#testTitle").textContent = `สอบข้ามระดับ ${lv}`;
  testBack = () => go("path");
  lessonCtx = null;
  runTest({
    el: $("#testBody"), words: C.shuffle(pool).slice(0, n), pools: [pool], pass: C.passMark(n),
    title: `ระดับ ${lv} · ${levelName(lv)}`,
    passMsg: `ผ่านแล้ว! เปิดทุกบทของระดับ ${lv} แล้ว 🎉`,
    onPass: () => { C.skipLevel(state, D, lv); return C.levelBonus(state, lv); },
    onRetry: () => startSkipTest(lv),
    doneLabel: () => "กลับหน้าบทเรียน",
    onDone: () => go("path")
  });
  go("test");
}
/* ---------- ปีนบันได (the quiz tab): endless climb, ranked online or practice offline ---------- */
const O = window.Online || null;
// Local testing only: on localhost a dev server address can be set with localStorage "wordup-api-dev".
const apiBase = () => {
  const dev = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && read("wordup-api-dev");
  return dev || (O && O.CONFIG.API_URL) || "";
};
const online = () => !!(O && apiBase());
let api = null;
const API = () => api || (api = O.client({ base: apiBase() }));
const DEVICE = () => O.deviceId(store);
const BOARD_NAME = "wordup-board-name";
const RUNMEM = () => O.runMemory(store);   // open ranked run id, kept across reloads
const boardName = () => read(BOARD_NAME) || "";
const errText = code => O ? O.errorText(code) : "เชื่อมต่อไม่ได้";
const daysLeft = ms => Math.max(1, Math.ceil((ms - Date.now()) / 864e5));

let climb = null;    // practice run (offline), or null
let ranked = null;   // ranked run {run, q, step, hearts, combo, missIds, xp, over, result, seen, pending}
let boardCache = null;

function showClimb() {
  if (!ranked && online() && RUNMEM().get())   // the page was reloaded or the phone closed the app mid-run: carry on
    ranked = { run: RUNMEM().get(), q: null, step: 0, hearts: 3, combo: 0, missIds: [], xp: 0, over: false };
  if (ranked && !ranked.over) return resumeRanked();
  if (ranked && ranked.over && !ranked.seen) return rankedResult();
  if (climb && !climb.over) return drawClimb();
  if (climb && climb.over && !climb.seen) return climbResult(climb);
  climbStartScreen();
}
// Ten bars around the current height, climber on the step being attempted.
let stairsAt = -1;   // the step the stairs were last drawn at: one higher now means the climber just went up
function stairsHTML(step) {
  const base = Math.floor(step / 10) * 10, up = step === stairsAt + 1 && step % 10 !== 0;
  stairsAt = step;
  return `<div class="stairs" aria-hidden="true">${[...Array(10)].map((_, i) => {
    const s = base + i + 1;
    return `<span class="st ${s <= step ? "done" : ""} ${s === step && up ? "just" : ""} ${s === step + 1 ? "next" + (up ? " up" : "") : ""}" style="height:${16 + (i + 1) * 7}px">${s === step + 1 ? `<i class="cl">${climberHTML()}</i>` : i === 9 ? `<small>${s}</small>` : ""}</span>`;
  }).join("")}</div>`;
}
const heartsHTML = h => "❤️".repeat(Math.max(0, h)) + "🤍".repeat(Math.max(0, 3 - h));

function climbStartScreen() {
  const on = online(), best = state.climb.ranked, practice = state.climb.best;
  $("#quiz").innerHTML = `<div class="qcard climb-start">
    <div class="qemo">${climberHTML()}</div>
    <h2>ปีนบันได</h2>
    <p class="qsub">ตอบถูกขึ้นทีละขั้น · ผิดหรือหมดเวลาเสียหัวใจ · ปีนได้ไม่มีที่สิ้นสุด!</p>
    ${stairsHTML(0)}
    <div class="climb-meta"><span>🏆 สถิติแข่ง <b>${best ? `ขั้น ${best}` : "ยังไม่มี"}</b></span><span>ฝึก <b>${practice ? `ขั้น ${practice}` : "–"}</b></span></div>
    <div class="actions" style="flex-direction:column">
      ${on ? `<button class="btn btn-main" id="rankGo">🏆 ปีนแข่ง (ขึ้นตารางอันดับ)</button>` : ""}
      <button class="btn ${on ? "btn-soft" : "btn-main"}" id="climbGo">ฝึกปีน${on ? " (ไม่นับอันดับ)" : ""}</button>
    </div>
    ${on ? `<p class="qsub" style="margin-top:8px">ข้อละ 10 วินาที · ต้องต่อเน็ต</p>` : `<p class="qsub" style="margin-top:8px">ตารางอันดับออนไลน์ยังไม่เปิดให้เล่น ตอนนี้ฝึกปีนได้</p>`}
  </div>
  ${on ? `<div class="panel board" id="board"><h3>ตารางอันดับสัปดาห์นี้</h3><p class="qsub">กำลังโหลด…</p></div>` : ""}`;
  $("#climbGo").onclick = () => { climb = C.climbStart(); drawClimb(); };
  if (on) { $("#rankGo").onclick = askNameThenStart; loadBoard(); }
}

/* ---- leaderboard ---- */
async function loadBoard() {
  const box = $("#board"); if (!box) return;
  if (boardCache) drawBoard(boardCache);
  const r = await API().board(DEVICE());
  if (!$("#board")) return;
  if (!r.ok) { if (!boardCache) box.innerHTML = `<h3>ตารางอันดับสัปดาห์นี้</h3><p class="qsub">${r.offline ? "ต่อเน็ตเพื่อดูตารางอันดับ" : errText(r.body.error)}</p>`; return; }
  boardCache = r.body;
  if (r.body.me && r.body.me.allTime > state.climb.ranked) { state.climb.ranked = r.body.me.allTime; save(); }
  drawBoard(r.body);
}
function drawBoard(b) {
  const box = $("#board"); if (!box) return;
  const me = b.me && b.me.name, rows = b.top.map(x => `<li class="${me && x.name === me ? "me" : ""}"><span class="rk">${x.rank <= 3 ? ["🥇", "🥈", "🥉"][x.rank - 1] : x.rank}</span><span class="nm">${climberHTML(x.climber, true)} ${esc(x.name)}</span><b>${x.best}</b></li>`).join("");
  const mine = b.me && b.me.rank && b.me.rank > 50 ? `<li class="me"><span class="rk">${b.me.rank}</span><span class="nm">${climberHTML()} ${esc(b.me.name || "คุณ")}</span><b>${b.me.best}</b></li>` : "";
  box.innerHTML = `<h3>ตารางอันดับสัปดาห์นี้</h3><p class="qsub">รีเซ็ตทุกวันจันทร์ · อีก ${daysLeft(b.resetsAt)} วัน</p>
    ${rows ? `<ol class="lb">${rows}${mine}</ol>` : `<p class="qsub">ยังไม่มีใครปีนสัปดาห์นี้ เป็นคนแรกเลย!</p>`}
    ${b.me && b.me.rank ? `<p class="qsub">อันดับของคุณ: <b>${b.me.rank}</b> · ขั้น ${b.me.best}</p>` : ""}`;
}

/* ---- name + Turnstile ---- */
function askNameThenStart() {
  if (boardName()) return startRanked(boardName());
  nameSheet("ตั้งชื่อในตารางอันดับ", settings.nickname || "", startRanked);
}
function nameSheet(title, value, onOk, msg = "") {
  openSheet(`<h3>${title}</h3><p>ชื่อนี้ทุกคนจะเห็นในตารางอันดับ (2–16 ตัวอักษร)</p>
    <input class="field" id="bnName" maxlength="16" autocomplete="nickname" value="${esc(value)}" placeholder="ชื่อเล่น">
    <p class="name-err" id="bnErr" role="alert">${esc(msg)}</p>
    <div class="actions"><button class="btn btn-soft" id="bnNo">ยกเลิก</button><button class="btn btn-main" id="bnOk">ตกลง</button></div>`);
  const inp = $("#bnName"); inp.focus();
  $("#bnNo").onclick = closeSheet;
  $("#bnOk").onclick = () => { const v = inp.value.trim(); if (v.length < 2) { $("#bnErr").textContent = errText("name_length"); return; } onOk(v); };
  inp.onkeydown = e => { if (e.key === "Enter") $("#bnOk").click(); };
}
let tsLoading = null;
function turnstileToken() {
  const key = O && O.CONFIG.TURNSTILE_SITEKEY;
  if (!key) return Promise.resolve("");
  if (!tsLoading) tsLoading = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.async = true;
    s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
  return tsLoading.then(() => new Promise(res => {
    let box = $("#tsBox");
    if (!box) { box = document.createElement("div"); box.id = "tsBox"; box.className = "ts-box"; document.body.appendChild(box); }
    box.innerHTML = "";
    const timer = setTimeout(() => res(""), 20000);
    window.turnstile.render(box, { sitekey: key, appearance: "interaction-only", callback: t => { clearTimeout(timer); res(t); box.innerHTML = ""; }, "error-callback": () => { clearTimeout(timer); res(""); } });
  })).catch(() => { tsLoading = null; return ""; });
}

/* ---- ranked run ---- */
async function startRanked(nick) {
  const btn = $("#bnOk") || $("#rankGo");
  if (btn) { btn.disabled = true; btn.textContent = "กำลังเริ่ม…"; }
  const token = await turnstileToken();
  const r = await API().start({ device: DEVICE(), nick, voice: ttsOk(), climber: climber(), turnstile: token });
  if (btn) btn.disabled = false;
  if (!r.ok) {
    const code = r.offline ? "offline" : r.body.error;
    if (/^name_|rename_wait/.test(code)) { write(BOARD_NAME, ""); nameSheet("ตั้งชื่อในตารางอันดับ", nick, startRanked, errText(code)); }
    else { closeSheet(); toast(errText(code), 3500); climbStartScreen(); }
    return;
  }
  write(BOARD_NAME, r.body.name); closeSheet(); RUNMEM().set(r.body.run);
  ranked = { run: r.body.run, q: r.body.question, step: 0, hearts: r.body.hearts, combo: 0, missIds: [], xp: 0, over: false };
  drawRanked();
}
async function resumeRanked() {
  if (ranked.pending) return drawRanked();     // answered, waiting for "ต่อไป"
  const r = await API().next({ device: DEVICE(), run: ranked.run });
  if (!r.ok) return rankedTrouble(r, resumeRanked);
  Object.assign(ranked, { q: r.body.question, step: r.body.step, hearts: r.body.hearts });
  drawRanked();
}
function rankedTrouble(r, retry) {
  const code = r.offline ? "offline" : r.body.error;
  if (code === "over" || code === "no_run" || code === "bad_input") { ranked = null; RUNMEM().clear(); toast(errText(code), 3000); return climbStartScreen(); }
  $("#quiz").innerHTML = `<div class="qcard climb-start"><div class="qemo">📡</div><h2>เชื่อมต่อไม่ได้</h2>
    <p class="qsub">${errText(code)}<br>ไม่ต้องห่วง รอบนี้ยังอยู่ (เวลาของข้อนี้ยังเดินอยู่)</p>
    <div class="actions"><button class="btn btn-main" id="rkRetry">ลองอีกครั้ง</button></div></div>`;
  $("#rkRetry").onclick = retry;
}
let qTimer = null;
function drawRanked() {
  clearInterval(qTimer);
  const R = ranked, q = R.q;
  const header = `<div class="climb-bar"><span>${heartsHTML(R.hearts)}</span><b>ขั้น ${R.step + 1}</b><span>${R.combo >= 2 ? `🔥 x${R.combo}` : ""}</span></div>
    <div class="qtimer" aria-hidden="true"><i id="qtBar"></i></div>${stairsHTML(R.step)}`;
  const prompt = q.t === "en2th" ? `<b lang="en">${esc(q.prompt.en)}</b> แปลว่าอะไร?`
    : q.t === "th2en" ? `“${esc(q.prompt.th)}” ภาษาอังกฤษคือ?`
    : q.t === "listen" ? "ฟังแล้วเลือกคำที่ได้ยิน"
    : `${esc(q.prompt.before)}<u></u>${esc(q.prompt.after)}`;
  $("#quiz").innerHTML = `${header}<div class="qcard">
      ${q.t === "listen" ? `<div class="qemo" aria-hidden="true">🎧</div>` : q.t === "blank" ? `<div class="qemo" aria-hidden="true">${esc(q.prompt.emo)}</div>` : ""}
      <div class="qtext" ${q.t === "blank" ? 'lang="en"' : ""}>${prompt}</div>
      ${q.t === "blank" && q.prompt.exth ? `<p class="qsub">${esc(q.prompt.exth)}</p>` : ""}
      ${q.t === "listen" ? `<div class="row2" style="margin-top:6px"><button class="btn btn-soft" id="qPlay"><svg><use href="#i-speaker"/></svg>ฟังอีกครั้ง</button></div>` : ""}
      <div class="opts">${q.labels.map((l, k) => `<button data-k="${k}" ${q.t !== "en2th" ? 'lang="en"' : ""}><span class="k">${"ABCD"[k]}</span>${esc(l)}</button>`).join("")}</div>
      <div class="fb" role="status"></div>
      <div class="actions qnext" hidden><button class="btn btn-main">ต่อไป →</button></div>
    </div>`;
  showTop($("#quiz"));
  warmClips(q.t === "en2th" ? [q.prompt.en] : q.t === "listen" ? [q.prompt.say, ...q.labels] : q.labels);
  if (q.t === "listen") { $("#qPlay").onclick = () => speak(q.prompt.say); setTimeout(() => speak(q.prompt.say), 300); }
  if (R.pending) { $("#qtBar").style.width = "0%"; return showRankedAnswer(R.pending); }   // already answered
  $$("#quiz .opts button").forEach(b => b.onclick = () => submitRanked(Number(b.dataset.k)));
  // countdown from the time the server says is left
  const end = Date.now() + q.remaining, bar = $("#qtBar");
  const tick = () => {
    const left = end - Date.now();
    if (bar) bar.style.width = Math.max(0, left / q.limit * 100) + "%";
    if (bar) bar.classList.toggle("low", left < 3000);
    if (left <= 0) { clearInterval(qTimer); submitRanked(-1); }
  };
  tick(); qTimer = setInterval(tick, 100);
}
async function submitRanked(choice) {
  const R = ranked; if (!R || R.sending || R.pending) return;
  clearInterval(qTimer); R.sending = true;
  $$("#quiz .opts button").forEach(x => { x.disabled = true; });
  const picked = choice >= 0 && $(`#quiz .opts button[data-k="${choice}"]`);
  if (picked) picked.classList.add("picked");
  const r = await API().answer({ device: DEVICE(), run: R.run, choice });
  R.sending = false;
  if (!r.ok) {
    if (!r.offline && r.body.error === "no_question") return resumeRanked();   // answered already (reply lost)
    return rankedTrouble(r, () => submitRanked(choice));
  }
  const a = r.body;
  // XP and memory only for words in lessons the learner has opened
  const w = W.find(x => x.id === a.wordId), open = w && C.unlockedWords(state, D).some(x => x.id === w.id);
  let xp = 0;
  if (open) { C.rateWord(state, w.id, a.ok); xp = practised("quiz", w.id, a.ok); }
  if (!a.ok) R.missIds.push(a.wordId);
  Object.assign(R, { step: a.step, hearts: a.hearts, combo: a.combo, xp: R.xp + xp, over: a.over, result: a.result || null });
  if (a.over && a.result && a.result.allTime > state.climb.ranked) state.climb.ranked = a.result.allTime;
  if (a.over) RUNMEM().clear();
  R.pending = { choice, a, w, xp };
  save(); head();
  if ($("#quiz .opts")) showRankedAnswer(R.pending);
  else drawRanked();   // sent again from the retry screen: draw the question, then its answer
}
function showRankedAnswer({ choice, a, w, xp }) {
  const R = ranked;
  $$("#quiz .opts button").forEach(x => { x.disabled = true; if (Number(x.dataset.k) === a.correct) x.classList.add("r"); });
  if (choice >= 0 && !a.ok) $(`#quiz .opts button[data-k="${choice}"]`).classList.add("w");
  const mine = choice >= 0 && $(`#quiz .opts button[data-k="${choice}"]`);
  if (a.ok && mine) { mine.classList.add("win"); xpFly(mine, xp || 0); }
  if (a.ok) { sfx("correct"); if (w) speak(w.en); } else { sfx("wrong"); buzz([30, 40, 30]); }
  const fb = $("#quiz .fb"), ans = w ? `${esc(w.en)} = ${esc(w.th)}` : "";
  fb.innerHTML = a.ok ? `<span class="good">ถูกต้อง!</span> ${ans}` : `<span class="bad">${a.late || choice < 0 ? "หมดเวลา" : "ยังไม่ถูก"}</span> ${ans ? "คำตอบคือ " + ans : ""}`;
  $("#quiz .climb-bar").innerHTML = `<span>${heartsHTML(R.hearts)}</span><b>ขั้น ${R.step + (R.over ? 0 : 1)}</b><span>${R.combo >= 2 ? `🔥 x${R.combo}` : ""}</span>`;
  const nx = $("#quiz .qnext"); nx.hidden = false; showNext(nx);
  const nb = nx.querySelector("button"); nb.textContent = R.over ? "ดูผล" : "ต่อไป →"; nb.focus({ preventScroll: true });
  nb.onclick = async () => {
    if (R.over) { R.pending = null; rankedResult(); flushLevelUp(); return; }   // never over a timed question
    nb.disabled = true;
    const r = await API().next({ device: DEVICE(), run: R.run });
    if (!r.ok) { nb.disabled = false; return rankedTrouble(r, resumeRanked); }
    R.pending = null;
    Object.assign(R, { q: r.body.question, step: r.body.step, hearts: r.body.hearts });
    drawRanked();
  };
}
function rankedResult() {
  const R = ranked, res = R.result || { step: R.step, rank: null, allTime: state.climb.ranked, newRecord: false };
  const first = !R.seen; R.seen = true; boardCache = null;
  const missed = [...new Set(R.missIds)].map(id => W.find(w => w.id === id)).filter(Boolean);
  $("#quiz").innerHTML = `<div class="qcard result">
    <div class="qtop"><span>ปีนแข่ง</span><span>+${R.xp} XP</span></div>
    <div class="qemo" style="margin-top:10px">${res.newRecord ? "🏆" : climberHTML()}</div>
    <div class="big">ขั้น ${res.step}</div>
    <p class="qsub" style="font-size:17px;margin:4px 0 0">${res.rank ? `อันดับ ${res.rank} ของสัปดาห์นี้` : res.step ? "" : "ลองใหม่ได้เลย!"}</p>
    <p class="qsub" style="margin-top:6px">${res.newRecord ? "🎉 สถิติใหม่ของคุณ!" : `สถิติสูงสุดของคุณ ขั้น ${res.allTime}`}</p>
    ${missed.length ? `<h3 style="font-size:17px;margin-top:18px;text-align:left">คำที่ควรทบทวน</h3><ul class="miss">${missed.map(w => `<li><span>${w.emo} <b lang="en">${esc(w.en)}</b> · ${esc(w.say)}</span><span>${esc(w.th)}</span></li>`).join("")}</ul>` : ""}
    <div class="actions"><button class="btn btn-soft" id="rkBoard">ตารางอันดับ</button><button class="btn btn-main" id="rkAgain">ปีนอีกครั้ง</button></div>
  </div>`;
  $("#rkAgain").onclick = () => { ranked = null; askNameThenStart(); };
  $("#rkBoard").onclick = () => { ranked = null; climbStartScreen(); };
  if (first && res.newRecord) setTimeout(() => celebrate(), 200);
}

/* ---- practice run (offline, unlocked words, no timer) ---- */
function drawClimb() {
  const run = climb;
  if (!run.cur) {   // the current question stays the same until it is answered (switching tabs can't skip it)
    // same word rules as the ranked climb: the higher the step, the harder the level band
    const step = run.step + 1;
    const w = C.climbPick(C.climbPool(W, step, run.used), state, []);
    const t = C.climbTypeEndless(step, ttsOk());
    const band = W.filter(x => (x.level || 1) <= C.climbBand(step));
    const learn = C.unlockedWords(state, D).some(x => x.id === w.id);
    run.cur = { w, t, learn, opts: C.shuffle([w, ...C.optionsFor(w, t, [band, W])]) };
  }
  const item = run.cur, w = item.w;
  clearInterval(qTimer);
  const header = `<div class="climb-bar"><span>${heartsHTML(run.hearts)}</span><b>ขั้น ${run.step + 1} · ฝึก</b><span>${run.combo >= 2 ? `🔥 x${run.combo}` : ""}</span></div>
    <div class="qtimer" aria-hidden="true"><i id="qtBar"></i></div>${stairsHTML(run.step)}`;
  const pick = askQuestion($("#quiz"), header, item, (ok, xp) => {
    clearInterval(qTimer);
    C.climbAnswer(run, w, ok);
    run.cur = null;
    run.xp = (run.xp || 0) + xp;
    if (run.over) {
      run.result = C.climbFinish(state, run);
      $("#quiz .qnext button").textContent = "ดูผล";
    }
    save(); head();
  }, "ต่อไป →", () => { if (run.over) climbResult(run); else drawClimb(); });
  // 10 s per question (13 s for listening), the same as the ranked climb. The clock waits while the learner is elsewhere.
  const limit = item.t === "listen" ? 13000 : 10000, bar = $("#qtBar");
  let left = limit, last = Date.now();
  const tick = () => {
    const now = Date.now(), dt = now - last; last = now;
    if (current === "quiz" && !document.hidden && $("#sheet").hidden) left -= dt;
    bar.style.width = Math.max(0, left / limit * 100) + "%";
    bar.classList.toggle("low", left < 3000);
    if (left <= 0) { clearInterval(qTimer); pick(-1); }
  };
  tick(); qTimer = setInterval(tick, 100);
}
function climbResult(run) {
  const { newRecord } = run.result;
  const firstShow = !run.seen;
  run.seen = true;
  $("#quiz").innerHTML = `<div class="qcard result">
    <div class="qtop"><span>ฝึกปีน</span><span>+${run.xp || 0} XP</span></div>
    <div class="qemo" style="margin-top:10px">${climberHTML()}</div>
    <div class="big">ขั้น ${run.step}</div>
    <p class="qsub" style="margin-top:6px">${newRecord ? "🎉 สถิติฝึกใหม่!" : `สถิติฝึกสูงสุด ขั้น ${state.climb.best}`}</p>
    ${run.miss.length ? `<h3 style="font-size:17px;margin-top:18px;text-align:left">คำที่ควรทบทวน</h3><ul class="miss">${run.miss.map(w => `<li><span>${w.emo} <b lang="en">${esc(w.en)}</b> · ${esc(w.say)}</span><span>${esc(w.th)}</span></li>`).join("")}</ul>` : ""}
    <div class="actions"><button class="btn btn-soft" id="climbHome">กลับ</button><button class="btn btn-main" id="climbAgain">ปีนอีกครั้ง</button></div>
  </div>`;
  $("#climbAgain").onclick = () => { climb = C.climbStart(); drawClimb(); };
  $("#climbHome").onclick = () => { climb = null; climbStartScreen(); };
  if (firstShow && newRecord) setTimeout(() => celebrate(), 200);
}

/* ---------- speaking ---------- */
let spLesson = "all", spList = [], si = 0, srBroken = false;
let spPh = null;   // practising a "ใช้จริง" situation: { gi }; null = words
// One mic round at a time: { wordId, rec } (rec = speech check, or null when the browser has none).
// The mic checks the word and records the learner together; handlers of an old round do nothing.
let spRound = null;
function spMicIdle() { $("#spMic").classList.remove("live"); $("#spMicLabel").textContent = spPh ? "กดแล้วพูดประโยคนี้" : "กดแล้วพูดคำนี้"; }
// keep: the recording becomes the "ฟังเสียงฉัน" take; otherwise it is thrown away
function spEnd(keep) {
  const r = spRound; if (!r) return;
  spRound = null;
  if (r.rec) try { keep ? r.rec.stop() : r.rec.abort(); } catch (e) {}
  recStop(keep);
  spMicIdle();
}
function spCancel() { spEnd(false); }
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function spBuild(lesson) {
  spCancel(); recCancel(); clipDrop(); loadPhones();
  spPh = null; $("#v-speak").classList.remove("phr"); spMicIdle();
  if (lesson !== undefined) spLesson = lesson;
  const open = C.lessonStatus(state, D).filter(s => s.status !== "locked").map(s => s.lesson);
  if (spLesson !== "all" && !open.includes(spLesson)) spLesson = "all";
  const pool = C.unlockedWords(state, D);
  spList = spLesson === "all" ? pool : pool.filter(w => w.lesson === spLesson);
  si = 0;
  const bar = $("#spBar");
  bar.innerHTML = `<button class="chip" data-l="all" aria-pressed="${spLesson === "all"}">ทั้งหมด</button>` +
    open.map(n => { const L = lessonByNo(n); return `<button class="chip" data-l="${n}" aria-pressed="${spLesson === n}">${L.emo} บท ${n}</button>`; }).join("");
  bar.querySelectorAll("button").forEach(b => b.onclick = () => spBuild(b.dataset.l === "all" ? "all" : Number(b.dataset.l)));
  $("#spFlow").hidden = !(lessonCtx && spLesson === lessonCtx.lesson);
  spDraw();
}
function spDraw() {
  const w = spList[si];
  if (spRound && spRound.wordId !== w.id) spCancel();
  if (clip && clip.wordId !== w.id) clipDrop();
  warmClips([0, 1, 2].map(k => spList[(si + k) % spList.length].en));
  $("#spEmo").textContent = w.emo;
  $("#spWord").textContent = w.en; $("#spWord").lang = "en";
  $("#spMean").textContent = w.th;
  $("#spSit").hidden = !spPh; $("#spSay").hidden = !!spPh;
  if (spPh) {
    $("#spSit").textContent = "📍 " + w.sit;
    $("#spPos").textContent = `ประโยคที่ ${si + 1} จาก ${spList.length}`;
    $("#spScore").textContent = `ผ่านแล้ว ${spList.filter(p => state.phrases[p.id]).length}/${spList.length}`;
  } else {
    $("#spSay").textContent = "อ่านว่า " + w.say;
    $("#spPos").textContent = `คำที่ ${si + 1} จาก ${spList.length}`;
    $("#spScore").textContent = `พูดผ่านแล้ว ${Object.keys(state.spoken).length} คำ`;
  }
  $("#spHeard").textContent = ""; $("#spFb").textContent = ""; $("#spSelf").hidden = !!SR && !srBroken;
  $("#spNoScore").hidden = !!SR && !srBroken;   // no automatic stars on this device: say so up front
  $("#spAgain").textContent = micOk() ? "ลองอีกครั้ง" : "🔊 ฟังอีกครั้ง";
}
// wordId: the word the learner was practising; a result for any other word is dropped.
// fb: optional feedback html (stars) shown instead of the plain "saved" message.
function passed(wordId = spList[si].id, fb) {
  const w = spList[si];
  if (!w || w.id !== wordId) return;
  const xp = practised(spPh ? "phrase" : "speak", w.id, true);
  if (xp) toastXp(xp);
  sfx("correct"); buzz(15);
  spDraw(); $("#spFb").innerHTML = fb || `<span class="good">เยี่ยม! บันทึกแล้ว</span>`;
}
// Word sounds for the speaking grade (data/phones.json, from CMUdict); loaded once, the grade works without it.
let PH = null, phLoading = null;
function loadPhones() {
  if (PH || phLoading) return;
  phLoading = fetch("./data/phones.json").then(r => r.ok ? r.json() : null).then(j => { PH = j; }).catch(() => {}).finally(() => { if (!PH) phLoading = null; });
}
/* ---------- "ใช้จริง": real-life sentences by situation (data/phrases.csv), practised on the speaking card ---------- */
let PHR = null, phrLoading = null;
let phGi = null;   // the situation whose sentence list is open; null = list of situations
function loadPhrases() {
  if (PHR) return Promise.resolve(PHR);
  if (!phrLoading) phrLoading = fetch("./data/phrases.csv").then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(t => { const d = Csv.loadPhrases(t); if (d.problems.length) console.warn("Word Up: some phrase rows were skipped", d.problems); if (!d.groups.length) throw new Error("empty"); PHR = d; return d; })
    .finally(() => { phrLoading = null; });
  return phrLoading;
}
function renderPhrases() {
  const box = $("#phList");
  if (!PHR) {
    box.innerHTML = `<p class="qsub">กำลังโหลด…</p>`;
    loadPhrases().then(() => { if (current === "phrases") renderPhrases(); })
      .catch(() => { if (current !== "phrases") return; box.innerHTML = `<p class="qsub">โหลดประโยคไม่ได้ ลองเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่</p><button class="btn btn-soft" id="phRetry">ลองใหม่</button>`; $("#phRetry").onclick = renderPhrases; });
    return;
  }
  const G = phGi === null ? null : PHR.groups[phGi];
  $("#phHeadEmo").textContent = G ? G.emo : "💬";
  $("#phHeadTitle").textContent = G ? G.name : "ประโยคใช้จริง";
  $("#phHeadSub").textContent = G ? `ผ่านแล้ว ${G.items.filter(p => state.phrases[p.id]).length}/${G.items.length} · แตะประโยคที่อยากฝึก` : "เลือกสถานการณ์ ฟัง แล้วพูดตามทั้งประโยค";
  if (G) {
    box.innerHTML = `<button class="chip" id="phListBack">← ทุกสถานการณ์</button>` + G.items.map((p, i) =>
      `<button class="phr-sent${state.phrases[p.id] ? " done" : ""}" data-i="${i}"><span class="n" aria-hidden="true">${state.phrases[p.id] ? "✓" : i + 1}</span><span class="tx"><b>${esc(p.en)}</b><small>${esc(p.th)}</small></span></button>`).join("");
    $("#phListBack").onclick = () => { phGi = null; renderPhrases(); window.scrollTo(0, 0); };
    box.querySelectorAll(".phr-sent").forEach(b => b.onclick = () => phBuild(phGi, Number(b.dataset.i)));
    const cur = spPh && spPh.gi === phGi && box.querySelector(`.phr-sent[data-i="${si}"]`);
    if (cur) cur.scrollIntoView({ block: "center" });
    return;
  }
  box.innerHTML = PHR.groups.map((g, i) => {
    const n = g.items.filter(p => state.phrases[p.id]).length;
    return `<button class="phr-row${n >= g.items.length ? " done" : ""}" data-g="${i}"><span class="emo" aria-hidden="true">${esc(g.emo)}</span><b>${esc(g.name)}</b><small>${n}/${g.items.length}</small></button>`;
  }).join("");
  box.querySelectorAll("button").forEach(b => b.onclick = () => { phGi = Number(b.dataset.g); renderPhrases(); window.scrollTo(0, 0); });
}
// Practise sentence i of situation gi on the speaking card (default: the first not yet passed).
function phBuild(gi, i) {
  spCancel(); recCancel(); clipDrop(); loadPhones();
  const G = PHR.groups[gi];
  lessonCtx = null; spPh = { gi }; spList = G.items;
  si = i !== undefined ? i : Math.max(0, G.items.findIndex(p => !state.phrases[p.id]));
  $("#v-speak").classList.add("phr"); spMicIdle();
  $("#spBar").innerHTML = `<button class="chip" id="phBack">← รายการประโยค</button><span class="chip on" aria-current="true">${esc(G.emo)} ${esc(G.name)}</span>`;
  $("#phBack").onclick = () => { phGi = spPh.gi; go("phrases"); };
  $("#spFlow").hidden = true;
  spDraw(); go("speak");
}
/* ---------- "อยากพูดว่า…": search the words and sentences already in the app ---------- */
function renderSearch() {
  const q = $("#seQ").value.trim(), box = $("#seRes");
  if (!PHR) loadPhrases().then(() => { if (current === "search") renderSearch(); }).catch(() => {});   // words still search without them
  if (!q) { box.innerHTML = `<p class="qsub">พิมพ์ภาษาไทยหรืออังกฤษ เช่น ห้องน้ำ, ราคาเท่าไหร่</p>`; return; }
  const all = PHR ? PHR.groups.flatMap((g, gi) => g.items.map((p, i) => ({ ...p, gi, i }))) : [];
  const res = Search.find(q, W, all), thai = Search.isThai(q);
  const item = (kind, k, x) => `<div class="se-item"><span class="tx"><b lang="en">${esc(x.en)}</b><small>${esc(x.th)}</small></span>
    <button class="btn-round" data-say="${kind}${k}" aria-label="ฟังเสียง ${esc(x.en)}"><svg><use href="#i-speaker"/></svg></button>
    <button class="btn-round" data-try="${kind}${k}" aria-label="ฝึกพูด ${esc(x.en)}"><svg><use href="#i-mic"/></svg></button></div>`;
  const section = (title, kind, list) => list.length ? `<h3>${title}</h3>` + list.map((x, k) => item(kind, k, x)).join("") : "";
  const url = `https://translate.google.com/?sl=${thai ? "th&tl=en" : "en&tl=th"}&op=translate&text=${encodeURIComponent(q)}`;
  box.innerHTML = section("ประโยค", "p", res.phrases.slice(0, 8)) + section("คำศัพท์", "w", res.words) +
    (res.phrases.length || res.words.length ? "" : `<p class="qsub">ไม่เจอในแอป ลองพิมพ์ให้สั้นลง เช่น คำสำคัญคำเดียว</p>`) +
    `<a class="btn btn-soft" id="seGoogle" href="${esc(url)}" target="_blank" rel="noopener noreferrer">แปลด้วย Google ↗</a>
     <p class="qsub se-note">กดแล้วข้อความที่พิมพ์จะถูกส่งไปที่ Google (ต้องต่อเน็ต)</p>`;
  const pick = key => (key[0] === "p" ? res.phrases : res.words)[Number(key.slice(1))];
  box.querySelectorAll("[data-say]").forEach(b => b.onclick = () => speak(pick(b.dataset.say).en));
  box.querySelectorAll("[data-try]").forEach(b => b.onclick = () => practiseFound(b.dataset.try[0], pick(b.dataset.try)));
}
// the speaking card for one search result, with a way back to the results
function practiseFound(kind, x) {
  if (kind === "p") phBuild(x.gi, x.i);
  else { lessonCtx = null; spBuild("all"); spList = [x]; si = 0; spDraw(); go("speak"); }
  $("#spFlow").hidden = true;
  $("#spBar").innerHTML = `<button class="chip" id="spBack">← ผลค้นหา</button>`;
  $("#spBack").onclick = () => go("search");
}
$("#seQ").oninput = () => { if (D) renderSearch(); };
$("#seBack").onclick = () => go("home");
const starsHtml = n => `<span class="stars" role="img" aria-label="${n} ดาว"><b>${"★".repeat(n)}</b>${"☆".repeat(3 - n)}</span>`;
$("#spPlay").onclick = () => speak(spList[si].en);
$("#spSlow").onclick = () => speak(spList[si].en, .55);
$("#spNext").onclick = () => { si = (si + 1) % spList.length; spDraw(); };
$("#spPrev").onclick = () => { si = (si - 1 + spList.length) % spList.length; spDraw(); };
$("#spOk").onclick = () => passed();
// try again = a new take when this device has a mic; with no mic at all it can only replay the model
function micOk() { return (!!SR && !srBroken) || canRecord; }
$("#spAgain").onclick = () => {
  if (!micOk()) { speak(spList[si].en, .7); $("#spFb").textContent = "ฟังแล้วพูดตามอีกครั้ง"; return; }
  spEnd(false); $("#spHeard").textContent = ""; $("#spFb").textContent = "";
  $("#spMic").click();
};
$("#spNextStep").onclick = () => { if (lessonCtx) startLessonTest(lessonCtx); };
/* ---------- the learner's own voice: recorded during the mic round, kept in memory only (never saved or sent) ---------- */
const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const REC_MAX = () => spPh ? 8 : 5;   // seconds: sentences take longer to say
let recNow = null;   // { round, mr, stream, timer, secs, keep, chunks }
let recToken = 0;    // bumps on every start/stop; a late getUserMedia result for an old token is released
let clip = null;     // { wordId, url }
let clipAudio = null;   // one reused player: iOS only lets a player that a tap started play again later
const REC_DENIED = "ยังไม่ได้อนุญาตไมโครโฟน — เปิดสิทธิ์ไมค์ในการตั้งค่าเบราว์เซอร์แล้วลองใหม่", REC_FAIL = "อัดเสียงในเครื่องนี้ไม่ได้";
function recRelease(stream) { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} }
// keep: the take becomes playable; otherwise it is thrown away
function recStop(keep = true) {
  const r = recNow; if (!r) return;   // nothing recording: an earlier take's clip is left alone
  recToken++;
  recNow = null; clearInterval(r.timer); r.keep = keep; r.endToken = recToken;
  try { if (r.mr.state !== "inactive") r.mr.stop(); } catch (e) {}
  recRelease(r.stream);
}
function recCancel() { recStop(false); }
function clipDrop() {
  if (clipAudio) { try { clipAudio.pause(); clipAudio.removeAttribute("src"); } catch (e) {} }
  if (clip) { URL.revokeObjectURL(clip.url); clip = null; }
  $("#spMine").hidden = true;
}
function clipSet(wordId, url) {
  clipDrop();
  const w = spList[si];
  if (!w || w.id !== wordId || current !== "speak") { URL.revokeObjectURL(url); return; }
  clip = { wordId, url }; $("#spMine").hidden = false;
}
// Load the take into the player; call from a tap so iOS allows a later play().
function primeMine() {
  if (!clip) return null;
  if (!clipAudio) clipAudio = new Audio();
  if (clipAudio.src !== clip.url) { clipAudio.src = clip.url; try { clipAudio.load(); } catch (e) {} }
  return clipAudio;
}
function playMine() {
  const a = primeMine(); if (!a) return;
  try { a.pause(); a.currentTime = 0; } catch (e) {}
  a.play().catch(() => {});
}
// recording could not start: a round with nothing else listening ends, saying why
function recFailed(round, msg) {
  round.recFailed = true;
  if (spRound === round && !round.rec) { spEnd(false); $("#spFb").textContent = msg; }
}
async function recStart(round) {
  const token = ++recToken;
  let stream;
  round.recPending = true;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) {
    round.recPending = false; round.recFailed = true;
    if (token !== recToken || spRound !== round) return;
    if (!round.rec) {   // nothing else is listening: tell the learner why and end the round
      spEnd(false);
      $("#spFb").textContent = e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? REC_DENIED : REC_FAIL;
    }
    return;
  }
  // the learner stopped, moved on or left while the browser was asking for the mic
  round.recPending = false;
  if (token !== recToken || spRound !== round || round.stopping) { recRelease(stream); return; }
  let mr;
  try { mr = new MediaRecorder(stream); } catch (e) { recRelease(stream); recFailed(round, REC_FAIL); return; }
  const r = recNow = { round, mr, stream, secs: 0, keep: true, chunks: [] };
  mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); };
  // only the latest take may become the clip (a new round may have started since)
  mr.onstop = () => { if (r.keep && r.chunks.length && r.endToken === recToken && !recNow) clipSet(round.wordId, URL.createObjectURL(new Blob(r.chunks, { type: mr.mimeType || r.chunks[0].type }))); };
  // cap the take; without a speech check this also ends the round
  r.timer = setInterval(() => { if (++r.secs >= REC_MAX()) { if (round.rec) recStop(true); else spEnd(true); } }, 1000);
  try { mr.start(); } catch (e) { recCancel(); recFailed(round, REC_FAIL); }
}

$("#spMic").onclick = () => {
  if (spRound) {   // second press: stop listening and recording now
    const r0 = spRound;
    if (r0.rec && !r0.stopping) {
      // the recogniser still sends a final result for what was said: let it finish the round (or give up after 2 s)
      r0.stopping = true; recStop(true); spMicIdle();
      try { r0.rec.stop(); } catch (e) {}
      setTimeout(() => { if (spRound === r0) spEnd(true); }, 2000);
    } else spEnd(true);
    return;
  }
  if (!SR && !canRecord) { $("#spFb").textContent = (window.isSecureContext ? "เบราว์เซอร์นี้ใช้ไมค์ไม่ได้" : "ใช้ไมค์ไม่ได้ เพราะเปิดผ่าน http (ต้องเปิดผ่าน https)") + " — ฟังเสียงตัวอย่าง พูดตามดังๆ แล้วประเมินตัวเอง"; $("#spSelf").hidden = false; return; }
  clipDrop();
  stopVoice();   // the model voice would end up in the take
  const btn = $("#spMic"), lab = $("#spMicLabel"), w = spList[si];
  let r = null;
  if (SR) try { r = new SR(); } catch (e) { r = null; }
  const round = spRound = { wordId: w.id, rec: r };
  const mine = () => spRound === round;
  btn.classList.add("live"); lab.textContent = r ? "กำลังฟัง… พูดเลย (กดอีกครั้งเพื่อหยุด)" : "กำลังอัด… พูดเลย (กดอีกครั้งเพื่อหยุด)";
  if (!r) { $("#spFb").textContent = "พูดตามดังๆ แล้วกด 🔁 เทียบกับต้นแบบ จากนั้นประเมินตัวเอง (เครื่องนี้ไม่มีคะแนนดาวอัตโนมัติ)"; $("#spSelf").hidden = false; }
  else {
    r.lang = "en-US"; r.maxAlternatives = 3; r.interimResults = false;
    r.onresult = e => {
      if (!mine()) return;
      recStop(true);   // keep the app's own chime out of the take
      const g = C.gradeSpeech([...e.results[0]].map(x => ({ t: x.transcript, c: x.confidence })), w.en, PH);
      if (g.pass) { passed(round.wordId, `${starsHtml(g.stars)} <span class="good">${g.stars === 3 ? "ชัดมาก!" : "ผ่าน! ลองพูดให้ชัดขึ้นอีกนิด"} บันทึกแล้ว</span>`); return; }
      $("#spHeard").textContent = "ได้ยินว่า: " + g.heard;
      sfx("wrong");
      const tip = document.createElement("div"); tip.className = "tip"; tip.textContent = g.tip ? g.tip.text : "กดฟังช้าๆ แล้วลองใหม่";
      $("#spFb").innerHTML = `${starsHtml(g.stars)} <span class="bad">${g.stars ? "เกือบแล้ว" : (spPh ? "ยังไม่ใช่ประโยคนี้" : "ยังไม่ใช่คำนี้")}</span>`;
      $("#spFb").append(tip);
    };
    r.onerror = e => {
      if (!mine()) return;
      if (!e || e.error !== "no-speech") { srBroken = true; round.srFailed = true; }
      $("#spFb").textContent = "ตรวจเสียงไม่ได้ในตอนนี้ ลองพูดตามแล้วประเมินตัวเองแทน"; $("#spSelf").hidden = false; $("#spNoScore").hidden = false;
    };
    r.onend = () => {
      if (!mine()) return;
      // the speech check could not run (e.g. blocked) but recording can: keep recording until stop or 5 s
      if (round.srFailed && !round.recFailed && (round.recPending || (recNow && recNow.round === round))) { round.rec = null; lab.textContent = "กำลังอัด… พูดเลย (กดอีกครั้งเพื่อหยุด)"; return; }
      spEnd(true);
    };
  }
  if (canRecord) recStart(round);
  if (r) try { r.start(); } catch (e) { r.onerror(); r.onend(); }
};
// own voice now: silence the model voice and call off a pending compare
$("#spMinePlay").onclick = () => { stopVoice(); playMine(); };
// leaving the app mid-round turns the mic off (timers are throttled in the background)
document.addEventListener("visibilitychange", () => { if (document.hidden) spCancel(); });
// model voice first, then the learner's take (with a fallback if the voice never reports its end)
$("#spCompare").onclick = () => {
  if (!primeMine()) return;
  let done = false;
  const mine = () => { if (!done) { done = true; playMine(); } };
  speak(spList[si].en, undefined, mine);
  const seq = speakSeq;
  setTimeout(() => { if (seq === speakSeq) mine(); }, 6000);   // the voice never reported its end
};
$("#spNote").textContent = SR
  ? "ระบบตรวจเสียงใช้ไมโครโฟนของเบราว์เซอร์ (แนะนำ Chrome) ถ้าใช้ไม่ได้จะเปลี่ยนเป็นประเมินตัวเอง"
  : "เครื่องนี้ไม่รองรับการตรวจเสียงพูด จึงไม่มีคะแนนดาว ฟังตัวอย่าง พูดตาม แล้วกดประเมินตัวเองได้เลย";

/* ---------- stats ---------- */
function stats() {
  const m = C.mastered(state, W);
  $("#kpis").innerHTML = [["🏆", `${m}/${W.length}`, "คำที่จำแม่น"], ["📘", `${doneCount()}/${D.lessons.length}`, "บทที่ผ่านแล้ว"], ["🔥", streakNow(), "วันติดกัน"], ["⭐", state.xp, "XP สะสม"]]
    .map(([i, v, l]) => `<div class="kpi"><span class="ki" aria-hidden="true">${i}</span><b>${v}</b><span>${l}</span></div>`).join("");
  const dn = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"], t = new Date(), g = settings.goal;
  const vals = [...Array(7)].map((_, i) => { const d = new Date(t); d.setDate(t.getDate() - 6 + i); return [d, state.days[C.dkey(d)] || 0]; });
  const mx = Math.max(g, ...vals.map(v => v[1]));
  $("#week").innerHTML = vals.map(([d, n], i) => `<div><span class="n">${n || ""}</span><span class="bar ${n >= g ? "goal" : n ? "on" : ""}" style="height:${Math.max(4, n / mx * 100)}%"></span>${i === 6 ? "วันนี้" : dn[d.getDay()]}</div>`).join("");
  const lab = ["ยังไม่เรียน", "เริ่มรู้จัก", "คุ้นเคย", "พอจำได้", "จำได้ดี", "แม่นยำ"], col = ["var(--line)", "#ff8a7a", "#ffb547", "#ffc81a", "#6bcf9e", "var(--ok)"];
  const cnt = lab.map((_, b) => W.filter(w => (state.box[w.id] || 0) === b).length), cm = Math.max(...cnt, 1);
  $("#boxDist").innerHTML = lab.map((l, b) => `<div class="hrow"><span>${l}</span><div class="track"><i style="width:${cnt[b] / cm * 100}%;background:${col[b]}"></i></div><span class="v">${cnt[b]}</span></div>`).join("");
  const st = C.lessonStatus(state, D), colors = ["#0a4fd0", "#e8812a", "#13965f", "#8a4be0", "#d63f6e"];
  $("#levelProg").innerHTML = D.levels.map((lv, i) => {
    const done = st.filter(s => s.level === lv.level && s.status === "done").length, p = Math.round(done / lv.lessons.length * 100);
    return `<div class="hrow"><span>ระดับ ${lv.level}</span><div class="track"><i style="width:${p}%;background:${colors[i % colors.length]}"></i></div><span class="v">${done}/${lv.lessons.length}</span></div>`;
  }).join("");
}

/* ---------- dialogs: focus moves in, the page behind is hidden, focus returns on close ---------- */
const dialogs = [];   // open overlays, top last: { el, opener, cancellable }
const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
const pageParts = () => [$("header.hd"), $("main"), $("nav.tabs")].filter(Boolean);
function openDialog(el, { cancellable = true } = {}) {
  // re-opening (new content in the same sheet) keeps the first opener for the focus return
  if (!dialogs.some(d => d.el === el)) dialogs.push({ el, opener: document.activeElement, cancellable });
  el.hidden = false;
  tipHide(false);
  pageParts().forEach(p => { p.inert = true; p.setAttribute("aria-hidden", "true"); });
  const f = el.querySelector(FOCUSABLE);
  if (f) f.focus();
}
function closeDialog(el) {
  el.hidden = true;
  const i = dialogs.findIndex(d => d.el === el);
  if (i < 0) return;
  const [d] = dialogs.splice(i, 1);
  if (!dialogs.length) pageParts().forEach(p => { p.inert = false; p.removeAttribute("aria-hidden"); });
  if (d.opener && d.opener !== document.body && document.contains(d.opener)) d.opener.focus();
}
document.addEventListener("keydown", e => {
  const d = dialogs[dialogs.length - 1];
  if (!d || d.el.hidden) return;
  if (e.key === "Escape") { if (d.cancellable) { e.preventDefault(); closeDialog(d.el); } return; }
  if (e.key !== "Tab") return;
  const fs = [...d.el.querySelectorAll(FOCUSABLE)].filter(x => x.offsetParent !== null);
  if (!fs.length) { e.preventDefault(); return; }
  const first = fs[0], last = fs[fs.length - 1], a = document.activeElement;
  if (!d.el.contains(a)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
});

/* ---------- bottom sheet ---------- */
function openSheet(html) {
  const b = $("#sheetBody"); b.innerHTML = html;
  const h = b.querySelector("h2,h3");
  if (h) { h.id = "sheetTitle"; b.setAttribute("aria-labelledby", "sheetTitle"); } else b.removeAttribute("aria-labelledby");
  openDialog($("#sheet"));
}
function closeSheet() { closeDialog($("#sheet")); }
$("#sheet").onclick = e => { if (e.target.id === "sheet") closeSheet(); };

/* ---------- settings ---------- */
function seg(id, val, onPick) {
  $$(`#${id} button`).forEach(b => {
    b.setAttribute("aria-pressed", String(b.dataset.v === String(val)));
    b.onclick = () => { onPick(b.dataset.v); saveSettings(); renderSettings(); };
  });
}
// Beta: put the feedback form (Google Form, group chat...) here as an https link. Empty = the button stays hidden.
const FEEDBACK_URL = "https://docs.google.com/forms/d/e/1FAIpQLSd6-h1pXlI3orUdRZAYDHxqr62ZqsEv1qFSqFeSa9xNP5qWHg/viewform";
function renderSettings() {
  const fb = C.feedbackLink(FEEDBACK_URL); $("#setFeedback").hidden = !fb; if (fb) $("#setFeedback").href = fb;
  seg("setRate", settings.rate, v => { settings.rate = v; speak("Hello"); });
  seg("setGoal", settings.goal, v => { settings.goal = Number(v); head(); });
  seg("setTheme", settings.theme, v => { settings.theme = v; applyTheme(); });
  const s = $("#setSound"); s.checked = settings.sound;
  s.onchange = () => { settings.sound = s.checked; saveSettings(); if (s.checked) sfx("correct"); };
  const v = $("#setVibrate"), canVibrate = !!navigator.vibrate;
  v.checked = settings.vibrate; v.disabled = !canVibrate; $("#setVibNote").hidden = canVibrate;
  v.onchange = () => { settings.vibrate = v.checked; saveSettings(); if (v.checked) buzz(15); };
  $("#installPanel").hidden = installHint() === "installed";
  $("#boardPanel").hidden = !online();
  $("#boardNameNow").textContent = boardName() || "ยังไม่ได้ตั้ง (ตั้งตอนปีนแข่งครั้งแรก)";
  renderPerks();
  backupNote();
}

/* ---------- supporter perks ---------- */
// Hidden for now: flip to true to show the donation button on home and the perks panel in settings.
const SUPPORT_UI = false;
function renderPerks() {
  $("#perksPanel").hidden = !SUPPORT_UI;
  if (!SUPPORT_UI) return;
  const on = perks.supporter, P = S.PERKS;
  const p = $("#perksPanel");
  p.className = "panel" + (on ? "" : " perks-locked");
  p.innerHTML = `<div class="perk-row"><span class="set-label">ของตกแต่ง 💛 ${on ? `<span class="badge-sup">ผู้สนับสนุน</span>` : `<span class="lock-note">🔒 สำหรับผู้สนับสนุน</span>`}</span>
      ${on ? "" : `<small style="display:block;color:var(--mute);font-size:13px;margin:-2px 0 10px">แอปนี้ฟรีเสมอ สนับสนุนเท่าไหร่ก็ได้ แล้วรับของตกแต่งทั้งหมดเป็นของขวัญขอบคุณ</small><button class="btn btn-main" id="perkSupport" style="width:100%">💛 สนับสนุน Word Up</button>`}</div>
    <div class="perk-row"><span class="set-label">สีแอป</span><div class="swatches">${P.themes.map(t => `<button data-k="theme" data-v="${t.id}" aria-label="${t.name}" aria-pressed="${perks.theme === t.id}" style="background:${t.color}"></button>`).join("")}</div></div>
    <div class="perk-row"><span class="set-label">ตัวปีนบันได</span><div class="climbers">${P.climbers.map(c => `<button data-k="climber" data-v="${c}" aria-label="ตัวปีน ${c}" aria-pressed="${perks.climber === c}">${climberHTML(c)}</button>`).join("")}</div></div>
    <div class="perk-row"><label class="switch" for="perkFrame"><span>กรอบการ์ดแชร์ลายพิเศษ</span><input type="checkbox" id="perkFrame" role="switch" ${perks.frame ? "checked" : ""}></label></div>`;
  $$("#perksPanel [data-k]").forEach(b => b.onclick = () => pickPerk(b.dataset.k, b.dataset.v));
  const f = $("#perkFrame");
  f.onchange = () => { if (!pickPerk("frame", f.checked)) f.checked = false; };
  const sb = $("#perkSupport"); if (sb) sb.onclick = showSupport;
}
// after the settings screen has opened, bring the perks panel into view
function showPerks() {
  setTimeout(() => window.scrollTo({ top: $("#perksPanel").getBoundingClientRect().top + scrollY - 90, behavior: reduced() ? "auto" : "smooth" }), 80);
}
function pickPerk(kind, value) {
  if (!perks.supporter) { showSupport(); return false; }
  if (!S.choose(perks, kind, value)) return false;
  savePerks(); applyTheme(); renderPerks(); sfx("correct");
  return true;
}
// A phone can't scan its own screen: save the QR, then open it from the bank app's "scan from photo".
async function saveQr() {
  const src = S.SUPPORT.qr;
  try {
    const blob = await (await fetch(src)).blob();
    const file = window.File && new File([blob], "word-up-promptpay.png", { type: blob.type || "image/png" });
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
  } catch (e) { /* fall through to a plain download */ }
  const a = document.createElement("a"); a.href = src; a.download = "word-up-promptpay.png";
  document.body.appendChild(a); a.click(); a.remove();
  toast("ถ้าบันทึกไม่ได้ กดค้างที่รูป QR แล้วเลือกบันทึกรูป", 3500);
}
function showSupport() {
  const cfg = S.SUPPORT;
  const seen = Object.keys(state.box).length;
  // honest wording: thank them for what they've already done, show what support pays for, no pressure
  openSheet(`<div class="pay"><h3>💛 ช่วยให้ Word Up ฟรีต่อไป</h3>
    <p class="amt">${seen ? `คุณเรียนไปแล้ว ${seen} คำกับเรา เก่งมาก! 🎉` : "ยินดีที่ได้เรียนไปด้วยกันนะ 🎉"}</p>
    <p>Word Up ไม่มีโฆษณา และเนื้อหาเรียนฟรีเสมอ ทุกการสนับสนุนกลายเป็นคลิปสอนและบทเรียนใหม่ ให้คุณและเพื่อนๆ ที่กำลังเรียนอยู่เหมือนกัน</p>
    ${cfg.qrReady ? "" : `<p class="sample">ตัวอย่าง: เจ้าของแอปยังไม่ได้ใส่ QR พร้อมเพย์จริง</p>`}
    <img class="qr" src="${cfg.qr}" alt="QR พร้อมเพย์สำหรับสนับสนุน">
    <p class="amt">สนับสนุนเท่าไหร่ก็ได้ตามใจ</p>
    <p style="margin-top:-4px">เล็กน้อยแค่ไหนก็มีความหมายกับเรามาก 🙏</p>
    <p style="margin-bottom:6px">ดูบนมือถือเครื่องนี้อยู่? บันทึกรูป QR แล้วเลือก "สแกนจากรูป" ในแอปธนาคาร</p>
    <button class="btn btn-soft" id="paySave" style="width:100%;margin-bottom:10px">📥 บันทึกรูป QR</button>
    <p style="margin:4px 0 6px;font-weight:600;color:var(--ink)">ของขวัญขอบคุณจากเรา</p>
    <div class="gets"><span>💛 ป้ายผู้สนับสนุน</span><span>🎨 สีแอป 4 สี</span><span>🦊 ตัวปีนบันได</span><span>🖼️ กรอบการ์ดแชร์</span></div>
    <div class="actions"><button class="btn btn-soft" id="payLater">ไว้วันหลัง</button><button class="btn btn-main" id="payDone">สนับสนุนแล้ว รับของขวัญ 🎁</button></div></div>`);
  $("#payLater").onclick = closeSheet;
  $("#paySave").onclick = saveQr;
  $("#payDone").onclick = () => {
    S.unlock(perks); savePerks(); closeSheet();
    go("settings");
    showPerks();
    celebrate("ขอบคุณมากนะ 💛 คุณคือส่วนหนึ่งที่ทำให้ Word Up ไปต่อได้");
  };
}
$("#setInstall").onclick = () => showInstallSheet();
$("#setBoardName").onclick = () => {
  const change = async v => {
    const r = await API().rename({ device: DEVICE(), nick: v });
    if (!r.ok) return nameSheet("เปลี่ยนชื่อในตารางอันดับ", v, change, errText(r.offline ? "offline" : r.body.error));
    write(BOARD_NAME, r.body.name); boardCache = null; closeSheet(); renderSettings(); toast("เปลี่ยนชื่อแล้ว");
  };
  nameSheet("เปลี่ยนชื่อในตารางอันดับ", boardName(), change);
};
/* ---------- backup file ---------- */
const LKEY = "wordup-lastbackup";
const thDate = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" }); };
function backupNote(msg) {
  const last = read(LKEY);
  $("#backupNote").textContent = msg || (last ? "สำรองล่าสุด " + thDate(last) : "ยังไม่เคยสำรอง");
}
const BACKUP_ERR = {
  not_json: "ไม่ใช่ไฟล์สำรองของ Word Up (อ่านไฟล์ไม่ได้)", not_backup: "ไม่ใช่ไฟล์สำรองของ Word Up",
  no_state: "ไฟล์สำรองนี้ไม่มีความคืบหน้าอยู่ข้างใน", too_big: "ไฟล์ใหญ่เกินไป ไม่น่าใช่ไฟล์สำรองของ Word Up",
  too_new: "ไฟล์นี้มาจากเวอร์ชันใหม่กว่า กรุณาอัปเดตแอปก่อน"
};
function exportBackupFile() {
  const now = new Date(), blob = new Blob([JSON.stringify(C.exportBackup(state, settings, now), null, 1)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = C.backupName(now);
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  write(LKEY, now.toISOString()); backupNote("สำรองล่าสุด " + thDate(now) + " · เก็บไฟล์ไว้ในที่ปลอดภัยนะ");
}
$("#setExport").onclick = exportBackupFile;
$("#setImport").onclick = () => $("#setImportFile").click();
$("#setImportFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  const r = f.size > C.BACKUP_MAX ? { ok: false, error: "too_big" } : C.parseBackup(await f.text().catch(() => ""));
  if (!r.ok) { backupNote(BACKUP_ERR[r.error] || BACKUP_ERR.not_backup); return; }
  const m = r.summary;
  openSheet(`<h3>กู้คืนจากไฟล์สำรอง?</h3>
    <p>ในไฟล์: <b>Lv.${m.lv}</b> · ${m.xp.toLocaleString("en-US")} XP · ผ่าน ${m.lessons} บท${m.savedAt ? " · สำรองเมื่อ " + esc(thDate(m.savedAt)) : ""}</p>
    <p>ความคืบหน้าในเครื่องนี้จะถูกแทนที่ด้วยข้อมูลในไฟล์ และกู้คืนไม่ได้ ถ้าอยากเก็บไว้ ให้ดาวน์โหลดไฟล์สำรองของเครื่องนี้ก่อน</p>
    <div class="actions"><button class="btn btn-soft" id="bkNo">ยกเลิก</button><button class="btn btn-main" id="bkYes">กู้คืน</button></div>`);
  $("#bkNo").onclick = closeSheet;
  $("#bkYes").onclick = () => {
    write(KEY, JSON.stringify(r.state)); write(SKEY, JSON.stringify(r.settings));
    if (O) { try { RUNMEM().clear(); } catch (err) {} }
    location.reload();
  };
};
$("#setReset").onclick = () => {
  openSheet(`<h3>ล้างความคืบหน้าทั้งหมด?</h3>
    <p>XP วันติดกัน บทที่ผ่าน และระดับความจำทุกคำจะหายไป และกู้คืนไม่ได้</p>
    <div class="actions"><button class="btn btn-soft" id="rsNo">ยกเลิก</button><button class="btn btn-main" id="rsYes" style="background:var(--bad);box-shadow:none">ล้างข้อมูล</button></div>`);
  $("#rsNo").onclick = closeSheet;
  $("#rsYes").onclick = () => {
    state = Object.assign(C.migrate(null), { welcomed: true });
    save(); closeSheet(); head(); lessonCtx = null; climb = null; ranked = null; if (O) RUNMEM().clear(); spBuild("all");
    toast("ล้างความคืบหน้าแล้ว เริ่มใหม่ได้เลย");
  };
};

/* ---------- guided tips: one hint per feature, the first time the learner reaches it ---------- */
// (Automated browsers skip the tips so other tests are not covered by bubbles; the tips tests turn them on.)
const tipsOn = () => !(navigator.webdriver && !read("wordup-tips-test"));
const TIP_UI = {
  start:  { sel: "#homeGo", text: () => "เริ่มจากตรงนี้เลย 👋 บทแรกใช้เวลาแค่ไม่กี่นาที" },
  steps:  { sel: ".steps3", text: () => "บทหนึ่งมี 3 ขั้น: บัตรคำ → ฝึกพูด → สอบท้ายบท ผ่านสอบแล้วจะเปิดบทต่อไป เริ่มที่บัตรคำก่อนนะ" },
  card:   { sel: "#card", inside: true,   // the card fills the screen: sit on its upper part so the rating buttons below stay free
    text: () => "แตะบัตรเพื่อดูคำแปลและฟังเสียง แล้วบอกแอปว่าจำได้หรือยัง" },
  xp:     { sel: "#homeMascot", text: () => "ได้ XP แล้ว! XP ทำให้เลเวลขึ้น ตัวการ์ตูนโตขึ้นและได้ของแต่งตัว แตะดูตัวการ์ตูนได้เลย" },
  streak: { sel: ".home-stats > div", text: () => "🔥 เรียนอย่างน้อย 1 คำทุกวันเพื่อสะสมวันติดกัน ถ้าพลาดวันเดียวสตรีคจะเริ่มใหม่ แต่ถึงเลเวล 5 จะได้ 🧊 กันสตรีคหายไว้ช่วย" },
  speak:  { sel: "#spMic", text: () => SR && !srBroken ? "กดไมค์แล้วพูดคำนี้ แอปจะฟังและให้ดาวตามความชัด" : "เครื่องนี้ให้ดาวอัตโนมัติไม่ได้ ฟังเสียงตัวอย่าง พูดตาม แล้วให้คะแนนตัวเองได้เลย" },
  climb:  { sel: "#v-quiz .stairs", text: () => "ปีนบันไดทีละขั้น ตอบถูกขึ้นขั้น ตอบผิดหรือหมดเวลาเสียหัวใจ ลองโหมดฝึกก่อนได้ ไม่นับอันดับ" },
  backup: { sel: "#openSettings", text: () => "เรียนมาหลายวันแล้ว 🎉 อย่าลืมสำรองความคืบหน้าไว้ในตั้งค่า เผื่อเปลี่ยนเครื่อง" }
};
let tipT = 0, tipNow = null;   // tipNow: { id, el }
function tipPlace() {
  if (!tipNow) return;
  const b = $("#gtip"), r = tipNow.el.getBoundingClientRect(), vh = innerHeight, bh = b.offsetHeight, bw = b.offsetWidth, tabH = 84;
  const left = Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2));
  b.style.left = left + "px";
  b.classList.remove("below", "above", "dock");
  if (TIP_UI[tipNow.id].inside) { b.classList.add("dock"); b.style.top = r.top + 16 + "px"; b.style.bottom = "auto"; }
  else if (r.bottom + 14 + bh <= vh - tabH) { b.classList.add("below"); b.style.top = r.bottom + 14 + "px"; b.style.bottom = "auto"; }
  else if (r.top - 14 - bh >= 8) { b.classList.add("above"); b.style.top = r.top - 14 - bh + "px"; b.style.bottom = "auto"; }
  else { b.classList.add("dock"); b.style.top = "auto"; b.style.bottom = tabH + 8 + "px"; }   // anchor fills the screen: float above the tab bar
  b.style.setProperty("--ax", Math.max(22, Math.min(bw - 22, r.left + r.width / 2 - left)) + "px");
}
function tipHide(seen) {
  clearTimeout(tipT);
  if (!tipNow) return;
  const { id, el } = tipNow; tipNow = null;
  el.classList.remove("gt-on"); el.removeEventListener("click", tipHit, true);
  $("#gtip").hidden = true;
  if (seen) { C.seeTip(state, id); save(); }
}
function tipHit() { tipHide(true); }
function tipShow(view) {
  if (current !== view || !D || dialogs.length || !$("#sheet").hidden || tipNow || !tipsOn()) return;
  const id = C.nextTip(state, view), ui = id && TIP_UI[id], el = ui && $(ui.sel);
  if (!el || !el.offsetParent) return;
  tipNow = { id, el };
  if (el.getBoundingClientRect().top < 60 || el.getBoundingClientRect().bottom > innerHeight - 90) el.scrollIntoView({ block: "center" });
  el.classList.add("gt-on"); el.addEventListener("click", tipHit, true);
  $("#gtText").textContent = ui.text();
  $("#gtip").hidden = false;
  tipPlace();
}
const tipSoon = view => { clearTimeout(tipT); tipT = setTimeout(() => tipShow(view), 700); };
$("#gtOk").onclick = () => tipHide(true);
$("#gtSkip").onclick = () => { C.seeTip(state, "off"); tipHide(true); toast("ปิดไกด์แล้ว เปิดใหม่ได้ในตั้งค่า"); };
addEventListener("resize", tipPlace);
addEventListener("scroll", () => tipNow && requestAnimationFrame(tipPlace), { passive: true });
$("#setTips").onclick = () => { C.resetTips(state); save(); tipHide(false); toast("เปิดไกด์ใหม่แล้ว จะขึ้นตอนไปถึงแต่ละส่วน"); };

/* ---------- install hint ---------- */
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; });
window.addEventListener("appinstalled", () => { deferredPrompt = null; toast("ติดตั้ง Word Up แล้ว 🎉"); });
function installHint() {
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return C.platformHint({
    ua: navigator.userAgent + (iPadOS ? " iPad" : ""),
    standalone: matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
    canPrompt: !!deferredPrompt
  });
}
const IOS_STEPS = `<div class="steps"><ol><li>กดปุ่ม <b>แชร์</b> <svg width="16" height="16" style="vertical-align:-2px"><use href="#i-share"/></svg> ด้านล่างของ Safari</li><li>เลื่อนลงแล้วเลือก <b>เพิ่มไปยังหน้าจอโฮม</b></li><li>กด <b>เพิ่ม</b> ไอคอน Word Up จะอยู่บนหน้าจอ</li></ol></div>`;
const INAPP_STEPS = `<div class="steps"><ol><li>ตอนนี้เปิดอยู่ในแอป TikTok, LINE หรือ Facebook ซึ่งติดตั้งไม่ได้</li><li>กดปุ่ม <b>⋯</b> หรือ <b>⋮</b> มุมขวา</li><li>เลือก <b>เปิดในเบราว์เซอร์</b> (Safari หรือ Chrome) แล้วติดตั้งจากที่นั่น</li></ol></div>`;
const OTHER_STEPS = `<div class="steps"><ol><li>เปิดลิงก์นี้ใน <b>Chrome</b> บนมือถือ</li><li>กดเมนู <b>⋮</b> มุมขวาบน</li><li>เลือก <b>ติดตั้งแอป</b> หรือ <b>เพิ่มลงในหน้าจอหลัก</b></li></ol></div>`;
async function promptInstall() {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  try { await deferredPrompt.userChoice; } catch (e) {}
  deferredPrompt = null; return true;
}
function showInstallSheet() {
  const h = installHint();
  if (h === "android") { promptInstall(); return; }
  openSheet(`<h3>ติดตั้ง Word Up ลงหน้าจอ</h3><p>เปิดได้เหมือนแอป เต็มจอ และใช้ได้แม้ไม่มีเน็ต</p>
    ${(h === "ios" ? IOS_STEPS : h === "inapp" ? INAPP_STEPS : OTHER_STEPS).replace('class="steps"', 'class="steps" style="background:var(--bg);color:var(--ink)"')}
    <div class="actions"><button class="btn btn-main" id="instOk">เข้าใจแล้ว</button></div>`);
  $("#instOk").onclick = closeSheet;
}

/* ---------- welcome ---------- */
let wi = 0, welPrev = 0;
// The makers' story: who we are, what the app does, the climbing buddy, (install), then a letter from us.
// No fixed word count here: the word list keeps growing.
// Thai has no spaces between words, so the browser may break mid-word.
// "|" marks a break point between phrases (no space); each phrase stays whole.
const thWrap = s => s.split("<br>").map(l => l.split(" ").map(w => w.split("|").map(x => `<span class="nw">${x}</span>`).join("")).join(" ")).join("<br>");
// Panel art. Each is still and complete on its own; the motion (index.html, "welcome motion") only plays on top.
const WEL_WORDS = [["hello", 8, 18], ["friend", 74, 8], ["climb", 84, 62], ["dream", 4, 70], ["together", 80, 94], ["word", 30, 2]];
const WEL_ART_HELLO = `<div class="wel-stage">${WEL_WORDS.map(([w, x, y], i) => `<span class="wel-chip" style="--x:${x}%;--y:${y}%;--i:${i}">${w}</span>`).join("")}
  <div class="wel-art shine"><img class="wel-logo" src="./icons/icon-512.png" alt=""></div></div>`;
const WEL_ART_CARD = `<div class="wel-stage"><div class="wel-art plain"><span class="wel-deck"></span><span class="wel-flip"><span class="wel-flip-in">
  <span class="wel-face"><b>climb</b><small>/klaɪm/</small></span><span class="wel-face back"><b>ปีน</b><small>คำกริยา</small></span></span></span></div></div>`;
const WEL_STAGES = [["paper", "กระดาษ"], ["notebook", "สมุด"], ["book", "หนังสือ"], ["golden", "ทองคำ"]];
const WEL_ART_GROW = `<div class="wel-stage"><div class="wel-art plain wel-grow">${WEL_STAGES.map(([f], i) => `<img src="${catImg(f)}" alt="" style="--i:${i}">`).join("")}</div>
  <div class="wel-grow-labels">${WEL_STAGES.map(([, n], i) => `<span style="--i:${i}">${n}</span>`).join("")}</div></div>`;
function welcomePanels() {
  const h = installHint();
  const ps = [
    { art: WEL_ART_HELLO, raw: true, t: "สวัสดี ยินดีที่ได้รู้จักนะ",
      p: "Word Up เริ่มจาก|นักศึกษาสามคน ที่ไม่ได้|เก่งภาษาอังกฤษ|มาตั้งแต่แรก<br>เราแค่|อยากเก่งขึ้น และคิดว่า|ถ้ามีเพื่อน|ฝึกไปด้วยกัน คงไม่เหนื่อย|เท่าทำคนเดียว" },
    { art: WEL_ART_CARD, raw: true, t: "วันละนิด ทีละ 10 คำ",
      p: "พลิกบัตร ฟังเสียง พูดตาม แล้ว|สอบให้ผ่าน|เพื่อไปบทต่อไป<br>ไม่ต้องรีบ ค่อยๆ|ปีนทีละขั้น แล้ว|คำศัพท์ใหม่|จะตามมา|ให้ปีนต่อเรื่อยๆ" },
    { art: WEL_ART_GROW, raw: true, t: "นี่คือเพื่อนร่วมปีนของคุณ",
      p: "เขาโตขึ้น|ทุกครั้ง|ที่คุณเก่งขึ้น จาก|กระดาษแผ่นเดียว เป็นสมุด เป็นหนังสือ จนเป็น|หนังสือทองคำ<br>เก็บ EXP ปลด|ของแต่งตัว แล้ว|ไปให้สุดบันได|ด้วยกัน" }
  ];
  if (h !== "installed") ps.push({ art: `<span class="wel-phone">📲</span>`, t: "ติดตั้งไว้บนมือถือ", p: "เปิดได้เหมือนแอป เต็มจอ และใช้ได้แม้ไม่มีเน็ต",
    extra: h === "android" ? `<button class="inst" id="welInstall">ติดตั้งแอป</button>` : h === "ios" ? IOS_STEPS : h === "inapp" ? INAPP_STEPS : OTHER_STEPS });
  ps.push({ letter: true, t: "ถึงเพื่อนที่เพิ่งมาถึง",
    p: "เราทำแอปนี้|ไม่ได้ตั้งใจจะขาย ใช้ฟรีทุกคำ&nbsp;ทุกบท<br>เพราะสิ่งที่|เราอยากได้จริงๆ คือเพื่อน|ที่จะเก่งขึ้น|ไปพร้อมกัน<br>ขอบคุณ|ที่มาปีนบันได|ด้วยกันนะ" });
  return ps;
}
let welBusy = false;
// Move to screen n. With motion, the old screen slides out first (160ms), then the new one comes in.
function welGo(n) {
  const ps = welcomePanels();
  if (welBusy || n < 0 || n >= ps.length || n === wi) return;
  const dir = n > wi ? "fwd" : "back", old = $("#welBody .wel-panel");
  wi = n; buzz(8);
  if (reduced() || !old) { showWelcome(dir); return; }
  welBusy = true;
  old.classList.add("out-" + dir);
  setTimeout(() => { welBusy = false; showWelcome(dir); }, 160);
}
function showWelcome(dir = "") {
  const ps = welcomePanels(), p = ps[wi], last = wi === ps.length - 1, up = wi > welPrev;
  welPrev = wi;
  const d = (k, cls = "") => `class="${cls}" style="--d:${k}"`;
  let panel;
  if (p.letter) {
    const lines = p.p.split("<br>");
    panel = `<div class="wel-panel ${dir}"><div ${d(0, "wel-letter")}><span class="wel-heart" aria-hidden="true">💛</span><h2 id="welTitle">${p.t}</h2>
      <p>${lines.map((l, i) => `<span class="ln" style="--i:${i}">${thWrap(l)}</span>`).join("")}</p>
      <p class="wel-sign" style="--i:${lines.length}">— จากเราสามคน<svg viewBox="0 0 140 12" aria-hidden="true"><path d="M3 8 C 30 2, 55 11, 80 6 S 125 3, 137 7"/></svg></p></div></div>`;
  } else {
    const art = p.raw ? p.art : `<div class="wel-art">${p.art}</div>`;
    panel = `<div class="wel-panel ${dir}"><div ${d(0, "wel-art-wrap")} aria-hidden="true">${art}</div><h2 id="welTitle" ${d(1)}>${p.t}</h2><p ${d(2)}>${thWrap(p.p)}</p>${p.extra ? `<div ${d(3)}>${p.extra}</div>` : ""}</div>`;
  }
  $("#welcome").style.setProperty("--s", wi);
  $("#welBody").innerHTML = `${panel}
    <div class="dots" aria-hidden="true">${ps.map((_, i) => `<i style="--h:${8 + 7 * i}px" class="${i === wi ? "on" + (up ? " up" : "") : ""}">${i === wi ? `<img src="${catImg("paper")}" alt="">` : ""}</i>`).join("")}</div>
    <button class="btn btn-main" id="welNext">${last ? "เริ่มปีนกันเลย" : "ถัดไป"}</button>
    ${last ? "" : `<button class="skip" id="welSkip">ข้าม</button>`}`;
  openDialog($("#welcome"), { cancellable: false });
  $("#welNext").onclick = () => { if (last) { celebrate(); finishWelcome(); } else welGo(wi + 1); };
  if (!last) $("#welSkip").onclick = finishWelcome;
  const ib = $("#welInstall"); if (ib) ib.onclick = async () => { await promptInstall(); showWelcome(); };
  // swipe between screens: left = next, right = back (a short drag doesn't count)
  const body = $("#welBody");
  body.onpointerdown = e => { if (e.target.closest("button, a")) { body._sx = null; return; } body._sx = e.clientX; body._sy = e.clientY; };
  body.onpointercancel = () => { body._sx = null; };
  body.onpointerup = e => {
    if (body._sx == null) return;
    const dx = e.clientX - body._sx, dy = e.clientY - body._sy; body._sx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) welGo(wi + (dx < 0 ? 1 : -1));
  };
}
function finishWelcome() { state.welcomed = true; save(); closeDialog($("#welcome")); if (D) { go("home"); openLinked(); } }

/* ---------- direct lesson links "?lesson=N" (put under each video) ---------- */
let linked = null;
function takeLink() {
  linked = C.lessonFromLink(state, D, location.search);
  if (!/[?&]lesson=/.test(location.search)) return;
  try {   // drop the parameter so reloading doesn't reopen the lesson
    const u = new URL(location.href); u.searchParams.delete("lesson");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  } catch (e) {}
}
function openLinked() {
  if (!linked) return;
  const { lesson, locked } = linked; linked = null;
  openLesson(lesson);
  if (locked) toast(`บทนั้นยังล็อกอยู่ เริ่มจากบทที่ ${lesson.lesson} ก่อนนะ`, 3500);
}

/* ---------- share card ---------- */
function shareData() {
  return {
    nickname: settings.nickname, streak: streakNow(), xp: state.xp,
    supporter: perks.supporter, frame: perks.supporter && perks.frame, color: S.themeOf(perks).color,
    mastered: C.mastered(state, W), total: W.length, lessonsDone: doneCount(), totalLessons: D.lessons.length,
    date: new Date().toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })
  };
}
let previewTimer;
async function refreshPreview() {
  if (!window.Share) return;
  const cv = document.createElement("canvas");
  await Share.draw(cv, shareData());
  $("#sharePreview").src = cv.toDataURL("image/png");
}
$("#openShare").onclick = () => { $("#nick").value = settings.nickname; openDialog($("#shareSheet")); refreshPreview(); };
$("#nick").oninput = () => {
  settings.nickname = $("#nick").value.trim().slice(0, 30); saveSettings();
  clearTimeout(previewTimer); previewTimer = setTimeout(refreshPreview, 250);
};
$("#shareClose").onclick = () => closeDialog($("#shareSheet"));
$("#shareSheet").onclick = e => { if (e.target.id === "shareSheet") closeDialog($("#shareSheet")); };
$("#shareGo").onclick = async () => {
  if (!window.Share) return;
  const r = await Share.share(shareData());
  if (r === "downloaded") toast("บันทึกรูปแล้ว ส่งต่อให้คุณครูหรือเพื่อนได้เลย");
  else if (r === "shared") closeDialog($("#shareSheet"));
};

/* ---------- service worker + update banner ---------- */
function registerSW() {
  if (!window.Pwa || !("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol) || window.top !== window) return;
  Pwa.registerSW({
    serviceWorker: navigator.serviceWorker,
    reload: () => location.reload(),
    onUpdate: accept => {
      const bar = $("#updateBar"); bar.hidden = false; bar.textContent = "มีเวอร์ชันใหม่ · แตะเพื่ออัปเดต";
      bar.onclick = () => { bar.textContent = "กำลังอัปเดต…"; accept(); };
    }
  }).then(reg => {
    // installed apps can stay open for days: look for updates whenever the app comes back to the front
    if (reg) document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  });
}

/* ---------- start ---------- */
async function loadWords() {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f + " " + r.status); return r.text(); };
  const [wt, lt] = await Promise.all([get("./data/words.csv"), get("./data/lessons.csv")]);
  const d = Csv.loadData(wt, lt);
  if (d.problems.length) console.warn("Word Up: some rows were skipped", d.problems);
  if (!d.lessons.length) throw new Error("no lessons");
  return d;
}
async function start() {
  $("#boot").innerHTML = `<div class="emo">📚</div>กำลังโหลดคำศัพท์…`;
  try { D = await loadWords(); }
  catch (e) {
    $("#boot").innerHTML = `<div class="emo">📡</div><b>โหลดคำศัพท์ไม่ได้</b><br>ตรวจการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่<div class="actions" style="max-width:260px;margin:16px auto 0"><button class="btn btn-main" id="bootRetry">ลองใหม่</button></div>`;
    $("#bootRetry").onclick = start;
    return;
  }
  W = D.W;
  $("#boot").hidden = true; $("#main").classList.remove("loading");
  spBuild("all"); go("home"); takeLink();
  if (!state.welcomed) setTimeout(showWelcome, 50); else openLinked();
}

applyTheme(); head(); registerSW(); start();
})();
