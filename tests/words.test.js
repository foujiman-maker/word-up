const test = require("node:test");
const assert = require("node:assert/strict");
const { CATS, W } = require("../js/words.js");

test("there are 40 words with ids 0-39", () => {
  assert.equal(W.length, 40);
  W.forEach((w, i) => assert.equal(w.id, i));
});
test("every word has an emoji, and emoji are unique", () => {
  W.forEach(w => assert.ok(w.emo && w.emo.length > 0, w.en));
  assert.equal(new Set(W.map(w => w.emo)).size, 40);
});
test("every word belongs to a known category", () => {
  W.forEach(w => assert.ok(CATS[w.cat], w.en));
});
