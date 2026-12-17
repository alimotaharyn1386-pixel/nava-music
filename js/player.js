/* NAVA — AudioController: queue, shuffle/repeat, Web Audio graph (EQ, analyser), crossfade, speed, sleep timer, Media Session. */
(function () {
  const NV = (window.NV = window.NV || {});
  const bus = () => NV.bus;
  NV.track = (id) => (id && (NV.data.T[id] || NV.store.importMeta(id))) || null;

  const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const EQ_PRESETS = {
    Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Warm: [3, 2.5, 2, 1, 0, -0.5, -1, -1.5, -2, -2.5],
    Bass: [7, 6, 4.5, 2, 0, 0, 0, 0, 0, 0],
    Vocal: [-2, -2, -1, 1, 3, 4, 3.5, 1.5, 0, -1],
    Night: [2, 1.5, 1, 0, -0.5, -1, -2, -3, -4.5, -6],
    Classical: [3, 2, 1, 0, -1, -1, 0, 1.5, 2.5, 3],
  };

  function fisherYates(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* 2026-12-17 (PR load): one retry policy for every network read (audio checks, shards.json, Audius API).
     Only transient answers are retried (network error/timeout, 408, 429, 5xx), at most `tries` times, with truncated
     exponential backoff and jitter; a Retry-After of up to 8 s is honoured (Google Cloud retry strategy; MDN Retry-After). */
  NV.backoff = function (n, after) {
    const ra = after != null && after !== "" ? (isFinite(+after) ? +after * 1000 : Date.parse(after) - Date.now()) : NaN;
    if (isFinite(ra) && ra >= 0 && ra <= 8000) return ra + Math.random() * 250;
    return Math.min(4000, 600 * Math.pow(2, n)) * (0.5 + Math.random() * 0.5);
  };
  const TRANSIENT = (st) => st === 408 || st === 429 || st >= 500;
  NV.fetchRetry = async function (url, opts = {}, { tries = 3, timeout = 8000 } = {}) {
    for (let n = 0; ; n++) {
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), timeout);
      let res = null, err = null;
      try { res = await fetch(url, Object.assign({}, opts, { signal: ctl && ctl.signal })); } catch (e) { err = e; } finally { clearTimeout(to); }
      if (res && !TRANSIENT(res.status)) return res;
      if (n + 1 >= tries || navigator.onLine === false) { if (res) return res; throw err || new Error("Network error"); }
      if (res && res.status === 429 && NV.busyNote) NV.busyNote();
      await new Promise((r) => setTimeout(r, NV.backoff(n, res && res.headers.get("retry-after"))));
    }
  };
  /* calm one-line note while NAVA waits out a busy server (at most once a minute) */
  NV.busyNote = function () { const now = Date.now(); if (now - (NV._busyAt || 0) < 60000 || !NV.toast) return; NV._busyAt = now; NV.toast("The music server is busy for a moment — trying again for you…"); };

  function mkEl() {
    const el = new Audio();
    el.preload = "auto";
    el.crossOrigin = "anonymous";
    return el;
  }

  const P = {
    EQ_FREQS, EQ_PRESETS, fisherYates,
    els: [mkEl(), mkEl()], plain: null, el: null, spare: null,
    ac: null, graphOK: null, graphNote: "", eq: [], master: null, sleepGain: null, analyser: null, elGains: new Map(),
    cur: null, ctx: { label: "", href: "" }, ctxIds: [], order: [], idx: -1, upNext: [], autoList: [],
    shuffle: false, repeat: "off", state: "idle", token: 0, errors: {}, bad: new Set(), loadedId: null, pendingSeek: 0,
    session: null, xfading: false, sleep: null, preparing: null, objUrl: null, rendering: false,
  };
  P.el = P.els[0]; P.spare = P.els[1];

  /* ---------- mobile unlock: inside the first tap, start the audio engine and prime both players,
     so later play() calls (after a render finishes) are allowed on iOS / Android ---------- */
  const SILENT = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
  const isPrime = (el) => el.getAttribute("src") === SILENT || (el._priming && !el.getAttribute("src"));
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  P.unlock = function () {
    /* iOS: Web Audio alone counts as "ambient" sound and is muted by the silent switch; a looping silent <audio> keeps it in "playback" mode */
    try { if (!this.keeper) { const k = (this.keeper = new Audio()); k.src = SILENT; k.loop = true; k.setAttribute("playsinline", ""); k.volume = 0.01;
      const p = k.play(); if (p && p.then) p.then(() => { if (!this.live) k.pause(); }, () => {}); } } catch (e) {}
    this.ensureGraph();
    if (this.ac && this.ac.state !== "running") this.ac.resume().catch(() => {});
    if (this._unlocked) return;
    this._unlocked = true;
    this.els.forEach((el) => {
      if (el.getAttribute("src")) return;
      el._priming = true; el.src = SILENT;
      const done = () => { if (el.src === SILENT || el.getAttribute("src") === SILENT) { try { el.pause(); } catch (e) {} el.removeAttribute("src"); try { el.load(); } catch (e) {} } setTimeout(() => (el._priming = false), 600); };
      try { const p = el.play(); p && p.then ? p.then(done, done) : done(); } catch (e) { done(); }
    });
  };
  ["pointerdown", "touchend", "keydown"].forEach((ev) => document.addEventListener(ev, () => P.unlock(), { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && P.ac && P.ac.state !== "running" && P.isPlaying()) P.ac.resume().catch(() => {}); });

  /* ---------- Web Audio graph ---------- */
  P.ensureGraph = function () {
    if (this.graphOK !== null) { if (this.ac && this.ac.state !== "running" && this.ac.state !== "closed") this.ac.resume().catch(() => {}); return this.graphOK; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error("Web Audio is not supported here.");
      const ac = (this.ac = new AC());
      this.eq = EQ_FREQS.map((f, i) => {
        const b = ac.createBiquadFilter();
        b.type = i === 0 ? "lowshelf" : i === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
        b.frequency.value = f; b.Q.value = 1.1; b.gain.value = 0; return b;
      });
      for (let i = 0; i < this.eq.length - 1; i++) this.eq[i].connect(this.eq[i + 1]);
      this.master = ac.createGain(); this.sleepGain = ac.createGain();
      this.analyser = ac.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0.8;
      /* level: evens out quiet sources (NAVA sketches, old recordings) against your own files; a soft limiter after it stops peaks clipping */
      this.level = ac.createGain(); this.level.gain.value = 1;
      const lim = (this.limiter = ac.createDynamicsCompressor()); lim.threshold.value = -3; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.004; lim.release.value = 0.2;
      this.eq[this.eq.length - 1].connect(this.level); this.level.connect(this.master); this.master.connect(this.sleepGain); this.sleepGain.connect(lim); lim.connect(this.analyser); this.pauseGain = ac.createGain(); this.analyser.connect(this.pauseGain); this.pauseGain.connect(ac.destination);
      this.els.forEach((el) => {
        const src = ac.createMediaElementSource(el); const g = ac.createGain(); g.gain.value = el === this.el ? 1 : 0;
        src.connect(g); g.connect(this.eq[0]); this.elGains.set(el, g); el.volume = 1;
      });
      this.graphOK = true;
      this.applyEQ(NV.store.pref("eqGains"));
      this.applyVolume();
      if (this.cur) this.applyLevel(NV.track(this.cur));
      if (ac.state === "suspended") ac.resume().catch(() => {});
    } catch (e) {
      console.warn("Web Audio unavailable, plain playback", e);
      this.graphOK = false; this.graphNote = "Web Audio graph unavailable (" + (e.message || e) + "). Plain playback: EQ, visualiser and crossfade are off.";
      this.applyVolume();
    }
    return this.graphOK;
  };
  P.applyEQ = function (gains) {
    if (!this.eq.length || !Array.isArray(gains)) return;
    this.eq.forEach((band, i) => { const g = Math.max(-12, Math.min(12, +gains[i] || 0)); try { band.gain.setTargetAtTime(g, this.ac.currentTime, 0.02); } catch (e) { band.gain.value = g; } });
  };
  P.setEQ = function (gains, name) { NV.store.setPref("eqGains", gains); NV.store.setPref("eq", name || "Custom"); this.applyEQ(gains); };
  P.applyVolume = function () {
    const raw = +NV.store.pref("volume"), v = NV.store.pref("muted") ? 0 : Math.max(0, Math.min(1, isFinite(raw) ? raw : 0.8));
    if (this.graphOK && this.master) { this.master.gain.setTargetAtTime(v * v, this.ac.currentTime, 0.015); this.els.forEach((el) => { if (el.volume !== 1) el.volume = 1; }); }
    else { this.els.forEach((el) => (el.volume = v * v)); }
    if (this.plain) this.plain.volume = v * v;
    bus().emit("volume", { v: NV.store.pref("volume"), muted: NV.store.pref("muted") });
  };
  /* sketches render around -26 dBFS and many public-domain recordings are quieter still; lift them toward a typical file */
  const LEVEL = { gen: 2, classic: 1.4 };
  P.applyLevel = function (t) { if (!this.level || !t) return; const g = LEVEL[t.kind] || 1; try { this.level.gain.setTargetAtTime(g, this.ac.currentTime, 0.03); } catch (e) { this.level.gain.value = g; } };
  P.setVolume = function (v) { v = Math.max(0, Math.min(1, v)); NV.store.setPref("volume", v); if (v > 0) NV.store.setPref("muted", false); this.applyVolume(); };
  P.toggleMute = function () { NV.store.setPref("muted", !NV.store.pref("muted")); this.applyVolume(); };

  /* ---------- sources ---------- */
  P.sourceFor = async function (t) {
    if (t.kind === "classic") { const r = this._aud && this._aud.get(t.src); return { url: r && Date.now() - r.at < AUD_TTL ? r.url : t.src }; }
    if (t.kind === "gen") { const r = await NV.synth.get(t); return { url: r.url, peaks: r.peaks }; }
    if (t.kind === "import") {
      const blob = await NV.store.getBlob(t.id);
      if (!blob) throw new Error("The imported file is missing from this device.");
      return { url: URL.createObjectURL(blob), obj: true, peaks: t.peaks };
    }
    throw new Error("Unknown track");
  };
  P.peaks = function (id) {
    const t = NV.track(id); if (!t) return null;
    if (t.kind === "gen") { const c = NV.synth.cached(id); return c && c.peaks; }
    return t.peaks || null;
  };

  /* 2026-12-17 (PR load): an Audius stream address answers with two redirects (api.audius.co -> content node -> storage),
     ~1.9 s before the first byte here. The API can return the content-node address as JSON instead (no_redirect=true,
     Audius API spec), so the NEXT Audius track is resolved while the current one plays and starts one hop sooner.
     The resolved address is used for 4 minutes; after that, or when it fails, the normal address is used. */
  const AUD_TTL = 240000, AUD_RE = /^https:\/\/api\.audius\.co\/v1\/tracks\/[^/?]+\/stream/;
  P.resolveAudius = function (t) {
    if (!t || !AUD_RE.test(t.src || "")) return Promise.resolve(null);
    const m = (this._aud = this._aud || new Map()), hit = m.get(t.src);
    if (hit && Date.now() - hit.at < AUD_TTL) return Promise.resolve(hit.url);
    const fl = (this._audP = this._audP || new Map()); if (fl.has(t.src)) return fl.get(t.src);
    const q = NV.fetchRetry(t.src + "&no_redirect=true", { credentials: "omit" }, { tries: 2, timeout: 5000 })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { const u = j && typeof j.data === "string" && /^https:\/\//.test(j.data) ? j.data : null; if (u) m.set(t.src, { url: u, at: Date.now() }); return u; })
      .catch(() => null).then((u) => { fl.delete(t.src); return u; });
    fl.set(t.src, q); return q;
  };
  /* 2026-12-17 (PR load): warm the NEXT track only (never more): once the current one has data to play, the spare element
     loads the next track's metadata (preload="metadata", MDN) so "next" starts from a warm connection and parsed header.
     Skipped with Data Saver or on 2G (navigator.connection.saveData / effectiveType). load() swaps the elements when the
     next track is the warmed one, so the same audio is never fetched twice. */
  const lowData = () => { const c = navigator.connection; return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""))); };
  P.preloadNext = function (tries = 0) {
    const token = this.token, cur = this.cur;
    clearTimeout(this._preT);
    this._preT = setTimeout(async () => {
      if (token !== this.token || cur !== this.cur || lowData() || this.xfading || this._xf || this.previewing) return;
      const el = this.el;
      if (!el || el.readyState < 3) { if (tries < 5) this.preloadNext(tries + 1); return; }
      const id = this.nextId(true), t = NV.track(id);
      if (!t || id === cur || t.kind !== "classic" || !/^https:/.test(t.src || "") || this.bad.has(id) || (t.cat === "open" && NOCORS.test(t.src))) return;
      if (NV.store.pref("crossfade") > 0) return; /* crossfade loads the spare itself */
      await this.resolveAudius(t);
      if (token !== this.token || cur !== this.cur) return;
      const url = (await this.sourceFor(t)).url, sp = this.usingPlain ? this.els[1] : this.spare;
      if (!sp || sp === this.el || sp.getAttribute("src") === url) return;
      sp.preload = "metadata"; sp.crossOrigin = "anonymous"; sp.src = url;
      this._pre = { id, url, el: sp };
    }, tries ? 3000 : 2500);
  };

  /* ---------- session logging ---------- */
  P.startSession = function (id) {
    setTimeout(() => this.checkAhead(), 2500); this.session = { id, at: Date.now(), secs: 0, last: null }; };
  P.endSession = function (reason) {
    const s = this.session; this.session = null;
    if (s) NV.store._raw.del("queue", "pendingSession");
    if (!s || s.secs < 1.5) return;
    const t = NV.track(s.id); const dur = this.durationOf(s.id) || (t && t.dur) || 0;
    const done = reason === "ended" || (dur && s.secs >= dur * 0.9);
    NV.store.addHistory({ id: s.id, at: s.at, secs: Math.round(s.secs), dur: Math.round(dur), pos: Math.round(s.last || 0), done: !!done, skip: !done && reason === "skip" && s.secs < 30 });
  };
  /* Snapshot of the running session, so listening is not lost when the tab is closed or killed; boot turns a leftover snapshot into a history entry. */
  P.snapshotSession = function () {
    const s = this.session; if (!s || s.secs < 1.5) return;
    const t = NV.track(s.id); const dur = this.durationOf(s.id) || (t && t.dur) || 0;
    NV.store._raw.put("queue", "pendingSession", { id: s.id, at: s.at, secs: Math.round(s.secs), dur: Math.round(dur), pos: Math.round(s.last || 0) });
  };
  P.durationOf = function (id) {
    const t = NV.track(id); if (!t) return 0;
    if (t.dur) return t.dur;
    const d = NV.store.pref("durs"); return d[id] || 0;
  };

  /* ---------- loading ---------- */
  P.load = async function (id, { play = true, at = 0, el, _ac } = {}) {
    const t = NV.track(id);
    if (!t) return;
    /* track change while audio is coming out: 12 ms anti-click dip first (see antiClick) */
    if (!el && !_ac && this.viaGraph() && !this.xfading && this.el && !this.el.paused && !document.hidden) { const o = { play, at, _ac: true }; this.antiClick(() => this.load(id, o), true); return; }
    if (!el && this._xf) this.cutCrossfade();
    if (!el) this.cancelFade(true);
    const token = ++this.token;
    if (!el) this.restoreAt = at || 0;
    let target = el || this.el;
    if (!el) { this.liveStop(); this.liveId = null; this.endSession("skip"); this.cur = id; this._switching = true; try { if (!this.xfading) { this.el.pause(); if (this.plain && this.el !== this.plain) this.plain.pause(); } } catch (e) {} }
    delete this.errors[id];
    if (!el && this._altIdx) delete this._altIdx[id];
    if (!el && this._retry) delete this._retry[id];   /* a fresh start tries the main copy again */
    this.applyLevel(t);
    this.setState(t.kind === "gen" && !NV.synth.cached(id) ? "rendering" : "loading");
    bus().emit("track", id);
    this.updateSession(t);
    this.persist();
    /* generative track not rendered yet: play it live through Web Audio at once, swap to the rendered file when it is ready */
    if (t.kind === "gen" && !el && !NV.synth.cached(id) && NV.synth.liveWindow && /[?&#]live=1/.test(location.href) && this.ensureGraph()) {
      this.previewing = null; this.seekWait = null; this.loadedId = null; this.pendingSeek = 0;
      this.liveId = id; this.liveAt = Math.min(at || 0, Math.max(0, t.dur - 1));
      this.startSession(id);
      if (play) this.liveStart(this.liveAt); else this.setState("paused");
      /* rendering in the background competes with live audio for the CPU, so only do it when a feature needs the file */
      if (NV.store.pref("speed") !== 1 || NV.store.pref("crossfade") > 0) this.liveRender();
      return;
    }
    let src, fullP = null;
    if (!el) { this.previewing = null; this.previewEnded = false; this.seekWait = null; this.previewTo = 0; }
    if (t.kind === "gen" && !el && !NV.synth.cached(id) && NV.synth.preview && (at || 0) < 7) {
      /* preview + full in parallel; play the preview first, swap to the full render when ready */
      fullP = NV.synth.get(t); fullP.catch(() => {});
      let pv = null;
      try { pv = await Promise.race([NV.synth.preview(t), fullP.then(() => null)]); } catch (e) { pv = null; }
      if (token !== this.token) return;
      if (pv && !NV.synth.cached(id)) src = { url: pv.url, preview: true, to: pv.to || 8 };
    }
    if (!src) {
      try { src = await this.sourceFor(t); }
      catch (e) { if (token === this.token) this.fail(id, e.message || "Could not prepare audio."); return; }
    }
    if (token !== this.token && !el) { if (src.obj) URL.revokeObjectURL(src.url); return; }
    if (this.usingPlain && !el) { try { this.plain.pause(); } catch (e) {} this.el = this.els[0]; this.spare = this.els[1]; this.usingPlain = false;
      if (this.graphOK) { this.elGains.get(this.el).gain.value = 1; this.elGains.get(this.spare).gain.value = 0; } }
    if (!el && this.objUrl) { URL.revokeObjectURL(this.objUrl); this.objUrl = null; }
    if (src.obj && !el) this.objUrl = src.url;
    if (!el) target = this.el;
    let reuse = false;
    const pre = this._pre; if (!el) this._pre = null;
    if (!el && pre && pre.id === id && pre.url === src.url && pre.el === this.spare && this.spare !== this.el && this.spare.getAttribute("src") === src.url && !this.spare.error) {
      const a = this.el, b = this.spare; try { a.pause(); } catch (e) {}
      this.el = b; this.spare = a; target = b; reuse = true; b.preload = "auto";
      if (this.graphOK) { const now = this.ac.currentTime; [[b, 1], [a, 0]].forEach(([x, v]) => { const g = this.elGains.get(x).gain; try { g.cancelScheduledValues(0); g.setValueAtTime(v, now); } catch (e) { g.value = v; } }); }
    }
    /* 2026-12-13: hosts that send no CORS header (GitHub Releases copies, Jamendo) play on the plain element at once,
       instead of failing through the Web Audio graph first (that failure made the first tap look dead) */
    if (!el && t.cat === "open" && NOCORS.test(src.url)) { this.startSession(id); this.playPlain(id, src.url, at || 0, play); return; }
    if (!reuse) { target.crossOrigin = "anonymous"; target.src = src.url; }
    target.playbackRate = NV.store.pref("speed"); setPitch(target);
    this.loadedId = id;
    this.pendingSeek = at || 0;
    if (src.peaks) bus().emit("peaks", id);
    if (!el) this.startSession(id);
    if (src.preview) {
      this.previewing = id; this.previewTo = src.to;
      const stage = NV.synth.stageFor && NV.synth.stageFor(id);
      if (stage) stage.then((r) => this.swapFull(id, r, token), () => {});
      fullP.then((r) => this.swapFull(id, r, token), (e) => { if (token === this.token) { this.previewing = null; this.fail(id, e.message || "Could not prepare audio."); } });
    }
    if (play) { this.playEl(target); if (!el) this.watchStart(id, token); }
    else this.setState("paused");
  };
  /* 2026-12-17 (PR load): a stream that neither plays nor errors (a server holding the connection) counts as failed after
     12 s with no data at all; a hung copy is not retried (that would only wait again): its alternates, then the skip, run */
  P.watchStart = function (id, token) {
    clearTimeout(this._wd);
    this._wd = setTimeout(() => {
      const el = this.el;
      if (token !== this.token || this.cur !== id || !el || el.readyState >= 2 || !(this.state === "loading" || this.state === "buffering")) return;
      this.fail(id, "Network error — check your connection (Wikimedia may also be rate-limiting).", -1);
    }, 12000);
  };
  /* ---------- live synthesis (generative tracks before their render is ready) ---------- */
  P.liveStart = function (at) {
    const t = NV.track(this.liveId); const ac = this.ac;
    if (!t || !ac || !this.graphOK) return false;
    if (ac.state !== "running") ac.resume().catch(() => {});
    this.liveStop();
    at = Math.max(0, Math.min(at || 0, t.dur - 0.5));
    const out = ac.createGain(); out.gain.value = 1; out.connect(this.eq[0]);
    const base = ac.currentTime + 0.12;
    const L = (this.live = { id: t.id, from: at, base, out, srcs: [], builtTo: at, O: at - base, timer: null, first: true });
    const build = () => {
      if (this.live !== L) return;
      const horizon = Math.min(t.dur, this.time() + 12);
      let guard = 0;
      while (L.builtTo < horizon - 0.01 && guard++ < 4) {
        const a = L.builtTo, b = Math.min(t.dur, a + 6);
        try { L.lv = L.lv || { ctx: ac, out, O: L.O }; L.lv.first = L.first; const r = NV.synth.liveWindow(t, L.lv, a, b); r.then((x) => { if (this.live === L) L.srcs.push(...x.srcs); else x.srcs.forEach((n) => { try { n.stop(); } catch (e) {} }); }, () => {}); } catch (e) { console.warn("live synth", e); }
        L.first = false; L.builtTo = b;
      }
    };
    build();
    const wall0 = performance.now(), ac0 = ac.currentTime;
    L.timer = setInterval(() => {
      if (this.live !== L) return;
      /* watchdog: if the audio clock is not moving (no output device, or the system holds the engine), fall back to the rendered file */
      if (!L.clockOK) { const w = (performance.now() - wall0) / 1000, a = ac.currentTime - ac0;
        if (a > 0.3) L.clockOK = true; else if (w > 1.5 && ac.state !== "running") ac.resume().catch(() => {}); if (!L.clockOK && w > 3) { L.clockOK = true; this.liveRender(); } }
      build(); this.tick();
      if (this.time() >= t.dur - 0.05) { this.liveStop(); this.liveAt = 0; this.endSession("ended"); this.onEnded(); }
    }, 250);
    this.liveAt = at;
    try { this.keeper && this.keeper.play().catch(() => {}); } catch (e) {}
    this.setState("playing"); bus().emit("time", at);
    return true;
  };
  P.liveRender = function () {
    const id = this.liveId, t = NV.track(id), token = this.token;
    if (!t || this._liveRendering === token) return;
    this._liveRendering = token;
    NV.synth.get(t).then((r) => this.liveSwap(id, r, token), () => {});
  };
  const liveMode = () => /[?&#]live=1/.test(location.href) && !!(NV.synth && NV.synth.liveWindow && P.graphOK) && !(NV.store.pref("crossfade") > 0);
  P.liveStop = function () {
    const L = this.live; if (!L) return;
    this.live = null; clearInterval(L.timer);
    try { this.keeper && this.keeper.pause(); } catch (e) {}
    try { L.out.gain.setTargetAtTime(0, this.ac.currentTime, 0.012); } catch (e) {}
    setTimeout(() => { L.srcs.forEach((n) => { try { n.stop(); } catch (e) {} }); try { L.out.disconnect(); } catch (e) {} }, 90);
  };
  P.liveSwap = function (id, r, token) {
    if (token !== this.token || this.liveId !== id || this.cur !== id) return;
    const el = this.el, playing = !!this.live;
    el.src = r.url; el.playbackRate = NV.store.pref("speed"); setPitch(el);
    this.loadedId = id;
    if (r.peaks) bus().emit("peaks", id);
    if (!playing) { this.pendingSeek = this.liveAt || 0; this.liveId = null; return; }
    this.pendingSeek = this.time() + 0.1;
    const p = el.play();
    const done = () => { if (this.liveId === id && this.cur === id) { this.liveStop(); this.liveId = null; } };
    if (p && p.then) p.then(done, () => { /* keep the live version playing until the end of the track */ this.loadedId = null; });
    else done();
  };

  /* full render arrived while the 8 s preview plays: swap in place, keep position */
  P.swapFull = function (id, r, token) {
    if (token !== this.token || this.previewing !== id || this.cur !== id) return;
    if (r.partial && r.to <= (this.previewTo || 0)) return;
    const el = this.el;
    const sw = this.seekWait;
    const wasPlaying = sw ? sw.play : (!el.paused && !el.ended) || this.previewEnded;
    const at = sw ? sw.s : el.currentTime || 0;
    if (r.partial && at > r.to - 0.4) return; /* still beyond this segment: keep waiting for the next one */
    this.seekWait = null;
    if (r.partial) this.previewTo = r.to; else { this.previewing = null; this.previewTo = 0; }
    this.previewEnded = false;
    el.src = r.url;
    el.playbackRate = NV.store.pref("speed"); setPitch(el);
    this.loadedId = id;
    this.pendingSeek = at;
    if (this.session) this.session.last = at;
    if (r.peaks) bus().emit("peaks", id);
    if (wasPlaying) this.playEl(el);
    else this.setState("paused");
  };
  /* when a gen track starts playing, pre-render the next gen track after 3 s */
  P.prerenderNext = function () {
    const cur = NV.track(this.cur), key = this.token + ":" + this.cur;
    if (!cur || cur.kind !== "gen" || this._preKey === key) return;
    this._preKey = key;
    const token = this.token, curId = this.cur;
    setTimeout(() => {
      const run = () => {
        if (token !== this.token || curId !== this.cur) return;
        const n = NV.track(this.nextId(true));
        if (!n || n.kind !== "gen" || n.id === this.cur || NV.synth.cached(n.id) || liveMode()) return;
        NV.synth.get(cur).catch(() => {}).then(() => { if (token === this.token && !NV.synth.cached(n.id)) NV.synth.get(n, { prefetch: true }).catch(() => {}); });
      };
      if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 2000 }); else run();
    }, 3000);
  };
  function setPitch(el) { el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; }

  P.playEl = function (el) {
    this.ensureGraph();
    const p = el.play();
    if (p && p.catch) p.catch((e) => {
      if (e && e.name === "AbortError") return;
      if (e && e.name === "NotAllowedError") { this.setState("paused"); if (!this._naToast && NV.toast) { this._naToast = 1; NV.toast("Tap play to start the sound"); } return; }
      this.fail(this.cur, "Playback failed: " + (e.message || e.name));
    });
  };

  /* 2026-12-12: raw browser error text ("Failed to fetch", "The element has no supported sources.") becomes one of NAVA's own
     plain sentences, so every error reads clearly and in the chosen language */
  const KNOWN_ERR = /^(The imported file is missing from this device\.|Unknown track|Could not prepare audio\.|Playback aborted\.|Network error — .*|The audio could not be decoded\.|This source is unavailable or blocked\.|Audio error\.|The browser couldn't play this audio\.|The connection was interrupted\.|Playback was interrupted\. Press play again\.|Tap play to start the sound\.|OfflineAudioContext is not available in this browser\.|Couldn't save .*)$/;
  function niceErr(m) {
    m = String(m || "").replace(/^Playback failed: /, "").trim();
    if (KNOWN_ERR.test(m)) return m;
    if (/fetch|network|NetworkError|Load failed|ERR_|offline|connection/i.test(m)) return navigator.onLine === false ? "The connection was interrupted." : "Network error — check your connection (Wikimedia may also be rate-limiting).";
    if (/interrupted|abort/i.test(m)) return "Playback was interrupted. Press play again.";
    if (/NotAllowed|user didn't interact|gesture/i.test(m)) return "Tap play to start the sound.";
    if (/decode|EncodingError/i.test(m)) return "The audio could not be decoded.";
    if (/supported source|no supported|NotSupported|MEDIA_ERR_SRC|format/i.test(m)) return "This source is unavailable or blocked.";
    return "The browser couldn't play this audio.";
  }
  NV.niceErr = niceErr;
  const NOCORS = /github\.com\/[^/]+\/[^/]+\/releases\/download\/|storage\.jamendo\.com/;
  P.playPlain = function (id, url, at, play) {
    if (!this.plain) { this.plain = new Audio(); this.plain.preload = "auto"; bindEl(this.plain); }
    try { if (this.el !== this.plain) this.el.pause(); } catch (e) {}
    this.el = this.plain; this.usingPlain = true; this.loadedId = id;
    this.plain.src = url; this.plain.playbackRate = NV.store.pref("speed"); setPitch(this.plain); this.applyVolume();
    this.pendingSeek = at || 0;
    this.graphNote = "This recording is playing without the Web Audio graph (the server refused a CORS request), so EQ and the visualiser are paused for it.";
    bus().emit("plain", id);
    if (play === false) { this.setState("paused"); return; }
    this.plain.play().catch(plainRefused); this.watchStart(id, this.token);
  };
  /* 2026-12-17 (Drift review): a plain-element retry whose play() is refused. Only a blocked autoplay means "paused";
     a dead source also fires the element's error event, which tries the next copy or fails the track and skips on.
     Before, this catch set "paused" after fail() had set "error", which cancelled the skip, so Drift stopped on a
     dead stream instead of moving on. */
  function plainRefused(e) { if (e && e.name === "NotAllowedError") P.setState("paused"); }
  /* 2026-12-17 (PR load): what a failed stream's server says. Only hosts that answer scripted requests (NAVA shards on
     github.io, Audius and its storage) are asked; the rest go straight to their alternates. */
  const ASKABLE = /^https:\/\/([a-z0-9-]+\.github\.io|api\.audius\.co|[a-z0-9-]+\.audius\.co|[^/]+\.r2\.cloudflarestorage\.com)\//;
  function askServer(url) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 5000);
    return fetch(url, { headers: { Range: "bytes=0-1" }, credentials: "omit", cache: "no-store", signal: ctl.signal })
      .then((r) => { clearTimeout(to); try { ctl.abort(); } catch (e) {} return { retry: r.status === 408 || r.status === 429 || r.status >= 500 || r.ok, busy: r.status === 429 || r.status === 503, after: r.headers.get("retry-after") }; },
        () => { clearTimeout(to); return { retry: navigator.onLine !== false, busy: false, after: null }; });
  }
  P.fail = function (id, msg, code) {
    msg = navigator.onLine === false ? "The connection was interrupted." : niceErr(msg);
    const t = NV.track(id);
    clearTimeout(this._wd);
    /* transient failure (network error, busy or rate-limited server): at most 2 more tries of the same copy, backing off
       with jitter, before the alternates and the skip below */
    const url = (this.el && this.el.getAttribute("src")) || (t && t.src) || "";
    if (t && (code === 2 || code === 4) && !this.usingPlain && ASKABLE.test(url) && navigator.onLine !== false) {
      const r = (this._retry = this._retry || {}), n = r[id] || 0;
      if (n < 2) {
        r[id] = n + 1;
        const token = this.token, el = this.el, at = (el && el.currentTime) || this.pendingSeek || 0;
        this.setState("buffering");
        askServer(url).then((a) => {
          if (token !== this.token || this.cur !== id) return;
          if (!a.retry) { r[id] = 9; this.fail(id, msg, code); return; }
          if (a.busy) NV.busyNote();
          setTimeout(() => {
            if (token !== this.token || this.cur !== id || this.el !== el) return;
            /* a resolved Audius address may have expired: retry through the API address */
            const again = this._aud && AUD_RE.test(t.src) && url !== t.src ? (this._aud.delete(t.src), t.src) : url;
            el.src = again; this.pendingSeek = at; this.playEl(el); this.watchStart(id, token);
          }, NV.backoff(n, a.after));
        });
        return;
      }
    }
    /* 2026-12-16: a track mirrored on a NAVA audio shard keeps its other copies in t.alt (Releases copy, the source's
       own stream, Wikimedia Commons): when one does not play, the next one is tried before the track counts as failed */
    if (t && t.alt && t.alt.length && navigator.onLine !== false) {
      const k = (this._altIdx = this._altIdx || {})[id] || 0;
      if (k < t.alt.length) {
        this._altIdx[id] = k + 1;
        const at = (this.el && this.el.currentTime) || this.pendingSeek || 0;
        this._plainTried = id;
        this.playPlain(id, t.alt[k], at, true);
        return;
      }
    }
    // Classic and catalogue (e.g. Audius content nodes that drop CORS): retry once on a plain element outside the graph
    // (no EQ/visualiser), so the first tap plays instead of needing a second one
    if (t && (t.kind === "classic" || t.cat === "open") && t.src && !this.usingPlain && this._plainTried !== id && navigator.onLine !== false) {
      this._plainTried = id;
      if (!this.plain) { this.plain = new Audio(); this.plain.preload = "auto"; bindEl(this.plain); }
      const at = this.el.currentTime || 0;
      try { this.el.pause(); } catch (e) {}
      this.el = this.plain; this.usingPlain = true; this.loadedId = id;
      this.plain.src = t.src; this.plain.playbackRate = NV.store.pref("speed"); setPitch(this.plain); this.applyVolume();
      this.pendingSeek = at;
      this.graphNote = "This recording is playing without the Web Audio graph (the server refused a CORS request), so EQ and the visualiser are paused for it.";
      bus().emit("plain", id);
      this.plain.play().catch(plainRefused); this.watchStart(id, this.token);
      return;
    }
    this.errors[id] = msg;
    this.bad.add(id); /* never offered again by Autoplay/Drift this session */
    this.setState("error");
    bus().emit("trackerror", { id, msg });
    const token = this.token;
    if (this.nextId(true)) setTimeout(() => { if (token === this.token && this.state === "error") this.next(false); }, 1500);
  };

  /* element events (both elements) */
  function bindEl(el) {
    el.addEventListener("loadedmetadata", () => {
      if (el !== P.el) return;
      const id = P.loadedId, t = NV.track(id);
      if (t && !t.dur && isFinite(el.duration)) { const d = NV.store.pref("durs"); if (!d[id]) { d[id] = Math.round(el.duration); NV.store.setPref("durs", d); bus().emit("dur", id); } }
      if (P.pendingSeek) { try { el.currentTime = P.pendingSeek; } catch (e) {} P.pendingSeek = 0; }
    });
    el.addEventListener("playing", () => { if (isPrime(el)) return; if (P.graphOK && P.elGains.has(el) && el.volume !== 1) el.volume = 1; if (el === P.el) { clearTimeout(P._wd); P._switching = false; P.setState("playing"); P.prerenderNext(); P.preloadNext(); } });
    el.addEventListener("waiting", () => { if (isPrime(el)) return; if (el === P.el && !el.paused) P.setState("buffering"); });
    el.addEventListener("pause", () => { if (isPrime(el)) return; if (el === P.el && P.state !== "error" && !P.xfading && !P.seekWait && !(P._switching && (P.state === "loading" || P.state === "rendering"))) P.setState("paused"); });
    el.addEventListener("timeupdate", () => { if (el === P.el) P.tick(); });
    el.addEventListener("ended", () => { if (isPrime(el)) return;
      if (el === P.el && P.previewing && P.previewing === P.cur) { P.previewEnded = true; P.setState("buffering"); return; }
      if (el === P.el && !P.xfading) { P.endSession("ended"); P.onEnded(); } });
    el.addEventListener("error", () => {
      if (isPrime(el)) return;
      if (el !== P.el || !el.getAttribute("src") && !el.src) return;
      const code = el.error ? el.error.code : 0;
      const msg = { 1: "Playback aborted.", 2: "Network error — check your connection (Wikimedia may also be rate-limiting).", 3: "The audio could not be decoded.", 4: "This source is unavailable or blocked." }[code] || "Audio error.";
      P.fail(P.cur, msg, code);
    });
  }
  P.els.forEach(bindEl);

  P.setState = function (s) { if (this.state === s) return; this.state = s; try { if (this.keeper) { if (s === "playing") this.keeper.play().catch(() => {}); else if (s === "paused" || s === "error" || s === "idle") this.keeper.pause(); } } catch (e) {} bus().emit("state", s); this.updatePosState(); };
  P.isPlaying = function () { return this.state === "playing" || this.state === "buffering"; };
  P.time = function () {
    if (this.liveId && this.liveId === this.cur) return this.live ? this.live.from + Math.max(0, this.ac.currentTime - this.live.base) : this.liveAt || 0;
    if (this.seekWait) return this.seekWait.s;
    if (this._fade && this._fade.out) return this._fade.at;
    /* restored or still loading: report the saved position, not 0, so it survives a reload and an early save */
    if (this.cur && this.loadedId !== this.cur && this.restoreAt) return this.restoreAt;
    if (this.pendingSeek && this.loadedId === this.cur && this.el.readyState < 1) return this.pendingSeek;
    return this.el.currentTime || 0; };
  P.duration = function () { if (this.liveId && this.liveId === this.cur) return this.durationOf(this.cur); if (this.previewing && this.previewing === this.cur) return this.durationOf(this.cur); const d = this.el.duration; return isFinite(d) && d > 0 && this.loadedId === this.cur ? d : this.durationOf(this.cur); };

  let lastPersist = 0;
  P.tick = function () {
    const now = this.time();
    if (this.session && this.isPlaying()) {
      if (this.session.last != null) { const d = now - this.session.last; if (d > 0 && d < 2) this.session.secs += d / (this.el.playbackRate || 1); }
      this.session.last = now;
    }
    bus().emit("time", now);
    const dur = this.duration(), rem = dur - now;
    if (dur && rem < 20 && !this.preparing) this.prepareNext();
    const cf = NV.store.pref("crossfade");
    if (cf > 0 && this.graphOK && !this.liveId && !this.xfading && this.repeat !== "one" && dur > cf * 2 && rem <= cf && rem > 0.3 && this.isPlaying()) this.crossfade(cf);
    if (Date.now() - lastPersist > 5000) { lastPersist = Date.now(); this.persist(); this.snapshotSession(); }
  };

  window.addEventListener("pagehide", () => P.snapshotSession());
  document.addEventListener("visibilitychange", () => { if (document.hidden) P.snapshotSession(); });

  /* drop a track whose stream failed its check from everything still to play */
  P.dropBad = function (id) {
    this.bad.add(id);
    const i = this.order.indexOf(id);
    if (i > this.idx) this.order.splice(i, 1);
    this.upNext = this.upNext.filter((x) => x !== id);
    this.autoList = (this.autoList || []).filter((x) => x !== id);
    bus().emit("queue");
  };
  /* check the next open tracks in the background so a dead stream is removed
     before its turn, never in the middle of listening */
  P.checkAhead = function () {
    if (!NV.probeTrack) return;
    const ids = [...this.upNext, ...this.order.slice(this.idx + 1), ...(this.autoList || [])].slice(0, 3);
    ids.forEach((id) => NV.probeTrack(id).then((ok) => { if (!ok) { this.dropBad(id); if (this.preparing === id) this.prepareNext(); } }));
  };
  P.prepareNext = function () {
    this.checkAhead();
    const id = this.nextId(true); this.preparing = id || "none";
    const t = NV.track(id);
    if (t && t.kind === "gen" && !liveMode()) NV.synth.get(t, { prefetch: true }).catch(() => {});
  };

  P.crossfade = async function (cf) {
    const id = this.nextId(true); const t = NV.track(id);
    if (this.usingPlain || !t || (t.kind === "gen" && !NV.synth.cached(id)) || t.kind === "import") return;
    this.xfading = true;
    const old = this.el, nu = this.spare;
    const src = t.kind === "classic" ? t.src : NV.synth.cached(id).url;
    if (nu.getAttribute("src") !== src) nu.src = src; nu.preload = "auto"; this._pre = null; nu.playbackRate = NV.store.pref("speed"); setPitch(nu);
    const g0 = this.elGains.get(old), g1 = this.elGains.get(nu);
    /* 2026-12-17 (PR motion): the incoming track stays silent until it really plays, then both gains move together
       on an equal-power curve (sin/cos: the summed loudness of two different songs stays level, where the old linear
       ramps dipped by ~3 dB halfway). Before, the ramps were scheduled before play() resolved, so a stream that took
       a second to start came in already half-way up while the outgoing song was fading for nothing. The fade is
       never longer than what is left of the outgoing song. */
    g1.gain.cancelScheduledValues(0); g1.gain.setValueAtTime(0, this.ac.currentTime);
    try { await nu.play(); } catch (e) { this.xfading = false; this._xfNext = false; g0.gain.cancelScheduledValues(0); g0.gain.setValueAtTime(1, this.ac.currentTime); return; }
    { const now = this.ac.currentTime, left = (old.duration || 0) - (old.currentTime || 0), len = Math.max(0.3, Math.min(cf, isFinite(left) && left > 0 ? left : cf));
      const n = Math.max(2, Math.ceil(len * 100)), up = new Float32Array(n), down = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * Math.PI / 2; up[i] = Math.sin(x); down[i] = Math.cos(x); }
      down[n - 1] = 0; up[n - 1] = 1;
      try { g1.gain.cancelScheduledValues(0); g1.gain.setValueCurveAtTime(up, now, len); g0.gain.cancelScheduledValues(0); g0.gain.setValueCurveAtTime(down, now, len); }
      catch (e) { g1.gain.setValueAtTime(0, now); g1.gain.linearRampToValueAtTime(1, now + len); g0.gain.setValueAtTime(1, now); g0.gain.linearRampToValueAtTime(0, now + len); }
      cf = len; }
    this.endSession("ended");
    this.advance(true, true);
    this.el = nu; this.spare = old; this.loadedId = this.cur;
    this.startSession(this.cur);
    this.setState("playing");
    const fin = () => { clearTimeout(this._xf && this._xf.timer); old.pause(); try { g0.gain.cancelScheduledValues(0); g0.gain.setValueAtTime(0, this.ac.currentTime); } catch (e) {} /* a curve still running would make later gain writes throw */
      this.xfading = false; this.preparing = null; this._xf = null; };
    this._xf = { fin, g1, timer: setTimeout(fin, cf * 1000 + 100) };
    /* Next pressed while the fade was starting: honour it now */
    if (this._xfNext) { this._xfNext = false; this.next(); }
  };
  /* end a running crossfade at once: the incoming track takes full volume */
  P.cutCrossfade = function () {
    if (!this._xf) return;
    const { fin, g1 } = this._xf;
    try { const now = this.ac.currentTime; g1.gain.cancelScheduledValues(0); g1.gain.setValueAtTime(1, now); } catch (e) {}
    fin();
  };

  /* ---------- queue logic ---------- */
  P.nextId = function (auto) {
    if (auto && this.repeat === "one") return this.cur;
    if (this.upNext.length) return this.upNext[0];
    if (this.idx + 1 < this.order.length) return this.order[this.idx + 1];
    if (this.repeat === "all" && this.order.length) return this.order[0];
    if (NV.store.pref("autoplay")) { this.fillAuto(); return this.autoList[0] || null; }
    return null;
  };
  P.fillAuto = function () {
    if (this.autoList.length || !NV.recommend) return;
    try { this.autoList = NV.recommend.autoplay(this.cur, [...this.order, ...this.upNext], 10); } catch (e) { this.autoList = []; }
    bus().emit("queue");
  };
  /* move pointer to next track; returns id or null. noLoad: used by crossfade */
  P.advance = function (auto, noLoad) {
    this.preparing = null;
    let id = null;
    if (this.upNext.length) { id = this.upNext.shift(); this.fromQ = true; }
    else if (this.idx + 1 < this.order.length) { this.idx++; id = this.order[this.idx]; this.fromQ = false; }
    else if (this.repeat === "all" && this.order.length) {
      if (this.shuffle) { const last = this.order[this.order.length - 1]; this.order = fisherYates(this.order.slice()); if (this.order.length > 1 && this.order[0] === last) { const j = 1 + Math.floor(Math.random() * (this.order.length - 1)); [this.order[0], this.order[j]] = [this.order[j], this.order[0]]; } }
      this.idx = 0; id = this.order[0]; this.fromQ = false;
    } else if (NV.store.pref("autoplay")) {
      this.fillAuto();
      id = this.autoList.shift() || null;
      if (id) { this.order.push(id); this.idx = this.order.length - 1; this.fromQ = false; if (this.ctx.label.indexOf("Autoplay") < 0 && !/^Drift/.test(this.ctx.label)) this.ctx = { label: "Autoplay · " + (this.ctx.label || "NAVA"), href: this.ctx.href }; }
    }
    if (!id) return null;
    this.cur = id; bus().emit("queue");
    if (!noLoad) this.load(id, { play: true });
    else { bus().emit("track", id); this.updateSession(NV.track(id)); this.persist(); }
    return id;
  };
  P.onEnded = function () {
    if (this.sleep && this.sleep.end) { this.cancelSleep(); this.setState("paused"); NV.toast && NV.toast("Sleep timer: stopped at end of track"); return; }
    if (this.repeat === "one" && this.liveId === this.cur) { this.startSession(this.cur); this.liveStart(0); return; }
    if (this.repeat === "one") { this.el.currentTime = 0; this.startSession(this.cur); this.playEl(this.el); return; }
    if (!this.advance(true)) { this.setState("paused"); this.el.currentTime = 0; bus().emit("time", 0); }
  };

  /* ---------- public controls ---------- */
  /* 2026-12-16: NAVA's audio shards (nava-audio-1, -2, ...) list every copied track in shards.json. Read once when the
     browser is idle; a catalogue track that has a shard copy but still points at a host without CORS (GitHub Releases,
     Jamendo, Wikimedia) switches to the copy, so it plays through the Web Audio graph (EQ, visualiser) and without a VPN.
     The old address stays first in t.alt. A failed or slow read changes nothing. */
  const SHARDS = "https://alimotaharyn1386-pixel.github.io/nava-audio-1/shards.json";
  P.loadShards = function () {
    if (this._shardsP) return this._shardsP;
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), 6000);
    this._shardsP = NV.fetchRetry(SHARDS, { credentials: "omit", signal: ctl && ctl.signal }, { tries: 3, timeout: 6000 }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      clearTimeout(to);
      const map = (j && j.tracks) || {}; let n = 0;
      (NV.data.tracks || []).forEach((t) => {
        const base = map[t.id]; if (!base || !/^https:\/\/[a-z0-9-]+\.github\.io\//.test(base) || !t.src || t.src.startsWith(base)) return;
        if (t.cat !== "open" || t.kind !== "classic") return;
        t.alt = [t.src].concat((t.alt || []).filter((u) => u !== t.src)); t.src = base + t.id + ".mp3"; t.shard = t.shard || 1; n++;
      });
      return n;
    }).catch(() => { clearTimeout(to); return 0; });
    return this._shardsP;
  };
  P.playList = function (ids, start = 0, ctx = {}, opts = {}) {
    ids = ids.filter((id) => NV.track(id));
    if (!ids.length) return;
    this.ctx = { label: ctx.label || "", href: ctx.href || "" };
    if (!/^Drift/.test(this.ctx.label)) this.drift = null;
    this.ctxIds = ids.slice();
    this.autoList = [];
    const shuffle = opts.shuffle !== undefined ? opts.shuffle : this.shuffle;
    if (opts.shuffle !== undefined) { this.shuffle = opts.shuffle; NV.store.setPref("shuffle", this.shuffle); bus().emit("modes"); }
    if (shuffle) {
      const first = opts.shuffle && opts.random ? ids[Math.floor(Math.random() * ids.length)] : ids[start];
      this.order = [first, ...fisherYates(ids.filter((x, i) => x !== first || ids.indexOf(x) !== i))];
      this.idx = 0;
    } else { this.order = ids.slice(); this.idx = Math.max(0, Math.min(start, ids.length - 1)); }
    bus().emit("queue");
    this.load(this.order[this.idx], { play: true, at: opts.at && this.order[this.idx] === ids[start] ? opts.at : 0 });
  };
  P.play = function () {
    if (!this.cur) { const ids = NV.data.playlists[0].tracks; this.playList(ids, 0, { label: NV.data.playlists[0].title, href: "#/playlist/" + NV.data.playlists[0].id }); return; }
    this.ensureGraph();
    if (this.liveId && this.liveId === this.cur) { if (!this.live) this.liveStart(this.liveAt || 0); return; }
    if (this.state === "error" || this.loadedId !== this.cur || !this.el.src) { this.load(this.cur, { play: true, at: this.restoreAt || 0 }); return; }
    if (this._fade && this._fade.out) { const p = this._fadeP(); this._fade.out = false; this.setState("playing"); this.fadeIn(this.fadeEl(), Math.max(0, Math.min(1, p))); return; }
    const fe = this.fadeEl(), soft = !document.hidden && fe && fe.paused && fe.currentTime > 0;
    if (soft) { if (this.graphRouted()) { try { this._holdGain(); this.pauseGain.gain.setValueAtTime(0, this.ac.currentTime); } catch (e) {} } else fe.volume = 0;
      const fn = () => { this._fadeInL = null; this.fadeIn(fe, 0); }; this._fadeInL = { el: fe, fn }; fe.addEventListener("playing", fn, { once: true });
      setTimeout(() => { if (!this._fade && fe.paused === false && ((this.graphRouted() && this.pauseGain.gain.value < 0.01) || (!this.graphRouted() && fe.volume === 0))) this.fadeIn(fe, 0); }, 800); } /* only when the fade never started */
    if (this.usingPlain && this.plain) { this.plain.play().catch(() => {}); return; }
    this.playEl(this.el);
  };
  P.hardPause = function () { this.cancelFade(true); if (this.live) { this.liveAt = this.time(); this.liveStop(); } this.previewEnded = false; this.seekWait = null; this.el.pause(); if (this.plain) this.plain.pause(); this.setState("paused"); this.persist(); };
  /* ---------- soft pause (2026-12-16): pause fades out over 300 ms, play fades in over 400 ms ----------
     References: AES Convention 144 (fade lengths) puts the shortest artifact-free fades at 50–100 ms in and
     100–200 ms out; shipping players use 175–500 ms (Clementine/Winamp ~250, NaviBeat 500); fades past ~300 ms on
     pause make the button feel slow. The gain follows a dB-linear curve (−48 dB → 0 dB, offset so it ends at exactly
     0 and 1), i.e. loudness changes evenly, not a linear amplitude ramp.
     Progress p (0 = silent, 1 = full) moves linearly in time; gain = curve(p). A toggle during a fade reads p at that
     instant and runs the other way from there, so the gain never jumps.
     With the Web Audio graph: pauseGain (after the analyser) gets a precomputed setValueCurveAtTime; EQ, level and
     the visualiser are untouched. Without it: the element volume follows the same curve on requestAnimationFrame
     (equal-power there, since it steps once per frame; a timer finishes it if frames stop). element.pause() runs only after the fade has reached silence.
     Seek and next/previous use a short anti-click dip (12 ms down, silent while the jump happens, 40 ms up). A hidden page, live synth and the
     sleep timer (its own 10 s fade) pause at once. The position shown stays where pause was pressed. */
  const FADE_OUT = 0.3, FADE_IN = 0.4, RANGE_DB = 48, FLOOR = Math.pow(10, -RANGE_DB / 20);
  const curve = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : (Math.pow(10, (-RANGE_DB * (1 - p)) / 20) - FLOOR) / (1 - FLOOR));
  /* the plain element only changes volume once per frame (~16 ms), where the dB curve's steep top would step audibly;
     it uses the equal-power curve instead (also perceptual, flat at the top, at most ~0.09 per frame over 300 ms) */
  const plainCurve = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.sin((p * Math.PI) / 2));
  NV.fadeCurve = { curve, plainCurve, FADE_OUT, FADE_IN };
  P.fadeEl = function () { return this.usingPlain && this.plain ? this.plain : this.el; };
  P.viaGraph = function () { return !!(this.graphOK && this.pauseGain && !this.usingPlain && this.ac && this.ac.state === "running"); };
  /* the element is wired into the Web Audio graph (whether or not the context is running right now). Its volume must
     then stay 1: the spec says element volume still applies to a MediaElementAudioSourceNode, and nothing in the graph
     path ever sets it back, so a fade written to el.volume while the context was suspended/interrupted left it at 0
     (silent playback that survives track changes). Fades on a routed element go to pauseGain only. */
  P.graphRouted = function () { return !!(this.graphOK && this.pauseGain && !this.usingPlain); };
  /* hold pauseGain where it is now and drop every scheduled change */
  P._holdGain = function () {
    const g = this.pauseGain.gain, now = this.ac.currentTime;
    if (g.cancelAndHoldAtTime) { try { g.cancelAndHoldAtTime(now); return now; } catch (e) {} }
    const v = g.value; g.cancelScheduledValues(0); g.setValueAtTime(v, now); return now;
  };
  /* run pauseGain (graph) or the element volume (plain) from progress p0 to p1 over dur seconds; returns the fade */
  P._ramp = function (f, el, p0, p1, dur) {
    f.p0 = p0; f.p1 = p1; f.dur = Math.max(0.001, dur);
    if (!f.plain) {
      const g = this.pauseGain.gain, t0 = this._holdGain(), n = Math.max(2, Math.ceil(f.dur * 200)), c = new Float32Array(n);
      for (let i = 0; i < n; i++) c[i] = curve(p0 + ((p1 - p0) * i) / (n - 1));
      c[0] = Math.max(0, Math.min(1, g.value)); /* start exactly where the gain is */
      f.t0 = t0; const at = () => this.ac.currentTime;
      try { g.setValueCurveAtTime(c, t0, f.dur); } catch (e) { g.setTargetAtTime(curve(p1), t0, f.dur / 5); }
      f.p = () => { const k = Math.max(0, Math.min(1, (at() - f.t0) / f.dur)); return p0 + (p1 - p0) * k; };
      return f;
    }
    const v1 = this._userVol(), t0 = performance.now();
    f.t0 = t0; f.v1 = v1;
    f.p = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / (f.dur * 1000))); return p0 + (p1 - p0) * k; };
    const step = () => { if (this._fade !== f) return; const p = f.p(); try { el.volume = Math.max(0, Math.min(1, v1 * plainCurve(p))); } catch (e) {}
      if (p === p1) { if (f.done) f.done(); return; } f.raf = requestAnimationFrame(step); };
    step();
    return f;
  };
  P._userVol = function () { const raw = +NV.store.pref("volume"), v = NV.store.pref("muted") ? 0 : Math.max(0, Math.min(1, isFinite(raw) ? raw : 0.8)); return v * v; };
  /* where the soft-pause level is right now, as progress 0..1 */
  P._fadeP = function () { const f = this._fade; return f && f.p ? f.p() : 1; };
  P.cancelFade = function (force) {
    if (force && this._fadeInL) { try { this._fadeInL.el.removeEventListener("playing", this._fadeInL.fn); } catch (e) {} this._fadeInL = null; }
    const f = this._fade || (force ? { plain: true } : null); if (!f) return; this._fade = null;
    clearTimeout(f.timer); if (f.raf) cancelAnimationFrame(f.raf);
    if (this.pauseGain && !(this._acUntil > performance.now())) { try { this._holdGain(); this.pauseGain.gain.setValueAtTime(1, this.ac.currentTime); } catch (e) { this.pauseGain.gain.value = 1; } }
    if (f.plain) this.applyVolume();
  };
  /* short anti-click dip around a seek or a track change (graph only; the plain element has no sample-accurate volume) */
  P.antiClick = function (fn, any) {
    const el = this.fadeEl();
    if (!this.viaGraph() || document.hidden || !el || el.paused || (!any && !this.isPlaying())) { fn(); return; }
    const f = this._fade; if (f) { clearTimeout(f.timer); if (f.raf) cancelAnimationFrame(f.raf); this._fade = null; } /* a soft fade in progress is replaced by the dip */
    /* explicit curves (each carries its own start value), so nothing depends on an earlier automation event */
    const g = this.pauseGain.gain, t0 = this._holdGain(), v = Math.max(0, Math.min(1, g.value)), dn = new Float32Array(13), up = new Float32Array(41);
    for (let i = 0; i < 13; i++) dn[i] = v * (1 - i / 12);
    for (let i = 0; i < 41; i++) up[i] = Math.sin(((i / 40) * Math.PI) / 2);
    /* 2026-12-17 (Drift review): when the second curve is refused (a fast skip landed inside one already scheduled), the
       fallback clears what was scheduled before setting 1; before, its setValueAtTime overlapped the first curve and threw
       an uncaught error on rapid skips */
    try { g.setValueCurveAtTime(dn, t0, 0.012); g.setValueCurveAtTime(up, t0 + 0.024, 0.04); } catch (e) { try { g.cancelScheduledValues(t0); g.setValueAtTime(1, t0); } catch (x) { g.value = 1; } }
    this._acUntil = performance.now() + 100;
    clearTimeout(this._acT); this._acT = setTimeout(fn, 18);
  };
  P.pause = function (o) {
    const el = this.fadeEl();
    if ((o && o.hard) || document.hidden || this.live || this.liveId === this.cur || this.state !== "playing" || !el || el.paused) return this.hardPause();
    if (this.graphRouted() && !this.viaGraph()) return this.hardPause(); /* context not running: nothing is audible, so no fade (and never one on el.volume) */
    if (this._fade && this._fade.out) return;
    const p0 = this._fade ? this._fadeP() : 1, prev = this._fade;
    if (prev) { clearTimeout(prev.timer); if (prev.raf) cancelAnimationFrame(prev.raf); }
    if (this._fadeInL) { try { this._fadeInL.el.removeEventListener("playing", this._fadeInL.fn); } catch (e) {} this._fadeInL = null; }
    const at = el.currentTime, f = (this._fade = { out: true, at, plain: !this.graphRouted() });
    this.previewEnded = false; this.seekWait = null;
    this.setState("paused"); bus().emit("time", at);
    const finish = () => { if (this._fade !== f) return; clearTimeout(f.timer); if (f.raf) cancelAnimationFrame(f.raf);
      try { el.pause(); if (this.plain && this.plain !== el) this.plain.pause(); if (Math.abs(el.currentTime - at) < 1) el.currentTime = at; } catch (e) {}
      this._fade = null; if (this.pauseGain) { try { this._holdGain(); this.pauseGain.gain.setValueAtTime(1, this.ac.currentTime + 0.08); } catch (e) {} } /* back to 1 once the paused element is surely silent */ if (f.plain) this.applyVolume(); this.persist(); };
    f.done = finish; f.level = () => (f.plain ? plainCurve : curve)(f.p());
    this._ramp(f, el, p0, 0, FADE_OUT * p0);
    f.timer = setTimeout(finish, FADE_OUT * p0 * 1000 + (f.plain ? 80 : 20));
  };
  /* fade in after play starts; from the current progress when pause was still fading (no restart) */
  P.fadeIn = function (el, from) {
    if (document.hidden) return;
    const prev = this._fade; if (prev) { clearTimeout(prev.timer); if (prev.raf) cancelAnimationFrame(prev.raf); }
    const f = (this._fade = { out: false, plain: !this.graphRouted() });
    f.level = () => (f.plain ? plainCurve : curve)(f.p());
    f.done = () => { if (this._fade === f) { this._fade = null; if (f.plain) this.applyVolume(); } };
    this._ramp(f, el, from, 1, FADE_IN * (1 - from));
    f.timer = setTimeout(f.done, FADE_IN * (1 - from) * 1000 + 40);
  };
  P.toggle = function () { this.isPlaying() || this.state === "loading" || this.state === "rendering" ? this.pause() : this.play(); };
  P.next = function (user = true) {
    if (this.xfading) { if (!this._xf) { this._xfNext = true; return; } this.cutCrossfade(); }
    if (user) this.endSession("skip");
    const id = this.advance(false);
    if (!id) { this.pause(); NV.toast && NV.toast("End of queue"); }
  };
  P.prev = function () {
    if (this.xfading) { if (!this._xf) return; this.cutCrossfade(); }
    if (this.time() > 3) { this.seek(0); return; }
    const to = this.fromQ ? this.idx : this.idx - 1; /* a queued track goes back to the context track before it */
    if (to < 0 || !this.order[to]) { this.seek(0); return; }
    this.endSession("skip");
    this.idx = to;
    this.fromQ = false;
    this.cur = this.order[this.idx]; bus().emit("queue");
    this.load(this.cur, { play: true });
  };
  P.seek = function (s) {
    const d = this.duration();
    s = Math.max(0, d ? Math.min(s, d - 0.25) : s);
    if (this.liveId && this.liveId === this.cur) { if (this.live) this.liveStart(s); else this.liveAt = s; if (this.session) this.session.last = s; bus().emit("time", s); this.updatePosState(); return; }
    if (this.loadedId !== this.cur) { this.restoreAt = s; bus().emit("time", s); return; }
    /* seeking past the part of a generative track rendered so far: hold there, resume at the exact spot when it is ready */
    if (this.previewing && this.previewing === this.cur && s > (this.previewTo || 8) - 0.4) {
      const play = this.seekWait ? this.seekWait.play : this.isPlaying() || this.previewEnded;
      this.seekWait = { s, play };
      try { this.el.pause(); } catch (e) {}
      this.setState(play ? "buffering" : "paused");
      bus().emit("time", s); return;
    }
    if (this.seekWait) { const play = this.seekWait.play; this.seekWait = null; if (play && this.el.paused) this.playEl(this.el); }
    this.antiClick(() => { try { this.el.currentTime = s; } catch (e) {} });
    if (this.session) this.session.last = s;
    bus().emit("time", s); this.updatePosState();
  };
  P.seekBy = function (d) { this.seek(this.time() + d); };
  P.setShuffle = function (on) {
    this.shuffle = on; NV.store.setPref("shuffle", on);
    if (this.order.length) {
      /* while a queued track plays, the context position is order[idx], not cur */
      const anchor = this.fromQ ? this.order[this.idx] : this.cur;
      if (on) { const rest = this.order.filter((x, i) => i !== this.idx); this.order = [anchor, ...fisherYates(rest)]; this.idx = 0; }
      else {
        const base = (this.ctxIds.length ? this.ctxIds : this.order).slice();
        this.order = base.concat(this.order.filter((id) => !base.includes(id))); /* keep autoplay additions */
        this.idx = Math.max(0, this.order.indexOf(anchor));
      }
    }
    bus().emit("modes"); bus().emit("queue"); this.persist();
  };
  P.cycleRepeat = function () { const m = { off: "all", all: "one", one: "off" }; this.repeat = m[this.repeat]; NV.store.setPref("repeat", this.repeat); bus().emit("modes"); this.preparing = null; };
  P.setSpeed = function (r) { if (this.liveId && r !== 1) this.liveRender(); r = Math.max(0.5, Math.min(2, r)); NV.store.setPref("speed", r); this.els.forEach((el) => { el.playbackRate = r; setPitch(el); }); bus().emit("speed", r); this.updatePosState(); };

  P.playNext = function (ids) { this.upNext.unshift(...ids.filter((id) => NV.track(id))); bus().emit("queue"); this.persist(); if (!this.cur) this.next(false); };
  P.addToQueue = function (ids) { this.upNext.push(...ids.filter((id) => NV.track(id))); bus().emit("queue"); this.persist(); if (!this.cur) this.next(false); };
  P.removeUpNext = function (i) { const r = this.upNext.splice(i, 1); bus().emit("queue"); this.persist(); return r[0]; };
  P.moveUpNext = function (from, to) { if (to < 0 || to >= this.upNext.length) return; const [x] = this.upNext.splice(from, 1); this.upNext.splice(to, 0, x); bus().emit("queue"); this.persist(); };
  P.removeCtx = function (i) { const j = this.idx + 1 + i; if (j < this.order.length) this.order.splice(j, 1); bus().emit("queue"); this.persist(); };
  P.moveCtx = function (from, to) { const a = this.idx + 1 + from, b = this.idx + 1 + to; if (b <= this.idx || b >= this.order.length) return; const [x] = this.order.splice(a, 1); this.order.splice(b, 0, x); bus().emit("queue"); this.persist(); };
  P.clearQueue = function () { this.upNext = []; this.order = this.order.slice(0, this.idx + 1); this.autoList = []; bus().emit("queue"); this.persist(); };
  P.upcoming = function () { return this.order.slice(this.idx + 1); };
  P.jumpUpNext = function (i) { this.endSession("skip"); const [id] = this.upNext.splice(i, 1); this.cur = id; this.fromQ = true; bus().emit("queue"); this.load(id); };
  P.jumpCtx = function (i) { this.endSession("skip"); this.idx = this.idx + 1 + i; this.cur = this.order[this.idx]; this.fromQ = false; bus().emit("queue"); this.load(this.cur); };
  P.jumpAuto = function (i) { this.endSession("skip"); const [id] = this.autoList.splice(i, 1); this.order.push(id); this.idx = this.order.length - 1; this.cur = id; bus().emit("queue"); this.load(id); };

  /* ---------- sleep timer ---------- */
  P.setSleep = function (mins) {
    this.cancelSleep(true);
    if (mins === "end") { this.sleep = { end: true }; bus().emit("sleep", this.sleep); return; }
    if (!mins) { bus().emit("sleep", null); return; }
    const at = Date.now() + mins * 60000;
    this.sleep = { at, t: setTimeout(() => this.sleepFade(), Math.max(0, mins * 60000 - 10000)) };
    bus().emit("sleep", this.sleep);
  };
  P.sleepFade = function () {
    const fade = 10;
    if (this.graphOK && this.sleepGain) {
      const now = this.ac.currentTime; this.sleepGain.gain.cancelScheduledValues(now); this.sleepGain.gain.setValueAtTime(1, now); this.sleepGain.gain.linearRampToValueAtTime(0.0001, now + fade);
    } else { const v0 = this.el.volume; let k = 0; const iv = setInterval(() => { k++; this.el.volume = v0 * Math.max(0, 1 - k / 20); if (k >= 20) clearInterval(iv); }, fade * 50); }
    setTimeout(() => { this.pause({ hard: true }); this.cancelSleep(); NV.toast && NV.toast("Sleep timer: paused. Sleep well."); }, fade * 1000);
  };
  P.cancelSleep = function (silent) {
    if (this.sleep && this.sleep.t) clearTimeout(this.sleep.t);
    this.sleep = null;
    if (this.sleepGain) { this.sleepGain.gain.cancelScheduledValues(this.ac.currentTime); this.sleepGain.gain.setValueAtTime(1, this.ac.currentTime); }
    this.applyVolume();
    if (!silent) bus().emit("sleep", null);
  };

  /* ---------- persistence ---------- */
  P.persist = function () {
    NV.store.saveQueue({ ctx: this.ctx, ctxIds: this.ctxIds, order: this.order, idx: this.idx, upNext: this.upNext, cur: this.cur, t: Math.floor(this.time()), shuffle: this.shuffle });
  };
  P.restore = function () {
    this.shuffle = !!NV.store.pref("shuffle"); this.repeat = NV.store.pref("repeat") || "off";
    const q = NV.store.queueState();
    if (q && q.cur && NV.track(q.cur)) {
      const ok = (a) => (Array.isArray(a) ? a.filter((id) => NV.track(id)) : []);
      this.ctx = q.ctx || { label: "", href: "" }; this.ctxIds = ok(q.ctxIds); this.order = ok(q.order);
      this.idx = Math.max(0, this.order.indexOf(q.cur)); if (this.order[this.idx] !== q.cur) { this.order.unshift(q.cur); this.idx = 0; }
      this.upNext = ok(q.upNext); this.cur = q.cur; this.restoreAt = q.t || 0; this.state = "paused";
      bus().emit("track", this.cur); bus().emit("queue"); bus().emit("time", this.restoreAt);
      this.updateSession(NV.track(this.cur));
    }
  };

  /* ---------- Media Session ---------- */
  P.updateSession = function (t) {
    if (!("mediaSession" in navigator) || !t) return;
    try {
      const a = NV.data.A[t.artistId];
      const art = NV.artFor ? NV.artFor(t) : "";
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: a ? a.name : t.artist || "Unknown artist", album: (NV.data.AL[t.albumId] || {}).title || t.album || "", artwork: art ? [{ src: art, sizes: "512x512" }] : [] });
    } catch (e) {}
  };
  P.updatePosState = function () {
    try {
      if (!("mediaSession" in navigator)) return;
      navigator.mediaSession.playbackState = this.isPlaying() ? "playing" : "paused";
      const d = this.duration();
      if (d && navigator.mediaSession.setPositionState) navigator.mediaSession.setPositionState({ duration: d, position: Math.min(d, this.time()), playbackRate: this.el.playbackRate || 1 });
    } catch (e) {}
  };
  if ("mediaSession" in navigator) {
    const h = {
      play: () => P.play(), pause: () => P.pause(), previoustrack: () => P.prev(), nexttrack: () => P.next(),
      seekbackward: (d) => P.seekBy(-(d.seekOffset || 10)), seekforward: (d) => P.seekBy(d.seekOffset || 10), seekto: (d) => P.seek(d.seekTime),
    };
    for (const k in h) { try { navigator.mediaSession.setActionHandler(k, h[k]); } catch (e) {} }
  }

  /* 2026-12-17 (PR load): pointing at (or pressing) an Audius row resolves its stream address ahead of the click, so the
     first play skips the API redirect too; one small JSON read per row, cached 4 minutes */
  ["pointerover", "pointerdown"].forEach((ev) => document.addEventListener(ev, (e) => {
    const row = e.target && e.target.closest && e.target.closest(".trow[data-id]"); if (!row || lowData()) return;
    const t = NV.track(row.getAttribute("data-id")); if (t && AUD_RE.test(t.src || "")) P.resolveAudius(t);
  }, { capture: true, passive: true }));
  NV.player = P;
  /* read shards.json once the first screen is done (idle, after 3 s) */
  setTimeout(() => { const go = () => P.loadShards(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 8000 }); else go(); }, 3000);
})();
