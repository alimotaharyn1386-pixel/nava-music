/* NAVA — Ambient soundscape mixer. Four sounds, one slider each. The slider sets INTENSITY, not just volume: low is a
   drizzle / a calm crackle / gentle lapping / one cricket, high is a downpour / a roaring bonfire / surf / a full chorus.
   Each sound is 2–3 real field recordings (Wikimedia Commons, credited in About › Licences) of that sound at different
   strengths, played as seamless loops and crossfaded equal-power by the slider, with loudness rising on a dB-linear
   curve at the same time. Recordings are fetched from this site only when a sound is first turned up (none with
   Save-Data on); until they arrive, or if they can't be fetched, the old in-browser synthesis plays instead.
   Own AudioContext so it sits under the music (see out()). Starts only from a user action; levels persist. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const LAYERS = [["rain", "Rain"], ["fire", "Fire"], ["ocean", "Ocean waves"], ["night", "Night"]];
  const ICONS = { rain: "amb-rain", fire: "amb-fire", ocean: "amb-ocean", night: "amb-night" };
  const PRESETS = {
    Cozy: { rain: 0.35, fire: 0.65, ocean: 0, night: 0.2 },
    Storm: { rain: 0.9, fire: 0, ocean: 0.4, night: 0 },
    Seaside: { rain: 0, fire: 0, ocean: 0.8, night: 0.3 },
    Off: { rain: 0, fire: 0, ocean: 0, night: 0 },
  };
  const DEF = { rain: 0, fire: 0, ocean: 0, night: 0, master: 0.6 };

  /* ---------- field recordings ----------
     audio/ambience/<f>.mp3: mono 48 kHz MP3 96 kbps, a loop of `loop` seconds with PAD s of the loop's own tail/head on
     each side, so loopStart/loopEnd sit inside continuous material whatever delay the decoder adds. Each file is
     normalised to −23 LUFS (EBU R128) or lower when its true peak would pass −1.5 dBTP; `trim` (dB) then places the
     layers at −29 / −26 / −23 LUFS from light to strong, so stronger also means louder, as outdoors.
     Built by tools/ambience/mkloops.py from the sources listed in REC_CREDITS. */
  const BASE = "audio/ambience/", PAD = 1;
  /* +6 dB brings a strong layer to the loudness the synthesis had at the top of the slider (offline render, both at
     slider 0.95, master 1, before TRIM: synthesis rain −16.8 / fire −17.2 LUFS, recordings −17.2 / −18.5 LUFS) */
  const CAL_DB = 6;
  const REC = {
    rain: [{ f: "rain-light", loop: 24, trim: -1.1 }, { f: "rain-steady", loop: 24, trim: -0.1 }, { f: "rain-heavy", loop: 24, trim: 0.5 }],
    fire: [{ f: "fire-low", loop: 24, trim: 12.1 }, { f: "fire-high", loop: 22, trim: 3.2 }],
    ocean: [{ f: "ocean-low", loop: 30, trim: -1.9 }, { f: "ocean-high", loop: 36, trim: 0.5 }],
    night: [{ f: "night-low", loop: 30, trim: -5.4 }, { f: "night-high", loop: 30, trim: 0.4 }],
  };
  /* recordings → about page; every loop is an adaptation (cut, looped, level-adjusted, re-encoded) under the same licence */
  const REC_CREDITS = [
    { f: "rain-light", title: "Sound of light rainfall", by: "Mijesty", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Sound_of_light_rainfall.ogg" },
    { f: "rain-steady", title: "Garden rainfall", by: "Lionel Allorge", lic: "Free Art License (FAL)", licUrl: "https://artlibre.org/licence/lal/en/", page: "https://commons.wikimedia.org/wiki/File:Garden_rainfall.ogg" },
    { f: "rain-heavy", title: "Het kletteren van regen op straat", by: "Beeld en Geluid", lic: "CC BY-SA 3.0", licUrl: "https://creativecommons.org/licenses/by-sa/3.0/", page: "https://commons.wikimedia.org/wiki/File:Het_kletteren_van_regen_op_straat_-_SoundCloud_-_Beeld_en_Geluid.ogg" },
    { f: "fire-low", title: "Campfire sound ambience", by: "Glaneur de sons", lic: "CC BY 3.0", licUrl: "https://creativecommons.org/licenses/by/3.0/", page: "https://commons.wikimedia.org/wiki/File:Campfire_sound_ambience.ogg" },
    { f: "fire-high", title: "Dry grass burning in open fireplace", by: "ezwa (via PDSounds)", lic: "Public domain", licUrl: "https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg", page: "https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg" },
    { f: "ocean-low", title: "Atmo – Ufer Wellen", by: "Burkhard Mücke", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Atmo_%E2%80%93_Ufer_Wellen.mp3" },
    { f: "ocean-high", title: "Branding aan het strand", by: "Beeld en Geluid", lic: "CC BY-SA 3.0", licUrl: "https://creativecommons.org/licenses/by-sa/3.0/", page: "https://commons.wikimedia.org/wiki/File:Branding_aan_het_strand_-_SoundCloud_-_Beeld_en_Geluid.ogg" },
    { f: "night-low", title: "Audio Hörbild Grillenzirpen – nachts um 3 im Föhrenwald Mödling", by: "DrTrumpet", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Audio_H%C3%B6rbild_Grillenzirpen_-_nachts_um_3_im_F%C3%B6hrenwald_M%C3%B6dling.ogg" },
    { f: "night-high", title: "Crickets choir", by: "Serg Childed", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Crickets_choir.ogg" },
  ];

  /* slider → gain: dB-linear over RANGE_DB (loudness moves evenly along the slider), linear to silence in the bottom
     10 % so the first step up doesn't jump in */
  const RANGE_DB = 24;
  function curve(v) { v = Math.max(0, Math.min(1, +v || 0)); if (v <= 0) return 0; const g = Math.pow(10, (-RANGE_DB * (1 - v)) / 20); return v < 0.1 ? g * (v / 0.1) : g; }
  /* slider → layer weights: position v*(n−1) between neighbouring recordings, equal-power (cos/sin) so the blend of
     two unrelated recordings keeps a constant power through the crossfade */
  function weights(v, n) {
    const p = Math.max(0, Math.min(1, +v || 0)) * (n - 1), i = Math.min(n - 2, Math.floor(p)), f = p - i, w = new Array(n).fill(0);
    w[i] = Math.cos((f * Math.PI) / 2); w[i + 1] = Math.sin((f * Math.PI) / 2); return w;
  }
  const dB = (d) => Math.pow(10, d / 20);
  const CEIL_DB = -1.5;

  /* ---------- synthesis (fallback while recordings load, offline, Save-Data) ---------- */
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
    const f = Math.min(2000, n >> 3); for (let i = 0; i < f; i++) { const g = i / f; d[i] = d[i] * g + d[n - f + i] * (1 - g); }
    return buf;
  }
  function loop(ac, buf, dest, nodes) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random() * 0.5; s.connect(dest); nodes.push(s); return s; }
  const filt = (ac, type, f, q, nodes) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; nodes.push(b); return b; };
  const gain = (ac, v, nodes) => { const g = ac.createGain(); g.gain.value = v; nodes.push(g); return g; };

  /* ---------- graph (works on AudioContext and OfflineAudioContext) ----------
     per sound: S (synth) and R (recordings) → L (slider gain) → master → fade (start/stop) → limiter → out */
  function buildGraph(ac, dest, levels) {
    const nodes = [], sources = [];
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.15; nodes.push(lim);
    /* ceiling: the compressor adds make-up gain, so with all four sounds at max its output measured −0.6 dBTP. EBU R 128
       sets the maximum true peak at −1 dBTP; a fixed −1.5 dB after the limiter keeps the all-max mix below it
       (measured −2.3 dBTP, ffmpeg ebur128 true-peak meter) with margin for the loops' variation */
    const ceil = gain(ac, dB(CEIL_DB), nodes); lim.connect(ceil); ceil.connect(dest);
    const fade = gain(ac, 1, nodes); fade.connect(lim);
    const master = gain(ac, levels.master != null ? levels.master : DEF.master, nodes); master.connect(fade);
    const L = {}, S = {}, R = {};
    LAYERS.forEach(([k]) => { L[k] = gain(ac, curve(levels[k] || 0), nodes); L[k].connect(master); S[k] = gain(ac, 1, nodes); S[k].connect(L[k]); R[k] = gain(ac, 0, nodes); R[k].connect(L[k]); });
    const white = noise(ac, "white", 3), pink = noise(ac, "pink", 4), brown = noise(ac, "brown", 4);
    const click = noise(ac, "white", 0.04); const cd = click.getChannelData(0); for (let i = 0; i < cd.length; i++) cd[i] *= Math.exp(-i / (ac.sampleRate * 0.004));

    // Rain: filtered noise bed + random drop transients (bed brightness/level and drop rate follow intensity)
    const rHp = filt(ac, "highpass", 450, 0.5, nodes), rLp = filt(ac, "lowpass", 6500, 0.4, nodes), rBed = gain(ac, 0.32, nodes);
    sources.push(loop(ac, white, rHp, nodes)); rHp.connect(rLp); rLp.connect(rBed); rBed.connect(S.rain);
    const rDrops = gain(ac, 1, nodes); rDrops.connect(S.rain);
    // Fire: brown-noise roar + crackle impulses
    const fLp = filt(ac, "lowpass", 700, 0.7, nodes), fBed = gain(ac, 0.9, nodes);
    sources.push(loop(ac, brown, fLp, nodes)); fLp.connect(fBed); fBed.connect(S.fire);
    const fHp = filt(ac, "highpass", 1400, 0.6, nodes); fHp.connect(S.fire);
    // Ocean: noise through a slowly modulated lowpass with a gain swell
    const oLp = filt(ac, "lowpass", 650, 0.8, nodes), oSwell = gain(ac, 0.45, nodes);
    sources.push(loop(ac, pink, oLp, nodes)); oLp.connect(oSwell); oSwell.connect(S.ocean);
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.085; nodes.push(lfo);
    const lfoF = gain(ac, 480, nodes), lfoG = gain(ac, 0.4, nodes);
    lfo.connect(lfoF); lfoF.connect(oLp.frequency); lfo.connect(lfoG); lfoG.connect(oSwell.gain); sources.push(lfo);
    const lfo2 = ac.createOscillator(); lfo2.frequency.value = 0.031; nodes.push(lfo2); const lfo2F = gain(ac, 220, nodes); lfo2.connect(lfo2F); lfo2F.connect(oLp.frequency); sources.push(lfo2);
    // Night: low pink-noise air + occasional soft chirps
    const nLp = filt(ac, "lowpass", 1100, 0.5, nodes), nBed = gain(ac, 0.5, nodes);
    sources.push(loop(ac, pink, nLp, nodes)); nLp.connect(nBed); nBed.connect(S.night);
    const nChirps = gain(ac, 1, nodes); nChirps.connect(S.night);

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
    /* synth character follows intensity too (fallback only): lighter = thinner, darker bed; stronger = brighter, fuller */
    const syn = (k, v, t) => {
      if (k === "rain") { rBed.gain.setTargetAtTime(0.1 + 0.22 * v, t, 0.2); rLp.frequency.setTargetAtTime(3200 + 4300 * v, t, 0.2); }
      else if (k === "fire") { fBed.gain.setTargetAtTime(0.35 + 0.7 * v, t, 0.2); fLp.frequency.setTargetAtTime(420 + 520 * v, t, 0.2); }
      else if (k === "ocean") { oLp.frequency.setTargetAtTime(380 + 520 * v, t, 0.3); lfoG.gain.setTargetAtTime(0.15 + 0.35 * v, t, 0.3); }
      else if (k === "night") nBed.gain.setTargetAtTime(0.2 + 0.45 * v, t, 0.2);
    };
    LAYERS.forEach(([k]) => syn(k, Math.max(0, Math.min(1, +levels[k] || 0)), 0));
    sources.forEach((s) => s.start(0));
    return { ac, master, fade, lim, layers: L, synth: S, rec: R, recLayers: {}, ev, syn, nodes };
  }

  /* recordings for one sound: looping sources → per-layer gain (weight × trim) → R[k] */
  function attachRec(gr, k, bufs, level, t) {
    const lay = REC[k].map((l, i) => {
      const s = gr.ac.createBufferSource(); s.buffer = bufs[i]; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + l.loop;
      const g = gr.ac.createGain(); g.gain.value = 0; s.connect(g); g.connect(gr.rec[k]); gr.nodes.push(s, g);
      s.start(t, PAD + Math.random() * l.loop); /* random phase so sounds that share length don't line up */
      return { s, g, trim: dB(l.trim + CAL_DB) };
    });
    gr.recLayers[k] = lay;
    const w = weights(level, lay.length); lay.forEach((x, i) => x.g.gain.setValueAtTime(w[i] * x.trim, t));
    /* hand over from synth to recordings: 1 s equal-power crossfade */
    const n = 64, up = new Float32Array(n), down = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = i / (n - 1); up[i] = Math.sin((p * Math.PI) / 2); down[i] = Math.cos((p * Math.PI) / 2); }
    try { gr.rec[k].gain.setValueCurveAtTime(up, t, 1); gr.synth[k].gain.setValueCurveAtTime(down, t, 1); }
    catch (e) { gr.rec[k].gain.setValueAtTime(1, t); gr.synth[k].gain.setValueAtTime(0, t); }
    return lay;
  }

  /* ---------- live engine ---------- */
  let g = null, timer = null, running = false;
  let lv = Object.assign({}, DEF), loaded = false;
  const load = () => { if (!loaded && NV._booted) { lv = Object.assign({}, DEF, NV.store.pref("ambient") || {}); loaded = true; } };
  const persist = NV.debounce(() => NV.store.setPref("ambient", Object.assign({}, lv)), 300);
  const anyOn = () => LAYERS.some(([k]) => lv[k] > 0.005) && lv.master > 0.005;
  const RATES = { rain: 28, fire: 7, night: 0.35 };
  const recState = {}; /* k → "loading" | "on" | "failed" */
  const saveData = () => !!(navigator.connection && navigator.connection.saveData);

  function ensure() {
    if (g) return g;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error("Web Audio is not available in this browser.");
    const ac = new AC({ latencyHint: "playback" });
    g = buildGraph(ac, ac.destination, lv);
    return g;
  }
  function decode(ac, buf) { return new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }); }
  /* fetch a sound's recordings the first time it is turned up; a failure keeps the synthesis and is retried on the next Start */
  function fetchRec(k) {
    if (!g || recState[k] || saveData() || !window.fetch) return;
    recState[k] = "loading"; const gr = g;
    Promise.all(REC[k].map((l) => fetch(BASE + l.f + ".mp3").then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); }).then((b) => decode(gr.ac, b))))
      .then((bufs) => { if (g !== gr) return; attachRec(gr, k, bufs, lv[k], gr.ac.currentTime + 0.05); recState[k] = "on"; NV.bus.emit("ambient-levels"); })
      .catch((e) => { recState[k] = "failed"; console.warn("[NAVA] ambience recordings for " + k + " unavailable, using synthesis:", e && e.message); NV.bus.emit("ambient-levels"); });
  }
  function tick() {
    if (!g || g.ac.state !== "running") return;
    const now = g.ac.currentTime, dt = 0.12;
    for (const k in RATES) {
      const level = lv[k]; if (level < 0.01 || recState[k] === "on") continue;
      const exp = RATES[k] * dt * (k === "night" ? 0.3 + 1.2 * level : 0.2 + 1.6 * level);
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
    LAYERS.forEach(([k]) => {
      const v = lv[k];
      g.layers[k].gain.setTargetAtTime(curve(v), t, 0.12);
      g.syn(k, v, t);
      const lay = g.recLayers[k];
      if (lay) { const w = weights(v, lay.length); lay.forEach((x, i) => x.g.gain.setTargetAtTime(w[i] * x.trim, t, 0.12)); }
      if (running && v > 0.005) fetchRec(k);
    });
    g.master.gain.setTargetAtTime(out(), t, slow ? 0.35 : 0.12);
  }
  /* Start/Stop fades: same perceptual curve and lengths as the player's soft pause (fade in 400 ms, out 300 ms) */
  function fadeTo(p1) {
    const fc = NV.fadeCurve || { curve: (p) => p, FADE_OUT: 0.3, FADE_IN: 0.4 };
    const gn = g.fade.gain, t0 = g.ac.currentTime, dur = p1 ? fc.FADE_IN : fc.FADE_OUT;
    let v0 = gn.value; if (gn.cancelAndHoldAtTime) { try { gn.cancelAndHoldAtTime(t0); } catch (e) { gn.cancelScheduledValues(0); gn.setValueAtTime(v0, t0); } } else { gn.cancelScheduledValues(0); gn.setValueAtTime(v0, t0); }
    v0 = Math.max(0, Math.min(1, v0));
    /* progress where the gain is now, so a toggle mid-fade reverses from that point */
    let p0 = 0; for (let i = 0; i <= 100; i++) if (fc.curve(i / 100) <= v0 + 1e-6) p0 = i / 100;
    const span = Math.abs(p1 - p0) * dur; if (span < 0.005) { gn.setValueAtTime(p1, t0); return 0; }
    const n = Math.max(2, Math.ceil(span * 200)), c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = fc.curve(p0 + ((p1 - p0) * i) / (n - 1));
    c[0] = v0;
    try { gn.setValueCurveAtTime(c, t0, span); } catch (e) { gn.setTargetAtTime(p1, t0, span / 5); }
    return span;
  }
  NV.bus.on("state", () => apply(true)); NV.bus.on("volume", () => apply(false));
  async function start() {
    load();
    try { ensure(); } catch (e) { NV.toast(e.message, { err: true }); return false; }
    LAYERS.forEach(([k]) => { if (recState[k] === "failed") delete recState[k]; });
    running = true;
    if (g.ac.state !== "running") { g.fade.gain.setValueAtTime(0, g.ac.currentTime); await g.ac.resume().catch(() => {}); }
    apply(); fadeTo(1);
    if (!timer) timer = setInterval(tick, 120);
    NV.bus.emit("ambient", true);
    return true;
  }
  function stop() {
    running = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (g) { const span = fadeTo(0); setTimeout(() => { if (!running && g) g.ac.suspend().catch(() => {}); }, span * 1000 + 80); }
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
    const sliders = {}, rows = {};
    const status = h("p", { class: "note", role: "status", "aria-live": "polite" });
    const toggle = h("button", { class: "btn btn-sm", type: "button" });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Presets" }, Object.keys(PRESETS).map((p) => { const ck = icon("check"); ck.setAttribute("hidden", ""); return h("button", { type: "button", "data-p": p, "aria-pressed": "false", onclick: () => preset(p) }, ck, h("span", { text: p })); }));
    const row = (k, label) => {
      const isM = k === "master";
      const r = NV.ui.rangeSlider(isM ? label + " volume" : label + " intensity", 0, 1, 0.01, lv[k], (v) => { set(k, v); sync(false); }, (v) => Math.round(v * 100) + "%");
      sliders[k] = r;
      const el = h("div", { class: "x-amb-row" + (isM ? " master" : "") }, h("span", { class: "x-amb-l" }, icon(isM ? "vol" : ICONS[k]), h("span", { text: label })), r);
      rows[k] = el; return el;
    };
    function sync(all) {
      if (all !== false) Object.keys(sliders).forEach((k) => sliders[k].set(lv[k]));
      Object.keys(rows).forEach((k) => rows[k].classList.toggle("on", lv[k] > 0.005));
      const mp = matchingPreset();
      seg.querySelectorAll("button").forEach((b) => { const on = b.dataset.p === mp; b.setAttribute("aria-pressed", String(on)); b.querySelector("svg").toggleAttribute("hidden", !on); });
      const synthOnly = LAYERS.some(([k]) => lv[k] > 0.005 && (recState[k] === "failed" || saveData()));
      status.textContent = running ? (synthOnly ? "Playing — generated on this device (recordings unavailable)." : "Playing — mixed under the music.") : anyOn() ? "Paused. Press Start, pick a preset or move a slider." : "Silent. Pick a preset or raise a layer.";
      NV.clear(toggle); toggle.append(icon(running ? "pause" : "play"), running ? "Stop" : "Start");
      toggle.disabled = !anyOn() && !running;
    }
    toggle.addEventListener("click", async () => { if (running) stop(); else { if (!anyOn()) return; await start(); } sync(); });
    const offA = NV.bus.on("ambient", () => sync()), offB = NV.bus.on("ambient-levels", () => sync());
    const body = h("div", { class: "x-amb" },
      h("p", { class: "muted", text: "Rain, fire, waves and night air from real field recordings. Each slider sets how strong it is." }),
      seg, h("div", { class: "x-amb-rows" }, LAYERS.map(([k, l]) => row(k, l)), row("master", "Ambience master")),
      h("div", { class: "x-line" }, toggle, status));
    sync();
    NV.dialog({ title: "Ambience", label: "Ambience mixer", body, actions: [{ label: "Done", primary: true }], onClose: () => { offA(); offB(); } });
  }

  NV.ambient = { LAYERS, PRESETS, REC, REC_CREDITS, BASE, PAD, curve, weights, buildGraph, attachRec, open, start, stop, set, preset,
    levels: () => { load(); return Object.assign({}, lv); }, active: () => running, outLevel: () => out(), recState: () => Object.assign({}, recState), graph: () => g };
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
    const w = weights(0.5, 3); if (Math.abs(w[1] - 1) > 1e-9 || Math.abs(weights(0.25, 3)[0] ** 2 + weights(0.25, 3)[1] ** 2 - 1) > 1e-9) throw new Error("intensity weights not equal-power");
    return `4 layers, ${gr.nodes.length} nodes, rms ${rms.toFixed(3)}`;
  } });
})();
