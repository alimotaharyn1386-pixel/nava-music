/* NAVA — Focus timer (Pomodoro). Work/break minutes and rounds; work plays the queue (or starts Drift · Focus),
   breaks fade the music low or pause it; a Web Audio chime and a live-region announcement mark each phase.
   Countdown ring in the player bar; full view at #/focus in the "Deep Focus" world. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const V = (NV.views = NV.views || {});
  const DEF = { work: 25, brk: 5, rounds: 4, mode: "fade" };
  const NS = "http://www.w3.org/2000/svg";
  let S = { phase: "idle", round: 0, endAt: 0, total: 0, left: 0, paused: false };
  let iv = 0, chimeAc = null, ducked = false;

  const cfg = () => Object.assign({}, DEF, NV.store.pref("focus") || {});
  const setCfg = (k, v) => NV.store.setPref("focus", Object.assign(cfg(), { [k]: v }));
  const clampInt = (v, lo, hi, d) => { v = Math.round(+v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const reduced = () => (NV.ui.reduced ? NV.ui.reduced() : matchMedia("(prefers-reduced-motion: reduce)").matches);
  const remaining = () => (S.paused ? S.left : Math.max(0, S.endAt - Date.now()));
  const PHASE = { work: "Focus", break: "Break", done: "Done", idle: "Ready" };

  /* ---------- pure phase logic (tested) ---------- */
  function nextPhase(phase, round, rounds) {
    if (phase === "work") return round >= rounds ? { phase: "done", round } : { phase: "break", round };
    if (phase === "break") return { phase: "work", round: round + 1 };
    return { phase, round };
  }

  /* ---------- live region ---------- */
  const live = h("div", { class: "sr", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  document.body.appendChild(live);
  function announce(msg) { live.textContent = ""; setTimeout(() => (live.textContent = msg), 60); }

  /* ---------- chime ---------- */
  const NOTES = { work: [523.25, 783.99], break: [783.99, 523.25], done: [523.25, 659.25, 783.99] };
  function buildChime(ac, dest, t0, kind) {
    (NOTES[kind] || NOTES.work).forEach((f, i) => {
      const t = t0 + i * 0.22;
      [1, 2.01].forEach((m, j) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.value = f * m;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(j ? 0.05 : 0.22, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 1.5);
      });
    });
  }
  function chime(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      chimeAc = chimeAc || new AC(); if (chimeAc.state === "suspended") chimeAc.resume().catch(() => {});
      buildChime(chimeAc, chimeAc.destination, chimeAc.currentTime + 0.05, kind);
    } catch (e) {}
  }

  /* ---------- music ---------- */
  function startDrift() {
    const discover = NV.store.pref("discover");
    const ids = NV.recommend.mix({ mood: "Focus", discover, n: 20, round: Date.now() % 997 }).map((r) => r.id);
    if (!ids.length) return;
    P().drift = { mood: "Focus", discover };
    if (!NV.store.pref("autoplay")) NV.store.setPref("autoplay", true);
    P().playList(ids, 0, { label: "Drift · Focus", href: "#/drift?mood=Focus" }, { shuffle: false });
  }
  function duck(on) {
    const p = P(), v = NV.store.pref("muted") ? 0 : NV.store.pref("volume"), full = v * v;
    if (on === ducked) return; ducked = on;
    const target = on ? full * 0.12 : full;
    if (p.graphOK && p.master) { const now = p.ac.currentTime; p.master.gain.cancelScheduledValues(now); p.master.gain.setTargetAtTime(target, now, reduced() ? 0.05 : on ? 1.2 : 0.6); }
    else { p.els.forEach((el) => (el.volume = target)); if (p.plain) p.plain.volume = target; }
  }
  function beginWork() {
    duck(false);
    if (!P().cur) startDrift(); else if (!P().isPlaying()) P().play();
  }
  function beginBreak() { if (cfg().mode === "pause") P().pause(); else duck(true); }

  /* ---------- engine ---------- */
  function setPhase(phase, round) {
    const c = cfg(), mins = phase === "work" ? c.work : c.brk;
    S = { phase, round, total: mins * 60000, endAt: Date.now() + mins * 60000, left: 0, paused: false };
  }
  function start() {
    const c = cfg();
    setPhase("work", 1); beginWork(); chime("work");
    announce(`Focus started: ${c.work} minutes, round 1 of ${c.rounds}.`);
    run(); emit();
  }
  function advance() {
    const c = cfg(), n = nextPhase(S.phase, S.round, c.rounds);
    if (n.phase === "done") return finish();
    setPhase(n.phase, n.round);
    if (n.phase === "break") { beginBreak(); chime("break"); announce(`Break: ${c.brk} minutes. Music ${c.mode === "pause" ? "paused" : "turned down"}.`); }
    else { beginWork(); chime("work"); announce(`Back to focus: round ${n.round} of ${c.rounds}, ${c.work} minutes.`); }
    emit();
  }
  function finish() {
    const r = S.round; clearInterval(iv); iv = 0; duck(false);
    S = { phase: "done", round: r, endAt: 0, total: 0, left: 0, paused: false };
    chime("done"); announce(`Focus session complete: ${r} round${r === 1 ? "" : "s"}. Nice work.`); NV.toast("Focus session complete");
    emit();
  }
  function stop() {
    if (S.phase === "idle") return;
    clearInterval(iv); iv = 0; duck(false);
    S = { phase: "idle", round: 0, endAt: 0, total: 0, left: 0, paused: false };
    announce("Focus timer stopped."); emit();
  }
  function pause() { if (S.paused || !iv) return; S.left = remaining(); S.paused = true; announce(`Focus timer paused with ${mmss(S.left)} left.`); emit(); }
  function resume() { if (!S.paused) return; S.endAt = Date.now() + S.left; S.paused = false; announce("Focus timer resumed."); emit(); }
  function run() { clearInterval(iv); let last = -1; iv = setInterval(() => { if (S.paused) return; const r = remaining(); if (r <= 0) { advance(); return; } const s = Math.ceil(r / 1000); if (s !== last) { last = s; emit(); } }, 250); }
  const running = () => S.phase === "work" || S.phase === "break";
  function emit() { NV.bus.emit("focus", S); drawBar(); }

  /* ---------- ring ---------- */
  function ring(size, stroke) {
    const svg = document.createElementNS(NS, "svg"), r = (size - stroke) / 2, C = 2 * Math.PI * r;
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`); svg.setAttribute("width", size); svg.setAttribute("height", size); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "x-fring");
    const mk = (cls) => { const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", size / 2); c.setAttribute("cy", size / 2); c.setAttribute("r", r); c.setAttribute("class", cls); c.setAttribute("stroke-width", stroke); svg.appendChild(c); return c; };
    mk("x-fring-bg"); const fg = mk("x-fring-fg");
    fg.setAttribute("stroke-dasharray", C.toFixed(2)); fg.setAttribute("transform", `rotate(-90 ${size / 2} ${size / 2})`);
    svg.set = (frac) => fg.setAttribute("stroke-dashoffset", (C * (1 - Math.max(0, Math.min(1, frac)))).toFixed(2));
    svg.set(0); return svg;
  }
  const frac = () => (S.total ? remaining() / S.total : 0);

  /* ---------- player bar countdown ---------- */
  let barBtn = null;
  function drawBar() {
    const slot = document.getElementById("bar-ext"); if (!slot) return;
    if (!running()) { if (barBtn) { barBtn.remove(); barBtn = null; } return; }
    if (!barBtn || !slot.contains(barBtn)) {
      const rg = ring(30, 3), tx = h("span", { class: "x-fbar-t" });
      barBtn = h("a", { class: "x-fbar", href: "#/focus" }, rg, tx); barBtn.rg = rg; barBtn.tx = tx;
      NV.clear(slot); slot.appendChild(barBtn);
    }
    barBtn.dataset.phase = S.phase; barBtn.rg.set(frac()); barBtn.tx.textContent = mmss(remaining());
    const l = `${PHASE[S.phase]}${S.paused ? " (paused)" : ""}: ${mmss(remaining())} left, round ${S.round} of ${cfg().rounds}. Open focus view`;
    barBtn.setAttribute("aria-label", l); barBtn.title = l;
  }

  /* ---------- #/focus view ---------- */
  V.focus = function () {
    const v = NV.ui.view("Focus");
    const big = ring(300, 10), ph = h("p", { class: "x-focus-ph" }), tm = h("p", { class: "x-focus-tm" }), rd = h("p", { class: "x-focus-rd" });
    const btns = h("div", { class: "x-focus-btns" }), np = h("p", { class: "note x-focus-np" });
    const c = cfg();
    const num = (id, label, k, lo, hi) => { const i = h("input", { class: "input", id, type: "number", min: lo, max: hi, step: 1, value: c[k], inputmode: "numeric" });
      i.addEventListener("change", () => { const val = clampInt(i.value, lo, hi, DEF[k]); i.value = val; setCfg(k, val); paint(); }); return h("label", { class: "f", for: id }, label, i); };
    const mode = h("select", { class: "input", id: "fx-mode" }, [["fade", "Fade music low"], ["pause", "Pause music"]].map(([k, l]) => h("option", { value: k, text: l, selected: c.mode === k })));
    mode.addEventListener("change", () => setCfg("mode", mode.value));
    const b = (label, ic, fn, primary) => h("button", { class: "btn" + (primary ? " btn-primary" : ""), type: "button", onclick: fn }, ic ? icon(ic) : null, label);
    function paint() {
      const cc = cfg(), on = running();
      big.set(on ? frac() : S.phase === "done" ? 0 : 1);
      ph.textContent = PHASE[S.phase] + (S.paused ? " · paused" : "");
      tm.textContent = on ? mmss(remaining()) : S.phase === "done" ? "✓" : mmss(cc.work * 60000);
      rd.textContent = on ? `Round ${S.round} of ${cc.rounds}` : S.phase === "done" ? `${S.round} round${S.round === 1 ? "" : "s"} complete` : `${cc.rounds} × ${cc.work} min focus, ${cc.brk} min breaks`;
      NV.clear(btns);
      if (!on) btns.append(b(S.phase === "done" ? "Start again" : "Start focus", "play", start, true));
      else btns.append(S.paused ? b("Resume", "play", resume, true) : b("Pause timer", "pause", pause, true), b(S.phase === "work" ? "Skip to break" : "Skip break", "next", advance), b("Stop", "close", stop));
      const t = NV.track(P().cur);
      np.textContent = t ? `Music: ${t.title} — ${NV.artistName(t)}${P().ctx.label ? " · " + P().ctx.label : ""}` : "Nothing queued — starting will play Drift · Focus.";
    }
    v.append(h("section", { class: "x-focus", "aria-label": "Focus timer" },
      h("div", { class: "x-focus-dial" }, big, h("div", { class: "x-focus-in" }, ph, tm, rd)),
      h("div", { class: "x-focus-side" },
        h("p", { class: "eyebrow nv-eyebrow" }, NV.logo ? NV.logo.svg(22) : null, "Deep Focus"), h("h1", { class: "display", text: "Focus timer" }),
        h("p", { class: "lede", text: "Work in rounds with music, then take a real break. A soft chime marks every change." }),
        btns, np,
        h("div", { class: "x-focus-cfg" }, num("fx-work", "Work (min)", "work", 1, 180), num("fx-brk", "Break (min)", "brk", 1, 60), num("fx-rounds", "Rounds", "rounds", 1, 12),
          h("label", { class: "f", for: "fx-mode" }, "At break", mode)))));
    paint();
    const offs = [NV.bus.on("focus", () => { if (!v.isConnected) { offs.forEach((f) => f()); return; } paint(); }), NV.bus.on("track", () => v.isConnected && paint())];
    return v;
  };

  /* ---------- entry points ---------- */
  (NV.cmdkExtras = NV.cmdkExtras || []).push(() => running()
    ? [{ id: "focus-open", label: "Open focus view", icon: "clock", kw: "focus pomodoro timer", run: () => NV.go("#/focus") }, { id: "focus-stop", label: "Stop focus timer", icon: "close", kw: "focus pomodoro stop end", run: stop }]
    : [{ id: "focus", label: "Start focus (Pomodoro)", icon: "clock", kw: "focus pomodoro timer work study concentrate deep", run: () => { NV.go("#/focus"); start(); } }]);
  (NV.barMenuExtras = NV.barMenuExtras || []).push(() => [{ label: running() ? "Focus timer: on" : "Focus timer", icon: "clock", fn: () => NV.go("#/focus") }]);
  NV.bus.on("route", () => drawBar());
  NV.bus.on("pref", ({ k }) => { if ((k === "volume" || k === "muted") && ducked) setTimeout(() => { if (ducked) { ducked = false; duck(true); } }, 0); });

  NV.focus = { start, stop, pause, resume, skip: advance, state: () => Object.assign({ remaining: remaining() }, S), nextPhase };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Focus timer phases & chime", fn: async () => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    let st = { phase: "work", round: 1 }; const seq = [];
    for (let i = 0; i < 10 && st.phase !== "done"; i++) { seq.push(st.phase[0]); st = nextPhase(st.phase, st.round, 3); }
    ok(seq.join("") === "wbwbw" && st.round === 3, "3 rounds → work/break ×2 + work (got " + seq.join("") + ")");
    ok(mmss(25 * 60000) === "25:00" && mmss(61000) === "1:01" && mmss(-5) === "0:00", "countdown format");
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; ok(OAC, "OfflineAudioContext missing");
    const o = new OAC(1, 22050, 22050); buildChime(o, o.destination, 0, "done"); const buf = await o.startRendering();
    ok(buf.getChannelData(0).some((x) => Math.abs(x) > 0.05), "chime silent");
    const view = V.focus(); ok(view.querySelector(".x-fring-fg") && view.querySelector("#fx-work"), "focus view ring + settings");
    ok(NV.cmdk.match("start focus").some((x) => x.id === "act-focus" || x.id === "act-focus-open"), "palette action");
    ok(live.getAttribute("aria-live") === "polite", "live region");
    return "phase order, countdown, Web Audio chime, view, palette";
  } });
})();
