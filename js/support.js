/* Word Up — supporter perks (cosmetic only). Shared by the browser (window.Support) and Node tests.
   Honour system: the student pays by PromptPay, taps "โอนแล้ว", and the perks unlock. No server.
   To add a theme or a climber, add one entry below (and for a theme, nothing else: the CSS reads these colours). */
(function (root, f) { typeof module === "object" && module.exports ? module.exports = f() : root.Support = f(); })(this, function () {
  // Owner settings. After saving your bank's "QR รับเงิน" image as icons/promptpay.png, set qrReady: true
  // and bump CACHE in sw.js, or installed apps keep showing the sample QR.
  const SUPPORT = { qrReady: false, qr: "./icons/promptpay.png", amount: 39 };

  const PERKS = {
    // color: buttons and header · deep: button shadow · dark: text accent in dark mode
    themes: [
      { id: "default", name: "น้ำเงิน", color: "#2747d6", deep: "#1b34a8", dark: "#a9bbff" },
      { id: "sakura", name: "ชมพูซากุระ", color: "#c2336d", deep: "#8f1f4d", dark: "#ffa3c7" },
      { id: "mint", name: "เขียวมิ้นต์", color: "#08745c", deep: "#05523f", dark: "#7fe3c6" },
      { id: "grape", name: "ม่วงองุ่น", color: "#6d3fcf", deep: "#4c2696", dark: "#c7b1ff" },
      { id: "gold", name: "ทอง", color: "#8a5e00", deep: "#5e4000", dark: "#ffd77a" }
    ],
    climbers: ["🧗", "🐱", "🦊", "🐼", "🤖", "🦄"]
  };

  const dkey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const defaults = () => ({ supporter: false, since: null, theme: "default", climber: PERKS.climbers[0], frame: false });
  const valid = {
    theme: v => PERKS.themes.some(t => t.id === v),
    climber: v => PERKS.climbers.includes(v),
    frame: v => typeof v === "boolean"
  };

  function loadPerks(raw) {
    const p = defaults(); let s;
    try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!s || typeof s !== "object" || Array.isArray(s) || s.supporter !== true) return p;
    p.supporter = true;
    p.since = typeof s.since === "string" ? s.since : null;
    for (const k of Object.keys(valid)) if (valid[k](s[k])) p[k] = s[k];
    return p;
  }
  function unlock(p, today = new Date()) {
    if (!p.supporter) { p.supporter = true; p.since = dkey(today); }
    return p;
  }
  // Applies one perk choice; false (and no change) if locked or not a known value.
  function choose(p, kind, value) {
    if (!p.supporter || !valid[kind] || !valid[kind](value)) return false;
    p[kind] = value; return true;
  }
  const themeOf = p => PERKS.themes.find(t => t.id === p.theme) || PERKS.themes[0];

  return { SUPPORT, PERKS, loadPerks, unlock, choose, themeOf };
});
