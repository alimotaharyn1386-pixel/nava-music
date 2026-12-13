/* NAVA service worker: caches the app shell only (page, bundle, styles, Persian strings, catalogue, font, icons and
   the small cover copies) so NAVA opens offline and sketches and imports still play. It never caches audio: media
   requests, range requests and every other site pass straight through. VERSION is set by tools/build.mjs. */
const VERSION = "9348ad68";
const SHELL = "nava-shell-" + VERSION;
const CORE = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("nava-shell-") && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const AUDIO = /\.(mp3|m4a|ogg|oga|opus|wav|flac|webm|aac)(\?|$)/i;
const SHELL_ASSET = /\/(css\/nava\.min\.css|js\/nava\.min\.js|js\/lazy\/[^/]+\.js|data\/i18n-fa\.json|data\/taxonomy\.json|fonts\/[^/]+\.woff2|icons\/[^/]+|sm\/[^/]+\.webp|cursors\/[^/]+\.svg)(\?|$)/;

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;          // other sites: untouched
  if (r.destination === "audio" || r.destination === "video" || r.headers.has("range") || AUDIO.test(u.pathname)) return; // never audio
  if (r.mode === "navigate") {                                                // the page: network first, cached copy offline
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put("index.html", copy)); } return res; })
      .catch(() => caches.match("index.html", { ignoreSearch: true })));
    return;
  }
  if (/\/data\/catalog\.js$/.test(u.pathname)) {                               // the weekly catalogue is not versioned: network first
    e.respondWith(fetch(r).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(r, copy)); } return res; })
      .catch(() => caches.match(r)));
    return;
  }
  if (!SHELL_ASSET.test(u.pathname)) return;
  e.respondWith(caches.open(SHELL).then((c) => c.match(r).then((hit) => {      // versioned assets: cache, refreshed in the background
    const net = fetch(r).then((res) => { if (res.ok && res.type === "basic") c.put(r, res.clone()); return res; }).catch(() => hit || Response.error());
    return hit || net;
  })));
});
