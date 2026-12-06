const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../js/support.js");

const day = new Date(2026, 11, 6);

test("loadPerks gives defaults for missing or broken saves", () => {
  const d = { supporter: false, since: null, theme: "default", climber: "🧗", frame: false };
  assert.deepEqual(S.loadPerks(null), d);
  assert.deepEqual(S.loadPerks("{oops"), d);
  assert.deepEqual(S.loadPerks("[1,2]"), d);
  assert.deepEqual(S.loadPerks(JSON.stringify({ supporter: "yes", theme: 5, climber: "💣", frame: 1 })), d);
});

test("loadPerks keeps valid choices only for supporters", () => {
  const ok = S.loadPerks(JSON.stringify({ supporter: true, since: "2026-12-06", theme: "mint", climber: "🦊", frame: true }));
  assert.deepEqual(ok, { supporter: true, since: "2026-12-06", theme: "mint", climber: "🦊", frame: true });
  // a tampered save that picked perks without unlocking gets defaults
  const sneaky = S.loadPerks(JSON.stringify({ supporter: false, theme: "mint", climber: "🦊", frame: true }));
  assert.equal(sneaky.theme, "default"); assert.equal(sneaky.climber, "🧗"); assert.equal(sneaky.frame, false);
});

test("unlock marks the supporter once and keeps the first date", () => {
  const p = S.loadPerks(null);
  S.unlock(p, day);
  assert.equal(p.supporter, true); assert.equal(p.since, "2026-12-06");
  S.unlock(p, new Date(2027, 0, 1));
  assert.equal(p.since, "2026-12-06");
});

test("choose refuses perks before unlocking and unknown values", () => {
  const p = S.loadPerks(null);
  assert.equal(S.choose(p, "theme", "mint"), false);
  assert.equal(p.theme, "default");
  S.unlock(p, day);
  assert.equal(S.choose(p, "theme", "mint"), true); assert.equal(p.theme, "mint");
  assert.equal(S.choose(p, "theme", "neon"), false); assert.equal(p.theme, "mint");
  assert.equal(S.choose(p, "climber", "🦄"), true); assert.equal(p.climber, "🦄");
  assert.equal(S.choose(p, "climber", "💣"), false);
  assert.equal(S.choose(p, "frame", true), true); assert.equal(p.frame, true);
  assert.equal(S.choose(p, "frame", "yes"), false);
  assert.equal(S.choose(p, "supporter", false), false); assert.equal(p.supporter, true);
});

test("catalogue has the five themes and six climbers from the design", () => {
  assert.deepEqual(S.PERKS.themes.map(t => t.id), ["default", "sakura", "mint", "grape", "gold"]);
  assert.deepEqual(S.PERKS.climbers, ["🧗", "🐱", "🦊", "🐼", "🤖", "🦄"]);
  S.PERKS.themes.forEach(t => { assert.match(t.color, /^#[0-9a-f]{6}$/i); assert.ok(t.name); });
  assert.equal("amount" in S.SUPPORT, false, "no suggested amount: any amount is welcome");
});

// WCAG contrast ratio between two #rrggbb colours
function contrast(a, b) {
  const lum = h => { const [r, g, bl] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
test("every theme keeps white button text and accent text readable (4.5:1)", () => {
  for (const t of S.PERKS.themes) {
    assert.ok(contrast("#ffffff", t.color) >= 4.5, `${t.id}: white on ${t.color} = ${contrast("#ffffff", t.color).toFixed(2)}`);
    assert.ok(contrast("#f4f6fb", t.color) >= 4.5, `${t.id}: accent on page = ${contrast("#f4f6fb", t.color).toFixed(2)}`);
    assert.ok(contrast("#18214a", t.dark) >= 4.5, `${t.id}: dark accent on card`);
  }
});
