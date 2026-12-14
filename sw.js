/* Word Up service worker — caches the app so it opens offline.
   To ship an update: change CACHE (e.g. "wordup-v2") and upload the files again.
   Installed apps then show "มีเวอร์ชันใหม่ · แตะเพื่ออัปเดต" and switch only when tapped. */
const CACHE = "wordup-v46";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./js/csv.js",
  "./data/words.csv",
  "./data/lessons.csv",
  "./data/phones.json",
  "./data/phrases.csv",
  "./js/core.js",
  "./js/sfx.js",
  "./js/share.js",
  "./js/pwa.js",
  "./js/support.js",
  "./js/online.js",
  "./js/app.js",
  "./icons/favicon-64.png",
  "./icons/mark.png",
  "./icons/dressed/paper-glasses.png",
  "./icons/dressed/paper-scarf.png",
  "./icons/dressed/notebook-glasses.png",
  "./icons/dressed/notebook-scarf.png",
  "./icons/dressed/book-glasses.png",
  "./icons/dressed/book-scarf.png",
  "./icons/dressed/golden-glasses.png",
  "./icons/dressed/golden-scarf.png",
  "./icons/dressed/paper-cape.png",
  "./icons/dressed/notebook-cape.png",
  "./icons/dressed/book-cape.png",
  "./icons/dressed/golden-cape.png",
  "./icons/climber.webp",
  "./icons/stage-notebook.webp",
  "./icons/stage-book.webp",
  "./icons/stage-golden.webp",
  "./icons/gear-headband.webp",
  "./icons/gear-pencil.webp",
  "./icons/gear-glasses.webp",
  "./icons/gear-scarf.webp",
  "./icons/gear-cap.webp",
  "./icons/gear-medal.webp",
  "./icons/gear-crown.webp",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/promptpay.png"
];
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", e => {
  // cache: "reload" skips the browser HTTP cache, so a new version never stores old files
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))));
  // no skipWaiting(): a new version waits until the student taps the update banner
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("wordup-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", e => { if (e.data === "skip") self.skipWaiting(); });

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Google Fonts: serve from cache, refresh in the background
  if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  if (url.origin !== location.origin) return;

  // Recorded voice clips: straight from the network (browser cache). Media requests ask for byte ranges, which a
  // cached whole file can't answer on Safari; offline, the app reads the word with the device voice instead.
  if (url.pathname.includes("/data/audio/") && url.pathname.endsWith(".mp3")) return;

  // App files: cache first; page navigations fall back to the cached index when offline
  e.respondWith(
    caches.match(req, { ignoreSearch: req.mode === "navigate" }).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => req.mode === "navigate" ? caches.match("./index.html") : Response.error()))
  );
});
