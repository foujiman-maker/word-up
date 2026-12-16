/* Word Up service worker — caches the app so it opens offline.
   To ship an update: change CACHE (e.g. "wordup-v2") and upload the files again.
   Installed apps then show "มีเวอร์ชันใหม่ · แตะเพื่ออัปเดต" and switch only when tapped. */
const CACHE = "wordup-v52";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./js/csv.js",
  "./data/words.csv",
  "./data/lessons.csv",
  "./data/phones.json",
  "./data/phrases.csv",
  "./js/search.js",
  "./js/core.js",
  "./js/sfx.js",
  "./js/share.js",
  "./js/pwa.js",
  "./js/support.js",
  "./js/online.js",
  "./js/app.js",
  "./icons/favicon-64.png",
  "./icons/mark.png",
  "./icons/cat/paper-plain.webp",
  "./icons/cat/paper-headband.webp",
  "./icons/cat/paper-pencil.webp",
  "./icons/cat/paper-glasses.webp",
  "./icons/cat/paper-scarf.webp",
  "./icons/cat/paper-cap.webp",
  "./icons/cat/paper-medal.webp",
  "./icons/cat/paper-cape.webp",
  "./icons/cat/paper-crown.webp",
  "./icons/cat/notebook-plain.webp",
  "./icons/cat/notebook-headband.webp",
  "./icons/cat/notebook-pencil.webp",
  "./icons/cat/notebook-glasses.webp",
  "./icons/cat/notebook-scarf.webp",
  "./icons/cat/notebook-cap.webp",
  "./icons/cat/notebook-medal.webp",
  "./icons/cat/notebook-cape.webp",
  "./icons/cat/notebook-crown.webp",
  "./icons/cat/book-plain.webp",
  "./icons/cat/book-headband.webp",
  "./icons/cat/book-pencil.webp",
  "./icons/cat/book-glasses.webp",
  "./icons/cat/book-scarf.webp",
  "./icons/cat/book-cap.webp",
  "./icons/cat/book-medal.webp",
  "./icons/cat/book-cape.webp",
  "./icons/cat/book-crown.webp",
  "./icons/cat/golden-plain.webp",
  "./icons/cat/golden-headband.webp",
  "./icons/cat/golden-pencil.webp",
  "./icons/cat/golden-glasses.webp",
  "./icons/cat/golden-scarf.webp",
  "./icons/cat/golden-cap.webp",
  "./icons/cat/golden-medal.webp",
  "./icons/cat/golden-cape.webp",
  "./icons/cat/golden-crown.webp",
  "./icons/gear-headband.webp",
  "./icons/gear-pencil.webp",
  "./icons/gear-glasses.webp",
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
