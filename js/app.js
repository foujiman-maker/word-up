/* Word Up — UI. Depends on WORDS (words.js), Core (core.js), Sfx (sfx.js), Share (share.js). */
(function () {
"use strict";
const { CATS, W } = window.WORDS;
const C = window.Core;
const KEY = "eng-vocab-v1", SKEY = "eng-vocab-settings-v1";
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
const save = () => write(KEY, JSON.stringify(state));
const saveSettings = () => write(SKEY, JSON.stringify(settings));
save();
window.claude?.hot?.snapshot?.(() => state);

const todayCount = () => state.days[C.dkey()] || 0;

/* ---------- small helpers ---------- */
let toastTimer;
function toast(msg, ms = 2600) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
function buzz(p) { if (settings.sound && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }
function sfx(name) { if (window.Sfx) { Sfx.enabled = settings.sound; Sfx.play(name); } }

function applyTheme() {
  const r = document.documentElement;
  if (settings.theme === "system") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", settings.theme);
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
function speak(text, rate) {
  if (!ttsOk()) { if (hasTTS) pickVoice(); if (!ttsOk()) { warnNoVoice(); if (!hasTTS) return; } }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US"; u.rate = rate || C.RATES[settings.rate]; if (voice) u.voice = voice;
    u.onerror = e => { if (e && e.error !== "interrupted" && e.error !== "canceled") warnNoVoice(); };
    speechSynthesis.speak(u);
  } catch (e) { /* ignore */ }
}

/* ---------- header, XP, goal ---------- */
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "อรุณสวัสดิ์" : h < 17 ? "สวัสดีตอนบ่าย" : "สวัสดีตอนเย็น";
}
function head() {
  const n = todayCount(), g = settings.goal, p = C.goalProgress(n, g);
  $("#sStreak").textContent = C.streak(state.days);
  $("#sXp").textContent = state.xp;
  $("#greet").textContent = n >= g ? `ครบเป้าวันนี้แล้ว เก่งมาก! 🎉 (${n} ครั้ง)` : `${greeting()}! วันนี้ทำไป ${n} / ${g}`;
  $("#goalBar").style.width = (p * 100) + "%";
  $(".goal").setAttribute("aria-valuenow", Math.round(p * 100));
}
function addXp(n) {
  state.xp += n;
  const k = C.dkey(); state.days[k] = (state.days[k] || 0) + 1;
  const celebrateNow = C.shouldCelebrate(state, state.days[k], settings.goal);
  if (celebrateNow) state.lastCelebrated = k;
  save(); head();
  if (celebrateNow) setTimeout(celebrate, 350);
}

/* ---------- celebration ---------- */
function celebrate() {
  sfx("goal"); buzz([20, 60, 20, 60, 40]);
  toast("ครบเป้าหมายวันนี้แล้ว เก่งมาก! 🎉", 3200);
  if (reduced()) return;
  const cv = $("#fx"), ctx = cv.getContext("2d"), dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cols = ["#2747d6", "#ffd23f", "#ff7a59", "#5ad18b", "#9b7bff"];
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
let current = "cards";
function go(view) {
  current = view;
  $$(".view").forEach(v => v.classList.toggle("on", v.id === "v-" + view));
  $$(".tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.v === view)));
  if (view === "quiz" && !Q) newQuiz();
  if (view === "stats") stats();
  if (view === "settings") renderSettings();
  window.scrollTo({ top: 0 });
}
$$(".tabs button").forEach(b => b.onclick = () => go(b.dataset.v));
$("#openSettings").onclick = () => go("settings");
$("#closeSettings").onclick = () => go("cards");

function catBar(el, cur, fn) {
  el.innerHTML = [["all", "ทั้งหมด"]].concat(Object.entries(CATS).map(([k, v]) => [k, v[0]]))
    .map(([k, n]) => `<button class="chip" data-c="${k}" aria-pressed="${k === cur}">${n}</button>`).join("");
  el.querySelectorAll("button").forEach(b => b.onclick = () => fn(b.dataset.c));
}

/* ---------- flashcards ---------- */
let cat = "all", deck = [], ci = 0, flipped = false, busy = false;
function buildDeck() {
  const pool = W.filter(w => cat === "all" || w.cat === cat);
  deck = C.shuffle(pool).sort((a, b) => (state.box[a.id] || 0) - (state.box[b.id] || 0));
  ci = 0; flipped = false;
  catBar($("#catBar"), cat, c => { cat = c; buildDeck(); });
  drawCard();
}
function drawCard() {
  const w = deck[ci], [cn] = CATS[w.cat];
  const tag = `<span class="tag">${cn}</span>`;
  $("#cardFront").innerHTML = `${tag}<div class="mid"><div class="emo" aria-hidden="true">${w.emo}</div>
    <div class="word" lang="en">${esc(w.en)}</div><div class="say">อ่านว่า ${esc(w.say)}</div>
    <div class="hint"><svg width="16" height="16"><use href="#i-flip"/></svg>แตะเพื่อดูคำแปล</div></div>`;
  $("#cardBack").innerHTML = `${tag}<div class="mid"><div class="word" lang="en" style="font-size:30px">${esc(w.en)}</div>
    <div class="mean">${esc(w.th)}</div><div class="ex"><i lang="en">${esc(w.ex)}</i>${esc(w.exth)}</div></div>`;
  $("#card").classList.toggle("flipped", flipped);
  $("#card").setAttribute("aria-label", flipped ? `${w.en} แปลว่า ${w.th}` : `${w.en} แตะเพื่อดูคำแปล`);
  $("#cardPos").textContent = `บัตรที่ ${ci + 1} จาก ${deck.length}`;
  const b = state.box[w.id] || 0;
  $("#cardBox").innerHTML = [1, 2, 3, 4, 5].map(i => `<i class="${i <= b ? "f" : ""}"></i>`).join("");
}
function flip() {
  if (busy) return;
  flipped = !flipped; $("#card").classList.toggle("flipped", flipped);
  sfx("flip");
  const w = deck[ci]; $("#card").setAttribute("aria-label", flipped ? `${w.en} แปลว่า ${w.th}` : `${w.en} แตะเพื่อดูคำแปล`);
  if (flipped) speak(w.en);
}
function rate(ok) {
  if (busy) return;
  const w = deck[ci];
  state.box[w.id] = C.rateBox(state.box[w.id] || 0, ok);
  if (ok) { sfx("correct"); buzz(15); } else { sfx("wrong"); buzz([30, 40, 30]); }
  addXp(ok ? 5 : 1);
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
$("#cSpeak").onclick = () => speak(deck[ci].en);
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

/* ---------- quiz ---------- */
let Q = null;
function newQuiz() {
  if (hasTTS && !voice) pickVoice();
  const words = C.shuffle(W).slice(0, 10), types = C.quizTypes(ttsOk());
  Q = { i: 0, score: 0, miss: [], items: words.map((w, n) => {
    const t = types[n % 4];
    const others = C.shuffle(W.filter(x => x.id !== w.id && x.cat === w.cat)).concat(C.shuffle(W.filter(x => x.cat !== w.cat))).slice(0, 3);
    return { w, t, opts: C.shuffle([w, ...others]) };
  }) };
  drawQ();
}
function drawQ() {
  const el = $("#quiz");
  if (Q.i >= Q.items.length) {
    const pct = Math.round(Q.score / Q.items.length * 100);
    el.innerHTML = `<div class="qcard result"><div class="qtop"><span>จบแบบทดสอบ</span><span>+${Q.score * 10} XP</span></div>
      <div class="qemo" style="margin-top:10px">${pct >= 80 ? "🏆" : pct >= 50 ? "👍" : "💪"}</div>
      <div class="big">${Q.score}/${Q.items.length}</div>
      <p class="qsub" style="font-size:17px;margin:4px 0 0">${pct >= 80 ? "เก่งมาก!" : pct >= 50 ? "ดีแล้ว ฝึกอีกนิดนะ" : "ไม่เป็นไร ลองทบทวนบัตรคำก่อน"}</p>
      ${Q.miss.length ? `<h3 style="font-size:17px;margin-top:18px;text-align:left">คำที่ควรทบทวน</h3><ul class="miss">${Q.miss.map(w => `<li><span>${w.emo} <b lang="en">${esc(w.en)}</b> · ${esc(w.say)}</span><span>${esc(w.th)}</span></li>`).join("")}</ul>` : ""}
      <div class="actions"><button class="btn btn-main" id="qAgain">ทำชุดใหม่</button></div></div>`;
    $("#qAgain").onclick = newQuiz; return;
  }
  const it = Q.items[Q.i], w = it.w;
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
  el.innerHTML = `<div class="qtop"><span>ข้อ ${Q.i + 1} จาก ${Q.items.length}</span><span>ถูก ${Q.score} ข้อ</span></div>
    <div class="prog"><i style="width:${Q.i / Q.items.length * 100}%"></i></div>
    <div class="qcard">
      ${showEmo ? `<div class="qemo" aria-hidden="true">${it.t === "listen" ? "🎧" : w.emo}</div>` : ""}
      <div class="qtext" ${it.t === "blank" && blankOk ? 'lang="en"' : ""}>${blankOk ? prompt : `<b>${esc(w.th)}</b> คือคำใด?`}</div>
      ${it.t === "blank" && blankOk ? `<p class="qsub">${esc(w.exth)}</p>` : ""}
      ${it.t === "listen" ? `<div class="row2" style="margin-top:6px"><button class="btn btn-soft" id="qPlay"><svg><use href="#i-speaker"/></svg>ฟังอีกครั้ง</button></div>` : ""}
      <div class="opts">${it.opts.map((o, k) => `<button data-k="${k}" ${it.t !== "en2th" ? 'lang="en"' : ""}><span class="k">${"ABCD"[k]}</span>${esc(label(o))}</button>`).join("")}</div>
      <div class="fb" id="qFb" role="status"></div>
      <div class="actions" id="qNextWrap" hidden><button class="btn btn-main" id="qNext">ข้อต่อไป →</button></div>
    </div>`;
  if (it.t === "listen") { $("#qPlay").onclick = () => speak(w.en); setTimeout(() => speak(w.en), 300); }
  el.querySelectorAll(".opts button").forEach(b => b.onclick = () => {
    const ok = it.opts[b.dataset.k].id === w.id;
    el.querySelectorAll(".opts button").forEach(x => { x.disabled = true; if (it.opts[x.dataset.k].id === w.id) x.classList.add("r"); });
    if (ok) { Q.score++; state.box[w.id] = C.rateBox(state.box[w.id] || 0, true); sfx("correct"); buzz(15); }
    else { b.classList.add("w"); Q.miss.push(w); state.box[w.id] = C.rateBox(state.box[w.id] || 0, false); sfx("wrong"); buzz([30, 40, 30]); }
    addXp(ok ? 10 : 0);
    $("#qFb").innerHTML = ok ? `<span class="good">ถูกต้อง!</span> ${esc(w.en)} = ${esc(w.th)}` : `<span class="bad">ยังไม่ถูก</span> คำตอบคือ ${esc(w.en)} = ${esc(w.th)}`;
    $("#qNextWrap").hidden = false; $("#qNext").focus({ preventScroll: true });
    $("#qNext").onclick = () => { Q.i++; drawQ(); };
  });
}

/* ---------- speaking ---------- */
let spCat = "all", spList = [], si = 0, srBroken = false;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function spBuild() {
  spList = W.filter(w => spCat === "all" || w.cat === spCat); si = 0;
  catBar($("#spBar"), spCat, c => { spCat = c; spBuild(); }); spDraw();
}
function spDraw() {
  const w = spList[si];
  $("#spEmo").textContent = w.emo;
  $("#spWord").textContent = w.en; $("#spWord").lang = "en";
  $("#spSay").textContent = "อ่านว่า " + w.say; $("#spMean").textContent = w.th;
  $("#spPos").textContent = `คำที่ ${si + 1} จาก ${spList.length}`;
  $("#spScore").textContent = `พูดผ่านแล้ว ${Object.keys(state.spoken).length} คำ`;
  $("#spHeard").textContent = ""; $("#spFb").textContent = ""; $("#spSelf").hidden = !!SR && !srBroken;
}
function passed() {
  const w = spList[si];
  if (!state.spoken[w.id]) { state.spoken[w.id] = 1; addXp(8); }
  sfx("correct"); buzz(15);
  spDraw(); $("#spFb").innerHTML = `<span class="good">เยี่ยม! บันทึกแล้ว</span>`;
}
$("#spPlay").onclick = () => speak(spList[si].en);
$("#spSlow").onclick = () => speak(spList[si].en, .55);
$("#spNext").onclick = () => { si = (si + 1) % spList.length; spDraw(); };
$("#spPrev").onclick = () => { si = (si - 1 + spList.length) % spList.length; spDraw(); };
$("#spOk").onclick = passed;
$("#spAgain").onclick = () => { speak(spList[si].en, .7); $("#spFb").textContent = "ฟังแล้วพูดตามอีกครั้ง"; };
$("#spMic").onclick = () => {
  if (!SR) { $("#spFb").textContent = "ฟังเสียงตัวอย่าง พูดตามดังๆ แล้วประเมินตัวเอง"; $("#spSelf").hidden = false; return; }
  let r; try { r = new SR(); } catch (e) { $("#spSelf").hidden = false; return; }
  const btn = $("#spMic"), lab = $("#spMicLabel");
  r.lang = "en-US"; r.maxAlternatives = 3; r.interimResults = false;
  btn.classList.add("live"); lab.textContent = "กำลังฟัง… พูดเลย";
  r.onresult = e => {
    const alts = [...e.results[0]].map(x => x.transcript);
    const best = Math.max(...alts.map(t => C.sim(t, spList[si].en)));
    $("#spHeard").textContent = "ได้ยินว่า: " + alts[0];
    if (best >= .8) passed();
    else { sfx("wrong"); $("#spFb").innerHTML = `<span class="bad">ใกล้แล้ว (${Math.round(best * 100)}%)</span> กดฟังช้าๆ แล้วลองใหม่`; }
  };
  r.onerror = e => { if (!e || e.error !== "no-speech") srBroken = true; $("#spFb").textContent = "ใช้ไมโครโฟนไม่ได้ ลองพูดตามแล้วประเมินตัวเองแทน"; $("#spSelf").hidden = false; };
  r.onend = () => { btn.classList.remove("live"); lab.textContent = "กดแล้วพูดคำนี้"; };
  try { r.start(); } catch (e) { r.onerror(); }
};
$("#spNote").textContent = SR
  ? "ระบบตรวจเสียงใช้ไมโครโฟนของเบราว์เซอร์ (แนะนำ Chrome) ถ้าใช้ไม่ได้จะเปลี่ยนเป็นประเมินตัวเอง"
  : "เครื่องนี้ไม่รองรับการตรวจเสียงพูด ฟังตัวอย่าง พูดตาม แล้วกดประเมินตัวเองได้เลย";

/* ---------- stats ---------- */
function stats() {
  const m = C.mastered(state, W), started = W.filter(w => (state.box[w.id] || 0) > 0).length;
  $("#kpis").innerHTML = [["🏆", m, `คำที่จำแม่น (จาก ${W.length})`], ["📘", started, "คำที่เริ่มเรียนแล้ว"], ["🔥", C.streak(state.days), "วันติดกัน"], ["⭐", state.xp, "XP สะสม"]]
    .map(([i, v, l]) => `<div class="kpi"><span class="ki" aria-hidden="true">${i}</span><b>${v}</b><span>${l}</span></div>`).join("");
  const dn = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"], t = new Date(), g = settings.goal;
  const vals = [...Array(7)].map((_, i) => { const d = new Date(t); d.setDate(t.getDate() - 6 + i); return [d, state.days[C.dkey(d)] || 0]; });
  const mx = Math.max(g, ...vals.map(v => v[1]));
  $("#week").innerHTML = vals.map(([d, n], i) => `<div><span class="n">${n || ""}</span><span class="bar ${n >= g ? "goal" : n ? "on" : ""}" style="height:${Math.max(4, n / mx * 100)}%"></span>${i === 6 ? "วันนี้" : dn[d.getDay()]}</div>`).join("");
  const lab = ["ยังไม่เรียน", "เริ่มรู้จัก", "คุ้นเคย", "พอจำได้", "จำได้ดี", "แม่นยำ"], col = ["var(--line)", "#ff8a7a", "#ffb547", "#ffd23f", "#6bcf9e", "var(--ok)"];
  const cnt = lab.map((_, b) => W.filter(w => (state.box[w.id] || 0) === b).length), cm = Math.max(...cnt, 1);
  $("#boxDist").innerHTML = lab.map((l, b) => `<div class="hrow"><span>${l}</span><div class="track"><i style="width:${cnt[b] / cm * 100}%;background:${col[b]}"></i></div><span class="v">${cnt[b]}</span></div>`).join("");
  $("#catProg").innerHTML = Object.entries(CATS).map(([k, [n, c]]) => {
    const ws = W.filter(w => w.cat === k), p = Math.round(ws.reduce((s, w) => s + (state.box[w.id] || 0), 0) / (ws.length * 5) * 100);
    return `<div class="hrow"><span>${n}</span><div class="track"><i style="width:${p}%;background:${c}"></i></div><span class="v">${p}%</span></div>`;
  }).join("");
}

/* ---------- bottom sheet ---------- */
function openSheet(html) { $("#sheetBody").innerHTML = html; $("#sheet").hidden = false; }
function closeSheet() { $("#sheet").hidden = true; }
$("#sheet").onclick = e => { if (e.target.id === "sheet") closeSheet(); };

/* ---------- settings ---------- */
function seg(id, val, onPick) {
  $$(`#${id} button`).forEach(b => {
    b.setAttribute("aria-pressed", String(b.dataset.v === String(val)));
    b.onclick = () => { onPick(b.dataset.v); saveSettings(); renderSettings(); };
  });
}
function renderSettings() {
  seg("setRate", settings.rate, v => { settings.rate = v; speak("Hello"); });
  seg("setGoal", settings.goal, v => { settings.goal = Number(v); head(); });
  seg("setTheme", settings.theme, v => { settings.theme = v; applyTheme(); });
  const s = $("#setSound"); s.checked = settings.sound;
  s.onchange = () => { settings.sound = s.checked; saveSettings(); if (s.checked) { sfx("correct"); buzz(15); } };
  $("#installPanel").hidden = installHint() === "installed";
}
$("#setInstall").onclick = () => showInstallSheet();
$("#setReset").onclick = () => {
  openSheet(`<h3>ล้างความคืบหน้าทั้งหมด?</h3>
    <p>XP วันติดกัน และระดับความจำทุกคำจะหายไป และกู้คืนไม่ได้</p>
    <div class="actions"><button class="btn btn-soft" id="rsNo">ยกเลิก</button><button class="btn btn-main" id="rsYes" style="background:var(--bad);box-shadow:none">ล้างข้อมูล</button></div>`);
  $("#rsNo").onclick = closeSheet;
  $("#rsYes").onclick = () => {
    state = Object.assign(C.migrate(null), { welcomed: true });
    save(); closeSheet(); head(); buildDeck(); spBuild(); Q = null;
    toast("ล้างความคืบหน้าแล้ว เริ่มใหม่ได้เลย");
  };
};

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
const INAPP_STEPS = `<div class="steps"><ol><li>ตอนนี้เปิดอยู่ในแอป LINE หรือ Facebook ซึ่งติดตั้งไม่ได้</li><li>กดปุ่ม <b>⋯</b> หรือ <b>⋮</b> มุมขวา</li><li>เลือก <b>เปิดในเบราว์เซอร์</b> (Safari หรือ Chrome) แล้วติดตั้งจากที่นั่น</li></ol></div>`;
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
let wi = 0;
function welcomePanels() {
  const h = installHint();
  const third = h === "installed"
    ? { art: "🚀", t: "พร้อมแล้ว!", p: "ฝึกวันละนิด ทำครบเป้าทุกวัน แล้วดูความคืบหน้าในหน้าสถิติ" }
    : { art: "📲", t: "ติดตั้งไว้บนมือถือ", p: "เปิดได้เหมือนแอป เต็มจอ และใช้ได้แม้ไม่มีเน็ต",
        extra: h === "android" ? `<button class="inst" id="welInstall">ติดตั้งแอป</button>` : h === "ios" ? IOS_STEPS : h === "inapp" ? INAPP_STEPS : OTHER_STEPS };
  return [
    { art: `<svg><use href="#i-logo"/></svg>`, t: "ยินดีต้อนรับสู่ Word Up", p: "ฝึกคำศัพท์ภาษาอังกฤษวันละนิด สนุก ง่าย ทำได้ทุกที่" },
    { art: "🃏", t: "พลิกบัตร ทำแบบทดสอบ ฝึกพูด", p: "ระบบทบทวนจะเอาคำที่ยังจำไม่ได้กลับมาให้ฝึกบ่อยขึ้น จนจำได้แม่น" },
    third
  ];
}
function showWelcome() {
  const ps = welcomePanels(), p = ps[wi], last = wi === ps.length - 1;
  $("#welBody").innerHTML = `<div class="wel-panel"><div class="wel-art" aria-hidden="true">${p.art}</div><h2>${p.t}</h2><p>${p.p}</p>${p.extra || ""}</div>
    <div class="dots" aria-hidden="true">${ps.map((_, i) => `<i class="${i === wi ? "on" : ""}"></i>`).join("")}</div>
    <button class="btn btn-main" id="welNext">${last ? "เริ่มเลย" : "ถัดไป"}</button>
    ${last ? "" : `<button class="skip" id="welSkip">ข้าม</button>`}`;
  $("#welcome").hidden = false;
  $("#welNext").onclick = () => { if (last) finishWelcome(); else { wi++; showWelcome(); } };
  if (!last) $("#welSkip").onclick = finishWelcome;
  const ib = $("#welInstall"); if (ib) ib.onclick = async () => { await promptInstall(); showWelcome(); };
}
function finishWelcome() { state.welcomed = true; save(); $("#welcome").hidden = true; }

/* ---------- share card ---------- */
function shareData() {
  return {
    nickname: settings.nickname, streak: C.streak(state.days), xp: state.xp,
    mastered: C.mastered(state, W), total: W.length,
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
$("#openShare").onclick = () => { $("#nick").value = settings.nickname; $("#shareSheet").hidden = false; refreshPreview(); };
$("#nick").oninput = () => {
  settings.nickname = $("#nick").value.trim().slice(0, 30); saveSettings();
  clearTimeout(previewTimer); previewTimer = setTimeout(refreshPreview, 250);
};
$("#shareClose").onclick = () => { $("#shareSheet").hidden = true; };
$("#shareSheet").onclick = e => { if (e.target.id === "shareSheet") $("#shareSheet").hidden = true; };
$("#shareGo").onclick = async () => {
  if (!window.Share) return;
  const r = await Share.share(shareData());
  if (r === "downloaded") toast("บันทึกรูปแล้ว ส่งต่อให้คุณครูหรือเพื่อนได้เลย");
  else if (r === "shared") $("#shareSheet").hidden = true;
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
applyTheme(); head(); buildDeck(); spBuild();
if (!state.welcomed) setTimeout(showWelcome, 50);
registerSW();
})();
