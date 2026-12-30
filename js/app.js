/* NAVA — router, boot, theme, keyboard shortcuts, drag-and-drop import. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a);
  const $ = (id) => document.getElementById(id);
  const P = () => NV.player;
  const V = (NV.views = NV.views || {});

  /* ---------- theme ---------- */
  const mqLight = matchMedia("(prefers-color-scheme: light)");
  const mqStill = matchMedia("(prefers-reduced-motion: reduce)");
  mqStill.addEventListener && mqStill.addEventListener("change", () => NV.applyTheme());
  NV.applyTheme = function () {
    const t = NV.store.pref("theme");
    const paper = t === "paper" || (t === "system" && mqLight.matches);
    const de = document.documentElement;
    const was = de.getAttribute("data-theme") === "paper";
    const setTheme = () => { de.toggleAttribute("data-theme", paper); if (paper) de.setAttribute("data-theme", "paper"); };
    /* 2026-12-17 (PR motion): dark <-> light spreads out as a circle from the control you pressed (the Theme buttons
       in Settings, the command palette), View Transitions API: the old screen is a snapshot, the new theme is revealed
       through a growing clip-path circle on ::view-transition-new(root), driven by the Web Animations API once
       transition.ready resolves (developer.chrome.com/docs/web-platform/view-transitions/same-document, "Animating
       with JavaScript"). A change that comes from the device itself ("System" following light/dark) has no control
       to grow from and keeps the plain cross-fade (css/refine.css). Reduced motion (the setting or the device's),
       a hidden tab or a browser without the API: instant switch (WCAG 2.3.3, MDN prefers-reduced-motion). */
    const stillNow = de.getAttribute("data-motion") === "reduce";
    if (NV._themeReady && was !== paper && document.startViewTransition && !stillNow && !document.hidden) {
      if (NV._vt) { try { NV._vt.skipTransition(); } catch (e) {} }
      const o = themeOrigin();
      de.classList.add("nv-theming"); if (o) de.classList.add("nv-reveal");
      let anim = null;
      const done = () => { de.classList.remove("nv-theming", "nv-reveal"); if (anim) { try { anim.cancel(); } catch (e) {} anim = null; } };
      try {
        const vt = document.startViewTransition(setTheme);
        [vt.ready, vt.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {})); /* skipped by a page switch: not an error */
        if (o) vt.ready.then(() => {
          const r = Math.hypot(Math.max(o.x, innerWidth - o.x), Math.max(o.y, innerHeight - o.y)); /* to the farthest corner */
          anim = de.animate({ clipPath: [`circle(0px at ${o.x}px ${o.y}px)`, `circle(${Math.ceil(r)}px at ${o.x}px ${o.y}px)`] },
            { duration: NV.motion.dur("long2"), easing: NV.motion.ease.standard, fill: "both", pseudoElement: "::view-transition-new(root)" });
        }).catch(() => {});
        vt.finished.then(done, done);
      } catch (e) { done(); setTheme(); }
    } else setTheme();
    NV._themeReady = true;
    document.documentElement.style.setProperty("--tint-strength", String(0.55 * NV.store.pref("accent")));
    const rm = NV.store.pref("reducedMotion");
    /* one switch for all motion: "reduce" (or the phone's own Reduce Motion under "system") stills everything,
       "allow" keeps the animations even when the phone asks for less */
    const still = rm === "reduce" || (rm !== "allow" && mqStill.matches);
    document.documentElement.setAttribute("data-motion", still ? "reduce" : "allow");
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = paper ? "#f6f1e7" : "#0e0d12";
  };
  /* "System" (the default since 2026-12-17) follows the device live: switching the phone or computer to light or dark
     re-themes NAVA at once. A theme you picked yourself (Nocturne or Paper) ignores the device; applyTheme reads it. */
  mqLight.addEventListener && mqLight.addEventListener("change", () => { if (NV.store) NV.applyTheme(); });
  document.addEventListener("pointerdown", (e) => { NV._lastTap = { x: e.clientX, y: e.clientY, t: performance.now(), el: e.target }; }, { capture: true, passive: true });
  /* where the theme reveal starts: the control just pressed (pointer position), or the focused control when it was
     changed from the keyboard; null when nothing was pressed (the device switched light/dark) */
  function themeOrigin() {
    const tap = NV._lastTap, ae = document.activeElement;
    if (tap && performance.now() - tap.t < 1500) return { x: tap.x, y: tap.y };
    if (ae && ae !== document.body && ae.matches && ae.matches("button, [role=radio], [role=option], input")) {
      const r = ae.getBoundingClientRect(); if (r.width) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return null;
  }
  document.addEventListener("keydown", () => { NV._lastTap = null; }, { capture: true, passive: true });
  /* 2026-12-16 (PR2d): pictures are not drag sources (a drag swapped the NAVA cursor for the system one); rows that
     are really draggable (queue reorder) keep working because their own element carries draggable="true". */
  document.addEventListener("dragstart", (e) => { const t = e.target; if (t && t.tagName === "IMG" && !t.closest('[draggable="true"]')) e.preventDefault(); }, true);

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
  /* in-app history depth: every new hash entry is stamped with its depth, so "Go back" on the first screen goes Home
     instead of leaving NAVA (audit 2026-12-13) */
  const depth = () => (history.state && typeof history.state.nvDepth === "number" ? history.state.nvDepth : 0);
  let lastDepth = 0;
  try { if (!history.state || typeof history.state.nvDepth !== "number") history.replaceState(Object.assign({}, history.state, { nvDepth: 0 }), ""); lastDepth = depth(); } catch (e) {}
  window.addEventListener("hashchange", () => {
    try { if (history.state && typeof history.state.nvDepth === "number") lastDepth = history.state.nvDepth; else { lastDepth += 1; history.replaceState(Object.assign({}, history.state, { nvDepth: lastDepth }), ""); } } catch (e) {}
  }, true);
  NV.back = () => { if (depth() > 0) history.back(); else if (parse().name !== "home") NV.go("#/home"); };
  NV.go = (hash) => { if (location.hash === hash) NV.rerender(); else location.hash = hash; };
  /* per-section signature entrance (2026-12-14, DECISIONS 23:01): only the first 8 items, transform/opacity,
     never on in-place re-renders, a hidden page, reduced motion or under the cover transition. On a phone at most
     two things move at once: the page swap and one group (the first content block moves as a whole). */
  /* pages that belong to a tab: the genre pages (and Classics) are part of Search */
  /* the Stats tab appears after 5 plays (a play = finished or 30 s+), so a new listener does not open an empty page;
     #/stats itself still opens from a link */
  const PLAYS_FOR_STATS = 5;
  NV.statsReady = () => NV.store.history().filter((e) => e.done || (e.secs || 0) >= 30).length >= PLAYS_FOR_STATS;
  const syncStatsTab = () => document.documentElement.classList.toggle("nv-nostats", !NV.statsReady());
  NV.bus.on("history", syncStatsTab);
  const TAB_OF = { genres: "search", genre: "search", classics: "search", artists: "search", albums: "search" };
  NV.tabOf = (n) => TAB_OF[n] || n;
  const ENTER = { home: ".card, .cont, .trow", search: ".tile, .top-result, .trow, .card", drift: ".nv-drow, .card, .trow", library: ".lib-item, .trow, .card",
    liked: ".trow", stats: ".x-chart, .x-top > li, .card", history: ".trow, .card", settings: ".set-list", classics: ".card, .trow", genres: ".nv-genre", genre: ".card, .trow", artists: ".card", albums: ".card" };
  /* 2026-12-19: page and tab swaps use View Transitions only outside WebKit. In WebKit (Safari and every iPhone
     browser) the fixed tab bar's snapshot jumped up and slid across during a swap, so icons moved; there the swap runs
     the same path as Firefox: the page enters on its own and only the tab pill slides, live. Theme change keeps its own. */
  const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/(Chrome|Chromium|Edg)\//.test(navigator.userAgent);
  const ROUTE_VT = !WEBKIT && document.startViewTransition ? (cb) => document.startViewTransition(cb) : null;
  function enter(view, name) {
    const de = document.documentElement;
    if (document.hidden || de.getAttribute("data-motion") === "reduce" || NV._coverVT || !ENTER[name]) return;
    view.classList.add("nv-enter");
    const items = [...view.querySelectorAll(ENTER[name])].slice(0, 8);
    if (!items.length) return;
    const phone = matchMedia("(max-width: 699px)").matches, tabSwap = /^(fwd|back)$/.test(de.dataset.nav || "");
    /* Final navigation motion (2026-12-18): at most two layers move on a route change (the page and the tab pill).
       No card stagger runs under a page swap (.nv-vt), including nested pages on a larger screen. */
    if (de.classList.contains("nv-vt") || (ROUTE_VT && (phone || tabSwap))) return;
    if (phone) { const g = items[0].closest(".shelf, .cardgrid, .tiles, section, ol, ul, [role=list]") || items[0]; g.classList.add("nv-in"); g.style.setProperty("--i", 0); }
    else items.forEach((e, i) => { e.classList.add("nv-in"); e.style.setProperty("--i", i); });
    setTimeout(() => view.querySelectorAll(".nv-in").forEach((e) => e.classList.remove("nv-in")), 8 * NV.motion.dur("short1") + NV.motion.dur("medium4") + 200); /* last stagger + longest entrance */
  }
  function render(keepScroll) {
    const sc = $("scroller");
    if (current && !keepScroll) scrollMem.set(current, sc.scrollTop);
    const r = parse();
    const sx = (r.name === "album" && NV.data.AL[r.params[0]]) || (r.name === "artist" && NV.data.A[r.params[0]]);
    document.body.dataset.section = sx && sx.kind === "classic" && sx.cat !== "open" ? "classics" : ["genres", "genre", "artists", "albums"].includes(r.name) ? "search" : r.name;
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
    sc.appendChild(view);
    if (!keepScroll && !same) enter(view, r.name);
    current = r.key;
    /* 2026-12-17 (PR motion): no layout read here. Assigning scrollTop (or reading it back) forces a synchronous
       layout of the whole new page inside the swap; a fresh page at the top needs neither. */
    const top = keepScroll || same ? prevTop : scrollMem.get(r.key) || 0;
    /* sections below the fold skip rendering until near (css/motion.css); a page that comes back mid-way renders in
       full so the remembered position lands on the same content */
    if (top) view.classList.add("nv-whole");
    if (top || prevTop) sc.scrollTop = top;
    if (view.topbar) view.topbar.classList.toggle("solid", top > 40);
    if (fk) { const c = [...sc.querySelectorAll(fk.tag)], same = c.filter((e) => ((NV.origAttr ? NV.origAttr(e, "aria-label") : e.getAttribute("aria-label")) || (NV.origText ? NV.origText(e) : e.textContent) || "").trim() === fk.label); const m = same.length === 1 ? same[0] : c[fk.idx] || same[0]; if (m) m.focus({ preventScroll: true }); }
    sc.onscroll = () => { if (view.topbar) view.topbar.classList.toggle("solid", sc.scrollTop > 40); };
    { const tab = NV.tabOf(r.name); document.querySelectorAll("[data-route]").forEach((a) => a.setAttribute("aria-current", a.dataset.route === tab ? "page" : "false")); }
    document.querySelectorAll("[data-route][aria-current='false']").forEach((a) => a.removeAttribute("aria-current"));
    const h1 = view.querySelector("h1");
    NV.setSiteTitle();
    if (!keepScroll && !same && NV._booted && h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
    NV.bus.emit("route", r);
  }
  NV.rerender = () => render(true);
  /* direction of a route change, for the swap animation: tabs slide toward the tab you picked (mirrored in Persian),
     opening a page (album, artist, settings…) rises in, going back to a tab settles down */
  const TABS = ["home", "search", "drift", "library", "stats"];
  let lastRoute = parse().name;
  const navDir = (from, to) => {
    const a = TABS.indexOf(from), b = TABS.indexOf(to);
    if (a >= 0 && b >= 0) return a === b ? "same" : b > a ? "fwd" : "back";
    if (b < 0 && from !== to) return "in";
    if (b >= 0 && a < 0) return "out";
    return "same";
  };
  window.addEventListener("hashchange", () => { NV.closeMenu();
    removeTabGhost();
    const de = document.documentElement;
    const to = parse().name, dir = navDir(lastRoute, to); lastRoute = to;
    de.dataset.nav = dir;
    /* Reduced motion: the setting (data-motion=reduce) and the device media query both cut at once. */
    const still = de.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    /* cover → album (prompt 02): the tapped cover flies to the album header (400 ms, transform only, driven below);
       the rest of the page cross-fades. Needs View Transitions; elsewhere the page enters without it. */
    const cs = NV._coverSrc; NV._coverSrc = null;
    let cover = null;
    if (cs && !still && ROUTE_VT && !document.hidden && to === "album" && location.hash === cs.hash && performance.now() - cs.t < 1000 && cs.img.isConnected) {
      const o = cs.img.getBoundingClientRect(); if (o.width > 20 && o.bottom > 0 && o.top < innerHeight) { cover = { o, img: cs.img }; cs.img.style.viewTransitionName = "nv-cover"; de.dataset.nav = "cover"; NV._coverVT = true; }
    }
    const go = () => { render(false);
      if (cover) { const ni = $("scroller").querySelector(".phead .art img"); if (ni) { cover.n = ni; ni.style.viewTransitionName = "nv-cover"; if (!ni.complete && cover.img.currentSrc) { cover.full = ni.src; ni.src = cover.img.currentSrc; } cover.r = ni.getBoundingClientRect(); } }
      /* browsers without View Transitions: only the new page enters (nv-swap), no old snapshot to slide out;
         nv-vt turns off content-visibility for the duration so the incoming page is never empty */
      if (!ROUTE_VT && dir !== "same" && !still) { const v = $("scroller").querySelector(".view"); de.classList.add("nv-vt"); if (v) v.classList.add("nv-swap"); setTimeout(() => { if (!NV._vt) de.classList.remove("nv-vt"); }, 360); } };
    const endCover = () => { NV._coverVT = false; if (cover && cover.n) { cover.n.style.viewTransitionName = ""; if (cover.full) cover.n.src = cover.full; } };
    if (!ROUTE_VT || still || NV._vt) { if (NV._vt) { try { NV._vt.skipTransition(); } catch (e) {} } if (still || !ROUTE_VT) { go(); endCover(); return; } }
    try { de.classList.add("nv-vt"); /* looping decorations pause while pages swap; content-visibility off */
      const t = ROUTE_VT(go); NV._vt = t;
      const done = () => { if (NV._vt === t) { NV._vt = null; de.classList.remove("nv-vt"); removeTabGhost(); } endCover(); };
      [t.ready, t.finished, t.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {}));
      if (cover) t.ready.then(() => { const { o, r } = cover; if (!r || !r.width) return;
        document.documentElement.animate({ transform: [`translate(${o.left}px, ${o.top}px) scale(${o.width / r.width}, ${o.height / r.height})`, `translate(${r.left}px, ${r.top}px)`] },
          { duration: 400, easing: NV.motion.ease.emphDecel, fill: "both", pseudoElement: "::view-transition-group(nv-cover)" }); }).catch(() => {});
      t.finished.then(done, done);
    } catch (e) { NV._vt = null; de.classList.remove("nv-vt"); removeTabGhost(); go(); endCover(); } });
  /* remember which cover was tapped, for the cover → album transition */
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href^='#/album/']"); if (!a) return;
    const box = a.closest(".card, .lib-item, .top-result") || a, img = box.querySelector(".art img, img");
    if (img) NV._coverSrc = { img, hash: a.getAttribute("href"), t: performance.now() };
  }, true);

  /* ---------- second tap on the tab you are on (2026-12-14, prompt 02) ----------
     First tap: stays. A second tap within 400 ms goes to the previous tab (Library → Settings, tap Settings twice →
     Library); with no previous tab it scrolls to the top. Works for the tab bar, the sidebar and the Settings gear.
     It navigates forward with a normal hash change, so the browser's Back still walks the real history. */
  const TABSET = ["home", "search", "drift", "library", "stats", "settings"];
  let curTab = TABSET.includes(parse().name) ? parse().name : null, prevTab = null, lastTap = { k: null, t: 0 };
  NV.bus.on("route", (r) => { if (TABSET.includes(r.name) && r.name !== curTab) { if (curTab) prevTab = curTab; curTab = r.name; } });
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest("a[data-route], a[href='#/settings']");
    if (!a) return;
    const k = a.dataset.route || "settings", r = parse();
    if (r.key !== "/" + k) { lastTap = { k: null, t: 0 }; return; }
    e.preventDefault();
    const now = performance.now();
    if (lastTap.k !== k || now - lastTap.t > 400) { lastTap = { k, t: now }; return; }
    lastTap = { k: null, t: 0 };
    const ic = a.querySelector("svg, i"); if (ic) { ic.classList.remove("nv-tabspin"); void ic.offsetWidth; ic.classList.add("nv-tabspin"); setTimeout(() => ic.classList.remove("nv-tabspin"), NV.motion.dur("short4") + 20); }
    if (prevTab && prevTab !== k) { location.hash = "#/" + prevTab; return; }
    const sc = $("scroller"), still = document.documentElement.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    try { sc.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" }); } catch (x) { sc.scrollTop = 0; }
  }, true);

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
    const reduce = () => document.documentElement.dataset.motion === "reduce";
    const b = h("button", { class: "to-top", type: "button", "aria-label": "Back to top", title: "Back to top", tabindex: "-1",
      onclick: () => { sc.scrollTo({ top: 0, behavior: reduce() ? "auto" : "smooth" }); const h1 = sc.querySelector("h1"); if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); } } }, NV.icon("up"));
    main.appendChild(b);
    let on = false;
    const upd = () => { const v = sc.scrollTop > 600; return () => { if (v !== on) { on = v; b.classList.toggle("on", v); b.tabIndex = v ? 0 : -1; } }; };
    sc.addEventListener("scroll", () => NV.measure(upd), { passive: true }); /* batched read/write (PR motion) */
    NV.bus.on("route", () => NV.measure(upd));
  }

  /* ---------- tab indicator (2026-12-18): one layer per tab row, moved with translate only ----------
     Phone tab bar: the pill sits behind the active icon and slides horizontally. Desktop sidebar: the same layer
     wraps the active nav item and slides vertically. Width and height are fixed per row and only written when the
     layout size changes (never animated); transform carries the motion (css/motion.css, fixed 280 ms spring).
     dataset.route switches the --tab-* colour at once with no background transition. */
  let tabInd = null, tabIndSeen = false;
  function buildTabIndicators() {
    if (tabInd) return;
    const mk = (host, kind) => {
      if (!host) return null;
      let el = host.querySelector(":scope > .nv-tab-ind");
      if (!el) { el = h("span", { class: "nv-tab-ind nv-tab-ind-" + kind, "aria-hidden": "true" }); host.prepend(el); }
      return el;
    };
    const bar = $("tabbar"), side = document.querySelector(".navlist");
    tabInd = { bar: { el: mk(bar, "bar"), host: bar, size: "" }, side: { el: mk(side, "side"), host: side, size: "" } };
  }
  function placeTabInd(entry, target, animate) {
    if (!entry || !entry.el || !entry.host) return;
    const el = entry.el;
    /* 2026-12-30 (Ali: on a computer, Library -> another tab showed the pill on the previous tab first): a hidden pill
       (a route with no item in this row, such as Library in the sidebar) leaves the view transition, so the next swap
       has no stale "old" box to start from; it rejoins once that swap has finished. */
    if (!target) { el.style.opacity = "0"; el.style.viewTransitionName = "none"; entry.box = null; return; }
    if (el.style.viewTransitionName === "none") { const vt = NV._vt, back = () => { if (entry.box) el.style.viewTransitionName = ""; };
      if (vt && vt.finished) vt.finished.then(back, back); else back(); }
    const hr = entry.host.getBoundingClientRect(), tr = target.getBoundingClientRect();
    if (!tr.width || !tr.height) { el.style.opacity = "0"; entry.box = null; return; }
    const size = Math.round(tr.width) + "x" + Math.round(tr.height);
    const x = tr.left - hr.left - entry.host.clientLeft, y = tr.top - hr.top - entry.host.clientTop;
    const reduce = document.documentElement.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const snap = !animate || size !== entry.size || reduce;
    if (snap) el.style.transition = "none";
    if (size !== entry.size) { el.style.width = tr.width + "px"; el.style.height = tr.height + "px"; entry.size = size; }
    el.style.transform = "translate3d(" + x + "px, " + y + "px, 0)";
    el.style.opacity = "1";
    entry.box = { left: tr.left, top: tr.top };
    if (snap) { void el.offsetWidth; el.style.transition = ""; }
  }
  /* With View Transitions the live tab row is a still snapshot, so the pill itself is a named snapshot (nv-tab-ind)
     and its group is carried from the old box to the new one with the same pre-sampled spring (Web Animations,
     transform only). The live indicator snaps to the destination first so the new snapshot is clean. */
  function tabMoveMs() {
    const rawMs = getComputedStyle(document.documentElement).getPropertyValue("--nv-tab-ms").trim();
    return /ms$/.test(rawMs) ? parseFloat(rawMs) : /s$/.test(rawMs) ? parseFloat(rawMs) * 1000 : 280;
  }
  function tabSpringVals() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--nv-tab-spring").trim();
    const m = /^linear\((.*)\)$/.exec(raw);
    if (!m) return null;
    const vals = m[1].split(",").map((v) => parseFloat(v));
    return vals.length > 2 && vals.every((v) => Number.isFinite(v)) ? vals : null;
  }
  /* Measure the icon/label block the pill travels over. bar: the pill is as wide as the padded icon box, the glyph is
     its content width. side: the pill is as tall as the row, the icon and label sit in the middle 20px. */
  function tabCoverSize(kind, target) {
    try {
      const box = target && target.getBoundingClientRect();
      if (!box || !box.width || !box.height) return { margin: 0, size: 0 };
      if (kind === "bar") {
        const gw = parseFloat(getComputedStyle(target).width);
        const size = Number.isFinite(gw) && gw > 0 ? gw : 20;
        return { margin: Math.max(0, (box.width - size) / 2), size };
      }
      const svg = target.querySelector(":scope > svg");
      const gh = svg ? parseFloat(getComputedStyle(svg).height) : 20;
      const size = Number.isFinite(gh) && gh > 0 ? gh : 20;
      return { margin: Math.max(0, (box.height - size) / 2), size };
    } catch (e) { return { margin: 0, size: 0 }; }
  }
  /* Convert cover progress to time with the same --nv-tab-spring the pill uses. The old colour fades out while the
     pill uncovers the old block (out0..out1) and the new colour fades in while the pill crosses the new block
     (in0..in1): colour only changes where the pill is, never on a tab the pill has not reached yet. */
  function tabCoverTiming(kind, target, oldBox, newBox) {
    const dx = newBox.left - oldBox.left, dy = newBox.top - oldBox.top, d = Math.hypot(dx, dy);
    if (d < 0.5) return { out0: 0.2, out1: 0.4, in0: 0.6, in1: 0.8 };
    const { margin, size } = tabCoverSize(kind, target);
    const clamp = (p) => Math.min(1, Math.max(0, p));
    const a = clamp(margin / d), b = clamp((margin + size) / d);
    const vals = tabSpringVals();
    const at = (p) => {
      if (p <= 0) return 0;
      if (!vals) return clamp(p);
      for (let i = 1; i < vals.length; i++) {
        if (vals[i] >= p) {
          const u = vals[i - 1], v = vals[i];
          const f = v === u ? 1 : clamp((p - u) / (v - u));
          return clamp((i - 1 + f) / (vals.length - 1));
        }
      }
      return 1;
    };
    return { out0: at(a), out1: at(b), in0: at(1 - b), in1: at(1 - a) };
  }
  function animateTabPill(oldBox, newBox) {
    const vt = NV._vt; if (!vt || !vt.ready) return;
    const dx = newBox.left - oldBox.left, dy = newBox.top - oldBox.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    const de = document.documentElement, cs = getComputedStyle(de);
    const raw = cs.getPropertyValue("--nv-tab-spring").trim();
    const ms = tabMoveMs();
    const m = /^linear\((.*)\)$/.exec(raw);
    let frames = null;
    if (m) {
      const vals = m[1].split(",").map((v) => parseFloat(v));
      if (vals.length > 2 && vals.every((v) => Number.isFinite(v))) frames = vals.map((v, i) => ({
        offset: i / (vals.length - 1), easing: "linear",
        transform: "translate(" + (oldBox.left + dx * v).toFixed(2) + "px, " + (oldBox.top + dy * v).toFixed(2) + "px)"
      }));
    }
    if (!frames) frames = [{ transform: "translate(" + oldBox.left + "px, " + oldBox.top + "px)" }, { transform: "translate(" + newBox.left + "px, " + newBox.top + "px)" }];
    try { vt.ready.then(() => { if (NV._vt !== vt) return; const a = de.animate(frames, { duration: ms, fill: "both", pseudoElement: "::view-transition-group(nv-tab-ind)" }); if (a && a.finished) a.finished.catch(() => {}); }).catch(() => {}); } catch (e) {}
  }
  function syncTabIndicators(animate) {
    if (!tabInd) return;
    const de = document.documentElement, vtActive = !!NV._vt, vtSwap = vtActive && /^(fwd|back)$/.test(de.dataset.nav || "");
    const moves = [];
    const upd = (entry, target, route, kind) => {
      const prevRoute = entry.el ? entry.el.dataset.route : "";
      if (entry.el) entry.el.dataset.route = target ? route : "";
      const old = entry.box;
      placeTabInd(entry, target, animate && !vtActive);
      if (vtSwap && old && entry.box && (Math.abs(old.left - entry.box.left) > 0.5 || Math.abs(old.top - entry.box.top) > 0.5)) moves.push({ old, now: entry.box, kind, prevRoute, route, target });
    };
    const barActive = tabInd.bar.host && tabInd.bar.host.querySelector('a[aria-current="page"]');
    const barIcon = barActive && barActive.querySelector(":scope > svg");
    upd(tabInd.bar, barIcon, barActive ? barActive.dataset.route : "", "bar");
    const sideActive = tabInd.side.host && tabInd.side.host.querySelector('.nav-item[aria-current="page"]');
    upd(tabInd.side, sideActive, sideActive ? sideActive.dataset.route : "", "side");
    if (vtSwap && moves.length) { const m = moves[0]; makeTabGhost(m.kind, m.prevRoute, m.route); animateTabGhost(m.prevRoute, m.route, tabCoverTiming(m.kind, m.target, m.old, m.now)); animateTabPill(m.old, m.now); }
  }
  /* During a View Transition the tab row is a still picture. The pill is lifted into its own snapshot and slides
     underneath a second, static snapshot of the icons and labels (nv-tab-ghost). The icons never move. The old icon
     drops its active colour as soon as the pill uncovers it, and the new icon takes its active colour only once the
     pill fully covers it; between those two moments every icon stays idle. */
  function dropTabGhostDom() {
    document.querySelectorAll(".nv-tab-ghost").forEach((n) => n.remove());
  }
  function removeTabGhost() {
    const de = document.documentElement;
    de.classList.remove("nv-tab-ghost-on", "nv-tab-move");
    de.dataset.tabGhostOld = ""; de.dataset.tabGhostNew = "";
    de.style.removeProperty("--nv-ghost-idle-label");
    de.style.removeProperty("--nv-ghost-idle-icon");
    dropTabGhostDom();
  }
  function cloneTabHost(host, r) {
    const ghost = host.cloneNode(true);
    ghost.removeAttribute("id");
    ghost.removeAttribute("aria-label");
    ghost.querySelectorAll(".nv-tab-ind").forEach((n) => n.remove());
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("nv-tab-ghost");
    ghost.style.setProperty("left", r.left + "px", "important");
    ghost.style.setProperty("top", r.top + "px", "important");
    ghost.style.setProperty("right", "auto", "important");
    ghost.style.setProperty("bottom", "auto", "important");
    ghost.style.setProperty("width", r.width + "px", "important");
    ghost.style.setProperty("height", r.height + "px", "important");
    return ghost;
  }
  function makeTabGhost(kind, prevRoute, route) {
    removeTabGhost();
    const de = document.documentElement;
    const host = kind === "bar" ? $("tabbar") : document.querySelector(".navlist");
    if (!host) return;
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const active = host.querySelector('a[aria-current="page"]');
    const anchors = [...host.querySelectorAll("a[data-route]")];
    const idle = anchors.find((a) => a.getAttribute("aria-current") !== "page" && a.getBoundingClientRect().width > 0) || anchors.find((a) => a.getAttribute("aria-current") !== "page");
    if (idle) {
      de.style.setProperty("--nv-ghost-idle-label", getComputedStyle(idle).color);
      const is = idle.querySelector(":scope > svg");
      if (is) de.style.setProperty("--nv-ghost-idle-icon", getComputedStyle(is).color);
    }
    const ghost = cloneTabHost(host, r);
    ghost.querySelectorAll("a[aria-current]").forEach((a) => { a.removeAttribute("aria-current"); if (active && a.dataset.route === active.dataset.route) a.setAttribute("data-ghost-active", ""); });
    document.body.appendChild(ghost);
    const layer = (cls, rte) => {
      if (!rte) return false;
      const g = cloneTabHost(host, r);
      let found = false;
      g.querySelectorAll("a[data-route]").forEach((a) => {
        a.removeAttribute("aria-current");
        if (a.dataset.route === rte) { a.setAttribute("aria-current", "page"); a.setAttribute("data-ghost-target", ""); found = true; }
        else a.style.setProperty("visibility", "hidden", "important");
      });
      if (!found) return false;
      g.classList.add(cls);
      document.body.appendChild(g);
      return true;
    };
    const hasOld = prevRoute && prevRoute !== route && layer("nv-tab-ghost-old", prevRoute);
    const hasNew = route && layer("nv-tab-ghost-new", route);
    de.classList.add("nv-tab-ghost-on");
    de.dataset.tabGhostOld = hasOld ? "1" : "";
    de.dataset.tabGhostNew = hasNew ? "1" : "";
  }
  function animateTabGhost(prevRoute, route, timing) {
    const vt = NV._vt; if (!vt || !vt.ready) return;
    const de = document.documentElement;
    const oldOn = de.dataset.tabGhostOld === "1", newOn = de.dataset.tabGhostNew === "1";
    if (!oldOn && !newOn) return;
    const run = (frames, opts) => { try { const a = de.animate(frames, opts); if (a && a.finished) a.finished.catch(() => {}); return a; } catch (e) { return null; } };
    const ms = tabMoveMs();
    const frac = (v, fallback) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : fallback));
    const tOut0 = Math.round(ms * frac(timing && timing.out0, 0.2));
    const tOut1 = Math.max(tOut0 + 1, Math.round(ms * frac(timing && timing.out1, 0.4)));
    const tIn0 = Math.round(ms * frac(timing && timing.in0, 0.6));
    const tIn1 = Math.max(tIn0 + 1, Math.round(ms * frac(timing && timing.in1, 0.8)));
    try { vt.ready.then(() => { if (NV._vt !== vt) return;
      /* Colour follows the pill: old fades out while the pill uncovers it, new fades in while the pill crosses it.
         No tab changes colour before the pill reaches it, and no idle icon is left alone on the pill. */
      if (oldOn) run([{ opacity: 1 }, { opacity: 0 }], { duration: tOut1 - tOut0, delay: tOut0, easing: "linear", fill: "both", pseudoElement: "::view-transition-new(nv-tab-ghost-old)" });
      if (newOn) run([{ opacity: 0 }, { opacity: 1 }], { duration: tIn1 - tIn0, delay: tIn0, easing: "linear", fill: "both", pseudoElement: "::view-transition-new(nv-tab-ghost-new)" });
      /* The live ghost nodes are only needed for capture; drop them after the pill finishes and just before the View
         Transition ends, so they can never paint as ordinary DOM for a frame when the pseudo tree goes away. */
      setTimeout(() => { if (NV._vt === vt) dropTabGhostDom(); }, ms + 12);
    }).catch(() => {}); } catch (e) {}
  }
  function initTabIndicators() {
    buildTabIndicators();
    NV.bus.on("route", () => { syncTabIndicators(tabIndSeen); tabIndSeen = true; });
    NV.bus.on("lang", () => syncTabIndicators(false));
    window.addEventListener("resize", () => syncTabIndicators(false));
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => syncTabIndicators(false));
      if (tabInd.bar.host) ro.observe(tabInd.bar.host);
      if (tabInd.side.host) ro.observe(tabInd.side.host);
    }
  }

  /* ---------- boot ---------- */
  const bootStep = (s) => { try { window.NVBoot && window.NVBoot.step(s); } catch (e) {} };
  bootStep("scripts"); // app.js is the last script: everything before it has executed
  async function boot() {
    document.querySelectorAll("i[data-icon]").forEach((i) => i.replaceWith(NV.icon(i.dataset.icon)));
    try { await Promise.all([NV.store.init(), NV.isFa() && NV.loadFa ? NV.loadFa() : null]); } catch (e) { console.warn(e); }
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
    syncStatsTab();
    initTabIndicators();
    /* a link or a refresh opens the page it names (2026-12-14: #/settings, #/library, #/stats… used to fall back to Home);
       only an unknown or empty route opens Home */
    { const n = parse().name; if (!location.hash || !V[n] || n === "notfound") history.replaceState(null, "", "#/home"); else try { history.replaceState({ nvDepth: 0 }, ""); } catch (e) {} }
    try { render(false); } finally { bootStep("view"); } // first view is in the DOM: fade the splash out
    NV._booted = true;
    backToTop();
    if (NV.store.pref("panel") && matchMedia("(min-width: 1100px)").matches) NV.ui.togglePanel("queue");
    const resume = () => { if (P().ac && P().ac.state === "suspended") P().ac.resume().catch(() => {}); };
    document.addEventListener("pointerdown", resume, { passive: true });
    document.addEventListener("keydown", resume);
    NV.bus.on("restored", () => { NV.applyTheme(); render(true); });
    NV.bus.on("pref", ({ k }) => { if (k === "theme" || k === "accent" || k === "reducedMotion") NV.applyTheme(); if (k === "licenceBadges") render(true); });
    NV.bus.on("imports", () => NV.store.keepData()); NV.bus.on("playlists", () => NV.store.keepData()); NV.bus.on("lib", (e) => { if (e && e.on) NV.store.keepData(); });
    NV.bus.on("playlists", () => { const r = parse(); if (r.name === "library") render(true); });
    /* offline: the page calms to a muted version of the section colour, the logo gets a grey dot and a slim pill
       says what still plays; everything eases back when the connection returns */
    let netPill = null;
    const setNet = (first) => {
      const off = navigator.onLine === false;
      document.documentElement.setAttribute("data-net", off ? "off" : "on");
      if (off && !netPill) { netPill = h("div", { class: "nv-netpill", role: "status", title: NV.t("Offline · sketches and imports still play") }, h("i", { "aria-hidden": "true" }), h("span", { text: "Offline" })); document.body.appendChild(netPill); }
      if (netPill) netPill.classList.toggle("on", off);
      if (!first) NV.toast(off ? "You're offline. Sketches and your own files still play." : "Back online");
    };
    setNet(true);
    window.addEventListener("online", () => setNet(false));
    window.addEventListener("offline", () => setNet(false));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) NV.bus.emit("time", P().time()); });
    /* 2026-12-14: screen readers hear the new song when the track changes (polite, after skips settle) */
    { const live = h("div", { class: "nv-vh", id: "nv-now", role: "status", "aria-live": "polite", "aria-atomic": "true" }); document.body.appendChild(live);
      let tm = 0; NV.bus.on("track", (id) => { if (!NV._booted) return; clearTimeout(tm); tm = setTimeout(() => { const t = NV.track(id); if (!t) return;
        live.textContent = (NV.t ? NV.t("Now playing") : "Now playing") + ": \u2068" + t.title + "\u2069 \u2014 \u2068" + NV.artistName(t) + "\u2069"; }, 450); }); }
    /* Service worker (sw.js): app shell only, never audio. Registered after load, when the browser is idle, so it never
       competes with the first view. The page is network-first and every other shell file carries a ?v= build hash, so a
       new worker takes over without reloading or interrupting playback. Only on https or localhost. */
    if ("serviceWorker" in navigator && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
      const reg = () => navigator.serviceWorker.register("sw.js", { scope: "./" }).catch((e) => console.warn("sw", e && e.message));
      const later = () => (window.requestIdleCallback ? requestIdleCallback(reg, { timeout: 8000 }) : setTimeout(reg, 3000));
      if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
