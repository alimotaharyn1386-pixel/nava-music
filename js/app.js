/* NAVA — router, boot, theme, keyboard shortcuts, drag-and-drop import. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a);
  const $ = (id) => document.getElementById(id);
  const P = () => NV.player;
  const V = (NV.views = NV.views || {});

  /* ---------- theme ---------- */
  const mqLight = matchMedia("(prefers-color-scheme: light)");
  NV.applyTheme = function () {
    const t = NV.store.pref("theme");
    const paper = t === "paper" || (t === "system" && mqLight.matches);
    document.documentElement.toggleAttribute("data-theme", paper);
    if (paper) document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.style.setProperty("--tint-strength", String(0.55 * NV.store.pref("accent")));
    const rm = NV.store.pref("reducedMotion");
    if (rm === "reduce") document.documentElement.setAttribute("data-motion", "reduce"); else document.documentElement.removeAttribute("data-motion");
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = paper ? "#f6f1e7" : "#0e0d12";
  };
  mqLight.addEventListener && mqLight.addEventListener("change", () => NV.applyTheme());

  /* ---------- router ---------- */
  const scrollMem = new Map();
  let current = null, bannerHidden = false;
  function parse() {
    const raw = (location.hash || "#/home").slice(1);
    const [path, qs] = raw.split("?");
    const parts = path.split("/").filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    return { name: parts[0] || "home", params: parts.slice(1), query: new URLSearchParams(qs || ""), key: raw };
  }
  NV.route = parse;
  NV.go = (hash) => { if (location.hash === hash) NV.rerender(); else location.hash = hash; };
  function render(keepScroll) {
    const sc = $("scroller");
    if (current && !keepScroll) scrollMem.set(current, sc.scrollTop);
    const r = parse();
    const sx = (r.name === "album" && NV.data.AL[r.params[0]]) || (r.name === "artist" && NV.data.A[r.params[0]]);
    document.body.dataset.section = sx && sx.kind === "classic" ? "classics" : r.name;
    const fn = V[r.name] || V.notfound;
    let view;
    try { view = fn(r.params, r.query); }
    catch (e) { console.error(e); view = h("div", { class: "view" }, h("div", { class: "empty" }, h("h1", { class: "title", text: "Something went wrong" }), h("p", { text: String(e.message || e) }), h("a", { class: "btn", href: "#/home", text: "Go home" }))); }
    const prevTop = sc.scrollTop;
    let fk = null; const ae = document.activeElement; /* in-place re-render: remember what had focus */
    if (keepScroll && ae && ae !== document.body && sc.contains(ae) && ae.matches("button,a,input,select,textarea,[tabindex]")) fk = { tag: ae.tagName, label: ((NV.origAttr ? NV.origAttr(ae, "aria-label") : ae.getAttribute("aria-label")) || (NV.origText ? NV.origText(ae) : ae.textContent) || "").trim(), idx: [...sc.querySelectorAll(ae.tagName)].indexOf(ae) };
    NV.clear(sc);
    if (!NV.store.persistent && !bannerHidden) {
      sc.appendChild(h("div", { style: { padding: "0 clamp(16px,3vw,36px)" } }, h("div", { class: "banner", role: "note" },
        NV.icon("info"), h("span", { text: "Preview mode: changes won't be saved after reload — works fully when hosted (e.g., GitHub Pages)." }),
        h("button", { class: "icon-btn sm x", type: "button", "aria-label": "Dismiss", onclick: (e) => { bannerHidden = true; e.currentTarget.closest("div[style]").remove(); } }, NV.icon("close")))));
    }
    const same = current === r.key;
    if (!keepScroll && !same) view.classList.add("nv-enter"); /* list items rise in (css/motion.css); not on in-place re-renders */
    sc.appendChild(view);
    current = r.key;
    sc.scrollTop = keepScroll || same ? prevTop : scrollMem.get(r.key) || 0;
    if (view.topbar) view.topbar.classList.toggle("solid", sc.scrollTop > 40);
    if (fk) { const c = [...sc.querySelectorAll(fk.tag)], same = c.filter((e) => ((NV.origAttr ? NV.origAttr(e, "aria-label") : e.getAttribute("aria-label")) || (NV.origText ? NV.origText(e) : e.textContent) || "").trim() === fk.label); const m = same.length === 1 ? same[0] : c[fk.idx] || same[0]; if (m) m.focus({ preventScroll: true }); }
    sc.onscroll = () => { if (view.topbar) view.topbar.classList.toggle("solid", sc.scrollTop > 40); };
    document.querySelectorAll("[data-route]").forEach((a) => a.setAttribute("aria-current", a.dataset.route === r.name ? "page" : "false"));
    document.querySelectorAll(".nav-item[aria-current='false'],.tabbar a[aria-current='false']").forEach((a) => a.removeAttribute("aria-current"));
    const h1 = view.querySelector("h1");
    if (!P().cur || !document.title.includes("·")) document.title = (h1 ? h1.textContent + " — " : "") + "NAVA";
    if (!keepScroll && !same && NV._booted && h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
    NV.bus.emit("route", r);
  }
  NV.rerender = () => render(true);
  window.addEventListener("hashchange", () => { NV.closeMenu(); const go = () => render(false);
    const still = document.documentElement.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || still || NV._vt) { go(); return; }
    try { const t = document.startViewTransition(go); NV._vt = t;
      const done = () => { if (NV._vt === t) NV._vt = null; };
      [t.ready, t.finished, t.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {}));
      t.finished.then(done, done);
    } catch (e) { NV._vt = null; go(); } });

  /* ---------- keyboard shortcuts ---------- */
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    const typing = t.closest && (t.closest("input,textarea,select,[contenteditable='true']"));
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector(".scrim:not(.closing),.menu")) return;
    const k = e.key;
    const onControl = t.closest && t.closest("button,a,[role='slider'],.trow,.qrow");
    if (k === " " && !onControl) { e.preventDefault(); P().toggle(); return; }
    if ((k === "ArrowLeft" || k === "ArrowRight") && !(t.closest && t.closest("[role='slider'],input"))) {
      e.preventDefault();
      if (e.shiftKey) k === "ArrowLeft" ? P().prev() : P().next(); else P().seekBy(k === "ArrowLeft" ? -5 : 5);
      return;
    }
    if ((k === "ArrowUp" || k === "ArrowDown") && !(t.closest && t.closest(".trow,.menu,[role='slider'],.room-tab,.lyrics"))) {
      e.preventDefault(); P().setVolume(NV.store.pref("volume") + (k === "ArrowUp" ? 0.05 : -0.05)); NV.toast("Volume " + Math.round(NV.store.pref("volume") * 100) + "%", { ms: 900 }); return;
    }
    const lk = k.toLowerCase();
    if (lk === "m") { P().toggleMute(); NV.toast(NV.store.pref("muted") ? "Muted" : "Unmuted", { ms: 900 }); }
    else if (lk === "l") { if (P().cur) NV.ui.like(P().cur); }
    else if (lk === "s" && !e.shiftKey) { P().setShuffle(!P().shuffle); NV.toast(P().shuffle ? "Shuffle on" : "Shuffle off", { ms: 1000 }); }
    else if (lk === "r") { P().cycleRepeat(); NV.toast("Repeat: " + P().repeat, { ms: 1000 }); }
    else if (lk === "q") NV.ui.togglePanel("queue");
    else if (k === "/") { e.preventDefault(); if (NV.ui.closeRoom) NV.ui.closeRoom(); if (parse().name !== "search") location.hash = "#/search"; setTimeout(() => { const i = $("search-q"); i && i.focus(); }, 60); }
    else if (k === "?") NV.ui.shortcuts();
  });

  /* ---------- drag & drop import ---------- */
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
  window.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; dragDepth++; $("dropzone").classList.add("on"); });
  window.addEventListener("dragleave", (e) => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("dropzone").classList.remove("on"); });
  window.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; $("dropzone").classList.remove("on");
    const files = [...e.dataTransfer.files];
    if (files.length && NV.importer) { if (parse().name !== "import") location.hash = "#/import"; setTimeout(() => NV.importer.importFiles(files), 50); }
  });

  /* ---------- back to top: appears after scrolling down a page, glides back up ---------- */
  function backToTop() {
    const sc = $("scroller"), main = $("main"); if (!sc || !main) return;
    const reduce = () => document.documentElement.dataset.motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const b = h("button", { class: "to-top", type: "button", "aria-label": "Back to top", title: "Back to top", tabindex: "-1",
      onclick: () => { sc.scrollTo({ top: 0, behavior: reduce() ? "auto" : "smooth" }); const h1 = sc.querySelector("h1"); if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); } } }, NV.icon("up"));
    main.appendChild(b);
    let raf = 0, on = false;
    const upd = () => { raf = 0; const v = sc.scrollTop > 600; if (v !== on) { on = v; b.classList.toggle("on", v); b.tabIndex = v ? 0 : -1; } };
    sc.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(upd); }, { passive: true });
    NV.bus.on("route", () => requestAnimationFrame(upd));
  }

  /* ---------- boot ---------- */
  const bootStep = (s) => { try { window.NVBoot && window.NVBoot.step(s); } catch (e) {} };
  bootStep("scripts"); // app.js is the last script: everything before it has executed
  async function boot() {
    document.querySelectorAll("i[data-icon]").forEach((i) => i.replaceWith(NV.icon(i.dataset.icon)));
    try { await NV.store.init(); } catch (e) { console.warn(e); }
    bootStep("store");
    try { /* a session that was still running when the tab last closed */
      const pend = NV.store._raw.mem.queue.get("pendingSession");
      if (pend) {
        if (NV.track(pend.id) && pend.secs >= 1.5) NV.store.addHistory({ id: pend.id, at: pend.at, secs: pend.secs, dur: pend.dur, pos: pend.pos, done: !!(pend.dur && pend.secs >= pend.dur * 0.9), skip: false });
        NV.store._raw.del("queue", "pendingSession");
      }
    } catch (e) { console.warn(e); }
    NV.applyTheme();
    P().restore();
    NV.ui.buildBar();
    NV.ui.buildSide();
    /* a fresh visit always opens on Home; only links to a specific album, artist, playlist or search are kept */
    if (!/^#\/(album|artist|playlist|search|liked|import)(\/|\?|$)/.test(location.hash || "")) history.replaceState(null, "", "#/home");
    try { render(false); } finally { bootStep("view"); } // first view is in the DOM: fade the splash out
    NV._booted = true;
    backToTop();
    if (NV.store.pref("panel") && matchMedia("(min-width: 1100px)").matches) NV.ui.togglePanel("queue");
    const resume = () => { if (P().ac && P().ac.state === "suspended") P().ac.resume().catch(() => {}); };
    document.addEventListener("pointerdown", resume, { passive: true });
    document.addEventListener("keydown", resume);
    NV.bus.on("restored", () => { NV.applyTheme(); render(true); });
    NV.bus.on("pref", ({ k }) => { if (k === "theme" || k === "accent" || k === "reducedMotion") NV.applyTheme(); if (k === "licenceBadges") render(true); });
    NV.bus.on("playlists", () => { const r = parse(); if (r.name === "library") render(true); });
    window.addEventListener("online", () => NV.toast("Back online"));
    window.addEventListener("offline", () => NV.toast("You're offline — NAVA Classics need internet; sketches and imports still play.", { err: true }));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) NV.bus.emit("time", P().time()); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
