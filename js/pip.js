/* NAVA — Floating mini-player via the Document Picture-in-Picture API. A 320×360 window with artwork, title, artist,
   play/pause, previous/next and a progress bar, styled by copies of this page's stylesheets and synced through NV.bus.
   Where the API is missing the entry points are simply not shown. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const supported = () => "documentPictureInPicture" in window && !!window.documentPictureInPicture;
  let win = null, offs = [];

  function copyStyles(doc) {
    [...document.styleSheets].forEach((ss) => {
      try {
        const st = doc.createElement("style");
        st.textContent = [...ss.cssRules].map((r) => r.cssText).join("\n");
        doc.head.appendChild(st);
      } catch (e) {
        if (ss.href) { const l = doc.createElement("link"); l.rel = "stylesheet"; l.href = ss.href; doc.head.appendChild(l); }
      }
    });
    const de = document.documentElement;
    ["data-theme", "data-motion"].forEach((a) => { if (de.hasAttribute(a)) doc.documentElement.setAttribute(a, de.getAttribute(a)); });
    doc.documentElement.style.cssText = de.style.cssText;
    doc.body.dataset.section = document.body.dataset.section || "home";
  }

  function build(doc) {
    const img = h("img", { alt: "", width: 150, height: 150 });
    const art = h("div", { class: "art x-pip-art" }, img);
    const title = h("p", { class: "x-pip-t" }), artist = h("p", { class: "x-pip-s" });
    const fill = h("i"), tCur = h("span", { class: "tm", text: "0:00" }), tDur = h("span", { class: "tm", text: "0:00" });
    const bar = h("div", { class: "x-pip-prog", role: "slider", tabindex: "0", "aria-label": "Seek", "aria-valuemin": "0", "aria-valuemax": "0", "aria-valuenow": "0" }, fill);
    const pp = h("button", { class: "pp", type: "button", "aria-label": "Play", onclick: () => P().toggle() }, icon("play"));
    const brand = NV.logo ? h("span", { class: "nv-pip-brand", "aria-hidden": "true" }, NV.logo.svg(20), NV.logo.word(10)) : null;
    const root = h("div", { class: "x-pip", role: "region", "aria-label": "NAVA mini-player" },
      brand, art, h("div", { class: "x-pip-tt" }, title, artist),
      h("div", { class: "x-pip-row" }, tCur, bar, tDur),
      h("div", { class: "ctrls x-pip-ctrls" }, NV.iconBtn("prev", "Previous", () => P().prev()), pp, NV.iconBtn("next", "Next", () => P().next())));
    bar.addEventListener("click", (e) => { const r = bar.getBoundingClientRect(), d = P().duration(); if (d && r.width) P().seek(((e.clientX - r.left) / r.width) * d); });
    bar.addEventListener("keydown", (e) => { const m = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 }; if (e.key in m) { e.preventDefault(); P().seekBy(m[e.key]); } });
    doc.addEventListener("keydown", (e) => { if (e.key === " " && !(e.target.closest && e.target.closest("button,[role='slider']"))) { e.preventDefault(); P().toggle(); } });

    function onTrack() {
      const t = NV.track(P().cur);
      if (!t) { title.textContent = "Nothing playing"; artist.textContent = "Pick something in NAVA"; img.removeAttribute("src"); return; }
      img.src = NV.artFor(t); img.alt = (NV.albumTitle(t) || t.title) + " artwork";
      title.textContent = t.title; artist.textContent = NV.artistName(t);
      NV.tint(root, NV.artFor(t), (NV.data.AL[t.albumId] || {}).art);
      doc.title = `${t.title} · ${NV.artistName(t)} — NAVA`;
      onTime(P().time());
    }
    function onState() {
      const s = P().state, on = P().isPlaying() || s === "loading" || s === "rendering";
      NV.clear(pp); pp.appendChild(icon(on ? "pause" : "play")); pp.setAttribute("aria-label", on ? "Pause" : "Play");
      pp.classList.toggle("busy", s === "loading" || s === "rendering" || s === "buffering");
      doc.documentElement.classList.toggle("nv-playing", P().isPlaying()); // logo bars breathe only while audio plays
    }
    function onTime(t) {
      const d = P().duration() || 0;
      fill.style.width = (d ? Math.min(1, t / d) * 100 : 0) + "%";
      tCur.textContent = NV.fmt(t); tDur.textContent = NV.fmt(d);
      bar.setAttribute("aria-valuemax", String(Math.round(d))); bar.setAttribute("aria-valuenow", String(Math.round(t))); bar.setAttribute("aria-valuetext", `${NV.fmt(t)} of ${NV.fmt(d)}`);
    }
    offs = [NV.bus.on("track", onTrack), NV.bus.on("state", onState), NV.bus.on("time", onTime), NV.bus.on("dur", () => onTime(P().time())),
      NV.bus.on("route", () => { doc.body.dataset.section = document.body.dataset.section || "home"; }),
      NV.bus.on("pref", ({ k }) => { if (k === "theme" || k === "accent" || k === "reducedMotion") setTimeout(() => { const de = document.documentElement; doc.documentElement.toggleAttribute("data-theme", de.hasAttribute("data-theme")); if (de.hasAttribute("data-theme")) doc.documentElement.setAttribute("data-theme", de.getAttribute("data-theme")); doc.documentElement.style.cssText = de.style.cssText; }, 0); })];
    onTrack(); onState();
    return root;
  }

  function cleanup() { offs.forEach((f) => f()); offs = []; win = null; NV.bus.emit("pip", false); }
  async function open() {
    if (!supported()) return;
    if (win && !win.closed) { win.focus(); return; }
    try {
      const w = await window.documentPictureInPicture.requestWindow({ width: 320, height: 360 });
      win = w;
      copyStyles(w.document);
      w.document.body.classList.add("x-pip-body");
      w.document.body.appendChild(build(w.document));
      w.addEventListener("pagehide", cleanup, { once: true });
      NV.bus.emit("pip", true);
    } catch (e) { win = null; NV.toast("Couldn't pop out the player: " + (e.message || e), { err: true }); }
  }
  function close() { if (win && !win.closed) win.close(); }
  window.addEventListener("pagehide", close);

  /* ---------- entry points (only where the API exists) ---------- */
  (NV.barMenuExtras = NV.barMenuExtras || []).push(() => supported() ? [{ label: win ? "Close pop-out player" : "Pop out player", icon: "expand", fn: () => (win ? close() : open()) }] : []);
  (NV.cmdkExtras = NV.cmdkExtras || []).push(() => supported() ? [{ id: "pip", label: win ? "Close pop-out player" : "Pop out player", icon: "expand", kw: "picture in picture pip mini player float window pop out", run: () => (win ? close() : open()) }] : []);

  NV.pip = { supported, open, close, isOpen: () => !!win };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Pop-out player (Document PiP)", fn: async () => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const inPal = NV.cmdk.match("pop out player").some((x) => x.id === "act-pip");
    const inBar = NV.barMenuExtras.some((f) => (f() || []).some((x) => /pop.out/i.test(x.label)));
    if (!supported()) { ok(!inPal && !inBar, "button shown without API support"); return "Document Picture-in-Picture not supported here — button hidden, as intended"; }
    ok(inPal && inBar, "palette + bar menu entries");
    if (win) return "supported and open right now";
    const doc = document.implementation.createHTMLDocument("pip-test"); copyStyles(doc);
    ok(doc.head.querySelectorAll("style,link").length >= 2, "stylesheets copied");
    const root = build(doc); doc.body.appendChild(root);
    ok(root.querySelectorAll("button").length === 3 && root.querySelector("[role='slider']"), "controls + progress");
    offs.forEach((f) => f()); offs = [];
    return "supported: entries shown, styles copied, controls built (open it from the ⋯ menu)";
  } });
})();
