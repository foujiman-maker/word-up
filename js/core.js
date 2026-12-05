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

  const fresh = () => ({ box: {}, days: {}, xp: 0, spoken: {}, welcomed: false, lastCelebrated: null });
  const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};

  function migrate(raw) {
    let s; try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!s || typeof s !== "object" || s.sample) return fresh();
    return {
      box: obj(s.box), days: obj(s.days), spoken: obj(s.spoken),
      xp: Number.isFinite(s.xp) ? s.xp : 0,
      welcomed: s.welcomed === true,
      lastCelebrated: typeof s.lastCelebrated === "string" ? s.lastCelebrated : null
    };
  }

  const RATES = { slow: 0.6, normal: 0.9, fast: 1.1 };
  const defaultSettings = () => ({ rate: "normal", sound: true, goal: 20, theme: "system", nickname: "" });
  function loadSettings(raw) {
    const d = defaultSettings(); let s;
    try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!s || typeof s !== "object") return d;
    return {
      rate: s.rate in RATES ? s.rate : d.rate,
      sound: typeof s.sound === "boolean" ? s.sound : d.sound,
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
    if (/\bLine\/|FBAN|FBAV|Instagram/i.test(ua)) return "inapp";
    if (canPrompt) return "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
    return "none";
  }

  return { quizTypes, platformHint, dkey, shuffle, streak, rateBox, sim, migrate, RATES, defaultSettings, loadSettings, mastered, goalProgress, shouldCelebrate };
});
