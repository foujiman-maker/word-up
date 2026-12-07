const test = require("node:test");
const assert = require("node:assert/strict");
const O = require("../js/online.js");

const memStore = () => { const m = {}; return { getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); } }; };

test("deviceId is created once, random, and kept", () => {
  const s = memStore();
  const a = O.deviceId(s), b = O.deviceId(s);
  assert.equal(a, b); assert.match(a, /^wu-[0-9a-f]{32}$/);
  assert.notEqual(O.deviceId(memStore()), a);
  // broken stored value gets replaced
  const t = memStore(); t.setItem("wordup-device", "x");
  assert.match(O.deviceId(t), /^wu-[0-9a-f]{32}$/);
});

test("client posts JSON and returns status + body", async () => {
  const calls = [];
  const fetch = async (url, init) => { calls.push([url, init.method, init.body && JSON.parse(init.body)]); return new Response(JSON.stringify({ run: "r1" }), { status: 200 }); };
  const c = O.client({ base: "https://api.test/", fetch });
  const r = await c.start({ device: "d", nick: "Ploy" });
  assert.deepEqual(r, { ok: true, status: 200, body: { run: "r1" } });
  assert.deepEqual(calls[0], ["https://api.test/api/run/start", "POST", { device: "d", nick: "Ploy" }]);
  await c.board("d e");
  assert.equal(calls[1][0], "https://api.test/api/board?device=d%20e"); assert.equal(calls[1][1], "GET");
});

test("client turns network failures and timeouts into {offline: true}", async () => {
  const down = O.client({ base: "https://api.test", fetch: async () => { throw new TypeError("Failed to fetch"); } });
  assert.deepEqual(await down.next({}), { ok: false, offline: true, status: 0, body: {} });
  const slow = O.client({ base: "https://api.test", timeout: 30, fetch: (u, i) => new Promise((_, rej) => i.signal.addEventListener("abort", () => rej(new Error("abort")))) });
  assert.equal((await slow.next({})).offline, true);
  const bad = O.client({ base: "https://api.test", fetch: async () => new Response("not json", { status: 500 }) });
  assert.deepEqual(await bad.next({}), { ok: false, status: 500, body: {} });
});

test("errorText has a Thai message for every server error", () => {
  for (const code of ["name_taken", "name_rude", "name_length", "name_chars", "name_banned", "rename_wait", "banned", "turnstile", "too_many", "over", "no_run", "server", "offline"])
    assert.ok(O.errorText(code) && !/undefined/.test(O.errorText(code)), code);
  assert.ok(O.errorText("weird_unknown"));
});

test("runMemory keeps the open ranked run id across a reload, and forgets it", () => {
  const s = memStore(), m = O.runMemory(s);
  assert.equal(m.get(), null);
  m.set("3f2c-run");
  assert.equal(O.runMemory(s).get(), "3f2c-run");   // a new page load sees it
  m.clear();
  assert.equal(m.get(), null);
  s.setItem("wordup-ranked-run", "x".repeat(65));     // junk is ignored
  assert.equal(m.get(), null);
  assert.equal(O.runMemory({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } }).get(), null);
});

test("busy, no_question and bad_input have their own Thai text", () => {
  for (const c of ["busy", "no_question", "bad_input", "play_first"]) assert.notEqual(O.errorText(c), O.errorText("weird_unknown"), c);
});
