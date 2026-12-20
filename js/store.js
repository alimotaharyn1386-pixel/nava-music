/* NAVA — event bus + persistence (IndexedDB with in-memory fallback). */
(function () {
  const NV = (window.NV = window.NV || {});

  /* Profile name (2026-12-18): a display name, not a message. Unicode letters in any script (Persian,
     Latin, Arabic, ...), combining marks, ZWNJ, spaces, hyphen and apostrophe; no digits, emoji, symbols or
     control characters; at most 30 characters. keepEdge lets the Settings field keep one trailing space while
     someone is typing a second word; everything saved is trimmed and collapsed. */
  const PROFILE_NAME_MAX = 30;
  function cleanProfileName(v, keepEdge) {
    if (typeof v !== "string") return "";
    let s = v.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").normalize("NFC");
    s = s.replace(/[’‘‚`´]/g, "'").replace(/[‐‑‒–—―]/g, "-");
    s = s.replace(/[^\p{L}\p{M}\u200c '\-]/gu, "");
    s = s.replace(/[ \t]+/g, " ");
    s = s.replace(/^[\s'\-\u200c]+/, "");
    if (!keepEdge) s = s.replace(/[\s'\-\u200c]+$/, "");
    s = Array.from(s).slice(0, PROFILE_NAME_MAX).join("");
    return keepEdge ? s : s.trim();
  }
  NV.cleanProfileName = cleanProfileName;
  NV.PROFILE_NAME_MAX = PROFILE_NAME_MAX;

  /* ---------- event bus ---------- */
  const handlers = {};
  NV.bus = {
    on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return () => NV.bus.off(ev, fn); },
    off(ev, fn) { handlers[ev] = (handlers[ev] || []).filter((f) => f !== fn); },
    emit(ev, d) { (handlers[ev] || []).slice().forEach((f) => { try { f(d); } catch (e) { console.error(e); } }); },
  };

  const DB_NAME = "nava";
  const DB_VERSION = 1;
  const STORES = ["tracksMeta", "blobs", "playlists", "likes", "follows", "savedAlbums", "history", "prefs", "queue", "renders"];
  let db = null;
  const mem = Object.fromEntries(STORES.map((s) => [s, new Map()]));

  function openDB() {
    return new Promise((res) => {
      let req;
      try {
        if (!("indexedDB" in window) || !window.indexedDB) return res(null);
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (e) { return res(null); }
      const t = setTimeout(() => res(null), 2500);
      req.onupgradeneeded = () => {
        const d = req.result;
        STORES.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); });
      };
      req.onsuccess = () => { clearTimeout(t); res(req.result); };
      req.onerror = () => { clearTimeout(t); res(null); };
      req.onblocked = () => { clearTimeout(t); res(null); };
    });
  }
  function tx(store, mode, fn) {
    return new Promise((res, rej) => {
      try {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        t.oncomplete = () => res(r && r.result);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      } catch (e) { rej(e); }
    });
  }
  /* raw ops — never throw */
  /* audio blobs and renders live only on disk when IndexedDB works, so RAM stays small */
  const HEAVY = new Set(["blobs", "renders"]);
  async function put(store, key, val) {
    if (!db || !HEAVY.has(store) || key === "__index") mem[store].set(key, val);
    if (!db) return true;
    try { await tx(store, "readwrite", (s) => s.put(val, key)); return true; } catch (e) { console.warn("idb put", store, e); return false; }
  }
  async function del(store, key) {
    mem[store].delete(key);
    if (!db) return;
    try { await tx(store, "readwrite", (s) => s.delete(key)); } catch (e) { console.warn("idb del", e); }
  }
  async function clear(store) {
    mem[store].clear();
    if (!db) return;
    try { await tx(store, "readwrite", (s) => s.clear()); } catch (e) { console.warn("idb clear", e); }
  }
  async function get(store, key) {
    if (mem[store].has(key)) return mem[store].get(key);
    if (!db) return undefined;
    try {
      const v = await tx(store, "readonly", (s) => s.get(key));
      if (v !== undefined && store !== "blobs" && store !== "renders") mem[store].set(key, v);
      return v;
    } catch (e) { return undefined; }
  }
  async function loadAll(store) {
    if (!db) return;
    try {
      await new Promise((res, rej) => {
        const t = db.transaction(store, "readonly");
        const req = t.objectStore(store).openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { mem[store].set(c.key, c.value); c.continue(); } else res(); };
        req.onerror = () => rej(req.error);
      });
    } catch (e) { console.warn("idb load", store, e); }
  }

  const DEFAULT_PREFS = {
    theme: "system" /* 2026-12-17: follow the device until you pick one; a stored choice is kept */, accent: 1.2, crossfade: 0, autoplay: true, speed: 1, eq: "Flat", eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    reducedMotion: "system", licenceBadges: true, volume: 0.8, muted: false, shuffle: false, repeat: "off",
    libView: "list", songsView: "list", libFilter: "all", libTab: "playlists", profileName: "", profileAvatar: "", recentSearches: [], durs: {}, lyrics: {}, discover: 0.5, panel: false, panelTab: "queue",
  };

  /* backup values are clamped to what the UI itself can set */
  const num = (v, lo, hi, d) => { const n = +v; return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  const CLAMP = {
    volume: (v) => num(v, 0, 1, 0.8),
    accent: (v) => num(v, 0, 1.6, 1.2),
    speed: (v) => ([0.5, 0.75, 1, 1.25, 1.5, 2].includes(+v) ? +v : 1),
    crossfade: (v) => Math.round(num(v, 0, 8, 0)),
    discover: (v) => num(v, 0, 1, 0.5),
    theme: (v) => (["nocturne", "paper", "system"].includes(v) ? v : "nocturne"),
    repeat: (v) => (["off", "all", "one"].includes(v) ? v : "off"),
    eqGains: (v) => Array.from({ length: 10 }, (_, i) => num(Array.isArray(v) ? v[i] : 0, -12, 12, 0)),
    reducedMotion: (v) => (["system", "reduce", "allow"].includes(v) ? v : "system"),
    muted: (v) => !!v, shuffle: (v) => !!v, autoplay: (v) => v !== false, licenceBadges: (v) => v !== false,
    durs: (v) => objOf(v, (x) => Number.isFinite(x) && x > 0 && x < 86400),
    lyrics: (v) => { const o = objOf(v, (x) => typeof x === "string"); for (const k in o) o[k] = o[k].slice(0, 20000); return o; },
    recentSearches: (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.slice(0, 100)).slice(0, 20) : []),
    libView: (v) => (v === "grid" ? "grid" : "list"),
    songsView: (v) => (v === "grid" ? "grid" : "list"),
    libFilter: (v) => (typeof v === "string" ? v.slice(0, 20) : "all"),
    profileName: (v) => cleanProfileName(v),
    profileAvatar: (v) => (typeof v === "string" && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 120000 ? v : ""),
    libTab: (v) => (["songs", "albums", "artists", "playlists"].includes(v) ? v : "playlists"),
    eq: (v) => (typeof v === "string" ? v.slice(0, 40) : "Flat"),
    panelTab: (v) => (typeof v === "string" ? v.slice(0, 20) : "queue"),
    panel: (v) => !!v,
  };
  function objOf(v, ok, max = 5000) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const o = {}; for (const [k, x] of Object.entries(v).slice(0, max)) if (ok(x)) o[k] = x; return o;
  }
  /* a pref read is always the shape its default has, even if storage holds something else */
  function shapeOk(k, v) { const d = DEFAULT_PREFS[k]; if (d === undefined) return true; if (v === null || v === undefined) return false; return Array.isArray(d) ? Array.isArray(v) : typeof v === typeof d && !Array.isArray(v); }

  const store = {
    persistent: false,
    async init() {
      db = await openDB();
      this.persistent = !!db;
      if (db) await Promise.all(["tracksMeta", "playlists", "likes", "follows", "savedAlbums", "history", "prefs", "queue"].map(loadAll));
      if (db) setTimeout(() => this.reconcileRenders(), 4000);
      return this.persistent;
    },
    _raw: { put, del, get, clear, mem },

    /* prefs */
    pref(k) { if (mem.prefs.has(k)) { const v = mem.prefs.get(k); if (shapeOk(k, v)) return k === "profileName" ? cleanProfileName(v) : v; } return structuredCloneSafe(DEFAULT_PREFS[k]); },
    setPref(k, v) { put("prefs", k, v); NV.bus.emit("pref", { k, v }); },
    defaults: DEFAULT_PREFS,

    /* sets: likes / follows / savedAlbums */
    has(s, id) { return mem[s].has(id); },
    toggle(s, id, force) {
      const on = force === undefined ? !mem[s].has(id) : force;
      if (on) put(s, id, { id, at: Date.now() }); else del(s, id);
      NV.bus.emit("lib", { s, id, on });
      return on;
    },
    list(s) { return [...mem[s].values()].sort((a, b) => b.at - a.at); },

    /* playlists */
    playlists() { return [...mem.playlists.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0)); },
    playlist(id) { return mem.playlists.get(id); },
    savePlaylist(p) { p.updated = Date.now(); put("playlists", p.id, JSON.parse(JSON.stringify(p))); NV.bus.emit("playlists", p.id); return p; },
    deletePlaylist(id) { const p = mem.playlists.get(id); del("playlists", id); NV.bus.emit("playlists", id); return p; },

    /* history */
    history() { return [...mem.history.values()].sort((a, b) => b.at - a.at); },
    addHistory(e) { const key = e.at + "-" + Math.random().toString(36).slice(2, 7); e.key = key; put("history", key, e); NV.bus.emit("history"); return e; },
    async clearHistory() { await clear("history"); NV.bus.emit("history"); },
    stats() {
      const st = {};
      for (const e of mem.history.values()) {
        const s = (st[e.id] = st[e.id] || { plays: 0, done: 0, skips: 0, last: 0, secs: 0 });
        s.plays++; s.secs += e.secs || 0;
        if (e.done) s.done++;
        if (e.skip) s.skips++;
        s.last = Math.max(s.last, e.at);
      }
      return st;
    },

    /* imports */
    imports() { return [...mem.tracksMeta.values()].sort((a, b) => b.added - a.added); },
    importMeta(id) { return mem.tracksMeta.get(id); },
    async putImport(meta, blob) {
      if (blob && !(await put("blobs", meta.id, blob))) { mem.blobs.delete(meta.id); throw new Error("Couldn't save the file: this browser has no storage space left for it."); }
      if (!(await put("tracksMeta", meta.id, meta))) { mem.tracksMeta.delete(meta.id); await del("blobs", meta.id); throw new Error("Couldn't save the file's details on this device."); }
      NV.bus.emit("imports");
    },
    async updateImport(meta) { await put("tracksMeta", meta.id, meta); NV.bus.emit("imports"); },
    getBlob(id) { return get("blobs", id); },
    async deleteImport(id) { await del("blobs", id); await del("tracksMeta", id); NV.bus.emit("imports"); },
    async clearImports() { await clear("blobs"); await clear("tracksMeta"); NV.bus.emit("imports"); },

    /* render cache */
    /* LRU index kept in the renders store itself (never in prefs, so it is not exported or imported) */
    RENDER_CAP: 120 * 1024 * 1024,
    async _renderIdx() { try { const i = await get("renders", "__index"); return Array.isArray(i) ? i : []; } catch (e) { return []; } },
    /* every read-modify-write of the index runs one at a time, so no entry is lost */
    _withIdx(fn) { const run = this._idxQ.then(fn, fn); this._idxQ = run.catch(() => {}); return run; },
    _idxQ: Promise.resolve(),
    async getRender(id) {
      const rec = await get("renders", id);
      if (rec) this._withIdx(async () => { const idx = await this._renderIdx(); const e = idx.find((x) => x.id === id); if (e) { e.at = Date.now(); idx.sort((a, b) => a.at - b.at); await put("renders", "__index", idx); } });
      return rec;
    },
    /* existence check from the index alone: no multi-MB blob read, no LRU touch */
    async hasRender(id) { if (!db) return mem.renders.has(id); return (await this._renderIdx()).some((e) => e.id === id); },
    putRender(id, rec) {
      return this._withIdx(async () => {
        const idx = (await this._renderIdx()).filter((e) => e.id !== id);
        idx.push({ id, size: rec && rec.blob ? rec.blob.size || 0 : 0, at: Date.now() });
        let total = idx.reduce((t, e) => t + (e.size || 0), 0);
        while (total > this.RENDER_CAP && idx.length > 1) { const old = idx.shift(); await del("renders", old.id); total -= old.size || 0; }
        const ok = await put("renders", id, rec);
        if (!ok) { const i = idx.findIndex((e) => e.id === id); if (i >= 0) idx.splice(i, 1); }
        await put("renders", "__index", idx);
        return ok;
      });
    },
    /* drop renders the index does not know (left by an older build or an interrupted write) */
    async reconcileRenders() {
      if (!db) return;
      try {
        const keys = await tx("renders", "readonly", (s) => s.getAllKeys());
        await this._withIdx(async () => {
          const idx = await this._renderIdx(), known = new Set(idx.map((e) => e.id));
          for (const k of keys || []) if (k !== "__index" && !known.has(k)) await del("renders", k);
          const have = new Set(keys || []); const kept = idx.filter((e) => have.has(e.id));
          if (kept.length !== idx.length) await put("renders", "__index", kept);
        });
      } catch (e) {}
    },
    clearRenders() { return this._withIdx(() => clear("renders")); },

    /* queue */
    queueState() { return mem.queue.get("state") || null; },
    saveQueue: debounce((st) => put("queue", "state", st), 400),

    /* backup */
    exportJSON() {
      const pick = (s) => [...mem[s].entries()];
      return { app: "NAVA", version: 1, exported: new Date().toISOString(), prefs: pick("prefs"), likes: pick("likes"), follows: pick("follows"), savedAlbums: pick("savedAlbums"), playlists: pick("playlists"), history: pick("history") };
    },
    async importJSON(obj) {
      if (!obj || obj.app !== "NAVA" || obj.version !== 1) throw new Error("Not a NAVA backup file (version 1).");
      const okEntries = (a) => Array.isArray(a) && a.every((e) => Array.isArray(e) && e.length === 2 && typeof e[0] === "string");
      for (const k of ["prefs", "likes", "follows", "savedAlbums", "playlists", "history"]) if (obj[k] !== undefined && !okEntries(obj[k])) throw new Error(`Backup section “${k}” is malformed.`);
      const T = NV.data.T;
      for (const [, p] of obj.playlists || []) {
        if (typeof p.title !== "string" || !Array.isArray(p.tracks)) throw new Error("A playlist in the backup is malformed.");
        p.title = p.title.slice(0, 100); p.desc = String(p.desc || "").slice(0, 300);
        p.tracks = p.tracks.filter((t) => typeof t === "string" && (T[t] || t.startsWith("imp-")));
        if (p.cover && !/^data:image\/(png|jpeg|webp|gif);base64,/.test(p.cover)) p.cover = null;
      }
      /* validate and clamp everything first, then replace all sections in one transaction (all or nothing) */
      const isSetEntry = (v) => v && typeof v === "object" && typeof v.id === "string" && Number.isFinite(v.at);
      const plan = {};
      for (const k of ["prefs", "likes", "follows", "savedAlbums", "playlists", "history"]) {
        if (!obj[k]) continue;
        const rows = [];
        for (const [key, v] of obj[k]) {
          if (k === "prefs") {
            if (!(key in DEFAULT_PREFS)) continue;
            const c = CLAMP[key] ? CLAMP[key](v) : v;
            if (shapeOk(key, c)) rows.push([key, c]);
          } else if (k === "history") {
            if (v && typeof v === "object" && typeof v.id === "string" && Number.isFinite(v.at)) rows.push([key, { ...v, secs: Number.isFinite(v.secs) ? Math.max(0, v.secs) : 0 }]);
          } else if (k === "playlists") rows.push([key, v]);
          else if (isSetEntry(v)) rows.push([key, v]);
        }
        plan[k] = rows;
      }
      const ks = Object.keys(plan);
      if (db && ks.length) {
        await new Promise((res, rej) => {
          let t;
          try { t = db.transaction(ks, "readwrite"); } catch (e) { return rej(e); }
          for (const k of ks) { const os = t.objectStore(k); os.clear(); for (const [key, v] of plan[k]) os.put(v, key); }
          t.oncomplete = res; t.onerror = () => rej(t.error || new Error("Restore failed")); t.onabort = () => rej(t.error || new Error("Restore failed: not enough storage space."));
        });
      }
      for (const k of ks) { mem[k].clear(); for (const [key, v] of plan[k]) mem[k].set(key, v); }
      NV.bus.emit("restored");
    },
    async resetTaste() { await clear("likes"); await clear("follows"); await clear("history"); NV.bus.emit("lib", {}); NV.bus.emit("history"); },
    async estimate() {
      try { if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate(); } catch (e) {}
      return null;
    },
    async persist() {
      try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
      return false;
    },
    async persisted() {
      try { if (navigator.storage && navigator.storage.persisted) return await navigator.storage.persisted(); } catch (e) {}
      return false;
    },
    /* the first time someone saves something of their own (an import, a playlist, a like), ask the browser once,
       quietly, not to clear this site's data when space runs low; Chrome decides silently, Firefox may ask */
    async keepData() {
      if (this._keepAsked || !db) return; this._keepAsked = true;
      if (await this.persisted()) return;
      const ok = await this.persist(); if (ok) NV.bus.emit("persisted");
    },
  };

  function structuredCloneSafe(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  NV.debounce = debounce;
  NV.store = store;
})();
