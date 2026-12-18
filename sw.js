/* NAVA service worker (2026-12-17, PR load). Strategies follow Chrome's "Strategies for service worker caching":
   - app shell (page, bundle, styles, Persian strings, font, icons, small covers): versioned cache; versioned assets are
     cache-first and refreshed in the background (stale-while-revalidate); the page itself is network-first with the cached
     copy served when the network fails, answers 429/5xx, or takes longer than 4 s.
   - catalogue (data/catalog.js, not versioned): stale-while-revalidate, so a busy or offline server never blocks the start.
   - covers (same-site artwork): stale-while-revalidate in their own cache, capped at 250 files (oldest dropped first).
   - audio is never cached here: media requests, Range requests and every other site pass straight through untouched,
     so the browser streams with byte ranges as usual. Offline saves stay in NAVA's own storage as before.
   A network read that answers 429/5xx with nothing cached is tried once more after a jittered backoff (Retry-After up to
   8 s honoured). VERSION is set by tools/build.mjs. */
const VERSION = "f8d6d497";
const SHELL = "nava-shell-" + VERSION;
const DATA = "nava-data-1";
const ART = "nava-art-1", ART_MAX = 250;
const CORE = ["./", "index.html", "legal.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  const keep = [SHELL, DATA, ART];
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("nava-") && !keep.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const AUDIO = /\.(mp3|m4a|ogg|oga|opus|wav|flac|webm|aac)(\?|$)/i;
const SHELL_ASSET = /\/(css\/nava\.min\.css|js\/nava\.min\.js|js\/lazy\/[^/]+\.js|data\/i18n-fa\.json|legal\.html|js\/legal-link\.js|fonts\/[^/]+\.woff2|icons\/[^/]+|sm\/[^/]+\.webp|cursors\/[^/]+\.svg)(\?|$)/;
const ART_ASSET = /\/(covers\/[^/]+\.(jpg|jpeg|png|webp)|(art|artist|cover|portrait|mix)_[^/]+\.webp|og\.jpg)$/;
const busy = (res) => res.status === 429 || res.status >= 500;
const wait = (res, n) => { const ra = +res.headers.get("retry-after"); const ms = isFinite(ra) && ra >= 0 && ra <= 8 ? ra * 1000 : Math.min(4000, 600 * 2 ** n) * (0.5 + Math.random() * 0.5); return new Promise((r) => setTimeout(r, ms)); };
/* network read with one bounded retry on 429/5xx */
const net = (r) => fetch(r).then((res) => (busy(res) ? wait(res, 0).then(() => fetch(r)).catch(() => res) : res));
async function trim(c) { const ks = await c.keys(); for (let i = 0; i < ks.length - ART_MAX; i++) await c.delete(ks[i]); }
/* stale-while-revalidate: cached copy at once, refreshed in the background; with nothing cached, the network (with retry) */
function swr(e, name, cap) {
  const r = e.request;
  return caches.open(name).then((c) => c.match(r, { ignoreSearch: name === DATA }).then((hit) => {
    const fresh = (hit ? fetch(r) : net(r)).then((res) => {
      if (res.ok && res.type === "basic") { const copy = res.clone(); e.waitUntil(c.put(r, copy).then(() => cap && trim(c)).catch(() => {})); }
      return res;
    }).catch(() => hit || Response.error());
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  }));
}

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return;          // other sites: untouched
  if (r.destination === "audio" || r.destination === "video" || r.headers.has("range") || AUDIO.test(u.pathname)) return; // never audio; Range passes through
  if (r.mode === "navigate") {
    e.respondWith(caches.open(SHELL).then(async (c) => {
      const hit = await c.match("index.html", { ignoreSearch: true });
      const live = net(r).then((res) => { if (res.ok) { const copy = res.clone(); e.waitUntil(c.put("index.html", copy)); } return res; });
      if (!hit) return live;
      const slow = new Promise((ok) => setTimeout(() => ok(null), 4000));
      const res = await Promise.race([live.catch(() => null), slow]);
      if (res && res.ok) return res;
      e.waitUntil(live.catch(() => {}));
      return hit;
    }));
    return;
  }
  if (/\/data\/catalog\.js$/.test(u.pathname)) { e.respondWith(swr(e, DATA)); return; }
  if (SHELL_ASSET.test(u.pathname)) { e.respondWith(swr(e, SHELL)); return; }
  if (ART_ASSET.test(u.pathname)) { e.respondWith(swr(e, ART, true)); return; }
});
