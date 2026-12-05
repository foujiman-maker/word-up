// registerSW must only reload after the student taps the update banner.
const test = require("node:test");
const assert = require("node:assert/strict");
const { registerSW } = require("../js/pwa.js");

function fakeContainer({ controller = null } = {}) {
  const listeners = {};
  const reg = { waiting: null, installing: null, listeners: {}, addEventListener(t, f) { this.listeners[t] = f; }, update() {} };
  const sw = {
    controller,
    register: async () => reg,
    addEventListener: (t, f) => { listeners[t] = f; }
  };
  return { sw, reg, fireControllerChange: () => listeners.controllerchange && listeners.controllerchange() };
}
const tick = () => new Promise(r => setTimeout(r, 0));

test("first visit: claim() fires controllerchange but the page does not reload", async () => {
  const c = fakeContainer({ controller: null });
  let reloads = 0;
  registerSW({ serviceWorker: c.sw, onUpdate: () => {}, reload: () => reloads++ });
  await tick();
  c.sw.controller = {}; c.fireControllerChange();
  assert.equal(reloads, 0);
});

test("a waiting update is offered, and the page reloads only after the student accepts", async () => {
  const c = fakeContainer({ controller: {} });
  const posted = [];
  c.reg.waiting = { postMessage: m => posted.push(m) };
  let accept = null, reloads = 0;
  registerSW({ serviceWorker: c.sw, onUpdate: a => { accept = a; }, reload: () => reloads++ });
  await tick();
  assert.equal(typeof accept, "function");
  c.fireControllerChange();
  assert.equal(reloads, 0, "no reload before the tap");
  accept();
  assert.deepEqual(posted, ["skip"]);
  c.fireControllerChange(); c.fireControllerChange();
  assert.equal(reloads, 1, "exactly one reload after the tap");
});

test("an update found later is offered once it has installed", async () => {
  const c = fakeContainer({ controller: {} });
  let offered = 0;
  registerSW({ serviceWorker: c.sw, onUpdate: () => offered++, reload: () => {} });
  await tick();
  const w = { state: "installing", l: {}, addEventListener(t, f) { this.l[t] = f; }, postMessage() {} };
  c.reg.installing = w; c.reg.listeners.updatefound();
  w.state = "installed"; w.l.statechange();
  assert.equal(offered, 1);
});
