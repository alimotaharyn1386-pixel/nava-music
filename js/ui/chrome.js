/* NAVA — persistent chrome: player bar, mini player, seek bar, sidebar library, queue panel, shared actions & dialogs. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});
  const $ = (id) => document.getElementById(id);
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  /* ---------- shared actions ---------- */
  ui.like = function (id) {
    const t = NV.track(id); if (!t) return;
    const from = document.activeElement;
    const on = NV.store.toggle("likes", id);
    if (on) ui.burst(from && from.matches && from.matches("button") && from.querySelector("svg") ? from : document.querySelector(`[data-like="${CSS.escape(id)}"]`));
    NV.toast(on ? "Saved to Liked Songs" : "Removed from Liked Songs", { undo: () => NV.store.toggle("likes", id, !on) });
  };
  /* 2027-01-01 (Ali, issue 12): liking a song gives a small celebration on the heart that was pressed: the heart pops
     and a dotted ring spreads and fades (transform/opacity only, two animations, nothing under reduced motion). */
  ui.burst = function (el) {
    if (!el || document.documentElement.getAttribute("data-motion") === "reduce") return;
    el.classList.remove("nv-burst"); void el.offsetWidth; el.classList.add("nv-burst");
    const ring = h("span", { class: "nv-ring", "aria-hidden": "true" }); el.appendChild(ring);
    setTimeout(() => { ring.remove(); el.classList.remove("nv-burst"); }, 700);
  };
  ui.follow = function (aid) { const on = NV.store.toggle("follows", aid); NV.toast(on ? "Following " + NV.data.A[aid].name : "Unfollowed " + NV.data.A[aid].name); };
  ui.saveAlbum = function (alid) { const on = NV.store.toggle("savedAlbums", alid); NV.toast(on ? "Saved to Library" : "Removed from Library", { undo: () => NV.store.toggle("savedAlbums", alid, !on) }); };
  ui.newPlaylist = function (ids = []) {
    const input = h("input", { class: "input", id: "np-name", maxlength: 100, value: (NV.t ? NV.t("My playlist #" + (NV.store.playlists().length + 1)) : "My playlist #" + (NV.store.playlists().length + 1)) });
    const create = () => {
      const title = input.value.trim(); if (!title) { input.focus(); return false; }
      const p = NV.store.savePlaylist({ id: "pl-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user: true, title, desc: "", tracks: ids.slice(), palette: Math.floor(Math.random() * NV.PALETTES.length), cover: null, visibility: "private", created: Date.now() });
      NV.toast(ids.length ? `Added to ${title}` : `Created ${title}`);
      if (!ids.length) NV.go("#/playlist/" + p.id);
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = input.closest(".dialog").querySelector(".btn-primary"); b && b.click(); } });
    NV.dialog({ title: "New playlist", body: h("label", { class: "f", for: "np-name" }, "Name", input), actions: [{ label: "Cancel" }, { label: "Create", primary: true, onClick: create }] });
  };
  ui.addToPlaylist = function (pid, ids) {
    const p = NV.store.playlist(pid); if (!p) return;
    const fresh = ids.filter((id) => !p.tracks.includes(id));
    if (!fresh.length) { NV.toast("Already in " + p.title); return; }
    const before = p.tracks.slice();
    p.tracks.push(...fresh); NV.store.savePlaylist(p);
    NV.toast(`Added ${fresh.length > 1 ? fresh.length + " tracks" : "to"} ${p.title}`, { undo: () => { p.tracks = before; NV.store.savePlaylist(p); } });
  };
  ui.credits = function (id) {
    const t = NV.track(id); if (!t) return;
    const al = NV.data.AL[t.albumId];
    const rows = [["Title", t.title], ["Artist", NV.artistName(t)], ["Album", NV.albumTitle(t) || "—"]];
    if (t.performer) rows.push(["Performer", t.performer]);
    rows.push(["Licence", t.licence || (t.kind === "import" ? "Your file — stays on this device, not synced" : "—")]);
    if (t.kind === "gen") rows.push(["Audio", "NAVA generative sketch — original audio rendered on your device"]);
    if (al && al.credits) rows.push(["Credits", al.credits.join("; ")]);
    if (al && al.label) rows.push(["Label", al.label + " (fictional)"]);
    rows.push(["Genre", (NV.data.G[t.genre] || {}).name || t.genre || "—"], ["Moods", (t.moods || []).join(", ") || "—"]);
    const body = h("div", { class: "credits" }, rows.filter((r) => r[0] !== "Licence" || t.kind === "gen" || t.kind === "import").map(([k, v]) => h("p", null, h("strong", { text: k + ": " }), v)), NV.provenance(t));
    NV.dialog({ title: "Credits", body, actions: [{ label: "Close", primary: true }] });
  };
  ui.why = function (id, opts = {}, title) {
    const reasons = NV.recommend.why(id, opts);
    const max = Math.max(0.1, ...reasons.map((r) => Math.abs(r.w)));
    const body = h("div", { class: "why" },
      h("p", { class: "muted", text: `Drift scored “${NV.track(id).title}” from these signals on this device:` }),
      h("ul", { style: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "10px" } }, reasons.map((r) => h("li", { style: { display: "grid", gap: "4px" } },
        h("span", { style: { display: "flex", justifyContent: "space-between", gap: "12px" } }, h("span", { text: r.label }), h("span", { class: "mono faint", text: (r.w > 0 ? "+" : "") + r.w.toFixed(2) })),
        h("span", { class: "w", style: { width: Math.round((Math.abs(r.w) / max) * 100) + "%", background: r.w < 0 ? "var(--danger)" : "var(--accent)" } })))),
      h("p", { class: "note", text: "Signals: likes, plays & completion, early skips, follows, genre and mood affinity, recency and your Familiar↔Discover setting. Nothing leaves your device." }));
    NV.dialog({ title: title || "Why this?", body, actions: [{ label: "Got it", primary: true }] });
  };
  ui.whyText = function (title, text) { NV.dialog({ title: "Why “" + title + "”?", body: h("p", { class: "muted", text }), actions: [{ label: "Got it", primary: true }] }); };
  ui.shortcuts = function () {
    const K = [["Space", "Play / pause"], ["← / →", "Seek 5 seconds"], ["Shift + ← / →", "Previous / next track"], ["↑ / ↓", "Volume"], ["M", "Mute"], ["L", "Like current track"], ["S", "Shuffle"], ["R", "Repeat mode"], ["Q", "Queue panel"], ["[ / ]", "Set loop A / B"], ["\\", "Clear A–B loop"], ["/", "Search"], ["?", "This dialog"], ["Alt + ↑ / ↓", "Move a track in your playlist"]];
    NV.dialog({ title: "Keyboard shortcuts", body: h("div", { class: "kbd" }, K.map(([k, v]) => [h("span", null, h("kbd", { text: k })), h("span", { text: v })])), actions: [{ label: "Close", primary: true }] });
  };

  /* ---------- playing state on rows ---------- */
  /* thin progress line under the track that is playing: its row in any list, and its Continue-listening card */
  ui.rowProgress = function (t, d) {
    const cur = P().cur; if (!cur) return;
    const f = d ? Math.min(1, Math.max(0, t / d)) : 0, w = f * 100 + "%";
    document.querySelectorAll(`.trow.playing[data-id="${CSS.escape(cur)}"] > .rprog`).forEach((b) => (b.style.transform = `scaleX(${f})`));
    document.querySelectorAll(`.cont[data-id="${CSS.escape(cur)}"]`).forEach((c) => {
      let b = c.querySelector(".prog"); if (!b) { b = h("i", { class: "prog", "aria-hidden": "true" }); c.appendChild(b); }
      b.style.width = w;
    });
  };
  ui.markPlaying = function () {
    const cur = P().cur, playing = P().isPlaying();
    document.querySelectorAll(".trow.playing,.qrow.cur").forEach((r) => { if (r.dataset.id !== cur) { r.classList.remove("playing", "cur"); const n = r.querySelector(".num"); if (n) n.textContent = String(+r.dataset.i + 1); const b = r.querySelector(":scope > .rprog"); if (b) b.remove(); } });
    if (!cur) return;
    const T = P().time ? P().time() : 0; requestAnimationFrame(() => ui.rowProgress(T, P().duration()));
    document.querySelectorAll(`.trow[data-id="${CSS.escape(cur)}"]`).forEach((r) => {
      r.classList.add("playing");
      if (!r.querySelector(":scope > .rprog")) r.appendChild(h("i", { class: "rprog", "aria-hidden": "true" }));
      const n = r.querySelector(".num");
      if (n) { n.textContent = ""; n.appendChild(h("span", { class: "eqg" + (playing ? "" : " paused"), "aria-label": playing ? "Now playing" : "Paused" }, h("i"), h("i"), h("i"))); }
    });
    document.querySelectorAll(".trow.err").forEach((r) => r.classList.remove("err"));
    Object.keys(P().errors).forEach((id) => document.querySelectorAll(`.trow[data-id="${CSS.escape(id)}"]`).forEach((r) => r.classList.add("err")));
  };

  /* ---------- seek bar (bar + room) ---------- */
  /* bumped on a theme change so every waveform re-reads its colours on the next frame */
  let colEpoch = 0;
  NV.bus.on("pref", ({ k }) => { if (k === "theme") { colEpoch++; setTimeout(() => document.querySelectorAll(".seek.wave").forEach((s) => s.update && s.update(P().time())), 50); } });
  ui.seekbar = function () {
    const fill = h("div", { class: "fill" }), rail = h("div", { class: "rail" }, fill), knob = h("div", { class: "knob" }), tip = h("div", { class: "tip", "aria-hidden": "true" });
    const cv = h("canvas", { "aria-hidden": "true" });
    const el = h("div", { class: "seek", role: "slider", tabindex: "0", "aria-label": "Seek", "aria-valuemin": "0", "aria-valuemax": "0", "aria-valuenow": "0", "aria-valuetext": "0:00" }, cv, rail, knob, tip);
    let drag = false, frac = 0, peaks = null;
    const dur = () => P().duration() || 0;
    const fracAt = (x) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); };
    function paint(f) {
      fill.style.width = f * 100 + "%"; knob.style.left = f * 100 + "%";
      if (peaks) drawWave(f);
    }
    function drawWave(f) {
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (!el._w) { const r = el.getBoundingClientRect(); el._w = r.width; el._h = r.height; }
      if (!el._w) return;
      const Wp = Math.round(el._w * dpr), Hp = Math.round(el._h * dpr);
      if (cv.width !== Wp || cv.height !== Hp) { cv.width = Wp; cv.height = Hp; }
      const nB = Math.max(20, Math.floor(el._w / 3)), key = Wp + "x" + Hp + ":" + Math.floor(f * nB) + ":" + colEpoch + ":" + (peaks && peaks.length);
      if (el._key === key && peaks === el._pk) return; /* only redraw when a bar changes colour: keeps playback light */
      el._key = key; el._pk = peaks;
      const x = cv.getContext("2d"); if (!x) return;
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, el._w, el._h);
      const now = performance.now();
      if (!el._col || now - el._colAt > 250 || el._colEpoch !== colEpoch) { el._colEpoch = colEpoch; const room = el.closest(".room"); el._col = room ? ["#f3eee6", "rgba(255,255,255,.22)"] : [css("--text"), css("--surface-3")]; el._colAt = now; }
      const [on, off] = el._col, W = el._w, H = el._h;
      const n = Math.max(20, Math.floor(W / 3)), bw = W / n;
      for (let i = 0; i < n; i++) {
        const v = peaks[Math.floor((i / n) * peaks.length)] || 0, hh = Math.max(2, v * (H - 4));
        x.fillStyle = i / n <= f ? on : off;
        x.fillRect(i * bw, (H - hh) / 2, Math.max(1, bw - 1), hh);
      }
    }
    el.update = (t) => {
      const d = dur(); if (drag) return;
      frac = d ? Math.min(1, t / d) : 0; paint(frac);
      el.setAttribute("aria-valuemax", String(Math.round(d))); el.setAttribute("aria-valuenow", String(Math.round(t)));
      el.setAttribute("aria-valuetext", `${NV.fmt(t)} of ${NV.fmt(d)}`);
    };
    el.setPeaks = (p) => { peaks = p && p.length ? p : null; el.classList.toggle("wave", !!peaks); if (!peaks) { const c = cv.getContext("2d"); if (c) c.clearRect(0, 0, cv.width, cv.height); } paint(frac); };
    el.addEventListener("pointerdown", (e) => { if (!dur()) return; drag = true; el.classList.add("drag"); el.setPointerCapture(e.pointerId); frac = fracAt(e.clientX); paint(frac); el.dispatchEvent(new CustomEvent("scrub", { detail: frac * dur() })); });
    el.addEventListener("pointermove", (e) => {
      const f = fracAt(e.clientX); tip.style.left = f * 100 + "%"; tip.textContent = NV.fmt(f * dur());
      if (drag) { frac = f; paint(f); el.dispatchEvent(new CustomEvent("scrub", { detail: f * dur() })); }
    });
    const end = () => { if (!drag) return; drag = false; el.classList.remove("drag"); P().seek(frac * dur()); };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    el.addEventListener("keydown", (e) => {
      const m = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 };
      if (e.key in m && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); P().seekBy(m[e.key]); }
      if (e.key === "Home") { e.preventDefault(); P().seek(0); }
      if (e.key === "End") { e.preventDefault(); P().seek(dur() - 1); }
    });
    const ro = new ResizeObserver(() => { if (!el.isConnected) { ro.disconnect(); return; } el._w = 0; paint(frac); }); ro.observe(el);
    (NV.seekExtras || []).forEach((f) => f(el));
    return el;
  };

  function rangeSlider(label, min, max, step, val, onInput, fmt) {
    const r = h("input", { type: "range", min, max, step, value: val, "aria-label": label });
    const sync = () => { const p = ((r.value - min) / (max - min)) * 100; r.style.setProperty("--p", p + "%"); r.setAttribute("aria-valuetext", fmt ? fmt(+r.value) : r.value); };
    r.addEventListener("input", () => { sync(); onInput(+r.value); }); sync();
    r.set = (v) => { r.value = v; sync(); };
    return r;
  }
  ui.rangeSlider = rangeSlider;

  /* ---------- player bar ---------- */
  function buildBar() {
    const bar = $("bar");
    const art = h("button", { class: "art", type: "button", "aria-label": "Open Listening Room", style: { width: "56px", height: "56px" }, onclick: () => ui.openRoom() });
    const title = h("a", { class: "t", href: "#/home", text: "Nothing playing" });
    const sub = h("div", { class: "s" });
    const like = NV.iconBtn("heart", "Like", () => P().cur && ui.like(P().cur), { attrs: { "aria-pressed": "false" } });
    const shuffle = NV.iconBtn("shuffle", "Shuffle", () => P().setShuffle(!P().shuffle), { attrs: { "aria-pressed": "false" } });
    const prev = NV.iconBtn("prev", "Previous", () => P().prev());
    const pp = h("button", { class: "pp", type: "button", "aria-label": "Play", onclick: () => P().toggle() }, icon("play"));
    const next = NV.iconBtn("next", "Next", () => P().next());
    const repeat = NV.iconBtn("repeat", "Repeat: off", () => P().cycleRepeat(), { attrs: { "aria-pressed": "false" } });
    const seek = ui.seekbar();
    const tCur = h("span", { class: "tm", text: "0:00" }), tDur = h("span", { class: "tm", text: "0:00" });
    seek.addEventListener("scrub", (e) => (tCur.textContent = NV.fmt(e.detail)));
    const sleepInd = h("span", { class: "sleep-ind" });
    const room = NV.iconBtn("expand", "Open Listening Room (full-screen player)", () => ui.openRoom(), { cls: "hide-t nv-room-btn" });
    const queue = NV.iconBtn("queue", "Queue", () => ui.togglePanel("queue"), { attrs: { "aria-pressed": "false" } });
    const ambB = NV.iconBtn("ambience", "Ambience", () => NV.ambient && NV.ambient.open(), { cls: "hide-t", attrs: { "aria-pressed": "false" } });
    NV.bus.on("ambient", (on) => ambB.setAttribute("aria-pressed", String(!!on)));
    const moreB = NV.iconBtn("sliders", "Sound: speed, sleep timer, EQ", (e) => NV.menuAt(e.currentTarget, soundMenu()), { cls: "hide-t" });
    const muteB = NV.iconBtn("vol", "Mute", () => P().toggleMute());
    const eqOff = h("span", { class: "eq-off", hidden: true, title: "EQ and visualiser are off for this recording: its host doesn't allow audio processing." }, icon("sliders"), h("span", { text: "EQ off" }));
    const syncEq = () => { eqOff.hidden = !P().usingPlain; };
    NV.bus.on("plain", syncEq); NV.bus.on("track", () => setTimeout(syncEq, 0)); NV.bus.on("state", syncEq);
    const vol = rangeSlider("Volume", 0, 1, 0.01, NV.store.pref("volume"), (v) => P().setVolume(v), (v) => Math.round(v * 100) + "%");
    NV.clear(bar);
    bar.append(
      h("div", { class: "now" }, art, h("div", { class: "tt" }, title, sub)),
      h("div", { class: "center" }, h("div", { class: "ctrls" }, h("span", { class: "ctrl-pad", "aria-hidden": "true" }), shuffle, prev, pp, next, repeat, like), h("div", { class: "progress" }, tCur, seek, tDur)),
      h("div", { class: "right" }, h("span", { id: "bar-ext", class: "x-bar-ext" }), sleepInd, eqOff, room, ambB, moreB, queue, h("div", { class: "vol" }, muteB, vol)));

    /* mini player (mobile) */
    const mini = $("mini");
    const mArt = h("div", { class: "art" }), mT = h("span", { class: "t" }), mS = h("span", { class: "s" });
    const mPP = NV.iconBtn("play", "Play", (e) => { e.stopPropagation(); P().toggle(); });
    const mLike = NV.iconBtn("heart", "Like", (e) => { e.stopPropagation(); P().cur && ui.like(P().cur); });
    const mNext = NV.iconBtn("next", "Next", (e) => { e.stopPropagation(); P().next(); }, { cls: "x-mnext" });
    const mProg = h("i");
    NV.clear(mini);
    /* the title area is the one control that opens the Room; the bar itself is not a button, so no control sits inside
       another (axe nested-interactive). A tap anywhere else on the bar that is not a button still opens it. */
    mini.append(mArt, h("button", { class: "tt", type: "button", "aria-label": "Open Listening Room" }, mT, mS), mLike, mPP, mNext, h("div", { class: "mprog", "aria-hidden": "true" }, mProg));
    mini.removeAttribute("role"); mini.removeAttribute("tabindex");
    mini.addEventListener("click", (e) => { if (mini._swiped && Date.now() - mini._swiped < 500) return; if (e.target.closest("button:not(.tt)")) return; ui.openRoom(); });
    let sx = null;
    mini.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
    mini.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) { mini._swiped = Date.now(); dx < 0 ? P().next() : P().prev(); } });

    const setPP = (btn, playing, busy) => { NV.ppSet(btn, playing); btn.setAttribute("aria-label", playing ? "Pause" : "Play"); btn.classList.toggle("busy", !!busy); btn.setAttribute("aria-busy", busy ? "true" : "false"); };
    function onTrack() {
      const t = NV.track(P().cur);
      /* 2026-12-20 (Ali): no empty "Nothing playing" bar; the desktop bar appears with the first track */
      document.documentElement.classList.toggle("nv-notrack", !t);
      if (!t) return;
      NV.clear(art); art.appendChild(h("img", { src: NV.artFor(t), alt: "", width: 56, height: 56 }));
      title.textContent = t.title; title.href = t.albumId ? "#/album/" + t.albumId : "#/library";
      NV.clear(sub); const fl = NV.trackFlags(t); if (fl) sub.append(fl); sub.append(t.artistId ? h("a", { href: "#/artist/" + t.artistId, text: NV.artistName(t) }) : NV.artistName(t));
      NV.clear(mArt); mArt.appendChild(h("img", { src: NV.artFor(t), alt: "", width: 44, height: 44 }));
      mT.textContent = t.title; NV.clear(mS); { const mf = NV.trackFlags(t); if (mf) mS.append(mf); } mS.append(NV.artistName(t));
      /* mini player entrance runs only the first time it leaves the empty state (300 ms fixed; not on tab switches) */
      const wasEmpty = mini.classList.contains("empty");
      mini.classList.remove("empty"); document.documentElement.classList.add("has-mini");
      if (wasEmpty) { mini.classList.remove("nv-mini-enter"); void mini.offsetWidth; mini.classList.add("nv-mini-enter"); setTimeout(() => mini.classList.remove("nv-mini-enter"), 320); }
      tDur.textContent = NV.fmt(P().duration());
      ui.wavePeaks = P().peaks(t.id) || null; ui.waveId = t.id; ui.waveLock = null; /* waveform is decided when a track starts: shown from the first second, or not at all for this play */
      seek.setPeaks(ui.wavePeaks);
      onLike(); onState(); ui.markPlaying();
      NV.tint(mini, NV.artFor(t), (NV.data.AL[t.albumId] || {}).art);
      NV.setSiteTitle();
    }
    function onState() {
      const s = P().state, playing = P().isPlaying(), busy = s === "loading" || s === "rendering" || s === "buffering";
      setPP(pp, playing || busy, busy); setPP(mPP, playing || busy, busy);
      const msg = { rendering: "Rendering sketch on your device…", loading: "Loading…", buffering: "Buffering…", error: "Unavailable — " + (P().errors[P().cur] || "") }[s];
      sub.title = msg || "";
      if (msg) { let st = sub.querySelector(".state"); if (!st) { st = h("span", { class: "state" }); sub.prepend(st); } st.textContent = msg + " "; }
      else { const st = sub.querySelector(".state"); if (st) st.remove(); }
      ui.markPlaying();
    }
    function onLike() { const on = !!P().cur && NV.store.has("likes", P().cur); [like, mLike].forEach((b) => { b.classList.toggle("liked", on); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", on ? "Remove from Liked Songs" : "Save to Liked Songs"); NV.clear(b); b.appendChild(NV.icon("heart", on ? "fill" : "")); }); }
    function onModes() {
      shuffle.setAttribute("aria-pressed", String(P().shuffle)); shuffle.setAttribute("aria-label", P().shuffle ? "Shuffle on" : "Shuffle off");
      const r = P().repeat; repeat.setAttribute("aria-pressed", String(r !== "off")); repeat.setAttribute("aria-label", "Repeat: " + r); repeat.title = "Repeat: " + r;
      NV.clear(repeat); repeat.appendChild(icon("repeat")); if (r === "one") repeat.appendChild(h("span", { text: "1", style: { position: "absolute", fontSize: "9px", fontWeight: 800, top: "9px", right: "8px" } }));
    }
    function onVol({ v, muted }) { vol.set(muted ? 0 : v); NV.clear(muteB); muteB.appendChild(icon(muted || v === 0 ? "mute" : "vol")); muteB.setAttribute("aria-label", muted ? "Unmute" : "Mute"); }
    NV.bus.on("track", onTrack); NV.bus.on("state", onState); NV.bus.on("modes", onModes); NV.bus.on("volume", onVol);
    NV.bus.on("lib", onLike);
    NV.bus.on("peaks", (id) => { if (id !== P().cur || ui.waveLock === id) return; ui.wavePeaks = P().peaks(id) || null; ui.waveId = id; seek.setPeaks(ui.wavePeaks); if (NV.bus) NV.bus.emit("wave", id); });
    NV.bus.on("dur", () => { tDur.textContent = NV.fmt(P().duration()); document.querySelectorAll("[data-dur]").forEach((d) => (d.textContent = NV.fmt(P().durationOf(d.dataset.dur) || NaN))); });
    NV.bus.on("time", (t) => { seek.update(t); tCur.textContent = NV.fmt(t); const d = P().duration(); tDur.textContent = NV.fmt(d); mProg.style.width = (d ? (t / d) * 100 : 0) + "%"; ui.rowProgress(t, d); if (t > 0.75 && P().cur) ui.waveLock = P().cur; });
    NV.bus.on("trackerror", ({ id, msg }) => { const t = NV.track(id); NV.toast(`Couldn't play “${t ? t.title : id}”: ${msg}`, { err: true, key: "trackerror", action: { label: "Retry", fn: () => { delete P().errors[id]; P().load(id); } } }); ui.markPlaying(); });
    /* no toast: a small "EQ off" marker in the bar (and a note in the Room's EQ tab) says the host of this recording
       does not allow audio processing (no CORS header), so EQ and visualiser are off for it */
    NV.bus.on("sleep", (s) => { sleepInd.textContent = s ? (s.end ? "Sleep: end of track" : "Sleep " + new Date(s.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })) : ""; });
    NV.bus.on("panel", (open) => queue.setAttribute("aria-pressed", String(open)));
    onModes(); onVol({ v: NV.store.pref("volume"), muted: NV.store.pref("muted") });
    if (P().cur) onTrack(); else document.documentElement.classList.add("nv-notrack");
  }
  ui.buildBar = buildBar;

  function soundMenu() {
    const sp = NV.store.pref("speed");
    return [
      { label: `Speed: ${sp}×`, icon: "speed", sub: () => [0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => ({ label: (r === sp ? "✓ " : "") + r + "×", fn: () => { P().setSpeed(r); NV.toast("Speed " + r + "×"); } })) },
      { label: P().sleep ? "Sleep timer: on" : "Sleep timer", icon: "moon", sub: () => [[15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], ["end", "End of track"], [0, "Turn off"]].map(([m, l]) => ({ label: l, fn: () => { P().setSleep(m); NV.toast(m ? "Sleep timer: " + l : "Sleep timer off"); } })) },
      { label: "Equaliser: " + NV.store.pref("eq"), icon: "sliders", sub: () => Object.keys(P().EQ_PRESETS).map((n) => ({ label: (n === NV.store.pref("eq") ? "✓ " : "") + n, fn: () => { P().setEQ(P().EQ_PRESETS[n], n); NV.toast("EQ: " + n + (P().graphOK === false ? " (inactive: Web Audio unavailable)" : "")); } })).concat(["-", { label: "Custom EQ & crossfade…", fn: () => NV.go("#/settings") }]) },
      ...(NV.barMenuExtras || []).flatMap((f) => f() || []),
      "-",
      { label: "Listening Room", icon: "room", fn: () => ui.openRoom() },
      { label: "Keyboard shortcuts", icon: "info", fn: () => ui.shortcuts() },
    ];
  }

  /* ---------- sidebar library ---------- */
  /* the same four filters as the Library tabs; none pressed = everything (2026-12-15) */
  const FILTERS = [["songs", "Songs"], ["albums", "Albums"], ["artists", "Artists"], ["playlists", "Playlists"]];
  const OLD_F = { imports: "songs", smart: "playlists" };
  /* a small kind label on every library card: what the card is (my playlist, smart playlist, liked songs, album, artist, import) */
  ui.libBadge = function (b, short) {
    if (!b) return null;
    const label = short && b.short ? b.short : b.label;
    return h("span", { class: "lib-badge tone-" + (b.tone || "neutral") }, icon(b.icon || "note"), h("span", { text: label }));
  };
  ui.libItems = function (filter, q) {
    const items = [];
    const likes = NV.store.list("likes").length;
    if (filter === "all" || filter === "playlists" || filter === "songs") items.push({ kind: "liked", href: "#/liked", title: "Liked Songs", sub: `${likes} song${likes === 1 ? "" : "s"} · added with the heart`, badge: { label: "Liked", short: "Liked", icon: "heart", tone: "rose" }, art: NV.svgArt({ k: "liked" }), at: Infinity });
    if (filter === "all" || filter === "playlists") NV.store.playlists().forEach((p) => items.push({ kind: "playlist", href: "#/playlist/" + p.id, title: p.title, sub: `${p.tracks.length} track${p.tracks.length === 1 ? "" : "s"} · this device only`, badge: { label: "My playlist", short: "My playlist", icon: "list", tone: "amber" }, art: NV.artUrl(p, "playlist"), at: p.updated || 0 }));
    if (filter === "all" || filter === "albums") NV.store.list("savedAlbums").forEach((s) => { const a = NV.data.AL[s.id]; if (a) items.push({ kind: "album", href: "#/album/" + a.id, title: a.title, sub: (a.type + " · " + (a.artistId ? NV.data.A[a.artistId].name : a.byline)), badge: { label: a.type, short: a.type, icon: "disc", tone: "neutral" }, art: NV.artUrl(a, "album"), at: s.at }); });
    if (filter === "all" || filter === "artists") NV.store.list("follows").forEach((s) => { const a = NV.data.A[s.id]; if (a) { const kind = a.kind === "classic" ? "Composer" : "Artist"; items.push({ kind: "artist", href: "#/artist/" + a.id, title: a.name, sub: a.kind === "classic" ? "" : a.cat === "open" ? (a.source || "Artist") : "NAVA artist", badge: { label: kind, short: kind, icon: a.kind === "classic" ? "note" : "user", tone: "neutral" }, art: NV.artUrl(a, "artist"), round: true, at: s.at }); } });
    if ((filter === "all" || filter === "songs" || filter === "imports") && NV.store.imports().length) items.push({ kind: "import", href: "#/library/imports", title: "Imported music", sub: `${NV.store.imports().length} files · this device`, badge: { label: "Imported", short: "Imported", icon: "upload", tone: "neutral" }, art: NV.svgArt({ k: "rings", t: "", c1: "#1d2a24", c2: "#8fd19e" }), at: Date.now() });
    const nq = NV.norm(q);
    return items.filter((i) => !nq || NV.norm(i.title + " " + i.sub + " " + (i.badge ? i.badge.label : "")).includes(nq)).sort((a, b) => b.at - a.at);
  };
  function buildSide() {
    const pills = $("lib-pills"), list = $("lib-list"), q = $("lib-q"), viewB = $("lib-view");
    let filter = NV.store.pref("libFilter") || "all";
    if (OLD_F[filter]) filter = OLD_F[filter];
    if (!FILTERS.some(([k]) => k === filter)) filter = "all";
    FILTERS.forEach(([k, l]) => pills.appendChild(h("button", { class: "pill", type: "button", "aria-pressed": String(k === filter), "data-f": k, text: l, onclick: () => { filter = filter === k ? "all" : k; NV.store.setPref("libFilter", filter); pills.querySelectorAll(".pill").forEach((p) => p.setAttribute("aria-pressed", String(p.dataset.f === filter))); render(); } })));
    function render() {
      NV.clear(list);
      const grid = NV.store.pref("libView") === "grid";
      list.classList.toggle("grid", grid);
      NV.clear(viewB); viewB.appendChild(icon(grid ? "list" : "grid")); viewB.setAttribute("aria-label", grid ? "Switch to list view" : "Switch to grid view");
      const items = ui.libItems(filter, q.value);
      if (!items.length && q.value) list.appendChild(h("p", { class: "note", style: { padding: "12px 8px" }, text: "Nothing in your library matches." }));
      items.forEach((i) => list.appendChild(h("a", { class: "lib-item", href: i.href, title: i.title, "aria-current": location.hash === i.href ? "page" : null },
        h("div", { class: "art" + (i.round ? " round" : "") }, h("img", { src: i.art, alt: "", width: 44, height: 44, loading: "lazy" })),
        h("div", { class: "meta", style: { minWidth: 0 } }, ui.libBadge(i.badge), h("div", { class: "t", text: i.title }), i.sub ? h("div", { class: "s", text: i.sub }) : null))));
    }
    q.addEventListener("input", NV.debounce(render, 150));
    viewB.addEventListener("click", () => { NV.store.setPref("libView", NV.store.pref("libView") === "grid" ? "list" : "grid"); render(); });
    $("lib-new").addEventListener("click", () => ui.newPlaylist());
    $("side-toggle").addEventListener("click", () => {
      if (matchMedia("(min-width: 1100px)").matches) { NV.go("#/library"); return; }
      const open = $("app").classList.toggle("side-open"); $("side-toggle").setAttribute("aria-label", open ? "Collapse library" : "Expand library");
    });
    $("side").addEventListener("click", (e) => { if (e.target.closest("a") && $("app").classList.contains("side-open")) $("app").classList.remove("side-open"); });
    ["lib", "playlists", "imports", "restored", "route"].forEach((ev) => NV.bus.on(ev, render));
    render();
  }
  ui.buildSide = buildSide;
  NV.clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
})();
