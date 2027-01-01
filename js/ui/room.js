/* NAVA — Queue / Now Playing panel, Listening Room (visualiser + synced lyrics). */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});
  const $ = (id) => document.getElementById(id);
  const reduced = () => NV.store.pref("reducedMotion") === "reduce" || (NV.store.pref("reducedMotion") === "system" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const stillMotion = () => document.documentElement.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  ui.reduced = reduced;

  /* ---------- queue rows ---------- */
  /* 2027-01-01 (Ali, issue 13): on touch, a queue row follows the finger sideways and, past a third of its width,
     slides out and leaves the queue; short of that it springs back. Vertical scrolling is untouched (touch-action:
     pan-y); the Remove button stays for mouse, keyboard and screen readers. Reduced motion: no slide, same result. */
  function swipeOut(row, onRemove) {
    let sx = null, sy = null, dx = 0, on = false;
    row.addEventListener("touchstart", (e) => { if (e.touches.length !== 1) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; on = false; }, { passive: true });
    row.addEventListener("touchmove", (e) => {
      if (sx == null) return;
      const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
      if (!on && Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.5) on = true;
      if (!on) { if (Math.abs(y) > 12) sx = null; return; }
      dx = x; row.style.transform = `translate3d(${dx}px,0,0)`; row.style.opacity = String(Math.max(0.3, 1 - Math.abs(dx) / row.offsetWidth));
    }, { passive: true });
    const end = () => {
      if (sx == null) return; sx = null; if (!on) return;
      const w = row.offsetWidth, still = document.documentElement.getAttribute("data-motion") === "reduce";
      if (Math.abs(dx) > w / 3) {
        if (still || !row.animate) { onRemove(); return; }
        const a = row.animate([{ transform: `translate3d(${dx}px,0,0)`, opacity: row.style.opacity }, { transform: `translate3d(${Math.sign(dx) * w}px,0,0)`, opacity: 0 }], { duration: NV.motion.dur("short4"), easing: NV.motion.ease.standard, fill: "forwards" });
        a.onfinish = () => onRemove();
      } else {
        if (!still && row.animate) row.animate([{ transform: `translate3d(${dx}px,0,0)` }, { transform: "translate3d(0,0,0)" }], { duration: NV.motion.dur("short4"), easing: NV.motion.ease.standard });
        row.style.transform = ""; row.style.opacity = "";
      }
    };
    row.addEventListener("touchend", end, { passive: true });
    row.addEventListener("touchcancel", end, { passive: true });
  }
  function qrow(id, { cur, onPlay, ops = [], draggable, i, onDrop, onRemove } = {}) {
    const t = NV.track(id); if (!t) return null;
    const row = h("div", { class: "qrow" + (cur ? " cur" : ""), "data-id": id, role: "listitem" },
      onPlay ? NV.coverPlay(NV.artEl(t, "track", { size: 40 }), id, onPlay, { open: false }) : NV.artEl(t, "track", { size: 40 }),
      h("button", { type: "button", style: { textAlign: "start", minWidth: 0, minHeight: "40px" }, "aria-label": `Play ${t.title} by ${NV.artistName(t)}`, onclick: onPlay, ondblclick: onPlay },
        h("span", { class: "t", text: t.title }), h("span", { class: "s" }, NV.trackFlags(t), NV.artistName(t))),
      h("div", { class: "ops" }, ops));
    row.addEventListener("contextmenu", (e) => { e.preventDefault(); NV.menu(NV.trackMenu(id), e.clientX, e.clientY); });
    if (onRemove) { row.classList.add("swipe"); swipeOut(row, onRemove); }
    if (draggable) {
      row.draggable = true;
      row.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", String(i)); row.style.opacity = 0.4; });
      row.addEventListener("dragend", () => (row.style.opacity = ""));
      row.addEventListener("dragover", (e) => { e.preventDefault(); row.style.boxShadow = "inset 0 2px 0 var(--accent)"; });
      row.addEventListener("dragleave", () => (row.style.boxShadow = ""));
      row.addEventListener("drop", (e) => { e.preventDefault(); row.style.boxShadow = ""; onDrop(+e.dataTransfer.getData("text/plain"), i); });
    }
    return row;
  }
  const opB = (n, label, fn) => NV.iconBtn(n, label, (e) => { e.stopPropagation(); fn(); }, { cls: "sm" });

  function queueView(limit = 60, dark) {
    const p = P(), frag = h("div", { role: "list", "aria-label": "Queue" });
    if (!p.cur) { frag.appendChild(h("div", { class: "empty" }, h("p", { text: "Your queue is empty." }), h("p", { class: "note", text: "Play something, or use “Add to queue” from any track's ⋯ menu." }))); return frag; }
    if (!dark) { /* the Listening Room already shows the current track above its tabs */
      frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Now playing" })));
      frag.appendChild(qrow(p.cur, { cur: true, onPlay: () => p.toggle() }));
    }
    if (p.upNext.length) {
      frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Next in queue" }), h("button", { class: "btn btn-sm", type: "button", text: "Clear", onclick: () => { const old = p.upNext.slice(); p.upNext = []; NV.bus.emit("queue"); p.persist(); NV.toast("Queue cleared", { undo: () => { p.upNext = old; NV.bus.emit("queue"); } }); } })));
      p.upNext.forEach((id, i) => frag.appendChild(qrow(id, { i, draggable: true, onDrop: (a, b) => p.moveUpNext(a, b), onPlay: () => p.jumpUpNext(i), onRemove: () => p.removeUpNext(i),
        ops: [opB("up", "Move up", () => p.moveUpNext(i, i - 1)), opB("down", "Move down", () => p.moveUpNext(i, i + 1)), opB("close", "Remove from queue", () => p.removeUpNext(i))] })));
    }
    const up = p.upcoming();
    if (up.length) {
      frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Next from: " + (p.ctx.label || "your selection") }), p.ctx.href ? h("a", { class: "btn btn-sm", href: p.ctx.href, text: "Open" }) : null));
      up.slice(0, limit).forEach((id, i) => frag.appendChild(qrow(id, { i, draggable: true, onDrop: (a, b) => p.moveCtx(a, b), onPlay: () => p.jumpCtx(i), onRemove: () => p.removeCtx(i),
        ops: [opB("up", "Move up", () => p.moveCtx(i, i - 1)), opB("down", "Move down", () => p.moveCtx(i, i + 1)), opB("close", "Remove", () => p.removeCtx(i))] })));
      if (up.length > limit) frag.appendChild(h("p", { class: "note", text: `+ ${up.length - limit} more` }));
    }
    const auto = NV.store.pref("autoplay");
    const sw = h("button", { class: "switch", type: "button", role: "switch", "aria-checked": String(auto), "aria-label": "Autoplay recommendations", onclick: () => { NV.store.setPref("autoplay", !auto); p.autoList = []; NV.bus.emit("queue"); } });
    frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Autoplay" }), sw));
    if (auto) {
      if (!p.autoList.length && up.length < 3 && p.repeat === "off") p.fillAuto();
      if (p.autoList.length && (up.length < 3 || p.repeat !== "off")) p.autoList.slice(0, 8).forEach((id, i) => frag.appendChild(qrow(id, { onPlay: () => p.jumpAuto(i), ops: [opB("info", "Why this?", () => ui.why(id, { like: p.cur }))] })));
      else frag.appendChild(h("p", { class: "note", text: up.length >= 3 ? "When your queue ends, Drift keeps playing similar tracks." : "Recommendations appear as the queue ends." }));
    } else frag.appendChild(h("p", { class: "note", text: "Off — playback stops when the queue ends." }));
    if (up.length || p.upNext.length) frag.appendChild(h("div", { style: { marginTop: "16px" } }, h("button", { class: "btn btn-sm", type: "button", text: "Clear queue", onclick: () => { p.clearQueue(); NV.toast("Cleared upcoming tracks"); } })));
    return frag;
  }
  ui.queueView = queueView;

  function nowView() {
    const t = NV.track(P().cur);
    if (!t) return h("div", { class: "empty" }, h("p", { text: "Nothing playing yet." }));
    const a = NV.data.A[t.artistId];
    return h("div", { class: "np-card" },
      NV.artEl(t, "track", { size: 300, alt: NV.albumTitle(t) + " artwork" }),
      h("div", null, h("h3", { class: "serif", style: { fontSize: "22px" }, text: t.title }), h("p", { class: "muted", text: NV.artistName(t) })),
      h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } }, NV.licenceBadge(t, { long: true }), (t.moods || []).map((m) => h("span", { class: "tag", text: m }))),
      a ? h("div", { class: "box", style: { background: "var(--surface-2)", display: "grid", gap: "8px" } },
        h("p", { class: "eyebrow", text: "About the artist" }), h("p", { class: "note", text: a.bio }),
        h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, h("a", { class: "btn btn-sm", href: "#/artist/" + a.id, text: "Artist page" }),
          h("button", { class: "btn btn-sm", type: "button", "aria-pressed": String(NV.store.has("follows", a.id)), text: NV.store.has("follows", a.id) ? "Following" : "Follow", onclick: () => ui.follow(a.id) }))) : null,
      h("button", { class: "btn btn-sm", type: "button", text: "Credits & licence", onclick: () => ui.credits(t.id) }),
      t.page ? h("a", { class: "btn btn-sm", href: t.page, target: "_blank", rel: "noopener", text: "Source on Wikimedia Commons" }) : null);
  }

  /* ---------- side panel ---------- */
  let panelTab = "queue";
  let panelInd = null; /* last indicator rect {x,y,w,h} relative to the seg, for the slide between tabs */
  function renderPanel(switching) {
    const panel = $("panel"); if (!$("app").classList.contains("panel-open")) return;
    NV.clear(panel);
    const ind = h("span", { class: "nv-seg-ind", "aria-hidden": "true" });
    const seg = h("div", { class: "seg nv-slideseg", role: "group", "aria-label": "Panel view" }, [["queue", "Queue"], ["now", "Now playing"]].map(([k, l]) => h("button", { type: "button", "aria-pressed": String(panelTab === k), text: l, onclick: () => { if (panelTab === k) return; panelTab = k; renderPanel(true); } })), ind);
    const body = h("div", { class: "panel-body" }, h("div", { class: "nv-panel-page" }, panelTab === "queue" ? queueView() : nowView()));
    panel.append(h("div", { class: "panel-head" }, seg, NV.iconBtn("close", "Close panel", () => ui.togglePanel())), body);
    requestAnimationFrame(() => {
      if (!seg.isConnected) return;
      const btn = seg.querySelector('button[aria-pressed="true"]'); if (!btn) return;
      const sr = seg.getBoundingClientRect(), br = btn.getBoundingClientRect();
      const nx = br.left - sr.left, ny = br.top - sr.top;
      ind.style.width = br.width + "px"; ind.style.height = br.height + "px";
      const prev = switching ? panelInd : null;
      if (prev && Math.abs(prev.x - nx) > 0.5) {
        /* start where the pill was, then let the transition carry it to the new option */
        ind.style.transition = "none"; ind.style.transform = `translate3d(${prev.x}px, ${ny}px, 0)`;
        void ind.offsetWidth;
        ind.style.transition = ""; ind.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
        const page = body.firstElementChild;
        if (page) page.classList.add(nx > prev.x ? "nv-page-next" : "nv-page-prev");
      } else ind.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
      panelInd = { x: nx, y: ny, w: br.width, h: br.height };
    });
  }
  ui.togglePanel = function (tab) {
    const app = $("app");
    const open = tab && (!app.classList.contains("panel-open") || panelTab !== tab) ? true : !app.classList.contains("panel-open") && !!tab;
    if (tab) panelTab = tab;
    app.classList.toggle("panel-open", open);
    NV.store.setPref("panel", open);
    NV.bus.emit("panel", open);
    renderPanel();
    if (open) { const f = $("panel").querySelector("button"); f && f.focus(); }
  };
  /* the Room's tab re-renders only when its content depends on the event, and never over lyrics being typed */
  const typing = () => { const ta = els.tab && els.tab.querySelector("#lrc-in"); return !!(ta && (ta.value || document.activeElement === ta)); };
  const roomNeeds = { queue: ["next"], modes: ["next"], lib: ["artist", "next"], imports: ["lyrics", "credits", "next"] };
  ["queue", "track", "modes", "lib", "imports"].forEach((ev) => NV.bus.on(ev, () => {
    renderPanel();
    if (roomOpen && ev !== "track" && (roomNeeds[ev] || []).includes(roomTab) && !typing()) renderRoomTab();
  }));

  /* ---------- Listening Room ---------- */
  let roomOpen = false, roomTab = "next", raf = 0, prevFocus = null, els = {}, closeT = 0;
  ui.openRoom = function () {
    if (!P().cur) { NV.toast("Play something first"); return; }
    const room = $("room"); prevFocus = document.activeElement; roomOpen = true;
    clearTimeout(closeT); room.classList.remove("closing");
    buildRoom(); room.classList.add("open"); document.documentElement.classList.add("room-open");
    els.close.focus(); loop();
    history.pushState({ room: 1 }, "", location.hash);
  };
  ui.closeRoom = function (fromPop) {
    if (!roomOpen) return;
    roomOpen = false; cancelAnimationFrame(raf); document.documentElement.classList.remove("room-open");
    /* play the 180 ms exit on .room-in, then hide; reduced motion hides at once (the fixed 180 ms is not --dur-k) */
    const room = $("room"), inner = room.querySelector(".room-in");
    const fin = () => { clearTimeout(closeT); room.removeEventListener("animationend", onEnd); if (!roomOpen) room.classList.remove("open", "closing"); };
    const onEnd = (e) => { if (e.target === room || e.target === inner) fin(); };
    clearTimeout(closeT);
    if (stillMotion() || !inner) fin(); else { room.classList.add("closing"); room.addEventListener("animationend", onEnd); closeT = setTimeout(fin, 180 + 80); }
    if (prevFocus && prevFocus.focus) prevFocus.focus();
    if (!fromPop && history.state && history.state.room) history.back();
  };
  window.addEventListener("popstate", () => { if (roomOpen) ui.closeRoom(true); });

  function buildRoom() {
    const room = $("room"); NV.clear(room);
    const t = NV.track(P().cur); if (!t) return;
    const artUrl = NV.artFor(t);
    /* ambient wash: the artwork blurred ONCE into a 96 px canvas and stretched (smooth scaling keeps it soft). A CSS
       blur(70px) on a full-screen layer is re-rasterised on every frame of the open/close animation. Browsers without
       canvas filters keep the CSS version. */
    const amb = h("div", { class: "amb" });
    { const c = document.createElement("canvas"), x = c.getContext && c.getContext("2d");
      if (x && "filter" in x) {
        c.width = c.height = 96; amb.classList.add("amb-c"); amb.appendChild(c);
        const img = new Image(); img.decoding = "async";
        img.onload = () => { try { const paper = document.documentElement.getAttribute("data-theme") === "paper";
          x.filter = paper ? "blur(7px) saturate(1.5) brightness(1.25)" : "blur(7px) saturate(1.4) brightness(0.55)"; x.drawImage(img, -24, -24, 144, 144); } catch (e) {} };
        img.src = artUrl;
      } else amb.style.backgroundImage = `url("${artUrl}")`; }
    els.close = NV.iconBtn("down", "Close Listening Room", () => ui.closeRoom());
    const cv = h("canvas", { "aria-hidden": "true" });
    const art = h("div", { class: "art" + (reduced() ? " square" : "") }, h("img", { src: artUrl, alt: (NV.albumTitle(t) || t.title) + " artwork", width: 400, height: 400 }));
    const seek = ui.seekbar(); els.seek = seek;
    const tCur = h("span", { class: "tm", text: "0:00" }), tDur = h("span", { class: "tm", text: NV.fmt(P().duration()) });
    els.tCur = tCur; els.tDur = tDur;
    seek.addEventListener("scrub", (e) => (tCur.textContent = NV.fmt(e.detail)));
    seek.setPeaks(ui.waveId === t.id ? ui.wavePeaks : null);
    const ppOn = () => { const s = P().state; return P().isPlaying() || s === "loading" || s === "rendering"; };
    const pp = h("button", { class: "pp", type: "button", "aria-label": ppOn() ? "Pause" : "Play", onclick: () => P().toggle() }, NV.ppIcon());
    if (ppOn()) pp.classList.add("is-playing");
    if (["loading", "rendering", "buffering"].includes(P().state)) pp.classList.add("busy");
    els.pp = pp;
    const liked = NV.store.has("likes", t.id);
    const al = NV.data.AL[t.albumId];
    const prov = h("p", { class: "prov" }, NV.licenceBadge(t, { long: true }) || null,
      t.kind === "classic" ? [h("span", { text: (t.performer || "") + " · " + t.licence }), h("a", { href: t.page, target: "_blank", rel: "noopener", text: t.source || "Commons" })] : null,
      t.kind === "gen" ? h("span", { text: "NAVA generative sketch — original audio rendered on your device" }) : null,
      t.kind === "import" ? h("span", { text: "Imported file · stays on this device" }) : null);
    const left = h("div", { class: "room-left" },
      h("div", { class: "stage" }, cv, art),
      h("div", { class: "meta" },
        h("h1", { text: t.title }),
        h("p", { class: "by" }, NV.trackFlags(t), t.artistId ? h("a", { href: "#/artist/" + t.artistId, text: NV.artistName(t), onclick: () => ui.closeRoom(true) }) : NV.artistName(t), al ? [" · ", h("a", { href: "#/album/" + al.id, text: al.title, onclick: () => ui.closeRoom(true) })] : null),
        prov,
        h("div", { class: "progress" }, tCur, seek, tDur),
        h("div", { class: "ctrls", style: { justifyContent: "center", marginTop: "6px" } },
          (els.shuffle = NV.iconBtn("shuffle", P().shuffle ? "Shuffle on" : "Shuffle off", () => P().setShuffle(!P().shuffle), { attrs: { "aria-pressed": String(P().shuffle) } })),
          NV.iconBtn("prev", "Previous", () => P().prev()), pp, NV.iconBtn("next", "Next", () => P().next()),
          (els.repeat = NV.iconBtn("repeat", "Repeat: " + P().repeat, () => P().cycleRepeat(), { attrs: { "aria-pressed": String(P().repeat !== "off") } }))),
        h("div", { class: "ctrls", style: { justifyContent: "center" } },
          (els.like = h("button", { class: "icon-btn" + (liked ? " liked" : ""), type: "button", "aria-pressed": String(liked), "aria-label": liked ? "Remove from Liked Songs" : "Save to Liked Songs", onclick: () => ui.like(t.id) }, icon("heart", liked ? "fill" : ""))),
          t.source === "Audius" ? null : NV.iconBtn("download", "Download song", () => NV.downloadTrack(t.id)),
          NV.iconBtn("plus", "Add to playlist", (e) => NV.menuAt(e.currentTarget, NV.addToPlaylistItems([t.id]))),
          NV.iconBtn("moon", "Sleep timer", (e) => NV.menuAt(e.currentTarget, [[15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], ["end", "End of track"], [0, "Off"]].map(([m, l]) => ({ label: l, fn: () => { P().setSleep(m); NV.toast(m ? "Sleep timer: " + l : "Sleep timer off"); } })))),
          NV.iconBtn("ambience", "Ambience", () => NV.ambient && NV.ambient.open(), { attrs: { "aria-pressed": String(!!(NV.ambient && NV.ambient.active())) } }),
          NV.iconBtn("more", "More", (e) => NV.menuAt(e.currentTarget, NV.trackMenu(t.id)))),
        (NV.roomControls || []).length ? h("div", { class: "ctrls x-room-ext", style: { justifyContent: "center" } }, NV.roomControls.map((f) => f(t))) : null));
    /* tabs follow the ARIA tabs pattern: one tab stop, arrow keys move between tabs, switching re-renders only the panel */
    const selectTab = (k, focus) => {
      roomTab = k;
      tabs.querySelectorAll("[role=tab]").forEach((b) => { const on = b.dataset.k === k; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; if (on) { els.tab.setAttribute("aria-labelledby", b.id); if (focus) b.focus(); } });
      renderRoomTab();
    };
    const tabs = h("div", { class: "seg", role: "tablist", "aria-label": "Listening Room", onkeydown: (e) => {
      const ks = [...tabs.querySelectorAll("[role=tab]")].map((b) => b.dataset.k), i = ks.indexOf(roomTab);
      const j = e.key === "ArrowRight" ? (i + 1) % ks.length : e.key === "ArrowLeft" ? (i - 1 + ks.length) % ks.length : e.key === "Home" ? 0 : e.key === "End" ? ks.length - 1 : -1;
      if (j >= 0) { e.preventDefault(); selectTab(ks[j], true); }
    } }, [["next", "Up next"], ["lyrics", lyricsLabel(NV.track(P().cur))], ["eq", "EQ"], ["artist", "Artist"], ["credits", "Credits"]].map(([k, l]) =>
      h("button", { type: "button", role: "tab", id: "room-tab-" + k, "data-k": k, "aria-controls": "room-tabpanel", "aria-selected": String(roomTab === k), tabindex: roomTab === k ? "0" : "-1", text: l, onclick: () => selectTab(k) })));
    els.tab = h("div", { class: "room-tab", role: "tabpanel", id: "room-tabpanel", "aria-labelledby": "room-tab-" + roomTab, tabindex: "0" });
    const right = h("div", { class: "room-right" }, tabs, els.tab);
    room.append(amb, h("div", { class: "room-in" },
      h("div", { class: "room-top" }, els.close, (() => { const l = P().ctx.label; /* "Playing from" kicker over the full context name; the name ellipsises only when it truly does not fit (full text in its title) */
        return l ? h("p", { class: "ctx ctx2" }, h("span", { class: "ctx-k", text: "Playing from" }), h("span", { class: "ctx-n", title: l, dir: "auto", text: l })) : h("p", { class: "ctx", text: "Listening Room" }); })(), NV.iconBtn("queue", "Open queue", () => { ui.closeRoom(); ui.togglePanel("queue"); })),
      left, right));
    els.cv = cv; els.stage = cv.parentNode; vizKey = "";
    NV.tint(room, artUrl, (al || {}).art);
    renderRoomTab();
    seek.update(P().time());
  }
  /* swipe down to close (mobile): bound once on the Room itself, never per build */
  (function () {
    let sy = null;
    const room = $("room"); if (!room) return;
    room.addEventListener("touchstart", (e) => { sy = e.target.closest && e.target.closest(".room-top,.stage") ? e.touches[0].clientY : null; }, { passive: true });
    room.addEventListener("touchend", (e) => { if (roomOpen && sy != null && e.changedTouches[0].clientY - sy > 110) ui.closeRoom(); sy = null; });
  })();
  /* shuffle, repeat and like change in place, so focus stays on the button */
  NV.bus.on("modes", () => {
    if (!roomOpen || !els.shuffle) return;
    els.shuffle.setAttribute("aria-pressed", String(P().shuffle)); els.shuffle.setAttribute("aria-label", P().shuffle ? "Shuffle on" : "Shuffle off"); els.shuffle.title = els.shuffle.getAttribute("aria-label");
    const r = P().repeat; els.repeat.setAttribute("aria-pressed", String(r !== "off")); els.repeat.setAttribute("aria-label", "Repeat: " + r); els.repeat.title = "Repeat: " + r;
    NV.clear(els.repeat); els.repeat.appendChild(icon("repeat")); if (r === "one") els.repeat.appendChild(h("span", { text: "1", style: { position: "absolute", fontSize: "9px", fontWeight: 800, top: "9px", right: "8px" } }));
  });
  NV.bus.on("lib", () => {
    if (!roomOpen || !els.like) return;
    const on = NV.store.has("likes", P().cur);
    els.like.classList.toggle("liked", on); els.like.setAttribute("aria-pressed", String(on)); els.like.setAttribute("aria-label", on ? "Remove from Liked Songs" : "Save to Liked Songs");
    NV.clear(els.like); els.like.appendChild(icon("heart", on ? "fill" : ""));
  });

  function parseLRC(txt) {
    const out = [];
    String(txt || "").split(/\r?\n/).forEach((line) => {
      const tags = [...line.matchAll(/\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g)];
      const text = line.replace(/\[[^\]]*\]/g, "").trim();
      tags.forEach((m) => out.push({ t: +m[1] * 60 + parseFloat(m[2]), text }));
    });
    return out.sort((a, b) => a.t - b.t);
  }
  ui.parseLRC = parseLRC;
  function lyricsFor(t) { const user = NV.store.pref("lyrics")[t.id]; return user || t.lrc || null; }
  /* only NAVA's own sketches carry real notes (their chords and melody); everything else without lyrics gets "About" */
  const lyricsLabel = (t) => (!t || lyricsFor(t) ? "Lyrics" : hasNotes(t) ? "Notes" : NV.isFa && NV.isFa() ? "About this track" : "About"); /* FA tab reads «درباره‌ی آهنگ» */
  const hasNotes = (t) => t.kind === "gen" && !!(NV.synth && NV.synth.score);
  const energyWord = (e) => (typeof e !== "number" ? null : e < 0.34 ? "Low" : e < 0.67 ? "Medium" : "High");
  /* About this track: only fields the source or catalogue really has (empty ones are left out); never invented text */
  function aboutTrack(box, t) {
    const D = NV.data, link = (href, text, ext) => h("a", ext ? { href, target: "_blank", rel: "noopener", text } : { href, text }),
      rows = [], row = (label, ...v) => { v = v.filter((x) => x != null && x !== ""); if (v.length) rows.push(h("div", { class: "about-row" }, h("dt", { text: label }), h("dd", null, ...v))); };
    const moods = (t.moods && t.moods.length ? t.moods : t.tagMood ? [t.tagMood] : []);
    row(moods.length > 1 ? "Moods" : "Mood", ...moods.flatMap((m, i) => (i ? [h("span", { text: NV.isFa && NV.isFa() ? "، " : ", " }), h("span", { text: m })] : [h("span", { text: m })])));
    const ew = energyWord(t.energy);
    if (ew) row("Energy level", h("span", { text: ew }));
    const tx = t.g && D.TX && D.TX[t.g], sub = tx && t.sub ? (tx.sub.find(([id]) => id === t.sub) || [])[1] : null;
    row("Genre", tx ? h("span", { text: tx.name }) : t.genre ? h("span", { text: t.genre }) : null, sub ? h("span", { text: " · " }) : null, sub ? h("span", { text: sub }) : null);
    if (t.year) row("Year", h("span", { text: String(t.year) }));
    if (t.dur) row("Duration", h("span", { text: NV.fmt(t.dur) }));
    if (t.kind === "classic" && t.performer && t.performer !== NV.artistName(t)) row("Performer", h("span", { translate: "no", text: t.performer }));
    if (t.licence) row("Licence", t.licenceUrl ? link(t.licenceUrl, t.licence, true) : h("span", { text: t.licence }));
    if (t.artistId) row("Artist", link("#/artist/" + t.artistId, NV.artistName(t)));
    if (t.page) row("Source", link(t.page, "Open on " + (t.kind === "classic" && t.cat !== "open" ? "Wikimedia Commons" : t.source || "source"), true));
    const ta = h("textarea", { class: "textarea", id: "lrc-in", "aria-label": "Lyrics", placeholder: "[00:12.00] First line…\nor plain lyrics", maxlength: 20000 });
    const paste = h("details", { class: "about-paste" }, h("summary", { class: "btn btn-sm" }, NV.icon("note"), h("span", { text: "Paste your own lyrics" })),
      h("div", { class: "about-paste-body" }, h("p", { class: "note", text: "Paste time-synced LRC or plain lyrics. They're stored on this device only." }), ta,
        h("div", null, h("button", { class: "btn btn-sm", type: "button", text: "Save lyrics", onclick: () => { const v = ta.value.trim(); if (!v) return; const L = NV.store.pref("lyrics"); L[t.id] = v.slice(0, 20000); NV.store.setPref("lyrics", L); NV.toast("Lyrics saved on this device"); renderRoomTab(); } }))));
    box.append(h("section", { class: "about-track", "aria-labelledby": "about-h" },
      h("h2", { class: "serif about-h", id: "about-h", text: "About this track" }),
      t.text ? h("p", { class: "about-desc", dir: "auto", translate: "no", text: t.text }) : null,
      rows.length ? h("dl", { class: "about-list" }, ...rows) : null,
      paste));
  }

  /* a lyric or notes line is a keyboard-reachable control that seeks to its time */
  /* one tab stop for the whole list (the current line); arrow keys move between lines, Enter or Space seeks */
  const seekLine = (t) => ({ role: "button", tabindex: "-1", title: "Jump to " + NV.fmt(t), onclick: () => P().seek(t), onkeydown: (e) => {
    const p = e.currentTarget;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); P().seek(t); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { const n = e.key === "ArrowDown" ? p.nextElementSibling : p.previousElementSibling; if (n) { e.preventDefault(); p.tabIndex = -1; n.tabIndex = 0; n.focus(); } }
  } });
  function renderRoomTab() {
    if (!roomOpen || !els.tab) return;
    const t = NV.track(P().cur); if (!t) return;
    const box = NV.clear(els.tab);
    els.lines = null;
    const lt = document.getElementById("room-tab-lyrics"), ll = lyricsLabel(t); if (lt && lt.dataset.l !== ll) { lt.dataset.l = ll; lt.textContent = ll; }
    if (roomTab === "lyrics") {
      const raw = lyricsFor(t);
      if (raw) {
        const lrc = parseLRC(raw);
        if (lrc.length) {
          els.lines = lrc;
          box.appendChild(h("div", { class: "lyrics", "aria-live": "off" }, lrc.map((l, i) => h("p", { "data-i": i, text: l.text || "♪", ...seekLine(l.t) }))));
        } else box.appendChild(h("div", { class: "lyrics plain" }, raw.split(/\n/).map((l) => h("p", { text: l || " " }))));
        if (NV.store.pref("lyrics")[t.id]) box.appendChild(h("button", { class: "btn btn-sm", type: "button", text: "Remove my lyrics", onclick: () => { const L = NV.store.pref("lyrics"); delete L[t.id]; NV.store.setPref("lyrics", L); renderRoomTab(); } }));
      } else if (t.kind === "gen" && NV.synth && NV.synth.score) {
        /* instrumental sketch: its chords and melody notes, in time with the music */
        const sc = NV.synth.score(t);
        els.lines = sc.bars.map((b) => ({ t: b.t }));
        box.append(h("p", { class: "note notes-head", text: "Instrumental · " + sc.key + " · " + sc.bpm + " BPM" }),
          h("div", { class: "lyrics notes", "aria-live": "off" }, sc.bars.map((b, i) => h("p", { "data-i": i, ...seekLine(b.t) },
            h("span", { class: "nt-ch", text: b.chord }), b.notes.length ? h("span", { class: "nt-mel", text: b.notes.join("  ") }) : null))));
      } else aboutTrack(box, t);
    } else if (roomTab === "eq" && ui.eqControls) {
      const { eqSeg, eqBox } = ui.eqControls();
      const note = P().graphOK === false ? P().graphNote : "";
      box.append(h("div", { class: "room-eq" },
        P().usingPlain ? h("p", { class: "eq-off", title: "EQ and visualiser are off for this recording: its host doesn't allow audio processing." }, NV.icon("sliders"), h("span", { text: "EQ off" })) : null,
        h("p", { class: "note", text: "Equaliser · 10 bands, ±12 dB · applies to everything you play" }),
        note ? h("p", { class: "note", text: note }) : null,
        h("div", { class: "room-eq-presets" }, eqSeg), eqBox));
    } else if (roomTab === "artist") {
      const a = NV.data.A[t.artistId];
      if (!a) box.appendChild(h("p", { class: "note", text: "Imported track — no artist profile." }));
      else box.append(h("div", { style: { display: "grid", gap: "14px" } },
        a.img ? h("img", { src: a.img, alt: a.name, width: 600, height: 400, style: { borderRadius: "12px", width: "100%", maxHeight: "260px", objectFit: "cover", objectPosition: "50% 22%" } }) : null,
        h("h2", { class: "serif", style: { fontSize: "28px" }, text: a.name }), h("p", { class: "note", text: a.bio }),
        h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, h("a", { class: "btn btn-sm", href: "#/artist/" + a.id, text: "Go to artist", onclick: () => ui.closeRoom(true) }),
          h("button", { class: "btn btn-sm", type: "button", text: NV.store.has("follows", a.id) ? "Following" : "Follow", "aria-pressed": String(NV.store.has("follows", a.id)), onclick: () => { ui.follow(a.id); renderRoomTab(); } }))));
    } else if (roomTab === "next") {
      /* a tidy mix of what comes next: the queue, similar tracks, more by this artist, and mixes */
      const p = P(), head = (title, btn, nav) => h("div", { class: "qsec rnx-h" }, h("h3", { text: title }), (btn || nav) ? h("div", { class: "rnx-acts" }, nav || null, btn || null) : null);
      /* A sideways row in the panel: arrows on desktop, mouse drag, native swipe on touch. Same
         rules as the shelves on the home and search pages, so left/right works here too. */
      const rnxRow = (title, cards, btn) => {
        const row = h("div", { class: "rnx-row" }, cards);
        NV.watchScroll(row);
        const go = (d) => { const r = document.documentElement.dataset.motion === "reduce"; const rtl = getComputedStyle(row).direction === "rtl"; row.scrollBy({ left: (rtl ? -d : d) * Math.max(120, row.clientWidth * 0.8), behavior: r ? "auto" : "smooth" }); };
        const prev = h("button", { class: "icon-btn sm sh-nav", type: "button", "aria-label": "Scroll " + title + " left", onclick: () => go(-1) }, NV.icon("left"));
        const next = h("button", { class: "icon-btn sm sh-nav", type: "button", "aria-label": "Scroll " + title + " right", onclick: () => go(1) }, NV.icon("right"));
        const nav = h("div", { class: "sh-navs rnx-navs" }, prev, next);
        let raf = 0;
        const upd = () => { raf = 0; const max = row.scrollWidth - row.clientWidth - 2; nav.hidden = max <= 0; const sl = Math.abs(row.scrollLeft); prev.disabled = sl <= 2; next.disabled = sl >= max; };
        const q = () => { if (!raf) raf = requestAnimationFrame(upd); };
        row.addEventListener("scroll", q, { passive: true });
        if (window.ResizeObserver) new ResizeObserver(q).observe(row); else window.addEventListener("resize", q);
        requestAnimationFrame(upd);
        let sx = 0, sl = 0, down = false, moved = false;
        row.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0) return; down = true; moved = false; sx = e.clientX; sl = row.scrollLeft; });
        row.addEventListener("pointermove", (e) => {
          if (!down) return;
          if (!(e.buttons & 1)) { end(); return; }
          const dx = e.clientX - sx;
          if (!moved && Math.abs(dx) > 6 && row.classList.contains("can-scroll")) { moved = true; row.classList.add("dragging"); try { row.setPointerCapture(e.pointerId); } catch (_) {} const ae = document.activeElement; if (ae && row.contains(ae)) ae.blur(); const sel = window.getSelection && window.getSelection(); if (sel && sel.rangeCount) sel.removeAllRanges(); }
          if (moved) row.scrollLeft = sl - dx;
        });
        function end() { if (!down) return; down = false; if (moved) { const x = row.scrollLeft; row.classList.remove("dragging"); row.scrollLeft = x; setTimeout(() => { moved = false; }, 0); } }
        window.addEventListener("pointerup", end); window.addEventListener("blur", end);
        row.addEventListener("pointerup", end); row.addEventListener("pointercancel", end); row.addEventListener("lostpointercapture", end);
        row.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
        row.addEventListener("dragstart", (e) => e.preventDefault());
        return { head: head(title, btn, nav), row };
      };
      const upIds = p.upNext.slice(), up = p.upcoming();
      /* When the chosen list ends (a single, the last song of an album, a search pick), autoplay is what
         actually plays next. Show those tracks here too, so Next up never looks empty on any device. */
      const autoOn = NV.store.pref("autoplay") && p.repeat === "off";
      if (autoOn && !(p.autoList || []).length && upIds.length + up.length < 5) {
        try { p.autoList = NV.recommend.autoplay(p.cur, [...p.order, ...p.upNext], 10) || []; } catch (e) { p.autoList = []; }
      }
      const autoIds = autoOn ? (p.autoList || []).slice(0, Math.max(0, 5 - upIds.length - up.length)) : [];
      const nextIds = [...new Set(upIds.concat(up, autoIds))].filter((id) => NV.track(id)).slice(0, 5);
      if (nextIds.length) {
        box.append(head("Next up", h("button", { class: "btn btn-sm", type: "button", text: "Full queue", onclick: () => { ui.closeRoom(); ui.togglePanel("queue"); } })),
          h("div", { role: "list", "aria-label": "Next up" }, nextIds.map((id, i) => {
            const nUp = upIds.length, nCtx = up.length;
            const onPlay = i < nUp ? () => p.jumpUpNext(i) : i < nUp + nCtx ? () => p.jumpCtx(i - nUp) : () => p.jumpAuto(i - nUp);
            return qrow(id, { onPlay });
          })));
      } else if (p.cur) {
        const note = p.repeat === "one" ? "Repeat is on, so this track plays again." : p.repeat === "all" ? "This was the last track; Repeat will start the list again." : NV.store.pref("autoplay") ? "No more tracks to suggest right now." : "Autoplay is off, so playback stops at the end.";
        box.append(head("Next up"), h("p", { class: "note", text: note }));
      }
      const used = new Set([t.id].concat(nextIds));
      const like = NV.recommend.autoplay(t.id, [...used], 5).filter((id) => !used.has(id)).slice(0, 4); like.forEach((id) => used.add(id));
      if (like.length) box.append(head("More like this"), h("div", { role: "list", "aria-label": "More like this" }, like.map((id) => qrow(id, { onPlay: () => p.playNext([id]) || p.next(), ops: [opB("plus", "Add to queue", () => { p.addToQueue([id]); NV.toast("Added to queue"); })] }))));
      const mini = (art, title, sub, onPlay, href) => h(href ? "a" : "button", Object.assign({ class: "rnx-card" }, href ? { href, onclick: () => ui.closeRoom(true) } : { type: "button", onclick: onPlay }),
        h("img", { src: art, alt: "", width: 120, height: 120, loading: "lazy", decoding: "async", draggable: "false" }), h("span", { class: "t", text: title }), sub ? h("span", { class: "s", text: sub }) : null);
      const byArtist = t.artistId ? NV.data.tracks.filter((x) => x.artistId === t.artistId && !used.has(x.id)).slice(0, 6) : [];
      if (byArtist.length) { const r = rnxRow("More by " + NV.artistName(t), byArtist.map((x) => mini(NV.artFor(x), x.title, null, () => { p.playNext([x.id]); p.next(); })), h("a", { class: "lnk", href: "#/artist/" + t.artistId, text: "Show all", onclick: () => ui.closeRoom(true) })); box.append(r.head, r.row); }
      const mixes = NV.recommend.madeForYou().slice(0, 4);
      if (mixes.length) { const r = rnxRow("Mixes for you", mixes.map((m) => mini(NV.mixArt(m), m.title, m.sub, () => p.playList(m.ids, 0, { label: m.title, href: "#/drift?mix=" + m.id })))); box.append(r.head, r.row); }
    } else {
      const al = NV.data.AL[t.albumId];
      box.append(h("div", { class: "credits", style: { gap: "10px", fontSize: "15px" } },
        h("p", null, h("strong", { text: "Title  " }), t.title), h("p", null, h("strong", { text: "Artist  " }), NV.artistName(t)),
        t.origTitle ? h("p", null, h("strong", { text: "Source title  " }), h("bdi", { text: t.origTitle })) : null,
        t.performer ? h("p", null, h("strong", { text: "Performer  " }), t.performer) : null,
        t.kind === "import" || t.kind === "gen" ? h("p", null, h("strong", { text: "Licence  " }), t.licence || "Your file") : NV.provenance(t),
        al && al.credits ? al.credits.map((c) => h("p", { text: c })) : null,
        t.kind === "gen" ? h("p", { text: "Audio: original sketch rendered deterministically in your browser by NAVA's synth engine." }) : null,
        null));
    }
  }

  /* visualiser + lyric sync loop */
  let lastActive = -1, freq = null;
  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      if (!roomOpen) return;
      if (!document.hidden) { draw(); syncLyrics(); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function syncLyrics() {
    if (!els.lines) return;
    const t = P().time(); let a = -1;
    for (let i = 0; i < els.lines.length; i++) if (els.lines[i].t <= t + 0.15) a = i; else break;
    if (a === lastActive && els.tab.querySelector("p.on")) return;
    lastActive = a;
    const inList = document.activeElement && document.activeElement.closest && document.activeElement.closest(".lyrics");
    els.tab.querySelectorAll(".lyrics p").forEach((p, i) => { p.classList.toggle("on", i === a); p.classList.toggle("past", i < a); if (!inList && p.getAttribute("role") === "button") p.tabIndex = i === Math.max(0, a) ? 0 : -1; });
    const on = els.tab.querySelector(".lyrics p.on");
    if (on) els.tab.scrollTo({ top: on.offsetTop - els.tab.clientHeight / 2 + on.clientHeight / 2, behavior: reduced() ? "auto" : "smooth" });
  }
  let lastDraw = 0, vizKey = "", tintAt = 0, tintC = "242, 165, 65";
  function draw() {
    const cv = els.cv; if (!cv) return;
    const now = performance.now();
    const rm = reduced();
    if (rm && now - lastDraw < 500) return; // calm, low-rate fallback
    const an = P().analyser, live = an && P().graphOK && !P().usingPlain && P().isPlaying();
    /* size and tint are read at most every 250 ms (no per-frame layout / style recalc) */
    if (now - tintAt > 250 || !cv._w) {
      tintAt = now;
      tintC = getComputedStyle($("room")).getPropertyValue("--tint").trim() || "242, 165, 65";
      cv._w = cv.clientWidth; cv._h = cv.clientHeight;
    }
    const r = { width: cv._w, height: cv._h }, dpr = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    /* when nothing is moving (paused / no analyser), draw the idle frame once instead of every frame */
    const key = `${r.width}x${r.height}|${tintC}|${rm}`;
    if (!live && vizKey === key) return;
    vizKey = live ? "" : key;
    lastDraw = now;
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const x = cv.getContext("2d"); if (!x) return; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.width, r.height);
    const N = 96;
    if (an) { if (!freq || freq.length !== an.frequencyBinCount) freq = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(freq); }
    const tint = tintC;
    const cx = r.width / 2, cy = r.height / 2, R = r.width * (rm ? 0.4 : 0.37);
    let energy = 0;
    for (let i = 0; i < N; i++) {
      const bin = Math.floor(Math.pow(i / N, 1.7) * (freq ? freq.length * 0.7 : 1));
      const v = live && freq ? freq[bin] / 255 : 0.04;
      energy += v;
      const ang = (i / N) * Math.PI * 2 - Math.PI / 2;
      const len = rm ? 4 + v * 10 : 3 + v * r.width * 0.11;
      x.strokeStyle = `rgba(${tint}, ${0.35 + v * 0.65})`; x.lineWidth = Math.max(2, (Math.PI * 2 * R) / N - 2); x.lineCap = "round";
      x.beginPath(); x.moveTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R); x.lineTo(cx + Math.cos(ang) * (R + len), cy + Math.sin(ang) * (R + len)); x.stroke();
    }
    if (!rm) {
      const e = energy / N; x.beginPath(); x.arc(cx, cy, R - 6, 0, Math.PI * 2); x.strokeStyle = document.documentElement.getAttribute("data-theme") === "paper" ? `rgba(40,28,16,${0.1 + e * 0.3})` : `rgba(255,255,255,${0.08 + e * 0.3})`; x.lineWidth = 1; x.stroke();
      // bars along the bottom
      const bars = 48, bw = r.width / bars;
      for (let i = 0; i < bars; i++) { const bin = Math.floor(Math.pow(i / bars, 1.6) * (freq ? freq.length * 0.6 : 1)); const v = live && freq ? freq[bin] / 255 : 0; const hh = v * r.height * 0.12; x.fillStyle = `rgba(255,255,255,${0.12 + v * 0.3})`; x.fillRect(i * bw + 1, r.height - hh, bw - 2, hh); }
    }
  }

  /* a new track rebuilds the Room; focus returns to the same control (Next, Play, a tab…) */
  NV.bus.on("track", () => {
    if (!roomOpen) return;
    const a = document.activeElement, room = $("room");
    const key = a && room.contains(a) ? (a.id ? "#" + CSS.escape(a.id) : a.getAttribute("aria-label") ? `[aria-label="${CSS.escape(a.getAttribute("aria-label"))}"]` : null) : null;
    /* keep the reader where they were: same tab (roomTab) and the same scroll position, not back to the top */
    const sc = room.querySelector(".room-in"), keepY = sc ? sc.scrollTop : 0;
    lastActive = -1; buildRoom();
    const sc2 = room.querySelector(".room-in"); if (sc2 && keepY) sc2.scrollTop = keepY;
    if (key) { const n = room.querySelector(key) || room.querySelector(".pp"); if (n) n.focus({ preventScroll: true }); }
  });
  NV.bus.on("state", () => { if (roomOpen && els.pp) { const s = P().state, on = P().isPlaying() || s === "loading" || s === "rendering"; NV.ppSet(els.pp, on); els.pp.setAttribute("aria-label", on ? "Pause" : "Play"); els.pp.classList.toggle("busy", s === "loading" || s === "rendering" || s === "buffering"); } });
  NV.bus.on("time", (t) => { if (roomOpen && els.seek) { els.seek.update(t); els.tCur.textContent = NV.fmt(t); els.tDur.textContent = NV.fmt(P().duration()); } });
  NV.bus.on("wave", (id) => { if (roomOpen && els.seek && id === P().cur) els.seek.setPeaks(ui.wavePeaks); });
  document.addEventListener("keydown", (e) => {
    if (!roomOpen) return;
    if (e.key === "Escape" && !document.querySelector(".scrim:not(.closing),.menu")) { e.preventDefault(); ui.closeRoom(); }
    if (e.key === "Tab" && !document.querySelector(".scrim:not(.closing),.menu")) {
      const f = [...$("room").querySelectorAll("button,a[href],textarea,[tabindex='0']")].filter((n) => n.offsetParent !== null);
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
})();
