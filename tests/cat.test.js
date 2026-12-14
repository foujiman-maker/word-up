// The cat mascot: a picture for every stage, plain and with each item, saved for offline use.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../js/core.js");

const root = path.join(__dirname, "..");

test("every stage has a cat picture, plain and with each item, precached", () => {
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  for (const s of C.STAGES) for (const item of ["plain", ...C.GEAR.map(g => g.id)]) {
    const file = `icons/cat/${s.id}-${item}.webp`;
    assert.ok(fs.existsSync(path.join(root, file)), file + " exists");
    assert.ok(sw.includes(`"./${file}"`), file + " is precached");
  }
});
