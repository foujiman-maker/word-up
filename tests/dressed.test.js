// Gear that has its own full-body art: every stage needs its picture, saved for offline use.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("glasses, scarf and backpack have dressed art for every stage, precached", () => {
  const list = read("js/app.js").match(/const DRESSED = (\[[^\]]*\]);/);
  assert.ok(list, "app.js lists the dressed gear");
  const ids = JSON.parse(list[1]);
  assert.deepStrictEqual(ids, ["glasses", "scarf", "cape"]);
  const sw = read("sw.js");
  for (const stage of ["paper", "notebook", "book", "golden"]) for (const id of ids) {
    const file = `icons/dressed/${stage}-${id}.png`;
    assert.ok(fs.existsSync(path.join(__dirname, "..", file)), file + " exists");
    assert.ok(sw.includes(`"./${file}"`), file + " is precached");
  }
});
