// Static checks on index.html for things a phone user (or screen reader) feels.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const html = fs.readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8");

// min-height (px) declared in the first rule that starts with this exact selector
function minHeight(selector) {
  const start = html.indexOf(selector + "{");
  if (start < 0) return 0;
  const rule = html.slice(start, html.indexOf("}", start));
  const m = /min-height:(\d+)px/.exec(rule);
  return m ? Number(m[1]) : 0;
}

test("the page has exactly one h1 (the app name)", () => {
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  assert.ok(html.includes('<h1 class="brand">'));
});

test("buttons a thumb must hit are at least 44px tall", () => {
  for (const sel of [".icon-btn", ".chip", ".skip-btn"]) assert.ok(minHeight(sel) >= 44, sel + " is " + minHeight(sel));
  assert.ok(html.includes(".icon-btn{min-height:44px;width:44px;"));
});
