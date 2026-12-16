/* NAVA — deterministic generative sketch renderer (OfflineAudioContext → WAV Blob). */
(function () {
  const NV = (window.NV = window.NV || {});
  const ENGINE = "v1";
  let SR = 24000; /* full renders drop to 16 kHz on devices measured too slow to render ahead of playback */
  let FULL_SR = 24000;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], hijaz: [0, 1, 4, 5, 7, 8, 10],
  };
  const PRESETS = {
    ambient: { bpm: [56, 66], scales: ["lydian", "minor"], roots: [45, 47, 50], progs: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 2, 5, 3]], pad: 1400, bells: 0.25, wet: 0.65, noise: 0.03 },
    dreampop: { bpm: [84, 96], scales: ["major", "lydian"], roots: [48, 50, 52], progs: [[0, 5, 3, 4], [0, 4, 5, 3], [5, 3, 0, 4]], pad: 2200, arp: 1, lead: "sine", wet: 0.45,
      drums: { k: "x.......x.x.....", s: "....x.......x...", h: "x.x.x.x.x.x.x.x." }, dv: 0.5 },
    indierock: { bpm: [126, 140], scales: ["minor", "mixo"], roots: [40, 43, 45], progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 3]], gtr: 1, bass: "8", wet: 0.2,
      drums: { k: "x.....x.x.......", s: "....x.......x...", h: "x.x.x.x.x.x.x.x.", c: "x..............." }, dv: 0.85 },
    neosoul: { bpm: [76, 86], scales: ["hijaz", "dorian"], roots: [45, 47, 50], progs: [[0, 3, 1, 4], [0, 5, 3, 1], [0, 1, 0, 6]], ep: 1, bass: "soul", tar: 1, swing: 0.18, crackle: 1, wet: 0.3,
      drums: { k: "x.........x.....", s: "....x.......x...", h: "x.x.x.x.x.x.x.xx" }, dv: 0.6 },
    afrojazz: { bpm: [106, 116], scales: ["dorian", "mixo"], roots: [43, 45, 46], progs: [[0, 3, 0, 4], [1, 4, 0, 0], [0, 6, 3, 4]], ep: 1, bass: "afro", horn: 1, wet: 0.28,
      drums: { k: "x..x....x..x..x.", s: "......x.......x.", h: "xxxxxxxxxxxxxxxx", b: "x.x.x..x.x.x..x." }, dv: 0.7 },
    folk: { bpm: [88, 100], scales: ["major", "mixo"], roots: [43, 45, 50], progs: [[0, 4, 5, 3], [0, 3, 0, 4], [5, 3, 0, 4]], ks: 1, drone: 1, fiddle: 1, wet: 0.35,
      drums: { k: "x.......x.......", s: "................", h: "....x.......x..." }, dv: 0.35 },
    techno: { bpm: [126, 132], scales: ["minor", "hijaz"], roots: [36, 38, 41], progs: [[0, 0, 5, 6], [0, 6, 5, 6], [0, 0, 0, 3]], acid: 1, stab: 1, wet: 0.25,
      drums: { k: "x...x...x...x...", s: "....x.......x...", h: "..x...x...x...x.", r: "x.x.x.x.x.x.x.x." }, dv: 0.9 },
    piano: { bpm: [60, 72], scales: ["minor", "major"], roots: [45, 48, 50], progs: [[0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 0, 4]], piano: 1, wet: 0.5 },
  };

  function chord(scale, root, deg, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const d = deg + i * 2;
      out.push(root + scale[d % 7] + 12 * Math.floor(d / 7));
    }
    return out;
  }

  async function renderTrack(track, opts = {}) {
    const rnd = mulberry32(NV.hash(track.id + ENGINE));
    const P = PRESETS[track.genre] || PRESETS.ambient;
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const bpm = P.bpm[0] + Math.floor(rnd() * (P.bpm[1] - P.bpm[0] + 1));
    const scale = SCALES[pick(P.scales)];
    const root = pick(P.roots);
    const prog = pick(P.progs);
    const dur = track.dur;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw new Error("OfflineAudioContext is not available in this browser.");
    /* render window: events starting in [from-1, to]; times offset by -O (O = from minus a pre-roll trimmed on encode) */
    const from = Math.max(0, opts.from || 0), to = Math.min(dur, opts.to == null ? dur : opts.to);
    const LV = opts.live || null; /* live: build the graph on the realtime AudioContext and play it straight away */
    const leadIn = LV ? 0 : Math.min(from, 1), O = LV ? LV.O : from - leadIn, tail = opts.tail || 0;
    const fadeOut = opts.fadeOut !== false && to >= dur;
    const lo = from - 1 - O, hi = to - O;
    const live = LV ? (t) => t >= from - O - 0.001 && t < hi : (t) => t >= lo && t <= hi;
    const srcs = [];
    const ctx = LV ? new Proxy(LV.ctx, { get(tg, k) { const v = tg[k]; if (typeof v !== "function") return v;
      return (...a) => { const n = v.apply(tg, a); if (k === "createOscillator" || k === "createBufferSource") srcs.push(n); return n; }; } })
      : new OAC(2, Math.ceil(SR * (to - O + tail)), SR);
    const beat = 60 / bpm, step = beat / 4, bar = beat * 4;

    /* master + reverb (a live session shares one chain across its windows) */
    const SH = LV && LV.shared;
    const comp = SH ? SH.comp : ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    const master = ctx.createGain(); /* per window, carries the fades */
    const g0 = LV ? from - O : 0;
    const fades = (g) => {
      if (from <= 0) { g.gain.setValueAtTime(0, g0); g.gain.linearRampToValueAtTime(0.8, g0 + 1.2); }
      else if (LV && LV.first) { g.gain.setValueAtTime(0, g0); g.gain.linearRampToValueAtTime(0.8, g0 + 0.08); }
      else g.gain.setValueAtTime(0.8, 0);
      if (fadeOut) { g.gain.setValueAtTime(0.8, Math.max(g0 + 1.3, dur - 4 - O)); g.gain.linearRampToValueAtTime(0, dur - 0.05 - O); }
    };
    fades(master);
    if (!SH) comp.connect(LV ? LV.out : ctx.destination);
    master.connect(comp);
    const irLen = Math.floor(SR * (1.5 + P.wet * 3));
    let verb;
    if (SH) { for (let i = 0; i < irLen * 2; i++) rnd(); verb = SH.verb; } /* same random draws, so the arrangement matches */
    else {
      verb = ctx.createConvolver();
      const ir = ctx.createBuffer(2, irLen, SR);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irLen; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / irLen, 2.6); }
      if (LV && ctx.sampleRate !== SR) { /* a realtime context runs at 44.1/48 kHz: resample the impulse for the convolver */
        const k = ctx.sampleRate / SR, n = Math.floor(irLen * k), ir2 = ctx.createBuffer(2, n, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c), d = ir2.getChannelData(c); for (let i = 0; i < n; i++) { const x = i / k, j = x | 0, f = x - j; d[i] = a[j] * (1 - f) + (a[j + 1] || 0) * f; } }
        verb.buffer = ir2;
      } else verb.buffer = ir;
    }
    /* the window's sounds go through its own master gain into the shared compressor; reverb sits after the master */
    const wet = SH ? SH.wet : ctx.createGain(); if (!SH) { wet.gain.value = P.wet * 0.9; verb.connect(wet); wet.connect(LV ? comp : master); }
    const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    const dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master); // drums mostly dry
    const dsend = ctx.createGain(); dsend.gain.value = 0.15; dry.connect(dsend);
    if (LV) { const send = ctx.createGain(); send.gain.value = 1; bus.connect(send); dsend.connect(send); /* the window's fades apply to its reverb send too */
      const sendFade = ctx.createGain(); fades(sendFade); send.connect(sendFade); sendFade.connect(verb); }
    else { bus.connect(verb); dsend.connect(verb); }
    if (LV && !SH) LV.shared = { comp, verb, wet };

    const noiseBuf = ctx.createBuffer(1, SR, SR);
    { const d = noiseBuf.getChannelData(0); for (let i = 0; i < SR; i++) d[i] = rnd() * 2 - 1; }
    const pan = (node, p) => { if (ctx.createStereoPanner) { const s = ctx.createStereoPanner(); s.pan.value = p; node.connect(s); return s; } return node; };

    /* ---------- instruments ---------- */
    function env(g, t, a, peak, d, sus, rel, end) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.setTargetAtTime(peak * sus, t + a, d);
      g.gain.setTargetAtTime(0.0001, end, rel);
    }
    function osc(type, f, t, end, out, detune) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
      o.connect(out); o.start(t); o.stop(end); return o;
    }
    function pad(notes, t, len, cutoff, vol) {
      if (!live(t)) { rnd(); return; }
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; f.Q.value = 0.7;
      const g = ctx.createGain(); env(g, t, len * 0.35, vol, 1, 0.9, len * 0.2, t + len * 0.8);
      f.connect(g); pan(g, (rnd() - 0.5) * 0.6).connect(bus);
      notes.forEach((m) => { osc("sawtooth", mtof(m), t, t + len * 1.6, f, -7); osc("sawtooth", mtof(m), t, t + len * 1.6, f, 7); });
    }
    function bell(m, t, vol) {
      if (!live(t)) { rnd(); return; }
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
      pan(g, (rnd() - 0.5) * 1.2).connect(bus);
      osc("sine", mtof(m), t, t + 3.6, g); const g2 = ctx.createGain(); g2.gain.value = 0.3; g2.connect(g); osc("sine", mtof(m) * 2.76, t, t + 1.5, g2);
    }
    function tone(type, m, t, len, vol, cutoff, p) {
      if (!live(t)) return;
      const g = ctx.createGain(); env(g, t, 0.01, vol, 0.15, 0.5, 0.08, t + len);
      let out = g;
      if (cutoff) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; f.connect(g); out = f; }
      pan(g, p || 0).connect(bus);
      osc(type, mtof(m), t, t + len + 0.6, out);
    }
    function epiano(m, t, len, vol) {
      if (!live(t)) { rnd(); return; }
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(vol * 0.25, t + 1.2); g.gain.setTargetAtTime(0.0001, t + len, 0.15);
      pan(g, (rnd() - 0.5) * 0.5).connect(bus);
      const car = ctx.createOscillator(); car.frequency.value = mtof(m);
      const mod = ctx.createOscillator(); mod.frequency.value = mtof(m) * 1; const mg = ctx.createGain();
      mg.gain.setValueAtTime(mtof(m) * 1.2, t); mg.gain.exponentialRampToValueAtTime(mtof(m) * 0.05, t + 0.6);
      mod.connect(mg); mg.connect(car.frequency); car.connect(g);
      car.start(t); mod.start(t); car.stop(t + len + 1); mod.stop(t + len + 1);
    }
    function piano(m, t, len, vol) {
      if (!live(t)) return;
      const decay = 1.2 + (90 - m) * 0.06;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay); pan(g, (m - 60) / 50).connect(bus);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(900, t + decay); lp.connect(g);
      [[1, 1], [2, 0.45], [3, 0.2], [4, 0.1]].forEach(([h, a]) => { const pg = ctx.createGain(); pg.gain.value = a; pg.connect(lp); osc("sine", mtof(m) * h * (1 + h * 0.0004), t, t + decay + 0.1, pg); });
    }
    function ksPluck(m, t, vol, bright) {
      const f = mtof(m), N = Math.max(2, Math.round(SR / f)), len = Math.floor(SR * 2.2);
      if (!live(t)) { for (let i = 0; i <= N; i++) rnd(); return; }
      const b = ctx.createBuffer(1, len, SR), d = b.getChannelData(0);
      for (let i = 0; i < N; i++) d[i] = rnd() * 2 - 1;
      const damp = bright || 0.996;
      for (let i = N; i < len; i++) d[i] = damp * 0.5 * (d[i - N] + d[i - N + 1 < i ? i - N + 1 : i - N]);
      const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = vol;
      s.connect(g); pan(g, (rnd() - 0.5) * 0.8).connect(bus); s.start(t);
    }
    function lead(type, m, t, len, vol, vib) {
      if (!live(t)) return;
      const g = ctx.createGain(); env(g, t, 0.05, vol, 0.3, 0.7, 0.12, t + len);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(type === "sawtooth" ? 1400 : 4000, t); f.connect(g);
      pan(g, 0.15).connect(bus);
      const o = osc(type, mtof(m), t, t + len + 0.6, f);
      if (vib) { const l = ctx.createOscillator(); l.frequency.value = 5.2; const lg = ctx.createGain(); lg.gain.value = vib; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + len + 0.6); }
    }
    function acid(m, t, len, vol, acc) {
      if (!live(t)) return;
      const g = ctx.createGain(); env(g, t, 0.003, vol, 0.08, 0.4, 0.03, t + len);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 11;
      f.frequency.setValueAtTime(acc ? 2600 : 1200, t); f.frequency.exponentialRampToValueAtTime(220, t + len + 0.05);
      f.connect(g); g.connect(bus); osc("sawtooth", mtof(m), t, t + len + 0.2, f);
    }
    const shaper = ctx.createWaveShaper();
    { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; c[i] = Math.tanh(x * 4); } shaper.curve = c; }
    const gtrBus = ctx.createBiquadFilter(); gtrBus.type = "lowpass"; gtrBus.frequency.value = 2400; const gtrG = ctx.createGain(); gtrG.gain.value = 0.16;
    shaper.connect(gtrBus); gtrBus.connect(gtrG); gtrG.connect(bus);
    function guitar(notes, t, len) {
      if (!live(t)) { notes.forEach(() => rnd()); return; }
      const g = ctx.createGain(); env(g, t, 0.005, 0.5, 0.2, 0.7, 0.04, t + len); g.connect(shaper);
      notes.forEach((m) => { osc("sawtooth", mtof(m), t, t + len + 0.3, g, (rnd() - 0.5) * 10); });
    }
    /* drums */
    function noise(t, len, type, freq, q, vol, out) {
      if (!live(t)) { rnd(); return; }
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      if (len > 0.45) s.loop = true;
      s.connect(f); f.connect(g); g.connect(out || dry); s.start(t, rnd() * 0.5); s.stop(t + len + 0.02);
    }
    function kick(t, v) { if (!live(t)) return; const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.5); }
    function snare(t, v) { noise(t, 0.18, "bandpass", 1800, 0.8, v * 0.7); if (!live(t)) return; const o = ctx.createOscillator(); o.frequency.value = 190; const g = ctx.createGain();
      g.gain.setValueAtTime(v * 0.4, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.12); }
    const hat = (t, v, open) => noise(t, open ? 0.2 : 0.045, "highpass", 7500, 0.7, v * 0.35);
    const ride = (t, v) => noise(t, 0.35, "bandpass", 9000, 2, v * 0.12);
    function bellPerc(t, v) { if (!live(t)) return; const g = ctx.createGain(); g.gain.setValueAtTime(v * 0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); g.connect(dry); osc("square", 1320, t, t + 0.13, g); }

    /* ---------- arrangement ---------- */
    const bars = Math.ceil(dur / bar);
    const motif = Array.from({ length: 8 }, () => (rnd() < 0.72 ? Math.floor(rnd() * 7) : null));
    const motif2 = motif.map((d) => (d === null ? (rnd() < 0.3 ? Math.floor(rnd() * 7) : null) : (d + (rnd() < 0.4 ? 1 : 0)) % 7));
    const D = P.drums;
    const dv = P.dv || 0.6;
    for (let b = 0; b < bars; b++) {
      const tb = b * bar; if (tb > dur - 1 || tb > to) break;
      const t0 = tb - O;
      const deg = prog[b % prog.length];
      const ch = chord(scale, root + 12, deg, 4);
      const intro = b < 2, outro = tb > dur - bar * 1.5;
      if (P.pad || P.drone) pad(P.drone ? [root - 12 + scale[deg % 7], root + scale[deg % 7] + 7] : ch.slice(0, 3), t0, bar, P.pad || 900, P.drone ? 0.05 : 0.06);
      if (P.noise) noise(t0, bar * 1.2, "lowpass", 600, 0.5, P.noise, bus);
      if (P.bells) for (let s = 0; s < 8; s++) if (rnd() < P.bells) bell(ch[Math.floor(rnd() * 4)] + 12, t0 + s * beat / 2, 0.06);
      if (P.ep) { [0, 2.5].forEach((bt, i) => { if (i === 0 || rnd() < 0.6) ch.forEach((m) => epiano(m, t0 + bt * beat, beat * 1.4, 0.06)); }); }
      if (P.piano) {
        ch.slice(0, 3).forEach((m, i) => piano(m - 12, t0 + i * 0.03, bar, 0.12));
        piano(root - 12 + scale[deg % 7], t0, bar, 0.14);
      }
      if (P.gtr && !intro) for (let s = 0; s < 8; s++) guitar([ch[0] - 12, ch[0] - 5], t0 + s * beat / 2, beat / 2 * 0.9);
      if (P.stab && b % 2 === 1) ch.slice(0, 3).forEach((m) => tone("sawtooth", m, t0 + beat * 1.5, beat * 0.3, 0.05, 1800));
      if (P.ks) for (let s = 0; s < 8; s++) ksPluck(ch[[0, 2, 1, 3, 2, 1, 0, 2][s]] - (s % 4 === 0 ? 12 : 0), t0 + s * beat / 2 + rnd() * 0.01, 0.35);
      if (P.arp && !intro) for (let s = 0; s < 8; s++) tone("triangle", ch[s % 4] + 12, t0 + s * beat / 2, beat / 2 * 0.8, 0.05, 3000, s % 2 ? 0.4 : -0.4);
      /* bass */
      const bassM = root - 12 + scale[deg % 7];
      if (P.bass === "8") for (let s = 0; s < 8; s++) tone("sawtooth", bassM, t0 + s * beat / 2, beat / 2 * 0.85, 0.12, 600);
      if (P.bass === "soul") [0, 1.5, 2.5, 3.25].forEach((bt, i) => tone("sine", bassM + (i === 2 ? 7 : 0), t0 + bt * beat, beat * 0.7, 0.28));
      if (P.bass === "afro") [0, 0.75, 1.5, 2, 3, 3.5].forEach((bt, i) => tone("triangle", bassM + [0, 0, 7, 10, 12, 7][i], t0 + bt * beat, beat * 0.4, 0.22, 900));
      if (P.acid && !intro) for (let s = 0; s < 16; s++) if (rnd() < 0.7) acid(bassM + [0, 0, 12, 0, 7, 0, 10, 12][s % 8] - (s % 3 ? 0 : 12) + 12, t0 + s * step, step * 0.9, 0.08, s % 4 === 2);
      /* melody */
      const mel = b % 4 >= 2 ? motif2 : motif;
      if (!intro && !outro && (P.lead || P.horn || P.fiddle || P.tar || P.piano)) {
        mel.forEach((d, i) => {
          if (d === null) return;
          const m = root + 24 + scale[d] + (P.piano ? 0 : 0);
          const t = t0 + i * beat / 2;
          if (P.piano) { if (b % 2 === 0) piano(m, t, beat, 0.09); }
          else if (P.tar) { if (b % 2 === 1) ksPluck(m, t, 0.28, 0.993); }
          else if (P.horn) { if (b % 4 >= 2) lead("sawtooth", m - 12, t, beat / 2 * 0.9, 0.07, 6); }
          else if (P.fiddle) { if (b % 4 >= 2) lead("triangle", m, t, beat / 2, 0.06, 14); }
          else lead(P.lead, m, t, beat / 2 * 0.95, 0.06, 4);
        });
      }
      if (P.crackle) for (let i = 0; i < 18; i++) noise(t0 + rnd() * bar, 0.004, "highpass", 3000, 0.5, 0.05 + rnd() * 0.08, master);
      /* drums */
      if (D && !intro && !outro) {
        for (let s = 0; s < 16; s++) {
          const sw = P.swing && s % 2 === 1 ? step * P.swing : 0;
          const t = t0 + s * step + sw;
          if (D.k && D.k[s] === "x") kick(t, 0.9 * dv);
          if (D.s && D.s[s] === "x") snare(t, 0.55 * dv);
          if (D.h && D.h[s] === "x") hat(t, (s % 4 === 0 ? 0.7 : 0.45) * dv, false);
          if (D.r && D.r[s] === "x" && b % 8 >= 4) ride(t, dv);
          if (D.b && D.b[s] === "x") bellPerc(t, dv);
          if (D.c && D.c[s] === "x" && b % 4 === 0) noise(t, 1.2, "highpass", 5000, 0.5, 0.18 * dv);
        }
      }
    }
    if (LV) return { srcs };
    const buf = await ctx.startRendering();
    const sr0 = buf.sampleRate;
    if (opts.preview) return { blob: encodeWav(buf, Math.round(leadIn * sr0)), peaks: null, bpm };
    return { blob: encodeWav(buf, Math.round(leadIn * sr0)), peaks: peaksOf(buf, 240), bpm };
  }

  function peaksOf(buf, n) {
    const a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a;
    const size = Math.floor(a.length / n), out = new Array(n);
    let max = 0;
    for (let i = 0; i < n; i++) {
      let m = 0; const s = i * size;
      for (let j = 0; j < size; j += 8) { const v = Math.abs(a[s + j]) + Math.abs(b[s + j]); if (v > m) m = v; }
      out[i] = m; if (m > max) max = m;
    }
    return out.map((v) => +(v / (max || 1)).toFixed(3));
  }
  NV.peaksOf = peaksOf;

  function encodeWav(buf, start) {
    start = Math.max(0, Math.min(start || 0, buf.length));
    const ch = buf.numberOfChannels, len = buf.length - start, sr = buf.sampleRate;
    const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); data.setUint32(4, 36 + len * ch * 2, true); w(8, "WAVE"); w(12, "fmt ");
    data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true); data.setUint32(24, sr, true);
    data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true); w(36, "data"); data.setUint32(40, len * ch * 2, true);
    const chans = []; for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, chans[c][i + start])); data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    return new Blob([data], { type: "audio/wav" });
  }

  /* render queue: one OfflineAudioContext at a time, so the track you are hearing never competes for CPU.
     prio 0 = preview / early segment of the current track, 1 = full render the player needs, 2 = prefetch.
     Jobs for tracks that are no longer current (or next) are dropped when their turn comes. */
  const queue = []; let busy = false, seqN = 0;
  function wanted(id, nextOk) {
    const P = NV.player; if (!P) return true;
    if (P.cur === id) return true;
    if (!nextOk) return false;
    const n = P.upNext[0] || P.order[P.idx + 1] || (P.repeat === "all" ? P.order[0] : null) || P.autoList[0];
    return n === id;
  }
  function pump() {
    if (busy) return;
    queue.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
    const j = queue.shift(); if (!j) return;
    if (j.stale && j.stale()) { const e = new Error("Render skipped (track changed)."); e.stale = true; j.reject(e); return pump(); }
    busy = true;
    Promise.resolve().then(j.run).then(j.resolve, j.reject).finally(() => { busy = false; pump(); });
  }
  function schedule(run, prio, stale) {
    let job; const p = new Promise((resolve, reject) => { job = { run, prio, stale, resolve, reject, seq: seqN++ }; });
    /* the start of the track you just pressed never waits behind a long render already in progress */
    if (prio === 0) { Promise.resolve().then(run).then(job.resolve, job.reject); p.job = job; return p; }
    queue.push(job); setTimeout(pump, 0); p.job = job; return p;
  }
  async function renderAt(track, opts, sr) { const keep = SR; SR = sr; try { return await renderTrack(track, opts); } finally { SR = keep; } }

  /* the notes a sketch plays, bar by bar: same seed and random draws as renderTrack, no audio */
  const SHARP = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"], FLAT = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
  let NOTE = SHARP;
  const SCALE_NAME = { major: "major", minor: "minor", dorian: "Dorian", lydian: "Lydian", mixo: "Mixolydian", hijaz: "Hijaz" };
  const nn = (m) => NOTE[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  function chordName(ch) {
    const a = ch[1] - ch[0], b = ch[2] - ch[0], r = NOTE[((ch[0] % 12) + 12) % 12];
    return r + (a === 3 && b === 6 ? "dim" : a === 4 && b === 8 ? "aug" : a === 3 ? "m" : "");
  }
  function score(track) {
    const rnd = mulberry32(NV.hash(track.id + ENGINE));
    const P = PRESETS[track.genre] || PRESETS.ambient;
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const bpm = P.bpm[0] + Math.floor(rnd() * (P.bpm[1] - P.bpm[0] + 1));
    const sname = pick(P.scales), scale = SCALES[sname];
    const root = pick(P.roots);
    const prog = pick(P.progs);
    const pc = root % 12, minorish = sname === "minor" || sname === "dorian" || sname === "hijaz";
    NOTE = [5, 10, 3, 8, 1].includes(pc) || (minorish && [2, 7, 0].includes(pc)) ? FLAT : SHARP; /* spell notes the way the key is written */
    const irLen = Math.floor(SR * (1.5 + P.wet * 3));
    for (let i = 0, n = irLen * 2 + SR; i < n; i++) rnd(); /* reverb + noise draws, as in renderTrack */
    const motif = Array.from({ length: 8 }, () => (rnd() < 0.72 ? Math.floor(rnd() * 7) : null));
    const motif2 = motif.map((d) => (d === null ? (rnd() < 0.3 ? Math.floor(rnd() * 7) : null) : (d + (rnd() < 0.4 ? 1 : 0)) % 7));
    const dur = track.dur, bar = (60 / bpm) * 4, out = [];
    const melOn = (b) => P.piano ? b % 2 === 0 : P.tar ? b % 2 === 1 : (P.horn || P.fiddle) ? b % 4 >= 2 : !!P.lead;
    for (let b = 0; b * bar <= dur - 1; b++) {
      const tb = b * bar, deg = prog[b % prog.length], ch = chord(scale, root + 12, deg, 4);
      const intro = b < 2, outro = tb > dur - bar * 1.5;
      const mel = !intro && !outro && melOn(b) ? (b % 4 >= 2 ? motif2 : motif).filter((d) => d !== null).map((d) => nn(root + 24 + scale[d] - (P.horn ? 12 : 0))) : [];
      out.push({ t: tb, chord: chordName(ch), notes: mel });
    }
    return { key: NOTE[root % 12] + " " + SCALE_NAME[sname], bpm, bars: out };
  }

  const memo = new Map(), pending = new Map(), previews = new Map(), stages = new Map();
  /* keep at most MEMO_CAP full renders as object URLs; older ones are revoked (they reload from the disk cache).
     The playing track and the newest one are never evicted, and a revoke waits so a fading element can finish. */
  const MEMO_CAP = 6, PREVIEW_CAP = 10, STAGE_CAP = 3;
  const revokeLater = (p) => Promise.resolve(p).then((x) => x && x.url && setTimeout(() => URL.revokeObjectURL(x.url), 120000)).catch(() => {});
  function dropStage(id) { const s = stages.get(id); stages.delete(id); if (s) revokeLater(s); }
  function trimMemo(keep) {
    const cur = NV.player && NV.player.cur;
    for (const id of [...memo.keys()]) {
      if (memo.size <= MEMO_CAP) break;
      if (id === keep || id === cur) continue;
      const out = memo.get(id); memo.delete(id);
      setTimeout(() => URL.revokeObjectURL(out.url), 120000);
    }
    for (const id of [...previews.keys()]) {
      if (previews.size <= PREVIEW_CAP) break;
      if (id === keep || id === cur) continue;
      const p = previews.get(id); previews.delete(id);
      revokeLater(p);
    }
    for (const id of [...stages.keys()]) {
      if (stages.size <= STAGE_CAP) break;
      if (id === keep || id === cur) continue;
      dropStage(id);
    }
  }
  NV.synth = {
    ENGINE,
    score,
    speed: null, /* seconds of render per second of audio, measured on the first preview */
    get slow() { return FULL_SR < 24000; },
    cached(id) { return memo.get(id) || null; },
    stageFor(id) { return stages.get(id) || null; },
    /* schedule track seconds [from, to) on a realtime context; O maps track time to context time (ctx = t - O) */
    liveWindow(track, session, from, to) { const keep = SR; SR = 24000; try { return renderTrack(track, { from, to, fadeOut: to >= track.dur, live: session }); } finally { SR = keep; } },
    /* first 8 s (fade-in kept, no fade-out), memory cache only. On a slow device it also queues
       a longer 0–24 s segment so playback never runs dry while the full render finishes. */
    preview(track) {
      if (!previews.has(track.id)) {
        const p = schedule(async () => {
          const t0 = performance.now();
          const r = await renderAt(track, { from: 0, to: Math.min(8, track.dur), fadeOut: false, preview: true }, 24000);
          const ratio = (performance.now() - t0) / 1000 / Math.min(8, track.dur);
          NV.synth.speed = NV.synth.speed == null ? ratio : Math.min(NV.synth.speed * 0.5 + ratio * 0.5, ratio * 2);
          if (NV.synth.speed > 0.07) FULL_SR = 16000;
          const estFull = NV.synth.speed * (FULL_SR / 24000) * track.dur * 2;
          const key = track.id + "@" + ENGINE + (FULL_SR === 24000 ? "" : "@" + FULL_SR);
          if (estFull > 5 && track.dur > 16 && !memo.has(track.id) && !stages.has(track.id) && !(await NV.store.hasRender(key).catch(() => false))) {
            const L = Math.min(track.dur - 2, 26);
            const sp = schedule(() => renderAt(track, { from: 0, to: L, fadeOut: false, preview: true }, FULL_SR).then((x) => ({ url: URL.createObjectURL(x.blob), to: L, partial: true })), 0, () => !wanted(track.id, false));
            sp.catch(() => stages.delete(track.id));
            stages.set(track.id, sp);
            trimMemo(track.id);
          }
          return { blob: r.blob, peaks: null, url: URL.createObjectURL(r.blob), to: Math.min(8, track.dur) };
        }, 0, () => !wanted(track.id, false));
        p.catch(() => previews.delete(track.id));
        previews.set(track.id, p);
        trimMemo(track.id);
      }
      return previews.get(track.id);
    },
    get(track, opts = {}) {
      if (memo.has(track.id)) return Promise.resolve(memo.get(track.id));
      if (pending.has(track.id)) { const pp = pending.get(track.id); if (!opts.prefetch && pp.job && pp.job.prio > 1) { pp.job.prio = 1; pp.job.stale = null; } return pp; }
      const run = async () => {
        let rec = null;
        for (const sr of [FULL_SR, 24000]) {
          try { rec = await NV.store.getRender(track.id + "@" + ENGINE + (sr === 24000 ? "" : "@" + sr)); } catch (e) {}
          if (rec && rec.blob instanceof Blob) break; rec = null;
        }
        if (!rec) {
          NV.bus.emit("rendering", { id: track.id, on: true });
          const sr = FULL_SR;
          rec = await renderAt(track, {}, sr);
          NV.store.putRender(track.id + "@" + ENGINE + (sr === 24000 ? "" : "@" + sr), rec);
        }
        const out = { url: URL.createObjectURL(rec.blob), peaks: rec.peaks };
        memo.set(track.id, out); dropStage(track.id); trimMemo(track.id);
        NV.bus.emit("rendering", { id: track.id, on: false });
        return out;
      };
      const p = schedule(run, opts.prefetch ? 2 : 1, opts.keep ? null : () => !wanted(track.id, true)); /* keep: a download, which must finish even if this track is not playing */
      const job = p.job;
      const wrapped = p.catch((e) => { NV.bus.emit("rendering", { id: track.id, on: false }); throw e; }).finally(() => pending.delete(track.id));
      wrapped.job = job;
      pending.set(track.id, wrapped);
      return wrapped;
    },
  };
})();
