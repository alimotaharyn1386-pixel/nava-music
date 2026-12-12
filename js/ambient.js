/* NAVA — Ambient soundscape mixer. Four layers synthesised live with Web Audio (no files), on their own AudioContext so
   they sit under the music (see out()). Starts only from a user action; levels persist in the store. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const LAYERS = [["rain", "Rain"], ["fire", "Fire"], ["ocean", "Ocean waves"], ["night", "Night"]];
  const PRESETS = {
    Cozy: { rain: 0.35, fire: 0.65, ocean: 0, night: 0.2 },
    Storm: { rain: 0.9, fire: 0, ocean: 0.4, night: 0 },
    Seaside: { rain: 0, fire: 0, ocean: 0.8, night: 0.3 },
    Off: { rain: 0, fire: 0, ocean: 0, night: 0 },
  };
  const DEF = { rain: 0, fire: 0, ocean: 0, night: 0, master: 0.6 };

  /* ---------- noise ---------- */
  function noise(ac, kind, secs) {
    const n = Math.floor(ac.sampleRate * secs), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else d[i] = w;
    }
    // short crossfade so the loop point doesn't click
    const f = Math.min(2000, n >> 3); for (let i = 0; i < f; i++) { const g = i / f; d[i] = d[i] * g + d[n - f + i] * (1 - g); }
    return buf;
  }
  function loop(ac, buf, dest, nodes) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random() * 0.5; s.connect(dest); nodes.push(s); return s; }
  const filt = (ac, type, f, q, nodes) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; nodes.push(b); return b; };
  const gain = (ac, v, nodes) => { const g = ac.createGain(); g.gain.value = v; nodes.push(g); return g; };

  /* ---------- graph (works on AudioContext and OfflineAudioContext) ---------- */
  function buildGraph(ac, dest, levels) {
    const nodes = [], sources = [];
    const master = gain(ac, levels.master != null ? levels.master : DEF.master, nodes); master.connect(dest);
    const L = {};
    LAYERS.forEach(([k]) => { L[k] = gain(ac, curve(levels[k] || 0), nodes); L[k].connect(master); });
    const white = noise(ac, "white", 3), pink = noise(ac, "pink", 4), brown = noise(ac, "brown", 4);
    const click = noise(ac, "white", 0.04); const cd = click.getChannelData(0); for (let i = 0; i < cd.length; i++) cd[i] *= Math.exp(-i / (ac.sampleRate * 0.004));

    // Rain: filtered noise bed + random drop transients
    const rHp = filt(ac, "highpass", 450, 0.5, nodes), rLp = filt(ac, "lowpass", 6500, 0.4, nodes), rBed = gain(ac, 0.32, nodes);
    sources.push(loop(ac, white, rHp, nodes)); rHp.connect(rLp); rLp.connect(rBed); rBed.connect(L.rain);
    const rDrops = gain(ac, 1, nodes); rDrops.connect(L.rain);
    // Fire: brown-noise roar + crackle impulses
    const fLp = filt(ac, "lowpass", 700, 0.7, nodes), fBed = gain(ac, 0.9, nodes);
    sources.push(loop(ac, brown, fLp, nodes)); fLp.connect(fBed); fBed.connect(L.fire);
    const fHp = filt(ac, "highpass", 1400, 0.6, nodes); fHp.connect(L.fire);
    // Ocean: noise through a slowly modulated lowpass with a gain swell
    const oLp = filt(ac, "lowpass", 650, 0.8, nodes), oSwell = gain(ac, 0.45, nodes);
    sources.push(loop(ac, pink, oLp, nodes)); oLp.connect(oSwell); oSwell.connect(L.ocean);
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.085; nodes.push(lfo);
    const lfoF = gain(ac, 480, nodes), lfoG = gain(ac, 0.4, nodes);
    lfo.connect(lfoF); lfoF.connect(oLp.frequency); lfo.connect(lfoG); lfoG.connect(oSwell.gain); sources.push(lfo);
    const lfo2 = ac.createOscillator(); lfo2.frequency.value = 0.031; nodes.push(lfo2); const lfo2F = gain(ac, 220, nodes); lfo2.connect(lfo2F); lfo2F.connect(oLp.frequency); sources.push(lfo2);
    // Night: low pink-noise air + occasional soft chirps
    const nLp = filt(ac, "lowpass", 1100, 0.5, nodes), nBed = gain(ac, 0.5, nodes);
    sources.push(loop(ac, pink, nLp, nodes)); nLp.connect(nBed); nBed.connect(L.night);
    const nChirps = gain(ac, 1, nodes); nChirps.connect(L.night);

    const ev = {
      rain(t) {
        const s = ac.createBufferSource(); s.buffer = click; s.playbackRate.value = 0.6 + Math.random() * 0.8;
        const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800 + Math.random() * 4200; bp.Q.value = 6 + Math.random() * 6;
        const g = ac.createGain(); const pk = 0.15 + Math.random() * 0.5;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        s.connect(bp); bp.connect(g); g.connect(rDrops); s.start(t); s.stop(t + 0.08);
      },
      fire(t) {
        const s = ac.createBufferSource(); s.buffer = click; s.playbackRate.value = 0.4 + Math.random() * 1.4;
        const g = ac.createGain(); g.gain.value = 0.25 + Math.random() * 0.9;
        s.connect(g); g.connect(fHp); s.start(t); s.stop(t + 0.06);
      },
      night(t) {
        const n = 2 + Math.floor(Math.random() * 3), f0 = 3200 + Math.random() * 1600;
        for (let i = 0; i < n; i++) {
          const t0 = t + i * (0.09 + Math.random() * 0.05);
          const o = ac.createOscillator(); o.type = "sine";
          o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * 1.18, t0 + 0.05);
          const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.035, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
          o.connect(g); g.connect(nChirps); o.start(t0); o.stop(t0 + 0.09);
        }
      },
    };
    sources.forEach((s) => s.start(0));
    return { ac, master, layers: L, ev, nodes };
  }
  function curve(v) { v = Math.max(0, Math.min(1, +v || 0)); return v * v; }

  /* ---------- live engine ---------- */
  let g = null, timer = null, running = false;
  let lv = Object.assign({}, DEF), loaded = false;
  const load = () => { if (!loaded && NV._booted) { lv = Object.assign({}, DEF, NV.store.pref("ambient") || {}); loaded = true; } };
  const persist = NV.debounce(() => NV.store.setPref("ambient", Object.assign({}, lv)), 300);
  const anyOn = () => LAYERS.some(([k]) => lv[k] > 0.005) && lv.master > 0.005;
  const RATES = { rain: 28, fire: 7, night: 0.35 };

  function ensure() {
    if (g) return g;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error("Web Audio is not available in this browser.");
    const ac = new AC({ latencyHint: "playback" });
    g = buildGraph(ac, ac.destination, lv);
    return g;
  }
  function tick() {
    if (!g || g.ac.state !== "running") return;
    const now = g.ac.currentTime, dt = 0.12;
    for (const k in RATES) {
      const level = lv[k]; if (level < 0.01) continue;
      const exp = RATES[k] * dt * (k === "night" ? 1 : 0.4 + level);
      let n = Math.floor(exp) + (Math.random() < exp % 1 ? 1 : 0);
      while (n-- > 0) g.ev[k](now + 0.05 + Math.random() * dt);
    }
  }
  /* the soundscape sits under the music: on its own it plays at a calm level; while a track plays it steps back
     about 6 dB more and follows the music volume, so a new track is never buried */
  const TRIM = 0.5, DUCK = 0.5;
  function out() {
    const P = NV.player, playing = !!(P && (P.state === "playing" || P.state === "buffering"));
    if (!playing) return lv.master * TRIM;
    const raw = +NV.store.pref("volume"), v = NV.store.pref("muted") ? 0 : Math.max(0, Math.min(1, isFinite(raw) ? raw : 0.8));
    return lv.master * TRIM * DUCK * Math.max(0.15, Math.min(1.5, (v * v) / 0.64));
  }
  function apply(slow) {
    if (!g) return;
    const t = g.ac.currentTime;
    LAYERS.forEach(([k]) => g.layers[k].gain.setTargetAtTime(curve(lv[k]), t, 0.12));
    g.master.gain.setTargetAtTime(out(), t, slow ? 0.35 : 0.12);
  }
  NV.bus.on("state", () => apply(true)); NV.bus.on("volume", () => apply(false));
  async function start() {
    load();
    try { ensure(); } catch (e) { NV.toast(e.message, { err: true }); return false; }
    apply();
    if (g.ac.state !== "running") await g.ac.resume().catch(() => {});
    if (!timer) timer = setInterval(tick, 120);
    running = true; NV.bus.emit("ambient", true);
    return true;
  }
  function stop() {
    running = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (g) { const t = g.ac.currentTime; g.master.gain.setTargetAtTime(0, t, 0.08); setTimeout(() => { if (!running && g) g.ac.suspend().catch(() => {}); }, 400); }
    NV.bus.emit("ambient", false);
  }
  function set(k, v) {
    load(); lv[k] = Math.max(0, Math.min(1, +v || 0)); persist();
    if (anyOn()) { if (!running) start(); else apply(); } else if (running) stop();
  }
  function preset(name) {
    load(); Object.assign(lv, PRESETS[name]); persist();
    if (anyOn()) { if (!running) start(); else apply(); } else if (running) stop();
    NV.bus.emit("ambient-levels");
  }
  const matchingPreset = () => Object.keys(PRESETS).find((p) => LAYERS.every(([k]) => Math.abs((PRESETS[p][k] || 0) - lv[k]) < 0.01)) || null;

  /* ---------- panel ---------- */
  function open() {
    load();
    const sliders = {};
    const status = h("p", { class: "note", role: "status", "aria-live": "polite" });
    const toggle = h("button", { class: "btn btn-sm", type: "button" });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Presets" }, Object.keys(PRESETS).map((p) => h("button", { type: "button", "data-p": p, "aria-pressed": "false", text: p, onclick: () => preset(p) })));
    const row = (k, label) => {
      const r = NV.ui.rangeSlider(label + " volume", 0, 1, 0.01, lv[k], (v) => { set(k, v); sync(false); }, (v) => Math.round(v * 100) + "%");
      sliders[k] = r;
      return h("div", { class: "x-amb-row" + (k === "master" ? " master" : "") }, h("span", { class: "x-amb-l" }, icon(k === "master" ? "vol" : "ambience"), h("span", { text: label })), r);
    };
    function sync(all) {
      if (all !== false) Object.keys(sliders).forEach((k) => sliders[k].set(lv[k]));
      const mp = matchingPreset();
      seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.p === mp)));
      status.textContent = running ? "Playing — generated live on this device and mixed under the music." : anyOn() ? "Paused. Press Start, pick a preset or move a slider." : "Silent. Pick a preset or raise a layer.";
      NV.clear(toggle); toggle.append(icon(running ? "pause" : "play"), running ? "Stop" : "Start");
      toggle.disabled = !anyOn() && !running;
    }
    toggle.addEventListener("click", async () => { if (running) stop(); else { if (!anyOn()) return; await start(); } sync(); });
    const offA = NV.bus.on("ambient", () => sync()), offB = NV.bus.on("ambient-levels", () => sync());
    const body = h("div", { class: "x-amb" },
      h("p", { class: "muted", text: "Rain, fire, waves and night air, synthesised in your browser. Mix them under any track." }),
      seg, h("div", { class: "x-amb-rows" }, LAYERS.map(([k, l]) => row(k, l)), row("master", "Ambience master")),
      h("div", { class: "x-line" }, toggle, status));
    sync();
    NV.dialog({ title: "Ambience", label: "Ambience mixer", body, actions: [{ label: "Done", primary: true }], onClose: () => { offA(); offB(); } });
  }

  NV.ambient = { LAYERS, PRESETS, buildGraph, open, start, stop, set, preset, levels: () => { load(); return Object.assign({}, lv); }, active: () => running, outLevel: () => out() };
  NV.bus.on("restored", () => { lv = Object.assign({}, DEF, NV.store.pref("ambient") || {}); apply(); });

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Ambience graph (offline)", fn: async () => {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw new Error("OfflineAudioContext missing");
    const rate = 22050, ctx = new OAC(1, rate, rate);
    const gr = buildGraph(ctx, ctx.destination, { rain: 0.8, fire: 0.8, ocean: 0.8, night: 0.8, master: 0.8 });
    if (Object.keys(gr.layers).length !== 4) throw new Error("expected 4 layers");
    for (let i = 0; i < 8; i++) { gr.ev.rain(0.1 + i * 0.1); gr.ev.fire(0.12 + i * 0.1); }
    gr.ev.night(0.5);
    const b = await ctx.startRendering(); const d = b.getChannelData(0);
    let sum = 0, bad = 0; for (let i = 0; i < d.length; i++) { if (!isFinite(d[i])) bad++; sum += d[i] * d[i]; }
    const rms = Math.sqrt(sum / d.length);
    if (bad || rms < 0.002) throw new Error("render silent or invalid (rms " + rms.toFixed(4) + ")");
    return `4 layers, ${gr.nodes.length} nodes, rms ${rms.toFixed(3)}`;
  } });
})();
