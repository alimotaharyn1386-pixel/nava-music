/* NAVA — live open catalogue (2026-12-13). The site talks to the sources directly from the browser:
   Audius (official API) for Persian rap and Persian music, Openverse (Jamendo, Creative Commons) for the other shelves.
   On every visit it reads the newest tracks; "Show all" pages keep loading more as you scroll, with no fixed cap;
   search also asks the sources. Each track is checked before it shows: Persian, the uploader's own work, a cover that loads.
   data/catalog.js (rebuilt weekly by a GitHub Action) is the fallback when a source is slow or unreachable. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a);
  const APP = "NAVA";
  const D = () => NV.data;

  /* ---------- the same rules as tools/fetch_catalog.py ---------- */
  const BAD = /remix|ریمیکس|cover|کاور|bootleg|leak|mashup|type ?beat|\(feat|ft\.|full album|unreleased|official (audio|video)|tataloo|tatalu|\byas\b|hichkas|sorena|pishro|shayea|zedbazi|sepehr khalse|justina|roody|ho3ein|bahram|shajarian|googoosh|\bebi\b|dariush|moein|hayedeh|chavoshi|homayoun|sirvan|mohsen yeganeh|ehaam|xaniar|tohi|eminem|drake|kendrick|travis scott|kanye|tupac|2pac/i;
  const FA = /[پچژگ]|[\u0600-\u06FF].*[یک]/;
  const IR = /farsi|persian|iran|tehran|shiraz|isfahan|esfahan|mashhad|tabriz|karaj|ahvaz|kurdish|ایران|فارسی/i;
  const AGG = /newest|oldest|best of|top ?\d|hits|collection|archive|playlist|music ?(world|land|box)|songs?$|موزیک|آهنگ|بهترین/i;
  const RIP = /\b(320|128|256)\b|kbps|mp3|اجرای|اجراي|آهنگ زیبا|ورژن|نسخه|ft\b|feat|فیت|\(.*-.*\)/i;
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, "");
  const clean = (s, n) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, n || 400);
  function persian(t, u) {
    const who = [u.name, u.handle, u.bio, u.location].join(" ");
    return FA.test(t.title || "") || FA.test(who) || IR.test(who) || (IR.test(t.title || "") && FA.test(String(t.tags || "")));
  }
  function ownWork(t, u) {
    if (AGG.test(u.name || "") || AGG.test(u.handle || "")) return false;
    if (/remix|ریمیکس|هوش مصنوعی|\bai music\b|\bsuno\b|\budio\b/i.test((u.name || "") + " " + (u.bio || ""))) return false;
    if (["Podcasts", "Audiobooks", "Spoken Word", "Comedy"].includes(t.genre)) return false;
    const title = t.title || "";
    if (RIP.test(title) || (title.match(/-/g) || []).length >= 3) return false;
    const m = /^\s*([^\-–—]{2,40})\s[-–—]\s/.exec(title);
    if (m) { const a = norm(m[1]), me = [norm(u.name), norm(u.handle)].filter(Boolean); if (a && !me.some((x) => a.includes(x) || x.includes(a))) return false; }
    return true;
  }
  const isRap = (g) => /hip-?hop|rap|trap|drill/i.test(g || "");

  function fromAudius(t, cat) {
    if (!t || !t.is_streamable || t.is_stream_gated || t.is_unlisted) return null;
    const art = t.artwork || {}, cover = art["480x480"];
    if (!cover) return null;
    if ((t.duration || 0) < 60 || (t.duration || 0) > 900) return null;
    if (t.remix_of && (t.remix_of.tracks || []).length) return null;
    if (BAD.test(t.title || "") || BAD.test(t.orig_filename || "")) return null;
    const u = t.user || {};
    if (!persian(t, u) || !ownWork(t, u)) return null;
    const rap = isRap(t.genre);
    if (cat === "persian-rap" && !rap) return null;
    if (cat === "persian" && rap) return null;
    const pic = (u.profile_picture || {})["480x480"] || cover;
    const ab = t.album_backlink && t.album_backlink.playlist_id ? t.album_backlink : null;
    return { id: "au-" + t.id, title: clean(t.title, 120), cat: cat || (rap ? "persian-rap" : "persian"), source: "Audius",
      artist: { id: "au-" + u.id, name: clean(u.name, 80), img: pic, bio: clean(u.bio, 500), page: "https://audius.co/" + u.handle, verified: !!u.is_verified },
      cover, mirrors: art.mirrors || [], src: `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=${APP}`, page: "https://audius.co" + t.permalink,
      licence: t.license || "Audius terms", licenceUrl: "https://audius.co/legal/terms-of-use", genre: t.genre, mood: t.mood, text: clean(t.description, 600),
      dur: t.duration, year: String(t.release_date || t.created_at || "").slice(0, 4) || null,
      album: ab ? { id: "au-al-" + ab.playlist_id, title: clean(ab.playlist_name, 120), page: "https://audius.co" + (ab.permalink || "") } : null };
  }
  const OK_LIC = ["by", "by-sa", "by-nc", "by-nc-sa", "by-nd", "by-nc-nd", "cc0", "pdm"];
  function ccLabel(c, v) { c = (c || "").toLowerCase(); if (c === "cc0") return "CC0"; if (c === "pdm") return "Public domain"; return ("CC " + c.toUpperCase() + (v ? " " + v : "")).trim(); }
  function fromOpenverse(r, cat, genre) {
    if (!r || !OK_LIC.includes(r.license) || !r.url || !r.thumbnail) return null;
    if (BAD.test(r.title || "") || BAD.test(r.creator || "")) return null;
    const dur = (r.duration || 0) / 1000; if (dur && (dur < 60 || dur > 900)) return null;
    const m = /trackid=(\d+)/.exec(r.url); if (!m) return null;
    const as = r.audio_set || {}, am = /\/album\/(\d+)/.exec(as.foreign_landing_url || ""), ar = /\/artist\/(\d+)/.exec(r.creator_url || "");
    const cover = am ? `https://usercontent.jamendo.com/?type=album&id=${am[1]}&width=500` : r.thumbnail, cr = clean(r.creator, 80) || "Unknown artist";
    return { id: "jm-" + m[1], title: clean(r.title, 120), cat, source: "Jamendo", via: "Openverse",
      artist: { id: "jm-" + (ar ? ar[1] : norm(cr).slice(0, 40)), name: cr, img: cover, bio: "", page: r.creator_url || r.foreign_landing_url, verified: false },
      cover, src: r.url, page: r.foreign_landing_url, licence: ccLabel(r.license, r.license_version), licenceUrl: r.license_url,
      genre: (r.genres && r.genres[0]) || genre, mood: null, text: "", dur: Math.round(dur) || null, year: null,
      album: am ? { id: "jm-al-" + am[1], title: clean(as.title, 120), page: as.foreign_landing_url } : null };
  }

  /* ---------- sources, paged without a fixed end ---------- */
  const AUDIUS_Q = {
    "persian-rap": ["rap farsi", "persian rap", "رپ فارسی", "رپ", "farsi rap", "iranian rap", "persian hip hop", "persian trap", "tehran rap", "رپفا", "هیپ هاپ", "persian drill", "farsi trap"],
    persian: ["persian", "farsi", "iranian", "موسیقی ایرانی", "persian pop", "persian music", "ایرانی", "سنتی", "tar setar", "santoor", "persian instrumental", "iranian music", "آهنگ جدید", "پاپ", "persian electronic", "persian indie", "tehran"],
  };
  const OV_Q = { hiphop: ["hip hop", "rap", "boom bap"], funk: ["funk", "soul", "groove"], lofi: ["lofi", "chillhop", "lo-fi beats"], electronic: ["electronic", "synthwave", "house"] };
  const state = {};
  const st = (s) => (state[s] = state[s] || { qi: 0, page: 0, done: false, busy: null });
  /* 2026-12-14: background refreshes give up after 4 s (a slow or filtered API must not hold bandwidth on a weak line);
     a search the user typed waits up to 8 s */
  async function getJSON(url, ms) {
    /* 2026-12-17 (PR load): transient answers (429, 5xx, timeout) get one more try after a jittered backoff (NV.fetchRetry) */
    const r = await NV.fetchRetry(url, { credentials: "omit" }, { tries: 2, timeout: ms || 4000 });
    if (!r.ok) throw new Error(r.status); return await r.json();
  }
  const imgOk = new Map();
  function checkImage(url) {
    if (imgOk.has(url)) return imgOk.get(url);
    const p = new Promise((res) => { const im = new Image(); const to = setTimeout(() => res(false), 8000); im.onload = () => { clearTimeout(to); res(true); }; im.onerror = () => { clearTimeout(to); res(false); }; im.src = url; });
    imgOk.set(url, p); return p;
  }
  /* audio check before a track is shown or played: a 2-byte ranged request
     must come back as audio with CORS (the player needs it). Results are
     cached per session; failures are remembered for a day on this device. */
  const audOk = new Map();
  const BADKEY = "nv-bad-audio";
  let bad = {}; try { bad = JSON.parse(localStorage.getItem(BADKEY) || "{}"); } catch (e) {}
  const DAY = 864e5, now0 = Date.now();
  Object.keys(bad).forEach((k) => { if (now0 - bad[k] > DAY) delete bad[k]; });
  function markBad(src) { bad[src] = Date.now(); try { localStorage.setItem(BADKEY, JSON.stringify(bad)); } catch (e) {} }
  /* at most 4 checks at once, so they never compete with the song that is playing */
  let running = 0; const waiting = [];
  const slot = () => new Promise((ok) => { if (running < 4) { running++; ok(); } else waiting.push(ok); });
  const free = () => { const n = waiting.shift(); if (n) n(); else running--; };
  /* some sources (Jamendo) stream fine in the player but do not answer page scripts (no CORS header):
     check those the way the player plays them, reading only the file header */
  function viaAudio(src) {
    return new Promise((ok) => {
      const a = new Audio(); let done = false;
      const end = (v) => { if (done) return; done = true; clearTimeout(t); a.removeAttribute("src"); try { a.load(); } catch (e) {} ok(v); };
      const t = setTimeout(() => end(false), 9000);
      a.preload = "metadata"; a.muted = true;
      a.onloadedmetadata = () => end(a.duration > 0 || a.duration === Infinity);
      a.onerror = () => end(false);
      a.src = src;
    });
  }
  function probe(src) {
    if (!src || !/^https?:/.test(src)) return Promise.resolve(true);
    if (bad[src]) return Promise.resolve(false);
    if (audOk.has(src)) return audOk.get(src);
    const ctl = new AbortController(); let to;
    /* 2026-12-14: hosts that send no CORS header (Jamendo storage, GitHub Releases) are checked with the audio element
       straight away; a scripted fetch with a Range header only produced a refused preflight and a console error per track */
    let host = ""; try { host = new URL(src).hostname; } catch (e) {}
    if (/(^|\.)jamendo\.com$|^github\.com$|githubusercontent\.com$/.test(host)) {
      const q = slot().then(() => viaAudio(src)).then((ok) => { free(); if (!ok) markBad(src); return ok; });
      audOk.set(src, q); return q;
    }
    const p = slot().then(() => { to = setTimeout(() => ctl.abort(), 9000); return fetch(src, { headers: { Range: "bytes=0-1" }, mode: "cors", signal: ctl.signal, cache: "no-store" })
      .then((r) => { const ct = (r.headers.get("content-type") || "").toLowerCase(); try { ctl.abort(); } catch (e) {} return (r.ok || r.status === 206) && (/^audio\//.test(ct) || ct === "application/octet-stream" || ct === "binary/octet-stream"); })
      .catch(() => null); })
      .then((ok) => (ok === null ? viaAudio(src) : ok))
      .then((ok) => { clearTimeout(to); free(); if (!ok) markBad(src); return ok; });
    audOk.set(src, p); return p;
  }
  NV.probe = probe;
  NV.probeTrack = (id) => { const t = D().T[id]; return t && t.cat === "open" ? probe(t.src) : Promise.resolve(true); };
  async function withCover(x) {
    if (!(await probe(x.src))) return null;
    if (await checkImage(x.cover)) return x;
    const path = "/" + x.cover.split("/").slice(3).join("/");
    for (const m of x.mirrors || []) { const u = m.replace(/\/$/, "") + path; if (await checkImage(u)) { x.cover = u; if (x.artist.img === x.cover) x.artist.img = u; return x; } }
    return null;
  }
  /* one more page for a shelf; resolves to the number of new tracks added */
  function more(shelf, ms) { /* ms: request timeout (background 4 s; a "Show all" page the user scrolls passes 8 s) */
    const s = st(shelf);
    if (s.done) return Promise.resolve(0);
    if (s.busy) return s.busy;
    s.busy = (async () => {
      let added = 0, tries = 0;
      while (!added && !s.done && tries++ < 4) {
        let raw = [];
        try {
          if (AUDIUS_Q[shelf]) {
            if (audiusDown()) { s.done = true; break; }
            const qs = AUDIUS_Q[shelf]; if (s.qi >= qs.length) { s.done = true; break; }
            const d = await getJSON("https://api.audius.co/v1/tracks/search?" + new URLSearchParams({ query: qs[s.qi], app_name: APP, limit: 50, offset: s.page * 50 }), ms);
            const list = (d && d.data) || []; if (list.length < 50) { s.qi++; s.page = 0; } else s.page++;
            raw = list.map((t) => fromAudius(t, shelf));
          } else if (OV_Q[shelf]) {
            const qs = OV_Q[shelf]; if (s.qi >= qs.length) { s.done = true; break; }
            const d = await getJSON("https://api.openverse.org/v1/audio/?" + new URLSearchParams({ q: qs[s.qi], source: "jamendo", page_size: 20, page: s.page + 1 }), ms);
            const list = (d && d.results) || []; if (!list.length || s.page + 1 >= (d.page_count || 1)) { s.qi++; s.page = 0; } else s.page++;
            raw = list.map((r) => fromOpenverse(r, shelf, shelf));
          } else { s.done = true; break; }
        } catch (e) { if (AUDIUS_Q[shelf]) { markAudiusDown(); s.done = true; } s.fail = (s.fail || 0) + 1; if (s.fail > 2) s.done = true; break; }
        const fresh = raw.filter((x) => x && !D().T[x.id]);
        const ok = (await Promise.all(fresh.map(withCover))).filter(Boolean);
        ok.forEach((x) => { x.vpn = true; if (D().addOpen(x)) added++; });
      }
      s.busy = null;
      if (added) NV.bus && NV.bus.emit("live", { shelf, added });
      return added;
    })();
    return s.busy;
  }
  /* live search through the sources: returns album ids for matching tracks */
  async function search(q) {
    const out = [];
    const jobs = [
      audiusDown() ? Promise.resolve([]) : getJSON("https://api.audius.co/v1/tracks/search?" + new URLSearchParams({ query: q, app_name: APP, limit: 50 }), 8000).then((d) => ((d && d.data) || []).map((t) => fromAudius(t, null))).catch(() => { markAudiusDown(); return []; }),
      getJSON("https://api.openverse.org/v1/audio/?" + new URLSearchParams({ q, source: "jamendo", page_size: 20 }), 8000).then((d) => ((d && d.results) || []).map((r) => fromOpenverse(r, "search", "Electronic"))).catch(() => []),
    ];
    const lists = await Promise.all(jobs);
    const xs = lists.flat().filter(Boolean);
    const ok = (await Promise.all(xs.map((x) => (D().T[x.id] ? x : withCover(x))))).filter(Boolean);
    ok.forEach((x) => { x.vpn = true; D().addOpen(x); const t = D().T[x.id]; if (t && !out.includes(t.albumId)) out.push(t.albumId); });
    return out;
  }
  /* ---------- a shared link or reload that names an Audius album or artist (2026-12-14) ----------
     Audius is no longer read at boot, so #/album/au-al-… and #/artist/au-… are fetched when opened: first try 4 s,
     one retry 8 s. Tracks pass the same rules as the shelves (Persian, the uploader's own work, streamable). */
  const resolving = {};
  async function resolveOne(kind, id) {
    const m = kind === "album" ? /^au-al-(\d+)$/.exec(id) : /^au-([A-Za-z0-9]+)$/.exec(id);
    if (!m) return false;
    const url = kind === "album" ? `https://api.audius.co/v1/playlists/${m[1]}/tracks?app_name=${APP}` : `https://api.audius.co/v1/users/${m[1]}/tracks?` + new URLSearchParams({ app_name: APP, limit: 50 });
    let d = null;
    for (const ms of [4000, 8000]) { try { d = await getJSON(url, ms); break; } catch (e) { d = null; } }
    if (!d) return false;
    const xs = ((d && d.data) || []).map((t) => fromAudius(t, null)).filter(Boolean);
    if (kind === "album") xs.forEach((x) => { if (!x.album || x.album.id !== id) x.album = { id, title: (x.album && x.album.title) || x.title, page: x.album && x.album.page }; });
    for (const x of xs) { if (D().T[x.id]) continue; if (!(await checkImage(x.cover))) { const path = "/" + x.cover.split("/").slice(3).join("/"); for (const mm of x.mirrors || []) { const u = mm.replace(/\/$/, "") + path; if (await checkImage(u)) { if (x.artist.img === x.cover) x.artist.img = u; x.cover = u; break; } } } x.vpn = true; D().addOpen(x); }
    return kind === "album" ? !!D().AL[id] : !!D().A[id];
  }
  function resolve(kind, id) { const k = kind + ":" + id; return (resolving[k] = resolving[k] || resolveOne(kind, id).catch(() => false)); }
  /* the view shown while it loads; re-renders the page when the data arrives, or shows Not found */
  function pending(kind, id) {
    if (!/^au-/.test(id)) return V.notfound();
    const v = NV.ui.view("");
    const msg = h("p", { class: "note", role: "status", style: { textAlign: "center", padding: "48px 0" }, text: NV.t ? NV.t("Loading…") : "Loading…" });
    v.append(msg);
    const key = location.hash;
    resolve(kind, id).then((ok) => {
      if (location.hash !== key) return;
      if (ok) NV.rerender(); else { const nf = V.notfound(); if (v.isConnected) v.replaceWith(nf); }
    });
    return v;
  }
  NV.live = { more, search, state, resolve, pending };

  /* ---------- "Show all" page for a shelf: keeps loading as you scroll ---------- */
  const V = (NV.views = NV.views || {});
  V.open = function (params) {
    const sid = params[0], shelf = (D().openShelves || []).find((s) => s.id === sid);
    if (!shelf) return V.notfound ? V.notfound() : h("div");
    const v = NV.ui.view(shelf.title);
    const grid = h("div", { class: "cardgrid" });
    const note = h("p", { class: "note", style: { textAlign: "center", padding: "20px 0" }, role: "status" });
    const shown = new Set();
    const fill = () => { D().albums.filter((a) => a.shelf === sid && !shown.has(a.id)).sort((a, b) => (a.vpn ? 1 : 0) - (b.vpn ? 1 : 0)).forEach((a) => { shown.add(a.id); grid.append(NV.ui.albumCard(a)); }); };
    v.append(h("h1", { class: "title", style: { margin: "4px 0 4px" }, text: shelf.title }),
      h("p", { class: "sec-sub", style: { marginBottom: "16px" }, text: AUDIUS_Q[sid] ? "Independent artists on Audius · updated live" : OV_Q[sid] ? "Creative Commons music via Openverse · updated live" : "Open-licence music from Internet Archive, Incompetech and ccMixter, played from NAVA's own copies" }), grid, note);
    fill();
    const sentinel = h("div", { style: { height: "1px" } }); v.append(sentinel);
    let loading = false;
    const load = async () => {
      if (loading || st(sid).done) return; loading = true; note.textContent = NV.t ? NV.t("Loading more…") : "Loading more…";
      await more(sid, 8000); fill(); loading = false;
      note.textContent = st(sid).done ? (NV.t ? NV.t("That's everything the sources have for now.") : "That's everything the sources have for now.") : "";
      if (!st(sid).done && sentinel.isConnected && sentinel.getBoundingClientRect().top < innerHeight + 600) load();
    };
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) load(); }, { rootMargin: "600px" }).observe(sentinel);
    setTimeout(load, 50);
    return v;
  };

  /* ---------- after load, only when needed: the weekly snapshot is old or a shelf is thin ----------
     Audius is skipped in Persian (it answers 403 from Iran) and for a day after it failed, so a visit does not
     wait on requests that cannot succeed. Runs when the browser is idle and refreshes the view in place. */
  const AU_KEY = "nava.audiusDown";
  function audiusDown() { try { return Date.now() - (+localStorage.getItem(AU_KEY) || 0) < 864e5; } catch (e) { return false; } }
  function markAudiusDown() { try { localStorage.setItem(AU_KEY, String(Date.now())); } catch (e) {} }
  function boot() {
    const m = /\d{4}-\d{2}-\d{2}/.exec(D().catalogUpdated || ""), age = m ? Date.now() - Date.parse(m[0]) : Infinity;
    const thin = (id) => D().albums.filter((a) => a.shelf === id).length < 12;
    const conn = navigator.connection || {};
    if (conn.saveData) return;
    const shelves = (D().openShelves || []).map((s) => s.id).filter((s) => (age > 8 * 864e5 || thin(s)) && !(AUDIUS_Q[s] && (NV.isFa() || audiusDown())));
    if (!shelves.length) return;
    let changed = false;
    Promise.all(shelves.map((s) => more(s).then((n) => { if (n) changed = true; }))).then(() => {
      const r = NV.route && NV.route();
      if (changed && r && ["home", "open", "search", "artist", "genre"].includes(r.name) && !document.querySelector("input:focus")) NV.rerender();
    });
  }
  const later = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(boot, { timeout: 8000 }) : boot()), 3000);
  if (document.readyState === "complete") later(); else window.addEventListener("load", later);
})();
