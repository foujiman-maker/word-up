/* Word Up — service worker registration. The page reloads only after the student accepts an update. */
(function (root, f) { typeof module === "object" && module.exports ? module.exports = f() : root.Pwa = f(); })(this, function () {
  // serviceWorker: navigator.serviceWorker; onUpdate(accept): show the banner, call accept() on tap; reload(): reload the page
  function registerSW({ serviceWorker, onUpdate, reload }) {
    let accepted = false, reloaded = false;
    const offer = worker => onUpdate(() => { accepted = true; worker.postMessage("skip"); });

    // First visit: clients.claim() also fires controllerchange — that must not reload.
    serviceWorker.addEventListener("controllerchange", () => {
      if (accepted && !reloaded) { reloaded = true; reload(); }
    });

    return serviceWorker.register("./sw.js").then(reg => {
      if (reg.waiting && serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener("statechange", () => {
          if (w.state === "installed" && serviceWorker.controller) offer(w);
        });
      });
      return reg;
    }).catch(() => null); // offline support unavailable in this browser
  }
  return { registerSW };
});
