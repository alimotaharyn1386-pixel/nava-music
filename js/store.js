/* NAVA — event bus + persistence (IndexedDB with in-memory fallback). */
(function () {
  const NV = (window.NV = window.NV || {});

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
  async function put(store, key, val) {
    mem[store].set(key, val);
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
    theme: "nocturne", accent: 1.2, crossfade: 0, autoplay: true, speed: 1, eq: "Flat", eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    reducedMotion: "system", licenceBadges: true, volume: 0.8, muted: false, shuffle: false, repeat: "off",
    libView: "list", libFilter: "all", recentSearches: [], durs: {}, lyrics: {}, discover: 0.5, panel: false, panelTab: "queue",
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
  };

  const store = {
    persistent: false,
    async init() {
      db = await openDB();
      this.persistent = !!db;
      if (db) await Promise.all(["tracksMeta", "playlists", "likes", "follows", "savedAlbums", "history", "prefs", "queue"].map(loadAll));
      return this.persistent;
    },
    _raw: { put, del, get, clear, mem },

    /* prefs */
    pref(k) { return mem.prefs.has(k) ? mem.prefs.get(k) : structuredCloneSafe(DEFAULT_PREFS[k]); },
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
    async getRender(id) {
      const rec = await get("renders", id);
      if (rec) { const idx = await this._renderIdx(); const e = idx.find((x) => x.id === id); if (e) { e.at = Date.now(); idx.sort((a, b) => a.at - b.at); put("renders", "__index", idx); } }
      return rec;
    },
    async putRender(id, rec) {
      let idx = (await this._renderIdx()).filter((e) => e.id !== id);
      idx.push({ id, size: rec && rec.blob ? rec.blob.size || 0 : 0, at: Date.now() });
      let total = idx.reduce((t, e) => t + (e.size || 0), 0);
      while (total > this.RENDER_CAP && idx.length > 1) { const old = idx.shift(); await del("renders", old.id); total -= old.size || 0; }
      const ok = await put("renders", id, rec);
      await put("renders", "__index", idx);
      return ok;
    },
    async clearRenders() { await clear("renders"); },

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
      for (const k of ["prefs", "likes", "follows", "savedAlbums", "playlists", "history"]) {
        if (!obj[k]) continue;
        await clear(k);
        for (const [key, v] of obj[k]) {
          if (k === "prefs") { if (!(key in DEFAULT_PREFS)) continue; await put(k, key, CLAMP[key] ? CLAMP[key](v) : v); continue; }
          await put(k, key, v);
        }
      }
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
  };

  function structuredCloneSafe(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  NV.debounce = debounce;
  NV.store = store;
})();
