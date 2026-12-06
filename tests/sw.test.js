// Runs sw.js against fake browser APIs (caches, fetch, events) to check its offline and update behavior.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const ORIGIN = "https://example.github.io/wordup/";

function makeEnv({ online = true } = {}) {
  const stores = new Map(); // cache name -> Map(url -> body)
  const listeners = {};
  const calls = { skipWaiting: 0, claim: 0, fetched: [] };
  const addAllArgs = [];
  const abs = u => new URL(typeof u === "string" ? u : u.url, ORIGIN).href;
  const cacheObj = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      addAll: async urls => { addAllArgs.push(...urls); for (const u of urls) m.set(abs(u), "body:" + abs(u)); },
      put: async (req, res) => { m.set(abs(req), res.body); },
      match: async req => m.has(abs(req)) ? { body: m.get(abs(req)), fromCache: true } : undefined,
      keys: async () => [...m.keys()].map(url => ({ url }))
    };
  };
  const caches = {
    open: async n => cacheObj(n),
    keys: async () => [...stores.keys()],
    delete: async n => stores.delete(n),
    match: async (req, opts) => {
      let key = abs(req);
      if (opts && opts.ignoreSearch) key = key.split("?")[0];
      for (const m of stores.values()) if (m.has(key)) return { body: m.get(key), fromCache: true };
      return undefined;
    }
  };
  const fetch = async req => {
    calls.fetched.push(abs(req));
    if (!online) throw new TypeError("offline");
    return { ok: true, type: "basic", body: "net:" + abs(req), clone() { return this; } };
  };
  const self = {
    addEventListener: (t, fn) => { listeners[t] = fn; },
    skipWaiting: () => { calls.skipWaiting++; },
    clients: { claim: async () => { calls.claim++; } }
  };
  class Request { constructor(u, o = {}) { this.url = abs(u); this.cache = o.cache; this.method = "GET"; } }
  const ctx = { self, caches, fetch, URL, Request, Promise, Response: { error: () => ({ error: true }) }, location: new URL(ORIGIN) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), ctx);
  const fire = async (type, extra = {}) => {
    let waited, responded;
    const ev = Object.assign({ waitUntil: p => { waited = p; }, respondWith: p => { responded = p; } }, extra);
    listeners[type](ev);
    if (waited) await waited;
    return responded ? await responded : undefined;
  };
  const req = (u, mode = "no-cors") => ({ url: new URL(u, ORIGIN).href, method: "GET", mode });
  return { stores, calls, fire, req, ctx, addAllArgs, setOnline: v => { online = v; } };
}

test("every file in ASSETS exists on disk", () => {
  const env = makeEnv();
  const assets = vm.runInContext("ASSETS", env.ctx);
  for (const a of assets) {
    if (a === "./") continue;
    assert.ok(fs.existsSync(path.join(ROOT, a)), a + " is missing");
  }
});

test("index.html loads every script that sw.js caches", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const env = makeEnv();
  const assets = vm.runInContext("ASSETS", env.ctx);
  for (const s of html.match(/src="\.\/js\/[^"]+"/g)) assert.ok(assets.includes(s.slice(5, -1)), s);
});

test("install caches the app shell and does not take over immediately", async () => {
  const env = makeEnv();
  await env.fire("install");
  const c = env.stores.get(vm.runInContext("CACHE", env.ctx));
  assert.ok(c.has(ORIGIN + "index.html"));
  assert.ok(c.has(ORIGIN + "js/app.js"));
  assert.equal(env.calls.skipWaiting, 0);
});

test("the 'skip' message activates a waiting update", async () => {
  const env = makeEnv();
  await env.fire("message", { data: "skip" });
  assert.equal(env.calls.skipWaiting, 1);
  await env.fire("message", { data: "other" });
  assert.equal(env.calls.skipWaiting, 1);
});

test("activate removes old Word Up caches only and claims clients", async () => {
  const env = makeEnv();
  env.stores.set("wordup-v0", new Map());
  env.stores.set("someone-else", new Map());
  await env.fire("install");
  await env.fire("activate");
  assert.deepEqual([...env.stores.keys()].sort(), ["someone-else", vm.runInContext("CACHE", env.ctx)].sort());
  assert.equal(env.calls.claim, 1);
});

test("app files are served from cache without touching the network", async () => {
  const env = makeEnv();
  await env.fire("install");
  env.calls.fetched.length = 0;
  const r = await env.fire("fetch", { request: env.req("js/core.js") });
  assert.equal(r.fromCache, true);
  assert.equal(env.calls.fetched.length, 0);
});

test("opening the app offline falls back to the cached page", async () => {
  const env = makeEnv();
  await env.fire("install");
  env.setOnline(false);
  const r = await env.fire("fetch", { request: env.req("?utm=line", "navigate") });
  assert.ok(r && r.fromCache, "navigation should be answered from cache");
  const r2 = await env.fire("fetch", { request: env.req("some/deep/link", "navigate") });
  assert.ok(r2 && r2.fromCache, "unknown page offline should get index.html");
});

test("Google Fonts are cached after the first online visit and used offline", async () => {
  const env = makeEnv();
  await env.fire("install");
  const font = { url: "https://fonts.gstatic.com/s/mitr/v1/a.woff2", method: "GET", mode: "cors" };
  await env.fire("fetch", { request: font });
  await new Promise(r => setTimeout(r, 0));
  env.setOnline(false);
  const r = await env.fire("fetch", { request: font });
  assert.ok(r && r.fromCache);
});

test("install bypasses the browser's HTTP cache so a new version never stores old files", async () => {
  const env = makeEnv();
  await env.fire("install");
  assert.ok(env.addAllArgs.length > 0);
  for (const r of env.addAllArgs) assert.equal(r && r.cache, "reload", "asset requested without cache:'reload': " + (r.url || r));
});

test("the support page works offline: support.js and the PromptPay QR are cached", () => {
  const env = makeEnv();
  const assets = vm.runInContext("ASSETS", env.ctx);
  assert.ok(assets.includes("./js/support.js"));
  assert.ok(assets.includes("./icons/promptpay.png"));
  assert.ok(fs.readFileSync(path.join(ROOT, "index.html"), "utf8").includes('src="./js/support.js"'));
});
