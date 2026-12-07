// The leaderboard server's web layer: routes, CORS, admin password, bad requests.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fakeD1 } = require("./helpers/fake-d1.cjs");

let W, Entry;
test.before(async () => { W = await import("../worker/src/handler.js"); Entry = await import("../worker/src/index.js"); });
const env = () => ({ DB: fakeD1(), ADMIN_PASSWORD: "pw", IP_SALT: "s" });
const call = (e, method, path, body, headers = {}) => W.handle(new Request("https://api.test" + path, {
  method, headers: Object.assign({ "content-type": "application/json", "CF-Connecting-IP": "1.2.3.4" }, headers),
  body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
}), e);
const dev = "dev-aaaaaaaaaaaaaaaa";

test("CORS preflight and headers on every reply", async () => {
  const e = env();
  const pre = await call(e, "OPTIONS", "/api/run/start");
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), "*");
  assert.match(pre.headers.get("access-control-allow-headers"), /x-admin-password/);
  const b = await call(e, "GET", "/api/board?device=" + dev);
  assert.equal(b.headers.get("access-control-allow-origin"), "*");
  assert.equal(b.headers.get("content-type"), "application/json; charset=utf-8");
});

test("a whole short run over HTTP", async () => {
  const e = env();
  const s = await call(e, "POST", "/api/run/start", { device: dev, nick: "Ploy", voice: true, climber: "🐼" });
  assert.equal(s.status, 200);
  const { run } = await s.json();
  const st = JSON.parse(await e.DB.prepare("SELECT state FROM runs WHERE id = ?").bind(run).first("state"));
  const a = await (await call(e, "POST", "/api/run/answer", { device: dev, run, choice: st.cur.answer })).json();
  assert.equal(a.ok, true); assert.equal(a.step, 1);
  const n = await call(e, "POST", "/api/run/next", { device: dev, run });
  assert.equal(n.status, 200); assert.ok((await n.json()).question.labels);
  const board = await (await call(e, "GET", "/api/board?device=" + dev)).json();
  assert.deepEqual(board.top.map(r => [r.name, r.best, r.climber]), [["Ploy", 1, "🐼"]]);
});

test("name change route", async () => {
  const e = env();
  assert.equal((await call(e, "POST", "/api/name", { device: dev, nick: "Ploy" })).status, 403);   // play a ranked climb first
  await call(e, "POST", "/api/run/start", { device: dev, nick: "Ploy" });
  const r = await call(e, "POST", "/api/name", { device: dev, nick: "Ploy" });
  assert.equal(r.status, 200); assert.equal((await r.json()).name, "Ploy");
});

test("admin needs the password", async () => {
  const e = env();
  assert.equal((await call(e, "GET", "/api/admin/list")).status, 401);
  assert.equal((await call(e, "GET", "/api/admin/list", undefined, { "x-admin-password": "nope" })).status, 401);
  const ok = await call(e, "GET", "/api/admin/list", undefined, { "x-admin-password": "pw" });
  assert.equal(ok.status, 200); assert.ok(Array.isArray((await ok.json()).rows));
  assert.equal((await call(e, "POST", "/api/admin/ban", { name: "Bad" }, { "x-admin-password": "pw" })).status, 200);
  // no password configured: admin is closed
  const e2 = Object.assign(env(), { ADMIN_PASSWORD: "" });
  assert.equal((await call(e2, "GET", "/api/admin/list", undefined, { "x-admin-password": "" })).status, 401);
});

test("bad requests get clear errors, not crashes", async () => {
  const e = env();
  assert.equal((await call(e, "POST", "/api/run/start", "{oops")).status, 400);
  assert.equal((await call(e, "POST", "/api/run/start", "x".repeat(5000))).status, 413);
  assert.equal((await call(e, "GET", "/api/run/start")).status, 405);
  assert.equal((await call(e, "GET", "/nope")).status, 404);
  const r = await call(e, "POST", "/api/run/answer", { device: dev, run: "x", choice: 0 });
  assert.equal(r.status, 404); assert.equal((await r.json()).error, "no_run");
});

test("Turnstile is checked when a secret is set", async () => {
  const e = Object.assign(env(), { TURNSTILE_SECRET: "sec" });
  const seen = [];
  const fakeFetch = async (url, init) => { seen.push([url, init.body.get("response"), init.body.get("remoteip")]); return new Response(JSON.stringify({ success: init.body.get("response") === "good" })); };
  const bad = await W.handle(new Request("https://api.test/api/run/start", { method: "POST", headers: { "CF-Connecting-IP": "1.2.3.4" }, body: JSON.stringify({ device: dev, nick: "Ploy", turnstile: "bad" }) }), e, { fetch: fakeFetch });
  assert.equal(bad.status, 403);
  const good = await W.handle(new Request("https://api.test/api/run/start", { method: "POST", headers: { "CF-Connecting-IP": "1.2.3.4" }, body: JSON.stringify({ device: dev, nick: "Ploy", turnstile: "good" }) }), e, { fetch: fakeFetch });
  assert.equal(good.status, 200);
  assert.deepEqual(seen[0], ["https://challenges.cloudflare.com/turnstile/v0/siteverify", "bad", "1.2.3.4"]);
});

test("the Worker entry exports only its handlers, and the daily cron cleans up", async () => {
  assert.deepEqual(Object.keys(Entry).sort(), ["default"]);
  assert.equal(typeof Entry.default.fetch, "function");
  const e = env();
  await call(e, "POST", "/api/run/start", { device: dev, nick: "Ploy" });
  e.DB.raw.exec("UPDATE rate SET hour = 1; UPDATE runs SET created_at = 1");
  let waited = null;
  await Entry.default.scheduled({}, e, { waitUntil: p => { waited = p; } });
  await waited;
  assert.equal(await e.DB.prepare("SELECT COUNT(*) AS n FROM rate").first("n"), 0);
  assert.equal(await e.DB.prepare("SELECT COUNT(*) AS n FROM runs").first("n"), 0);
});
