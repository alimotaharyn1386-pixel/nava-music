/* NAVA — UI core: DOM builder, icons, artwork, Atmosphere palette, toasts, dialogs, context menu, track lists. */
(function () {
  const NV = (window.NV = window.NV || {});
  const D = () => NV.data;

  /* ---------- motion tokens (2026-12-16): the JS side of the M3 tokens in css/tokens.css ----------
     NV.motion.dur("medium2") → ms for this device (phone = M3 value, desktop with a mouse ×0.8, reduced motion 0). */
  const M3 = { short1: 50, short2: 100, short3: 150, short4: 200, medium1: 250, medium2: 300, medium3: 350, medium4: 400, long1: 450, long2: 500, long3: 550, long4: 600 };
  const deskMQ = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 700px)");
  NV.motion = {
    ms: M3,
    ease: { standard: "cubic-bezier(0.2, 0, 0, 1)", emphDecel: "cubic-bezier(0.05, 0.7, 0.1, 1)", emphAccel: "cubic-bezier(0.3, 0, 0.8, 0.15)" },
    k: () => (document.documentElement.getAttribute("data-motion") === "reduce" ? 0 : deskMQ.matches ? 0.8 : 1),
    dur: (name) => Math.round((M3[name] || 0) * NV.motion.k()),
  };

  /* ---------- DOM builder (text only via textContent; never innerHTML with user data) ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (tag === "img") el.decoding = "async"; /* 2026-12-14: decode off the main thread everywhere (an explicit decoding attr still wins) */
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "dataset") Object.assign(el.dataset, v);
      else if (v === true) el.setAttribute(k, "");
      else {
        /* remote covers load in CORS mode so the page can read their colours (Atmosphere) from the same cached copy */
        if (k === "src" && tag === "img" && /^https?:/.test(v)) {
          el.crossOrigin = "anonymous";
          /* 2026-12-13: some cover hosts send no CORS header; load those normally instead of losing the cover (colours then use the default) */
          el.addEventListener("error", function retry(e) { if (!el.crossOrigin) return; e.stopImmediatePropagation(); el.removeEventListener("error", retry, true); el.removeAttribute("crossorigin"); const u = el.src;
            /* 2026-12-16: a cover host that is gone altogether (an Audius content node answering 502) ends on a drawn tile, not a broken image */
            el.src = ""; el.src = u;
            el.addEventListener("error", function lost() { if (el.src !== u) return; el.removeEventListener("error", lost); el.removeAttribute("srcset"); el.src = NV.lostArtFor(el, u); }); }, true);
        }
        el.setAttribute(k, v);
      }
    }
    /* 2026-12-13: small pictures (cards, rows, mini player) load a 400px copy from sm/; large views keep the full file */
    if (tag === "img" && !el.hasAttribute("srcset")) {
      const src = el.getAttribute("src") || "", m = /^([a-z0-9_]+)\.webp$/.exec(src), w = parseInt(el.getAttribute("width"), 10) || 300;
      if (m && w <= 300) { el.setAttribute("srcset", "sm/" + src + " 400w, " + src + " 640w"); el.setAttribute("sizes", w <= 150 ? w + "px" : "(max-width: 699px) 44vw, 200px"); }
    }
    if (!el.hasAttribute("dir") && (tag === "textarea" || (tag === "input" && (!el.type || /^(text|search)$/.test(el.type))))) el.setAttribute("dir", "auto");
    add(el, kids);
    return el;
  }

  /* 2026-12-29 (Ali: remove the plain ring-and-dot cover): an image that never loads gets the same coloured vinyl disc
     drawn for releases and artists without art (svgArt "initial"), its palette seeded by the image address and its
     letter taken from the title shown beside it, so every lost cover differs and none looks empty. */
  NV.lostArtFor = function (img, url) {
    const P = NV.DRAWN || [["#2a1435", "#ff8fb8", "#ffd166"]], p = P[NV.hash(String(url || "")) % P.length];
    const box = img && img.closest ? img.closest(".card, .trow, .qrow, .lib-item, .top-result, .mini, .np, .room, a, li") : null;
    const tEl = box && box.querySelector(".t, .title, .np-title, h3, h2, p");
    const name = ((tEl && tEl.textContent) || (img && img.alt) || "").replace(/[^\p{L}\p{N}]/gu, "");
    return svgArt({ k: "initial", t: name ? Array.from(name)[0] : "\u266a", c1: p[0], c2: p[1], c3: p[2] }, String(url || ""));
  };  function add(el, kids) {
    for (const c of kids) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) add(el, c);
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }
  NV.h = h;

  /* Right-to-left text (Persian, Arabic, Hebrew) in titles, playlist names, tags and the player bar: the element holding it gets dir="auto",
     so it aligns and orders correctly, while English text is left alone. Covers text set later through textContent as well. */
  const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  /* Not in the Persian interface: there the whole page is right-to-left already, and dir="auto" would turn a Persian
     sentence that opens with an English name into a left-to-right line. NV.setLang clears these marks on switching. */
  const dirFix = (t) => { const el = t.parentElement; if (el && !el.hasAttribute("dir") && !document.documentElement.classList.contains("lang-fa") && RTL.test(t.nodeValue) && !/^(script|style|title|svg|text)$/i.test(el.tagName)) { el.setAttribute("dir", "auto"); el.setAttribute("data-nv-ad", ""); } };
  const dirScan = (n) => { if (n.nodeType === 3) return dirFix(n); if (n.nodeType !== 1) return; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) dirFix(t); };
  NV.autoDir = dirScan;
  new MutationObserver((ms) => { for (const m of ms) { if (m.type === "characterData") dirFix(m.target); else m.addedNodes.forEach(dirScan); } })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  /* Cover skeleton: every .art box shimmers (CSS) until its <img> loads or fails, then gets .x-loaded.
     load/error don't bubble, so one capturing listener covers every cover rendered from now on. */
  const coverDone = (e) => { const t = e.target; if (t && t.tagName === "IMG" && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains("art")) t.parentNode.classList.add("x-loaded"); };
  document.addEventListener("load", coverDone, true);
  /* keyboard in use (Tab, arrows) -> :root.nv-kbd, cleared by the next pointer press; css/home.css keeps every card's
     play button focusable while it is set (2026-12-17, PR 4a) */
  document.addEventListener("keydown", (e) => { if (e.key === "Tab" || e.key.startsWith("Arrow")) document.documentElement.classList.add("nv-kbd"); }, true);
  document.addEventListener("pointerdown", () => document.documentElement.classList.remove("nv-kbd"), { capture: true, passive: true });
  document.addEventListener("error", coverDone, true);

  /* ---------- icons (static markup only) ---------- */
  const IC = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    drift: '<path d="M2 12c2.5-4 5-4 7.5 0s5 4 7.5 0 3.5-3 5-2"/><path d="M2 17c2.5-3 5-3 7.5 0s5 3 7.5 0" opacity=".55"/><path d="M2 7c2.5-3 5-3 7.5 0s5 3 7.5 0" opacity=".55"/>',
    library: '<path d="M4 4v16M9 4v16"/><path d="m14 4.5 5.5 15"/>',
    play: '<path d="M7 4.5v15a.8.8 0 0 0 1.2.7l12.2-7.5a.8.8 0 0 0 0-1.4L8.2 3.8A.8.8 0 0 0 7 4.5z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    next: '<path d="M5 5.5v13a.7.7 0 0 0 1.1.6l9.7-6.5a.7.7 0 0 0 0-1.2L6.1 4.9A.7.7 0 0 0 5 5.5z"/><rect x="17" y="4.5" width="2.2" height="15" rx="1"/>',
    prev: '<path d="M19 5.5v13a.7.7 0 0 1-1.1.6l-9.7-6.5a.7.7 0 0 1 0-1.2l9.7-6.5a.7.7 0 0 1 1.1.6z"/><rect x="4.8" y="4.5" width="2.2" height="15" rx="1"/>',
    shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/>',
    repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    heart: '<path d="M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20z"/>',
    queue: '<path d="M3 6h13M3 12h13M3 18h8"/><path d="M17 15v6l5-3z"/>',
    vol: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 6-6 6 6 6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    gear: '<path d="M10.75 4.50L10.90 2.06L13.10 2.06L13.25 4.50A7.60 7.60 0 0 1 16.42 5.82L18.25 4.20L19.80 5.75L18.18 7.58A7.60 7.60 0 0 1 19.50 10.75L21.94 10.90L21.94 13.10L19.50 13.25A7.60 7.60 0 0 1 18.18 16.42L19.80 18.25L18.25 19.80L16.42 18.18A7.60 7.60 0 0 1 13.25 19.50L13.10 21.94L10.90 21.94L10.75 19.50A7.60 7.60 0 0 1 7.58 18.18L5.75 19.80L4.20 18.25L5.82 16.42A7.60 7.60 0 0 1 4.50 13.25L2.06 13.10L2.06 10.90L4.50 10.75A7.60 7.60 0 0 1 5.82 7.58L4.20 5.75L5.75 4.20L7.58 5.82A7.60 7.60 0 0 1 10.75 4.50Z"/><circle cx="12" cy="12" r="3.2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    drag: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    sort: '<path d="M7 4v16M4 17l3 3 3-3M13 6h8M13 12h6M13 18h4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    /* expand = Lucide maximize-2 (ISC): opens the full-screen Listening Room, as Apple Music's Full Screen Player button;
       pip = Lucide picture-in-picture-2 (ISC): pop-out player, so one icon never means two things */
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    pip: '<path d="M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4"/><rect width="10" height="7" x="12" y="13" rx="2"/>',
    room: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
    note: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    speed: '<path d="M12 13l4-4"/><path d="M3.5 17a9 9 0 1 1 17 0"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
    share: '<path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    /* ambience feature entry (top bar, room, settings, palette): NAVA three-waves, drawn to Lucide rules (24px, 1.75 stroke, round caps); rain stays amb-rain */
    ambience: '<path d="M4.5 6.5c1.25-1.3 2.5-1.3 3.75 0s2.5 1.3 3.75 0 2.5-1.3 3.75 0 2.5 1.3 3.75 0"/><path d="M2 12c1.25-1.3 2.5-1.3 3.75 0s2.5 1.3 3.75 0 2.5-1.3 3.75 0 2.5 1.3 3.75 0 2.5-1.3 3.75 0"/><path d="M4.5 17.5c1.25-1.3 2.5-1.3 3.75 0s2.5 1.3 3.75 0 2.5-1.3 3.75 0 2.5 1.3 3.75 0"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    /* ambience sounds: Lucide 1.93.0 (ISC; moon derived from Feather, MIT): cloud-rain, flame, moon; ocean = Lucide 1.94.0 shell (ISC) so it no longer looks like the three-waves Ambience icon */
    "amb-rain": '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
    "amb-fire": '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
    "amb-ocean": '<path d="M14 11a2 2 0 1 1-4 0 4 4 0 0 1 8 0 6 6 0 0 1-12 0 8 8 0 0 1 16 0 10 10 0 1 1-20 0 11.93 11.93 0 0 1 2.42-7.22 2 2 0 1 1 3.16 2.44"/>',
    "amb-night": '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
    command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
    bolt: '<path d="M13.2 2.5 4.8 13.6h6.4l-1.2 7.9 8.4-11.1H12z"/>',
    qsearch: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    qmenu: '<path d="M4 6.5h16"/><path d="M4 12h10.5"/><path d="M4 17.5h16"/><circle class="f" cx="18.5" cy="12" r="1.6"/>',
    apps: '<circle class="f" cx="5" cy="5" r="1.9"/><circle class="f" cx="12" cy="5" r="1.9"/><circle class="f" cx="19" cy="5" r="1.9"/><circle class="f" cx="5" cy="12" r="1.9"/><circle class="f" cx="12" cy="12" r="1.9"/><circle class="f" cx="19" cy="12" r="1.9"/><circle class="f" cx="5" cy="19" r="1.9"/><circle class="f" cx="12" cy="19" r="1.9"/><circle class="f" cx="19" cy="19" r="1.9"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  };
  /* Section icons: each part of the app gets a drawing of its own (a house with a note for Home, a lens with a sound
     wave for Search, records on a shelf for the Library…), two-tone: a soft filled body (.d) under the line work. */
  Object.assign(IC, {
    home: '<path class="d" d="M5 10.6 12 4.6l7 6V20H5z"/><path d="M3 11.2 12 3.5l9 7.7"/><path d="M5 9.6V20h14V9.6"/><path d="M13.6 17.4v-5.8l3-1v1.7"/><circle class="f" cx="12" cy="17.5" r="1.7"/>',
    search: '<circle class="d" cx="10.5" cy="10.5" r="7"/><circle cx="10.5" cy="10.5" r="7"/><path d="m20.5 20.5-4.8-4.8"/><path d="M7.6 9.6v1.8M10.5 7.6v5.8M13.4 9.6v1.8"/>',
    drift: '<circle class="d" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M3.4 13.2c2.2-2.6 4.3-2.6 6.4 0s4.3 2.6 6.4 0c1.4-1.6 2.8-2.1 4.4-1.4"/><path class="f" d="M15.6 5.6l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z"/>',
    library: '<rect class="d" x="3" y="4" width="4" height="16" rx="1"/><rect x="3" y="4" width="4" height="16" rx="1"/><rect x="8.6" y="6.5" width="3.4" height="13.5" rx="1"/><circle class="d" cx="17" cy="14.6" r="5.4"/><circle cx="17" cy="14.6" r="5.4"/><circle class="f" cx="17" cy="14.6" r="1.4"/>',
    stats: '<rect class="d" x="3" y="12" width="4" height="8" rx="1.2"/><rect class="d" x="10" y="7" width="4" height="13" rx="1.2"/><rect class="d" x="17" y="10" width="4" height="10" rx="1.2"/><rect x="3" y="12" width="4" height="8" rx="1.2"/><rect x="10" y="7" width="4" height="13" rx="1.2"/><rect x="17" y="10" width="4" height="10" rx="1.2"/><path class="f" d="M5 3.6l.6 1.5 1.5.6-1.5.6L5 7.8l-.6-1.5-1.5-.6 1.5-.6z"/>',
    clock: '<circle class="d" cx="12.5" cy="12" r="8"/><path d="M4.7 9.6A8 8 0 1 1 5.1 15.6"/><path d="M3.2 5.8v4.3h4.3"/><path d="M12.5 7.8v4.4l2.9 1.9"/>',
    upload: '<path class="d" d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2h9A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2h9A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M12 17.2v-6.4M9.4 13.4 12 10.8l2.6 2.6"/>',
    gear: '<path class="d" d="M10.75 4.50L10.90 2.06L13.10 2.06L13.25 4.50A7.60 7.60 0 0 1 16.42 5.82L18.25 4.20L19.80 5.75L18.18 7.58A7.60 7.60 0 0 1 19.50 10.75L21.94 10.90L21.94 13.10L19.50 13.25A7.60 7.60 0 0 1 18.18 16.42L19.80 18.25L18.25 19.80L16.42 18.18A7.60 7.60 0 0 1 13.25 19.50L13.10 21.94L10.90 21.94L10.75 19.50A7.60 7.60 0 0 1 7.58 18.18L5.75 19.80L4.20 18.25L5.82 16.42A7.60 7.60 0 0 1 4.50 13.25L2.06 13.10L2.06 10.90L4.50 10.75A7.60 7.60 0 0 1 5.82 7.58L4.20 5.75L5.75 4.20L7.58 5.82A7.60 7.60 0 0 1 10.75 4.50Z"/><path d="M10.75 4.50L10.90 2.06L13.10 2.06L13.25 4.50A7.60 7.60 0 0 1 16.42 5.82L18.25 4.20L19.80 5.75L18.18 7.58A7.60 7.60 0 0 1 19.50 10.75L21.94 10.90L21.94 13.10L19.50 13.25A7.60 7.60 0 0 1 18.18 16.42L19.80 18.25L18.25 19.80L16.42 18.18A7.60 7.60 0 0 1 13.25 19.50L13.10 21.94L10.90 21.94L10.75 19.50A7.60 7.60 0 0 1 7.58 18.18L5.75 19.80L4.20 18.25L5.82 16.42A7.60 7.60 0 0 1 4.50 13.25L2.06 13.10L2.06 10.90L4.50 10.75A7.60 7.60 0 0 1 5.82 7.58L4.20 5.75L5.75 4.20L7.58 5.82A7.60 7.60 0 0 1 10.75 4.50Z"/><circle cx="12" cy="12" r="3.2"/>',
    info: '<path class="d" d="M5 3.5h10.5L19 7v13.5H5z"/><path d="M5 3.5h10.5L19 7v13.5H5z"/><path d="M15.5 3.5V7H19"/><path d="M12 11v5.5M12 8.2h.01"/>',
    heart: '<path class="d" d="M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20z"/><path d="M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20z"/>',
    sparkle: '<path d="M4 20 14.5 9.5"/><path d="m12.8 7.8 3.4 3.4"/><path class="f" d="M18 2.8l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/><path class="f" d="M8.6 3.8l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z"/><path class="f" d="M19.6 12.6l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z"/>',
    about: '<circle class="d" cx="12" cy="12" r="9.2"/><circle cx="12" cy="12" r="9.2"/><path d="M10.4 10.8h1.9v5.6M10.2 16.4h4"/><circle class="f" cx="12.1" cy="7.6" r="1.3"/>',
    disc: '<circle class="d" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5" opacity=".6"/>',
    note: '<circle class="d" cx="6.5" cy="18" r="3"/><circle class="d" cx="17.5" cy="16" r="3"/><path d="M9.5 18V5.5l11-2.2V16"/><circle cx="6.5" cy="18" r="3"/><circle cx="17.5" cy="16" r="3"/><path d="M9.5 9l11-2.2"/>',
  });
  const FILLED = { play: 1, pause: 1, next: 1, prev: 1 };
  function icon(name, cls) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    s.setAttribute("class", "i" + (FILLED[name] ? " fill" : "") + (cls ? " " + cls : "")); s.setAttribute("data-icon", name);
    s.innerHTML = IC[name] || IC.note; // static, trusted markup
    return s;
  }
  NV.icon = icon;
  /* Play/pause glyph pair: both icons stay in the button and cross-fade/morph via CSS (.is-playing), so every
     play button in the app switches the same way. NV.ppSet(btn, on) upgrades a button's single play icon in place. */
  NV.ppIcon = () => h("span", { class: "ppi", "aria-hidden": "true" }, icon("play", "ppi-play"), icon("pause", "ppi-pause"));
  NV.ppSet = function (btn, on) {
    if (!btn) return;
    if (!btn.querySelector(":scope > .ppi")) {
      const old = btn.querySelector(":scope > svg.i");
      const pi = NV.ppIcon();
      if (old) old.replaceWith(pi); else btn.prepend(pi);
    }
    btn.classList.toggle("is-playing", !!on);
  };
  NV.iconBtn = (name, label, onclick, extra = {}) => h("button", Object.assign({ class: "icon-btn" + (extra.cls ? " " + extra.cls : ""), type: "button", "aria-label": label, title: label, onclick }, extra.attrs || {}), icon(name));

  /* ---------- formatting ---------- */
  NV.fmt = (s) => { if (!isFinite(s) || s < 0) return "–:––"; s = Math.floor(s); const m = Math.floor(s / 60); return m + ":" + String(s % 60).padStart(2, "0"); };
  NV.fmtLong = (s) => { s = Math.round(s); const hh = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return hh ? `${hh} hr ${m} min` : `${m} min ${s % 60} sec`; };
  /* search key: accents off, lower case; Persian: Arabic ي/ك as ی/ک, ة as ه, no ZWNJ or diacritics (so آ matches ا),
     Persian and Arabic-Indic digits as 0–9 */
  NV.norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0653-\u0655]/g, "")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه").replace(/[\u200c\u200d\u200e\u200f]/g, "")
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).toLowerCase();

  /* ---------- artwork ---------- */
  const escX = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  const svgCache = new Map();
  function svgArt(s, seedStr) {
    /* Persian interface: the cover's word is written in Persian, upright, right-aligned */
    const fa = document.documentElement.classList.contains("lang-fa") && NV.t;
    const key = JSON.stringify(s) + (seedStr || "") + (fa ? "|fa" : "");
    if (svgCache.has(key)) return svgCache.get(key);
    const tw = fa && s.t ? NV.t(s.t).replace(/[\u2066-\u2069\ue000\ue001]/g, "") : s.t || "";
    const isFa = /[\u0600-\u06ff]/.test(tw);
    const FF = isFa ? "Vazirmatn,Tahoma,'Segoe UI',sans-serif" : "Georgia,serif", FS = isFa ? "normal" : "italic";
    const c1 = s.c1, c2 = s.c2, t = escX(tw);
    const r = NV.hash(key);
    let body = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="#0b0a0e"/></linearGradient><radialGradient id="h" cx=".7" cy=".25" r=".6"><stop offset="0" stop-color="${c2}" stop-opacity=".35"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient></defs><rect width="400" height="400" fill="url(#g)"/><rect width="400" height="400" fill="url(#h)"/>`;
    /* richer generated covers: soft blurred colour fields, film grain and a motif drawn with light */
    const fx = (id) => `<filter id="b${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="46"/></filter><filter id="n${id}"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter>`;
    const wrapS = (b) => { const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${b}</svg>`); svgCache.set(key, url); return url; };
    if (s.k === "grad" || s.k === "aurora") {
      const x1 = 60 + (r % 120), y1 = 40 + ((r >> 3) % 120), x2 = 230 + ((r >> 5) % 120), y2 = 220 + ((r >> 7) % 120);
      let w = "";
      for (let i = 0; i < 7; i++) { const yy = 150 + i * 22 + ((r >> i) % 14); w += `<path d="M-10 ${yy} C 110 ${yy - 60 - i * 4}, 250 ${yy + 70}, 410 ${yy - 20}" fill="none" stroke="#fff" stroke-opacity="${0.05 + i * 0.022}" stroke-width="${1 + (i % 3) * 0.6}"/>`; }
      const big = t ? `<text x="${isFa ? 356 : 40}" y="${isFa ? 300 : 352}"${isFa ? ' text-anchor="end"' : ""} font-family="${isFa ? FF : "'Fraunces',Georgia,serif"}" font-weight="700" font-size="150" fill="#fff" fill-opacity=".92" style="paint-order:stroke" stroke="#000" stroke-opacity=".12" stroke-width="6">${t}</text>` : "";
      return wrapS(`<defs>${fx("a")}<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="#09080c"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><g filter="url(#ba)"><circle cx="${x1}" cy="${y1}" r="150" fill="${c2}" opacity=".9"/><circle cx="${x2}" cy="${y2}" r="130" fill="${c1}" opacity=".9"/><circle cx="${x2 - 40}" cy="${y1 + 60}" r="90" fill="#ffffff" opacity=".16"/></g>${w}<rect width="400" height="400" filter="url(#na)" opacity=".9"/><rect x=".5" y=".5" width="399" height="399" fill="none" stroke="#fff" stroke-opacity=".08"/>${big}`);
    }
    if (s.k === "sleeve") {
      /* an album or single with no cover: a dark sleeve card with a large cream initial, and the vinyl record
         sliding out of it to the right. Same palettes and OKLCH disc tones as the artist covers, different layout. */
      const c3 = s.c3 || c2;
      const mixc = (a, b, k) => "#" + [0, 2, 4].map(i => Math.round(parseInt(a.slice(1 + i, 3 + i), 16) + (parseInt(b.slice(1 + i, 3 + i), 16) - parseInt(a.slice(1 + i, 3 + i), 16)) * k).toString(16).padStart(2, "0")).join("");
      const linl = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const huec = h => { const [r, g, b] = [1, 3, 5].map(i => linl(parseInt(h.slice(i, i + 2), 16))); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180 / Math.PI; };
      const lchc = (Lv, Cv, Hv) => { const rgbOf = C => { const a = C * Math.cos(Hv * Math.PI / 180), b = C * Math.sin(Hv * Math.PI / 180); const l = Math.pow(Lv + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(Lv - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(Lv - 0.0894841775 * a - 1.291485548 * b, 3); return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; }; const ok = c => c.every(v => v >= -1e-4 && v <= 1.0001); let c = Cv; if (!ok(rgbOf(c))) { let lo = 0, hi = Cv; for (let i = 0; i < 24; i++) { const md = (lo + hi) / 2; if (ok(rgbOf(md))) lo = md; else hi = md; } c = lo; } return "#" + rgbOf(c).map(v => { v = Math.max(0, Math.min(1, v)); v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, "0"); }).join(""); };
      const L = isFa ? t : t.toUpperCase();
      const ax = 40 + (r % 320), ay = 50 + ((r >> 4) % 300), bx = 360 - ((r >> 2) % 320), by = 360 - ((r >> 6) % 300);
      const cx = 276, cy = 202, R = 132;
      let grooves = "";
      for (let i = 0; i < 8; i++) grooves += `<circle cx="${cx}" cy="${cy}" r="${(R * 0.46 + i * (R * 0.5 / 7)).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="${i % 3 === 0 ? ".48" : ".28"}" stroke-width="${i % 3 === 0 ? "1.3" : "1"}"/>`;
      let stars = "";
      for (let i = 0; i < 4; i++) {
        const an = ((r >> (i * 2 + 2)) % 360) * Math.PI / 180, rr = 150 + ((r >> (i + 1)) % 24);
        const sx = (200 + Math.cos(an) * rr).toFixed(1), sy = (200 + Math.sin(an) * rr).toFixed(1), st = (3.2 + ((r >> i) % 3) * 1.2) * 2;
        stars += `<path d="M${sx} ${(+sy - st).toFixed(1)} Q${sx} ${sy} ${(+sx + st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy + st).toFixed(1)} Q${sx} ${sy} ${(+sx - st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy - st).toFixed(1)}Z" fill="#fff" fill-opacity="${(0.6 + ((r >> i) % 3) * 0.12).toFixed(2)}"/>`;
      }
      return wrapS(`<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset=".52" stop-color="${c3}"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="disc" cx=".38" cy=".32" r=".9"><stop offset="0" stop-color="${lchc(.64, .105, huec(c3))}"/><stop offset=".55" stop-color="${lchc(.61, .10, huec(mixc(c2, c3, .45)))}"/><stop offset="1" stop-color="${lchc(.56, .095, huec(c2))}"/></radialGradient><linearGradient id="pn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${mixc(c1, "#0d0b12", .55)}"/></linearGradient><linearGradient id="cr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="${mixc("#fffaf0", c3, .28)}"/></linearGradient><radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></radialGradient><filter id="bI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="36"/></filter><filter id="sI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter><filter id="dI" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#000" flood-opacity=".45"/></filter><filter id="nI"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter></defs><rect width="400" height="400" fill="url(#bg)"/><g filter="url(#bI)"><circle cx="${ax}" cy="${ay}" r="150" fill="#fff" opacity=".42"/><circle cx="${bx}" cy="${by}" r="150" fill="${c1}" opacity=".7"/><circle cx="${200 + ((r % 80) - 40)}" cy="${100 + ((r >> 3) % 60)}" r="95" fill="${c3}" opacity=".55"/></g><circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#disc)"/>${grooves}<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2.5"/><g filter="url(#sI)" opacity=".85"><path d="M${(cx - R * .88).toFixed(1)} ${(cy - R * .44).toFixed(1)} A${(R * .95).toFixed(1)} ${(R * .95).toFixed(1)} 0 0 1 ${(cx + R * .28).toFixed(1)} ${(cy - R * .9).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/></g><circle cx="${cx}" cy="${cy}" r="54" fill="#fffaf0" stroke="${c1}" stroke-opacity=".92" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="45" fill="none" stroke="${c2}" stroke-opacity=".35" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="8" fill="${c1}" fill-opacity=".85"/><circle cx="${cx}" cy="${cy}" r="14" fill="none" stroke="${c2}" stroke-opacity=".6" stroke-width="1.4"/><g transform="translate(0 14) rotate(-4 111 160)"><g filter="url(#dI)"><path d="M22 84 Q110 62 200 86 L200 236 Q110 258 22 236 Z" fill="#fffaf0" stroke="${c1}" stroke-opacity=".9" stroke-width="3"/><path d="M32 92 Q112 74 192 94 L192 228 Q112 246 32 228 Z" fill="none" stroke="${c2}" stroke-opacity=".45" stroke-width="1.3" stroke-dasharray="2 8"/></g><text x="108" y="160" text-anchor="middle" dominant-baseline="central" font-family="${isFa ? FF : "Georgia,'Times New Roman',serif"}" font-style="${FS}" font-weight="${isFa ? 800 : 700}" font-size="${isFa ? 100 : 124}" fill="${c1}">${L}</text></g>${stars}<rect width="400" height="400" fill="url(#vg)"/><rect width="400" height="400" filter="url(#nI)" opacity=".8"/>`);
    }
    if (s.k === "initial") {
      /* an artist with no picture: a vinyl disc with fine grooves over a bright two-colour sky, a warm paper label
         with the first letter of the name, a glossy rim light and a few stars. Deterministic per artist. */
      const c3 = s.c3 || c2;
      const mixc = (a, b, k) => "#" + [0, 2, 4].map(i => Math.round(parseInt(a.slice(1 + i, 3 + i), 16) + (parseInt(b.slice(1 + i, 3 + i), 16) - parseInt(a.slice(1 + i, 3 + i), 16)) * k).toString(16).padStart(2, "0")).join("");
      /* equal perceived lightness for every palette: colours are built in OKLCH (lightness, chroma, hue), so the violet does not look lighter than the rest */
      const linl = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const huec = h => { const [r, g, b] = [1, 3, 5].map(i => linl(parseInt(h.slice(i, i + 2), 16))); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180 / Math.PI; };
      const lchc = (Lv, Cv, Hv) => { const rgbOf = C => { const a = C * Math.cos(Hv * Math.PI / 180), b = C * Math.sin(Hv * Math.PI / 180); const l = Math.pow(Lv + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(Lv - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(Lv - 0.0894841775 * a - 1.291485548 * b, 3); return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; }; const ok = c => c.every(v => v >= -1e-4 && v <= 1.0001); let c = Cv; if (!ok(rgbOf(c))) { let lo = 0, hi = Cv; for (let i = 0; i < 24; i++) { const md = (lo + hi) / 2; if (ok(rgbOf(md))) lo = md; else hi = md; } c = lo; } return "#" + rgbOf(c).map(v => { v = Math.max(0, Math.min(1, v)); v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, "0"); }).join(""); };
      const L = isFa ? t : t.toUpperCase();
      const rot = r % 360, ax = 60 + (r % 280), ay = 70 + ((r >> 4) % 260), bx = 340 - ((r >> 2) % 280), by = 330 - ((r >> 6) % 250);
      let grooves = "";
      for (let i = 0; i < 8; i++) grooves += `<circle cx="200" cy="200" r="${(82 + i * 9.5).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="${i % 3 === 0 ? ".48" : ".28"}" stroke-width="${i % 3 === 0 ? "1.3" : "1"}"/>`;
      let stars = "";
      const nSt = 4 + (r % 2);
      for (let i = 0; i < nSt; i++) {
        const an = ((r >> (i * 2 + 1)) % 360) * Math.PI / 180, rr = 168 + ((r >> (i + 2)) % 24);
        const sx = (200 + Math.cos(an) * rr).toFixed(1), sy = (200 + Math.sin(an) * rr).toFixed(1), st = (3.5 + ((r >> i) % 3) * 1.4) * 2;
        stars += `<path d="M${sx} ${(+sy - st).toFixed(1)} Q${sx} ${sy} ${(+sx + st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy + st).toFixed(1)} Q${sx} ${sy} ${(+sx - st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy - st).toFixed(1)}Z" fill="#fff" fill-opacity="${(0.6 + ((r >> i) % 3) * 0.13).toFixed(2)}"/>`;
      }
      return wrapS(`<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset=".52" stop-color="${c3}"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="disc" cx=".38" cy=".32" r=".9"><stop offset="0" stop-color="${lchc(.64, .105, huec(c3))}"/><stop offset=".55" stop-color="${lchc(.61, .10, huec(mixc(c2, c3, .45)))}"/><stop offset="1" stop-color="${lchc(.56, .095, huec(c2))}"/></radialGradient><radialGradient id="vg" cx=".5" cy=".5" r=".72"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient><filter id="bI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="36"/></filter><filter id="sI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter><filter id="dI" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity=".32"/></filter><filter id="nI"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter></defs><rect width="400" height="400" fill="url(#bg)"/><g filter="url(#bI)"><circle cx="${ax}" cy="${ay}" r="150" fill="#fff" opacity=".42"/><circle cx="${bx}" cy="${by}" r="150" fill="${c1}" opacity=".7"/><circle cx="${200 + ((r % 80) - 40)}" cy="${120 + ((r >> 3) % 60)}" r="95" fill="${c3}" opacity=".55"/></g><circle cx="200" cy="200" r="158" fill="url(#disc)"/>${grooves}<circle cx="200" cy="200" r="158" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.5"/><g filter="url(#sI)" opacity=".8"><path d="M62 132 A150 150 0 0 1 236 54" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="8" stroke-linecap="round"/></g><circle cx="200" cy="200" r="174" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.8" stroke-dasharray="2 10" transform="rotate(${rot} 200 200)"/><circle cx="200" cy="200" r="72" fill="#fffaf0" stroke="${c1}" stroke-opacity=".92" stroke-width="3"/><circle cx="200" cy="200" r="63" fill="none" stroke="${c2}" stroke-opacity=".3" stroke-width="1"/><text x="200" y="200" text-anchor="middle" dominant-baseline="central" font-family="${isFa ? FF : "Georgia,'Times New Roman',serif"}" font-style="${FS}" font-weight="${isFa ? 800 : 700}" font-size="${isFa ? 86 : 112}" fill="${c1}" filter="url(#dI)">${L}</text>${stars}<circle cx="200" cy="200" r="200" fill="url(#vg)"/><rect width="400" height="400" filter="url(#nI)" opacity=".8"/>`);
    }
    if (s.k === "cover") {
      /* a cover drawn in place of source art the owner took off (data/cover-overrides.json): warm paper, amber ink,
         the title set large and the artist below, a ring motif seeded by the id. Same picture every visit. */
      const PAPER = [["#f3e9d8", "#a35a00"], ["#efe2cc", "#8a4b00"], ["#f6eee2", "#b8650a"], ["#ece0d0", "#7a4300"]][r % 4];
      const words = String(s.t || "").replace(/\s*[([{].*$/, "").trim().split(/\s+/).filter(Boolean);
      const lines = []; let cur = "";
      for (const w of words) { if ((cur + " " + w).trim().length > 14 && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
      if (cur) lines.push(cur);
      if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].replace(/\s*\S*$/, "") + "\u2026"; }
      const longest = Math.max(1, ...lines.map((l) => l.length)), fs = Math.max(28, Math.min(54, Math.floor(480 / longest)));
      const tf = /[\u0600-\u06ff]/.test(s.t || ""), af = /[\u0600-\u06ff]/.test(s.a || "");
      const x = tf ? 356 : 44, anc = tf ? ' text-anchor="end"' : "", y0 = 300 - (lines.length - 1) * fs * 1.08;
      const tt = lines.map((l, i) => `<text x="${x}" y="${Math.round(y0 + i * fs * 1.08)}"${anc} font-family="${tf ? FF : "'Fraunces',Georgia,serif"}" font-weight="700" font-size="${fs}" fill="#1b1208">${escX(l)}</text>`).join("");
      const at = s.a ? `<text x="${af ? 356 : 44}" y="352"${af ? ' text-anchor="end"' : ""} font-family="${af ? "Vazirmatn,Tahoma,sans-serif" : "Georgia,serif"}" font-style="${af ? "normal" : "italic"}" font-size="22" fill="${PAPER[1]}">${escX(String(s.a).slice(0, 34))}</text>` : "";
      /* 2026-12-20 (Ali: the ring-and-dot sleeve looked empty): a typographic sleeve in the release's own palette
         (DRAWN in js/data.js, seeded by the id): dark ground, three bold bands, the title large, the artist below */
      const C1 = s.c1 || "#2a1435", C2 = s.c2 || "#ff8fb8", C3 = s.c3 || "#ffd166", tilt = (r % 2 ? 1 : -1) * (8 + (r % 9));
      const bands = [0, 1, 2].map((i) => `<rect x="-60" y="${40 + i * 34 + ((r >> (i + 3)) % 10)}" width="520" height="${18 + ((r >> i) % 3) * 6}" fill="${i === 1 ? C3 : C2}" opacity="${i === 2 ? ".55" : ".9"}" transform="rotate(${tilt} 200 100)"/>`).join("");
      const tt2 = lines.map((l, i) => `<text x="${x}" y="${Math.round(y0 + 20 + i * fs * 1.08)}"${anc} font-family="${tf ? FF : "'Fraunces',Georgia,serif"}" font-weight="700" font-size="${fs}" fill="#fbf4ea">${escX(l)}</text>`).join("");
      const at2 = s.a ? `<text x="${af ? 356 : 44}" y="368"${af ? ' text-anchor="end"' : ""} font-family="${af ? "Vazirmatn,Tahoma,sans-serif" : "system-ui,sans-serif"}" font-weight="600" font-size="20" letter-spacing=".5" fill="${C3}">${escX(String(s.a).slice(0, 30))}</text>` : "";
      return wrapS(`<defs>${fx("c")}<linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C1}"/><stop offset="1" stop-color="#0d0b10"/></linearGradient></defs><rect width="400" height="400" fill="url(#cg)"/>${bands}${tt2}${at2}<rect width="400" height="400" filter="url(#nc)" opacity=".35"/>`);
    }
    if (s.k === "rings" && !t) {
      /* an imported file: a vinyl record with a coloured label and a sheen */
      let grooves = "";
      for (let i = 0; i < 16; i++) grooves += `<circle cx="200" cy="200" r="${78 + i * 7}" fill="none" stroke="#fff" stroke-opacity="${0.03 + (i % 4) * 0.012}"/>`;
      return wrapS(`<defs>${fx("v")}<radialGradient id="lab" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></radialGradient><linearGradient id="sh" x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".14"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="400" height="400" fill="${c1}"/><g filter="url(#bv)"><circle cx="90" cy="70" r="140" fill="${c2}" opacity=".45"/><circle cx="340" cy="360" r="140" fill="#000" opacity=".5"/></g><circle cx="200" cy="200" r="190" fill="#0c0b0f"/>${grooves}<circle cx="200" cy="200" r="190" fill="url(#sh)"/><circle cx="200" cy="200" r="64" fill="url(#lab)"/><circle cx="200" cy="200" r="64" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="2"/><circle cx="200" cy="200" r="7" fill="#0c0b0f"/><rect width="400" height="400" filter="url(#nv)"/>`);
    }
    if (s.k === "liked") {
      body = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1228"/><stop offset="1" stop-color="#140a10"/></linearGradient><radialGradient id="h" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="#f472b6" stop-opacity=".4"/><stop offset="1" stop-color="#f472b6" stop-opacity="0"/></radialGradient><linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ccf"/><stop offset="1" stop-color="#d63384"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><rect width="400" height="400" fill="url(#h)"/><path d="M200 312C200 312 96 250 96 174C96 134 125 106 160 106C181 106 195 117 200 129C205 117 219 106 240 106C275 106 304 134 304 174C304 250 200 312 200 312Z" fill="url(#k)"/><path d="M146 150C152 138 162 132 174 131" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="9" stroke-linecap="round"/><g fill="#ffd1e8" opacity=".55"><circle cx="92" cy="96" r="3"/><circle cx="318" cy="84" r="2.5"/><circle cx="334" cy="300" r="3"/><circle cx="70" cy="290" r="2"/></g><g fill="none" stroke="#ffb3d6" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"><path d="M318 140v-34l22-6v30"/><circle cx="312" cy="142" r="7" fill="#ffb3d6" fill-opacity=".5" stroke="none"/><circle cx="334" cy="132" r="7" fill="#ffb3d6" fill-opacity=".5" stroke="none"/><path d="M78 212v-26"/><circle cx="72" cy="214" r="6" fill="#ffb3d6" fill-opacity=".45" stroke="none"/></g><defs>${fx("l")}</defs><rect width="400" height="400" filter="url(#nl)"/>`;
      const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${body}</svg>`);
      svgCache.set(key, url); return url;
    }
    for (let i = 0; i < 26; i++) { const x = (r * (i + 3) * 7919) % 400, y = (r * (i + 11) * 104729) % 260; body += `<circle cx="${x}" cy="${y}" r="${(i % 3) * 0.6 + 0.6}" fill="${c2}" opacity="${0.25 + (i % 4) * 0.1}"/>`; }
    if (s.k === "moon") { const ph = 30 + (r % 70); body += `<circle cx="250" cy="150" r="92" fill="${c2}"/><circle cx="${250 - ph}" cy="${140 - (r % 20)}" r="92" fill="${c1}"/><circle cx="250" cy="150" r="130" fill="none" stroke="${c2}" stroke-opacity=".2"/>`; }
    if (s.k === "mono") body += `<rect x="24" y="24" width="352" height="352" fill="none" stroke="${c2}" stroke-opacity=".5"/><text x="200" y="230" text-anchor="middle" font-family="${FF}" font-size="${isFa ? (t.length > 5 ? 64 : 84) : t.length > 3 ? 72 : 120}" font-weight="${isFa ? 700 : 400}" font-style="${FS}" fill="${c2}">${t}</text>`;
    if (s.k === "staff") { for (let i = 0; i < 5; i++) body += `<line x1="30" x2="370" y1="${150 + i * 18}" y2="${150 + i * 18}" stroke="${c2}" stroke-opacity=".55" stroke-width="1.5"/>`; for (let i = 0; i < 7; i++) body += `<ellipse cx="${70 + i * 45}" cy="${150 + ((r >> i) % 9) * 9}" rx="10" ry="7" fill="${c2}" transform="rotate(-20 ${70 + i * 45} ${150 + ((r >> i) % 9) * 9})"/>`; }
    if (s.k === "rings") for (let i = 0; i < 9; i++) body += `<circle cx="200" cy="190" r="${20 + i * 18}" fill="none" stroke="${c2}" stroke-opacity="${0.9 - i * 0.09}" stroke-width="${i % 3 ? 1 : 2.5}"/>`;
    if (s.k === "sun") { body += `<circle cx="200" cy="260" r="120" fill="${c2}"/>`; for (let i = 0; i < 6; i++) body += `<rect x="0" y="${270 + i * 16}" width="400" height="${4 + i}" fill="${c1}"/>`; }
    if (s.k === "grad") body += `<circle cx="${100 + (r % 200)}" cy="${120 + (r % 120)}" r="160" fill="${c2}" opacity=".55"/><text x="${isFa ? 368 : 32}" y="360"${isFa ? ' text-anchor="end"' : ""} font-family="${FF}" font-size="140" fill="#fff" opacity=".9">${t}</text>`;
    if (s.k !== "mono" && s.k !== "grad" && t) body += `<text x="${isFa ? 372 : 28}" y="372"${isFa ? ' text-anchor="end"' : ""} font-family="${FF}" font-size="${isFa ? 34 : 30}" font-weight="${isFa ? 700 : 400}" font-style="${FS}" fill="${c2}" opacity=".95">${t}</text>`;
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${body}</svg>`);
    svgCache.set(key, url);
    return url;
  }
  NV.svgArt = svgArt;
  /* painted artwork for playlists that have no cover of their own (8 pieces, one per artwork choice) */
  function playlistArt(i) { return NV.asset("art_a" + ((Math.abs(i | 0) % 8) + 1) + ".webp"); }
  NV.playlistArt = playlistArt;
  /* a playlist without its own cover wears the covers of its first tracks: a 2x2 grid of four different covers, or the first cover when there are fewer */
  /* 2026-12-17 (PR 4a): a cover scaled down off the main thread (createImageBitmap with resize), so drawing it on a
     canvas costs almost nothing; falls back to the decoded <img>. */
  const smallBitmap = (im, w) => (window.createImageBitmap ? createImageBitmap(im, { resizeWidth: w, resizeHeight: w, resizeQuality: "medium" }).catch(() => im) : Promise.resolve(im));
  NV.smallBitmap = smallBitmap;
  const mosaicCache = new Map(), mosaicBusy = new Set();
  function mosaicFor(x) {
    const urls = [];
    for (const id of (x.tracks || [])) {
      const t = NV.track(id); if (!t) continue;
      const u = artUrl(t, "track"); if (u && !urls.includes(u)) urls.push(u);
      if (urls.length === 4) break;
    }
    if (!urls.length) return null;
    if (urls.length < 4) return urls[0];
    const key = urls.join("|");
    if (mosaicCache.has(key)) return mosaicCache.get(key);
    const tag = "#mosaic-" + NV.hash(key).toString(36);
    if (!mosaicBusy.has(key)) {
      mosaicBusy.add(key);
      /* 2026-12-17 (PR 4a): the four covers are scaled down off the main thread (createImageBitmap), drawn in idle time and
         encoded with the asynchronous canvas.toBlob, so a mix cover never costs a long task (it used to be a
         synchronous decode + toDataURL of ~150 ms at 4x CPU during Home's first load). */
      const ric = window.requestIdleCallback || ((f) => setTimeout(f, 30));
      const put = (out) => { mosaicCache.set(key, out); document.querySelectorAll("img").forEach((img) => { if (img.getAttribute("src") === urls[0] + tag) img.src = out; }); };
      Promise.all(urls.map((u) => new Promise((ok) => { const im = new Image(); im.decoding = "async"; if (/^https?:/.test(u)) im.crossOrigin = "anonymous"; im.onerror = () => ok(null);
        im.onload = () => smallBitmap(im, 240).then(ok); im.src = u; }))).then((ims) => ric(() => {
        try {
          const cv = document.createElement("canvas"); cv.width = cv.height = 480; const g = cv.getContext("2d");
          g.fillStyle = "#111"; g.fillRect(0, 0, 480, 480);
          ims.forEach((im, i) => { if (im) g.drawImage(im, (i % 2) * 240, Math.floor(i / 2) * 240, 240, 240); });
          if (cv.toBlob) cv.toBlob((bl) => put(bl ? URL.createObjectURL(bl) : urls[0]), "image/webp", 0.85);
          else { let out = cv.toDataURL("image/webp", 0.85); if (!/^data:image\/webp/.test(out)) out = cv.toDataURL("image/jpeg", 0.85); put(out); }
        } catch (e) { put(urls[0]); }
      }, { timeout: 2000 }));
    }
    return urls[0] + tag;
  }
  const PALETTES = [["#3a1c0a", "#f2a541"], ["#13241f", "#7fc4c0"], ["#24161c", "#e8a0b0"], ["#1a1f3a", "#9fb4ff"], ["#2a2a1a", "#d9d27a"], ["#2c1a2e", "#c49af2"], ["#1d2a24", "#8fd19e"], ["#30201a", "#ef7a6a"]];
  NV.PALETTES = PALETTES;

  function artUrl(x, type) {
    if (!x) return "";
    if (type === "artist") return x.img || (x.art ? svgArt(x.art) : NV.asset(NV.hash(x.id || x.name || "a") % 2 ? "art_import2.webp" : "art_import1.webp"));
    if (type === "playlist") {
      if (x.cover) return x.cover;
      if (x.art) return svgArt(x.art);
      if (x.smart) return NV.asset("art_smart.webp");
      if (x.paletteSet) return playlistArt(x.palette || 0);
      const mos = mosaicFor(x); if (mos) return mos;
      return playlistArt(x.palette != null ? x.palette : NV.hash(x.id || x.title || "p"));
    }
    if (type === "album") return x.cover || svgArt(x.art);
    // track
    if (x.kind === "import") return x.cover || NV.asset(NV.hash(x.id) % 2 ? "art_import2.webp" : "art_import1.webp");
    const al = D().AL[x.albumId];
    return al ? artUrl(al, "album") : "";
  }
  function initials(n) { return String(n || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 3); }
  NV.artUrl = artUrl;
  NV.artFor = (t) => artUrl(t, "track");
  /* "Made for you" mixes: painted covers for the daily, discover and night mixes; a genre mix wears a cover from that genre */
  NV.mixArt = function (m) {
    const own = { daily: "mix_daily.webp", discover: "mix_discover.webp", night: "mix_night.webp" }[m.id];
    if (own) return NV.asset(own);
    if (m.id.startsWith("g-")) {
      const g = m.id.slice(2), al = D().albums.find((a) => a.cover && (a.genre === g || (g === "classical" && a.kind === "classic" && a.cat !== "open")));
      if (al) return al.cover;
    }
    return playlistArt(NV.hash(m.id));
  };
  NV.artEl = function (x, type, opts = {}) {
    const url = artUrl(x, type);
    const img = h("img", { src: url, alt: opts.alt || "", loading: opts.eager ? "eager" : "lazy", decoding: "async", width: opts.size || 300, height: opts.size || 300, draggable: "false" });
    img.addEventListener("error", () => {
      if (x.cat === "open" || (x.albumId && D().AL[x.albumId] && D().AL[x.albumId].cat === "open")) {
        // a VPN-only item keeps its card (empty frame + VPN label) so people in Iran still see it exists
        const vpn = x.vpn || (x.albumId && D().AL[x.albumId] && D().AL[x.albumId].vpn);
        if (vpn) { img.style.visibility = "hidden"; return; }
        const c = img.closest(".card"); if (c) { c.hidden = true; return; } }
      const fb = svgArt({ k: "rings", t: "", c1: "#2d2932", c2: "#8f877d" }); if (img.src !== fb) img.src = fb; }, { once: true });
    return h("div", { class: "art" + (opts.round ? " round" : "") + (opts.cls ? " " + opts.cls : "") }, img);
  };

  /* ---------- Atmosphere: palette from artwork ---------- */
  const palCache = new Map();
  NV.palette = function (url, spec) {
    if (spec && spec.c1) return Promise.resolve([hexRgb(spec.c2), hexRgb(spec.c1)]);
    if (!url) return Promise.resolve(null);
    if (palCache.has(url)) return palCache.get(url);
    const p = new Promise((res) => {
      const img = new Image();
      img.decoding = "async";
      if (/^https?:/.test(url)) img.crossOrigin = "anonymous";
      img.onload = () => smallBitmap(img, 32).then((bm) => { /* scaled down off the main thread first (PR 4a) */
        try {
          const c = document.createElement("canvas"); c.width = c.height = 32;
          const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bm, 0, 0, 32, 32);
          const d = x.getImageData(0, 0, 32, 32).data;
          /* 2026-12-29 (Ali: the player colour sometimes jumped to an unrelated green): the accent is the cover's dominant
             hue, not its single most saturated pixel. Pixels vote into 24 hue buckets, weighted by saturation and by how
             close they are to mid lightness; the winning bucket's pixels are averaged. One stray green pixel on a purple
             cover can no longer win. Grey covers (no bucket with real weight) use their average colour, slightly lifted. */
          const B = 24, w = new Float64Array(B), acc = Array.from({ length: B }, () => [0, 0, 0]);
          let avg = [0, 0, 0], n = 0;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (d[i + 3] < 128) continue;
            avg[0] += r; avg[1] += g; avg[2] += b; n++;
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, c = mx - mn;
            if (c < 18 || l < 22 || l > 240) continue;
            const s = c / (255 - Math.abs(mx + mn - 255) || 1), k = s * s * (1 - Math.abs(l - 140) / 160);
            let hh = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; hh = (hh * 60 + 360) % 360;
            const bi = Math.floor(hh / (360 / B)) % B; w[bi] += k; acc[bi][0] += r * k; acc[bi][1] += g * k; acc[bi][2] += b * k;
          }
          if (!n) { res(null); return; }
          avg = avg.map((v) => Math.round(v / n));
          let bi = 0; for (let i = 1; i < B; i++) if (w[i] + 0.5 * (w[(i + 1) % B] + w[(i + B - 1) % B]) > w[bi] + 0.5 * (w[(bi + 1) % B] + w[(bi + B - 1) % B])) bi = i;
          const tot = w.reduce((a, b) => a + b, 0);
          const best = w[bi] > 0.6 && w[bi] >= tot * 0.12 ? acc[bi].map((v) => Math.round(v / w[bi])) : avg.map((v) => Math.min(255, Math.round(v * 1.15 + 12)));
          res([best.join(", "), avg.join(", ")]);
        } catch (e) { res(null); }
      });
      img.onerror = () => res(null);
      img.src = url;
    });
    palCache.set(url, p);
    return p;
  };
  function hexRgb(hx) { const n = parseInt(hx.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(", "); }
  /* 2026-12-29: only the newest request for an element may paint it (a slow cover from the previous track used to land
     after the new one and recolour the player), and a cover whose colours cannot be read gets a steady colour from the
     drawn palettes, seeded by its address, instead of keeping the previous track's colour. */
  const tintSeq = new WeakMap();
  NV.tint = function (el, url, spec) {
    if (!el) return;
    const seq = (tintSeq.get(el) || 0) + 1; tintSeq.set(el, seq);
    NV.palette(url, spec).then((p) => {
      if (tintSeq.get(el) !== seq) return;
      if (!p) { if (!url) return; const P = NV.DRAWN || [["#2a1435", "#ff8fb8", "#ffd166"]], c = P[NV.hash(String(url)) % P.length]; p = [hexRgb(c[1]), hexRgb(c[0])]; }
      el.style.setProperty("--tint", p[0]); el.style.setProperty("--tint-2", p[1]);
    });
  };

  /* ---------- toasts ---------- */
  NV.toast = function (msg, opts = {}) {
    const host = document.getElementById("toasts");
    if (!host) return;
    /* one toast per key (default: its text): a repeat replaces the old one instead of stacking */
    const key = opts.key || msg;
    for (const old of [...host.children]) if (old._key === key) old.remove();
    const t = h("div", { class: "toast" + (opts.err ? " err" : ""), role: opts.err ? "alert" : "status" }, h("span", { text: msg }));
    t._key = key;
    if (opts.undo) t.appendChild(h("button", { type: "button", text: "Undo", onclick: () => { opts.undo(); t.remove(); } }));
    if (opts.action) t.appendChild(h("button", { type: "button", text: opts.action.label, onclick: () => { opts.action.fn(); t.remove(); } }));
    host.appendChild(t);
    while (host.children.length > 2) host.firstChild.remove();
    setTimeout(() => t.remove(), opts.ms || (opts.undo ? 6000 : 3800));
  };

  /* ---------- dialogs (focus-trapped) ---------- */
  /* Remove an overlay (.scrim) after a short exit animation; at once under reduced motion. */
  NV.dismiss = function (el) {
    if (!el || !el.parentNode || el.classList.contains("closing")) return;
    const still = document.documentElement.getAttribute("data-motion") === "reduce";
    if (still) { el.remove(); return; }
    el.classList.add("closing");
    const done = () => { clearTimeout(t); el.remove(); };
    const t = setTimeout(done, NV.motion.dur("medium1") + 80); /* exit is medium1; fallback if animationend is missed */
    el.addEventListener("animationend", (e) => { if (e.target === el) done(); });
  };
  NV.dialog = function ({ title, body, actions = [], onClose, label }) {
    const prev = document.activeElement;
    const box = h("div", { class: "dialog", role: "dialog", "aria-modal": "true", "aria-label": label || title });
    const scrim = h("div", { class: "scrim" }, box);
    if (title) box.appendChild(h("h2", { text: title }));
    if (body) box.appendChild(body);
    let closed = false;
    const close = (val) => { if (closed) return; closed = true; NV.dismiss(scrim); document.removeEventListener("keydown", key, true); if (prev && prev.focus) prev.focus(); onClose && onClose(val); };
    if (actions.length) box.appendChild(h("div", { class: "row-end" }, actions.map((a) => { const b = h("button", { type: "button", class: "btn" + (a.primary ? " btn-primary" : "") + (a.danger ? " btn-danger" : ""), text: a.label, onclick: (e) => { if (a.hold && e.detail > 0 && !b._held) return; if (a.onClick && a.onClick() === false) return; close(a.value); } }); if (a.hold) holdToConfirm(b); return b; })));
    function key(e) {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); }
      if (e.key === "Tab") {
        const f = [...box.querySelectorAll("button,a[href],input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    }
    document.addEventListener("keydown", key, true);
    scrim.addEventListener("mousedown", (e) => { if (e.target === scrim) close(); });
    document.body.appendChild(scrim);
    const first = box.querySelector("input,textarea,select") || box.querySelector(".btn-primary") || box.querySelector("button");
    if (first) setTimeout(() => first.focus(), 20);
    return close;
  };
  /* 2027-01-01 (Ali, issue 14): a destructive button that asks to be held: with a finger or mouse it must be held
     for HOLD_MS while a fill runs across it (transform only); letting go early cancels. Keyboard and screen-reader
     activation (Enter / Space, click detail 0) confirm at once, so the dialog stays fully accessible. */
  const HOLD_MS = 900;
  function holdToConfirm(b) {
    b.classList.add("nv-hold"); b.style.setProperty("--nv-hold-ms", HOLD_MS + "ms"); b.appendChild(h("span", { class: "nv-hold-fill", "aria-hidden": "true" }));
    let timer = null;
    const stop = () => { clearTimeout(timer); timer = null; b.classList.remove("nv-holding"); };
    b.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; b._held = false; b.classList.add("nv-holding"); timer = setTimeout(() => { timer = null; b._held = true; b.classList.remove("nv-holding"); b.click(); }, HOLD_MS); });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, () => { if (timer) stop(); }));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  NV.confirm = (title, text, ok = "Confirm", danger = true, opts = {}) => new Promise((res) => {
    const body = opts.hold ? h("div", {}, h("p", { class: "muted", text }), h("p", { class: "note", text: "Press and hold the button to confirm." })) : h("p", { class: "muted", text });
    NV.dialog({ title, body, actions: [{ label: "Cancel", value: false }, { label: ok, primary: !danger, danger, value: true, hold: !!opts.hold }], onClose: (v) => res(!!v) });
  });

  /* ---------- context menu ---------- */
  let menuEl = null, menuPrev = null, menuAnchor = null, shutBy = null, shutAt = 0;
  NV.closeMenu = function (quiet) { if (menuEl) { if (menuAnchor) { menuAnchor.setAttribute("aria-expanded", "false"); menuAnchor = null; } menuEl.remove(); menuEl = null; document.removeEventListener("keydown", menuKey, true); if (menuPrev && menuPrev.focus) menuPrev.focus({ preventScroll: true }); } };
  /* a menu is pinned to the button that opened it: when the page (or the Listening Room) scrolls, it closes
     instead of floating over the content as a fixed sheet */
  document.addEventListener("scroll", (e) => { if (menuEl && !(e.target instanceof Node && menuEl.contains(e.target))) NV.closeMenu(true); }, { capture: true, passive: true });
  function menuKey(e) {
    if (!menuEl) return;
    const items = [...menuEl.querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); NV.closeMenu(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === "Tab") { NV.closeMenu(); }
  }
  NV.menu = function (items, x, y, anchor) {
    const keepPrev = menuEl ? menuPrev : document.activeElement;
    NV.closeMenu(); menuPrev = keepPrev;
    menuEl = h("div", { class: "menu", role: "menu" });
    items.forEach((it) => {
      if (it === "-") return menuEl.appendChild(h("hr"));
      menuEl.appendChild(h("button", { type: "button", role: "menuitem", disabled: it.disabled, title: it.title, onclick: (e) => { e.stopPropagation(); if (it.sub) { NV.menu(it.sub(), x, y); return; } NV.closeMenu(); it.fn && it.fn(); } },
        it.icon ? icon(it.icon) : null, h("span", { text: it.label }), it.sub ? h("span", { class: "sub-ind", "aria-hidden": "true" }, icon("right")) : null));
    });
    document.body.appendChild(menuEl);
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
    /* opened from a button: drop below it, or flip above it when there is no room, so the menu never covers
       the button (a second tap on it then closes the menu); when neither side fits, the menu scrolls inside */
    if (anchor) {
      const below = innerHeight - anchor.bottom - 12, above = anchor.top - 12;
      if (r.height <= below || below >= above) { menuEl.style.maxHeight = Math.max(160, below) + "px"; menuEl.style.top = anchor.bottom + 4 + "px"; }
      else { const hgt = Math.min(r.height, above); menuEl.style.maxHeight = above + "px"; menuEl.style.top = anchor.top - 4 - hgt + "px"; }
    } else menuEl.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    document.addEventListener("keydown", menuKey, true);
    const f = menuEl.querySelector("button:not([disabled])"); if (f) f.focus();
  };
  /* a second tap on the button that opened a menu closes it (instead of closing and opening it again) */
  const outside = (e) => { if (!menuEl || menuEl.contains(e.target)) return;
    if (menuAnchor && menuAnchor.contains(e.target)) { shutBy = menuAnchor; shutAt = Date.now(); }
    NV.closeMenu(); };
  document.addEventListener(window.PointerEvent ? "pointerdown" : "mousedown", outside, true);
  window.addEventListener("resize", () => { if (!menuEl) return; if (Math.abs(innerWidth - (NV._menuW || innerWidth)) > 2) NV.closeMenu(); });
  NV.menuAt = (btn, items) => {
    if (shutBy === btn && Date.now() - shutAt < 700) { shutBy = null; return; }
    if (menuEl && menuAnchor === btn) { NV.closeMenu(); return; }
    const r = btn.getBoundingClientRect(); NV.menu(items, r.left, r.bottom + 4, r); menuAnchor = btn; NV._menuW = innerWidth;
    btn.setAttribute("aria-expanded", "true");
  };

  /* playlist picker submenu */
  NV.addToPlaylistItems = function (ids) {
    const pls = NV.store.playlists();
    return [
      { label: "New playlist…", icon: "plus", fn: () => NV.ui.newPlaylist(ids) },
      pls.length ? "-" : null,
      ...pls.map((p) => ({ label: p.title, icon: "list", fn: () => NV.ui.addToPlaylist(p.id, ids) })),
    ].filter(Boolean);
  };
  /* download the song itself (not just its artwork): classics from Wikimedia, NAVA sketches as the WAV rendered on
     this device, imports as the original file */
  NV.downloadTrack = async function (id) {
    { const t0 = NV.track(id); if (t0 && t0.source === "Audius") { NV.toast("This artist streams on Audius only; downloads aren't offered", { key: "dl" }); return; } }
    const t = NV.track(id); if (!t) return;
    const safe = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
    const base = safe((NV.artistName(t) ? NV.artistName(t) + " - " : "") + t.title) || "NAVA";
    NV.toast("Preparing download…", { key: "dl" });
    try {
      const src = t.kind === "gen" ? await NV.synth.get(t, { keep: true }) : await NV.player.sourceFor(t);
      /* a sketch render or an import is already a local object URL: save it through the link itself. fetch() of a
         blob: URL is refused by the page's CSP (connect-src has no blob:), which made these downloads always fail. */
      const local = /^blob:/.test(src.url);
      let blob = null;
      if (!local) { const res = await fetch(src.url); if (!res.ok) throw new Error("HTTP " + res.status); blob = await res.blob(); }
      let ext = t.kind === "gen" ? "wav" : t.kind === "import" ? ((t.fileName || "").match(/\.([a-z0-9]{2,5})$/i) || [])[1] : ((src.url.split("?")[0].match(/\.([a-z0-9]{2,5})$/i) || [])[1]);
      if (!ext) ext = ((blob && blob.type.split("/")[1]) || "audio").replace("mpeg", "mp3").replace("x-wav", "wav");
      const u = local ? src.url : URL.createObjectURL(blob), a = h("a", { href: u, download: base + "." + ext.toLowerCase() });
      document.body.appendChild(a); a.click(); a.remove();
      if (!local || src.obj) setTimeout(() => URL.revokeObjectURL(u), 60000); /* a sketch's URL belongs to the render cache */
      NV.toast("Download started", { key: "dl" });
    } catch (e) {
      if (t.kind === "classic" && t.src) { window.open(t.src, "_blank", "noopener"); NV.toast("Opened the audio file in a new tab", { key: "dl" }); }
      else NV.toast("Couldn't download this track", { key: "dl", err: true });
    }
  };
  NV.trackMenu = function (id, ctx = {}) {
    const t = NV.track(id); if (!t) return [];
    const liked = NV.store.has("likes", id);
    const items = [
      { label: "Play next", icon: "next", fn: () => { NV.player.playNext([id]); NV.toast("Playing next: " + t.title); } },
      { label: "Add to queue", icon: "queue", fn: () => { NV.player.addToQueue([id]); NV.toast("Added to queue"); } },
      { label: "Add to playlist", icon: "plus", sub: () => NV.addToPlaylistItems([id]) },
      { label: liked ? "Remove from Liked Songs" : "Save to Liked Songs", icon: "heart", fn: () => NV.ui.like(id) },
      t.source === "Audius" ? null : { label: "Download song", icon: "download", fn: () => NV.downloadTrack(id) },
      "-",
    ];
    if (t.artistId) items.push({ label: "Go to artist", icon: "user", fn: () => NV.go("#/artist/" + t.artistId) });
    if (t.albumId) items.push({ label: "Go to album", icon: "disc", fn: () => NV.go("#/album/" + t.albumId) });
    (NV.trackMenuExtras || []).forEach((f) => { const x = f(id); if (x) items.push(x); });
    items.push({ label: "Credits & licence", icon: "info", fn: () => NV.ui.credits(id) });
    if (t.cat === "open") items.push({ label: "Open on " + t.source, icon: "link", fn: () => window.open(t.page, "_blank", "noopener") });
    else if (t.kind === "classic") items.push({ label: "Open on Wikimedia Commons", icon: "link", fn: () => window.open(t.page, "_blank", "noopener") });
    if (t.kind === "import") items.push({ label: "Edit details…", icon: "edit", fn: () => NV.ui.editImport && NV.ui.editImport(id) });
    if (ctx.remove) items.push("-", { label: ctx.removeLabel || "Remove from this playlist", icon: "trash", fn: ctx.remove });
    return items.filter(Boolean);
  };

  /* ---------- track names ---------- */
  NV.artistName = (t) => { const a = t && D().A[t.artistId]; return a ? a.name : (t && t.artist) || "Unknown artist"; };
  NV.albumTitle = (t) => { const a = t && D().AL[t.albumId]; return a ? a.title : (t && t.album) || ""; };
  /* 2026-12-13: tracks that stream from hosts filtered in Iran (copyrighted Audius tracks we may not copy) */
  /* the visible "VPN" is hidden from screen readers; they hear the full sentence (aria-label is not allowed on a plain span) */
  NV.vpnBadge = (inline) => h("span", { class: "vpn-badge" + (inline ? " inline" : ""), title: "Needs a VPN in Iran" }, h("span", { "aria-hidden": "true", text: "VPN" }), h("span", { class: "nv-vh", text: "Needs a VPN in Iran" }));
  /* One helper for every renderer: a 12 px globe-with-slash icon in compact places (rows, bars, tiles), the "VPN"
     pill only on big cards and headers (opts.pill). Returns null when the track plays without a VPN. */
  NV.needsVpn = (t) => !!(t && (t.vpn || (t.albumId && D().AL[t.albumId] && D().AL[t.albumId].vpn)));
  NV.trackFlags = function (t, opts = {}) {
    if (!NV.needsVpn(t)) return null;
    if (opts.pill) return NV.vpnBadge(opts.inline);
    const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("width", "12"); s.setAttribute("height", "12"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    [["circle", { cx: 8, cy: 8, r: 6.2 }], ["path", { d: "M1.8 8h12.4M8 1.8c-2.2 2.4-2.2 10 0 12.4M8 1.8c2.2 2.4 2.2 10 0 12.4" }], ["path", { d: "M2.5 2.5l11 11", "stroke-width": 2 }]]
      .forEach(([tag, a]) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); s.appendChild(e); });
    return h("span", { class: "vpn-ico", role: "img", title: "Needs a VPN in Iran", "aria-label": "Needs a VPN in Iran" }, s);
  };
  /* a track the source keeps all rights to (Audius "All rights reserved" / Audius terms) is always marked, even with
     licence badges off: it streams from the artist's own Audius page through the official API and is never copied */
  NV.isRestricted = (t) => !!(t && t.cat === "open" && (t.licenceKind ? t.licenceKind === "restricted" : !NV.isOpenLic(t.licence)));
  NV.licenceBadge = function (t, opts = {}) {
    if (NV.isRestricted(t)) { const why = /Open Music License/.test(t.licence || "") ? "The artist keeps all rights. Streams from their Audius page under the Audius Open Music License; NAVA does not copy it." : "All rights reserved by the artist. Streams from their Audius page through Audius' official API; NAVA does not copy it.";
      return h("span", { class: "badge rr", title: why }, h("span", { "aria-hidden": "true", text: opts.long ? "© All rights reserved" : "©" }), h("span", { class: "nv-vh", text: opts.long ? why : "All rights reserved" })); }
    if (!NV.store.pref("licenceBadges")) return null;
    if (t.cat === "open") return h("span", { class: "badge cc", title: t.licence, text: /^CC/.test(t.licence) ? t.licence : t.source });
    if (t.kind === "classic") return h("span", { class: "badge cc", title: t.licence, text: /CC/.test(t.licence) ? t.licence.replace("CC ", "CC ") : "PD" });
    if (t.kind === "gen") return h("span", { class: "badge gen", title: "NAVA generative sketch — original audio rendered on your device", text: "Sketch" });
    if (t.kind === "import") return h("span", { class: "badge", title: "Imported file — stays on this device", text: "Local" });
    return null;
  };

  /* ---------- provenance (2026-12-16): licence, attribution and how the file was copied, for every open track ----------
     ND tracks are copied byte for byte; the others say they were transcoded to 64 kbps MP3; NC tracks are marked. */
  const SRC_PAGE = { "Wikimedia Commons": "Source page on Wikimedia Commons", "Internet Archive": "Source page on Internet Archive", Incompetech: "Source page on Incompetech",
    ccMixter: "Source page on ccMixter", Jamendo: "Source page on Jamendo", Audius: "Source page on Audius" };
  NV.provenance = function (t) {
    if (!t || t.kind === "gen" || t.kind === "import") return [];
    const a = (href, text) => h("a", { href, target: "_blank", rel: "noopener", text, style: { textDecoration: "underline" } });
    const rows = [];
    rows.push(h("p", null, h("strong", { text: "Licence: " }), h("span", { translate: "no", text: t.licence || "—" }), t.licenceUrl ? [" · ", a(t.licenceUrl, "Licence text")] : null));
    if (t.nc || /-NC\b/.test(t.licence || "")) rows.push(h("p", { class: "nv-nc" }, h("strong", { text: "Non-commercial: " }), "Personal, non-commercial listening only."));
    if (t.attribution) rows.push(h("p", null, h("strong", { text: "Attribution: " }), h("bdi", { translate: "no", text: t.attribution })));
    const copied = t.shard || t.rel || (t.alt && t.alt.length && /github\.io\//.test(t.src || ""));
    /* the shard manifest says how each file was made; Jamendo copies (tools/mirror_audio.py) are byte for byte when ND, else 64 kbps */
    const nd = t.nd || /-ND\b/.test(t.licence || "");
    if (copied) rows.push(h("p", null, h("strong", { text: "Audio file: " }), t.modified ? "Copy transcoded to 64 kbps MP3." : nd ? "Byte-identical copy of the original (no derivatives allowed)." : t.source === "Jamendo" ? "Copy transcoded to 64 kbps MP3." : "Copy of the original file."));
    (t.credits || []).forEach((c) => rows.push(h("p", { dir: "auto", translate: "no", text: c })));
    const src = t.kind === "classic" && t.cat !== "open" ? "Wikimedia Commons" : t.source;
    if (t.page) rows.push(h("p", null, a(t.page, SRC_PAGE[src] || "Source page")));
    return rows;
  };

  /* ---------- track list ---------- */
  NV.trackList = function (ids, opts = {}) {
    const showAlb = opts.album !== false;
    const wrap = h("div", { class: "tracks", role: "list", "aria-label": opts.label || "Tracks" });
    if (opts.header !== false && !opts.handles) wrap.appendChild(h("div", { class: "thead" + (showAlb ? "" : " noalb"), "aria-hidden": "true" }, opts.handles ? h("span") : null, h("span", { text: "#", style: { textAlign: "center" } }), h("span", { text: "Title" }), showAlb ? h("span", { class: "alb", text: "Album" }) : null, h("span", { style: { textAlign: "right" } }, icon("clock")), h("span")));
    const play = (i) => { const t = NV.track(ids[i]); if (NV.player.errors[ids[i]]) delete NV.player.errors[ids[i]]; opts.onPlay ? opts.onPlay(i) : NV.player.playList(ids, i, opts.ctx || {}); };
    const rows = ids.map((id, i) => {
      const t = NV.track(id); if (!t) return null;
      const likeBtn = NV.iconBtn("heart", "Like " + t.title, (e) => { e.stopPropagation(); NV.ui.like(id); }, { cls: "sm like" + (NV.store.has("likes", id) ? " liked" : ""), attrs: { "aria-pressed": String(NV.store.has("likes", id)), "data-like": id } });
      const moreBtn = NV.iconBtn("more", "More options for " + t.title, (e) => { e.stopPropagation(); NV.menuAt(e.currentTarget, NV.trackMenu(id, opts.menuCtx ? opts.menuCtx(i) : {})); }, { cls: "sm" });
      const by = h("span", { class: "s" }, NV.trackFlags(t), NV.licenceBadge(t), opts.showArtist === false ? null : (t.artistId ? h("a", { href: "#/artist/" + t.artistId, text: NV.artistName(t), onclick: (e) => e.stopPropagation() }) : h("span", { text: NV.artistName(t) })));
      const row = h("div", { class: "trow" + (showAlb ? "" : " noalb") + (opts.handles ? " with-handle" : ""), role: "listitem", tabindex: "0", "data-id": id, "data-i": i, "aria-label": `${t.title} by ${NV.artistName(t)}`,
        ondblclick: (e) => { if (e.target.closest("button,a,input,[role=button]")) return; play(i); },
        onkeydown: (e) => {
          if (e.target !== row) return;
          if (e.key === "Enter") { e.preventDefault(); play(i); }
          if (e.key === "ArrowDown") { e.preventDefault(); const n = row.nextElementSibling; n && n.focus(); }
          if (e.key === "ArrowUp") { e.preventDefault(); const p = row.previousElementSibling; p && p.classList.contains("trow") && p.focus(); }
          if (opts.onMove && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); opts.onMove(i, e.key === "ArrowUp" ? i - 1 : i + 1, true); }
        },
        oncontextmenu: (e) => { e.preventDefault(); NV.menu(NV.trackMenu(id, opts.menuCtx ? opts.menuCtx(i) : {}), e.clientX, e.clientY); },
        onclick: (e) => { if (matchMedia("(max-width: 699px)").matches && !e.target.closest("button,a")) play(i); },
      },
        opts.handles ? h("span", { class: "handle", title: "Drag to reorder (or Alt+↑/↓)", "aria-hidden": "true" }, icon("drag")) : null,
        h("div", { class: "n" }, h("span", { class: "num", text: String(i + 1 + (opts.start || 0)) }), h("button", { class: "pb icon-btn sm", type: "button", "aria-label": "Play " + t.title, "data-play-track": id, onclick: (e) => { e.stopPropagation(); if (NV.player.cur === id && NV.player.isPlaying()) NV.player.pause(); else if (NV.player.cur === id) NV.player.play(); else play(i); } }, icon("play"))),
        h("div", { class: "main-c" }, opts.art === false ? null : NV.coverPlay(NV.artEl(t, "track", { size: 40 }), id, () => play(i)), h("div", { class: "tt" }, h("span", { class: "t", text: t.title }), by)),
        showAlb ? h("div", { class: "alb" }, t.albumId ? h("a", { href: "#/album/" + t.albumId, text: NV.albumTitle(t), onclick: (e) => e.stopPropagation() }) : h("span", { text: t.album || "Imported" })) : null,
        h("div", { class: "d", "data-dur": id, text: NV.fmt(NV.player.durationOf(id) || NaN) }),
        h("div", { class: "acts" }, opts.handles ? [NV.iconBtn("up", "Move up", (e) => { e.stopPropagation(); opts.onMove(i, i - 1, true); }, { cls: "sm" })] : null, likeBtn, moreBtn));
      if (opts.handles) {
        row.draggable = true;
        row.addEventListener("dragstart", (e) => { row.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); });
        row.addEventListener("dragend", () => row.classList.remove("dragging"));
        row.addEventListener("dragover", (e) => { e.preventDefault(); const r = row.getBoundingClientRect(); const after = e.clientY > r.top + r.height / 2; row.classList.toggle("drop-after", after); row.classList.toggle("drop-before", !after); });
        row.addEventListener("dragleave", () => row.classList.remove("drop-after", "drop-before"));
        row.addEventListener("drop", (e) => { e.preventDefault(); const from = +e.dataTransfer.getData("text/plain"); const after = row.classList.contains("drop-after"); row.classList.remove("drop-after", "drop-before"); let to = i + (after ? 1 : 0); if (from < to) to--; if (from !== to) opts.onMove(from, to); });
      }
      return row;
    }).filter(Boolean);
    // chunked rendering for long lists
    const first = rows.slice(0, 80); first.forEach((r) => wrap.appendChild(r));
    let k = 80; const more = () => { if (k >= rows.length) return; rows.slice(k, k + 80).forEach((r) => wrap.appendChild(r)); k += 80; setTimeout(more, 16); };
    if (rows.length > 80) setTimeout(more, 16);
    setTimeout(() => NV.ui && NV.ui.markPlaying && NV.ui.markPlaying(), 0);
    return wrap;
  };


  /* 2026-12-12: a track's cover is a play control everywhere. Tapping it plays that song (or keeps it
     playing when it is already the current one) and brings up the player: the full Listening Room on
     phones, the Now playing panel on wider screens. opts.open === false only plays (queue rows). */
  NV.openPlayer = function () {
    const ui = NV.ui; if (!ui || !NV.player.cur) return;
    if (document.documentElement.classList.contains("room-open")) return;
    if (matchMedia("(max-width: 699px)").matches) ui.openRoom();
    else { const app = document.getElementById("app"); const pn = document.getElementById("panel");
      const onNow = app.classList.contains("panel-open") && pn && pn.querySelector('.seg button[aria-pressed="true"]') && /now|پخش/i.test(pn.querySelector('.seg button[aria-pressed="true"]').textContent);
      if (!onNow) ui.togglePanel("now"); }
  };
  NV.coverPlay = function (art, id, playFn, opts = {}) {
    if (!art) return art;
    art.classList.add("cover-play");
    art.setAttribute("role", "button"); art.setAttribute("tabindex", "0");
    const t = NV.track(id); art.setAttribute("aria-label", "Play " + (t ? t.title : ""));
    const go = (e) => {
      e.preventDefault(); e.stopPropagation();
      const P = NV.player;
      if (P.cur === id) { if (!P.isPlaying() && P.state !== "loading" && P.state !== "rendering") P.play(); }
      else { if (P.errors && P.errors[id]) delete P.errors[id]; playFn(); }
      if (opts.open !== false) setTimeout(NV.openPlayer, 0);
    };
    art.addEventListener("click", go);
    art.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
    return art;
  };

  /* card */
  NV.card = function ({ href, title, sub, art, round, onPlay, why, track, vpn, badge }) {
    return h("div", { class: "card" + (track && onPlay ? " trk" : "") },
      h("div", { class: "art-wrap" }, (() => { const a = h("div", { class: "art" + (round ? " round" : "") }, h("img", { src: art, alt: "", loading: "lazy", decoding: "async", width: 300, height: 300, onerror: /^https?:/.test(art || "") ? (e) => { if (vpn) { e.currentTarget.style.visibility = "hidden"; return; } const c = e.currentTarget.closest(".card"); if (c) c.hidden = true; } : null })); return track && onPlay ? NV.coverPlay(a, track, onPlay, { open: false }) : a; })(),
        vpn ? NV.vpnBadge() : null,
        onPlay ? h("button", { class: "play-fab hover-play", type: "button", "aria-label": "Play " + title, "data-play-track": track || null, "data-play-ctx": track ? null : href, onclick: (e) => { e.preventDefault(); onPlay(); } }, icon("play")) : null),
      badge || null,
      h("a", { class: "t cover-link", href, text: title }),
      sub ? h("p", { class: "s", text: sub }) : null,
      why ? h("button", { class: "why-btn", type: "button", onclick: why }, h("span", { text: "Why this?" })) : null);
  };
})();

/* 2026-12-16 (prompt 02 #2): desktop card hover shadow tinted from the card's own cover. The colour is read once,
   on the first hover of a card, from the cover already on screen (same-origin covers only, so no extra download;
   others keep the accent shadow); NV.palette caches per image. Nothing animates but the existing opacity fade. */
(function () {
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  document.addEventListener("pointerover", (e) => {
    if (!fine.matches || !NV.palette) return;
    const card = e.target.closest && e.target.closest(".card");
    if (!card || card.dataset.tint) return;
    card.dataset.tint = "1";
    const img = card.querySelector(".art img"), src = img && (img.currentSrc || img.src);
    if (!src || new URL(src, location.href).origin !== location.origin) return;
    NV.palette(src).then((p) => { if (p) card.style.setProperty("--card-tint", p[0]); });
  }, { passive: true });
})();

/* 2026-12-12: a shelf only shows the sideways-drag cursor when it really has more to scroll */
(function () {
  /* 2026-12-17 (PR motion): layout reads are batched. NV.measure(job) queues a job that only READS layout and
     returns a function that WRITES; once per frame every read runs first, then every write, so N shelves cost at most one
     layout instead of N (read, write, read, write... forced a fresh layout for each). A shelf is measured when its
     ResizeObserver reports it (after the browser's own layout), never in the page swap, and a shelf that is still
     off screen inside a content-visibility section is not forced to lay out early. */
  const jobs = new Set(); let raf = 0;
  const flush = () => { raf = 0; const run = [...jobs]; jobs.clear(); const w = run.map((j) => { try { return j(); } catch (e) { return null; } }); w.forEach((f) => { if (typeof f === "function") try { f(); } catch (e) {} }); };
  /* jobs run just after the next frame has been drawn (rAF, then a task), when the browser's own layout is fresh,
     so the reads cost nothing; a read inside rAF right after a row was filled forced a layout of its own */
  NV.measure = (job) => { jobs.add(job); if (!raf) raf = requestAnimationFrame(() => setTimeout(flush, 0)); };
  const job = (el) => el._nvMarkJob || (el._nvMarkJob = () => { if (!el.isConnected) return null; const on = el.scrollWidth - el.clientWidth > 4; return () => el.classList.toggle("can-scroll", on); });
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver((es) => es.forEach((e) => NV.measure(job(e.target)))) : null;
  NV.markScroll = (el) => el && NV.measure(job(el));
  NV.watchScroll = function (el) { if (!el) return; if (ro) ro.observe(el); else NV.markScroll(el); el.addEventListener("error", () => NV.markScroll(el), true); }; /* only a failed cover (its card hides) can change the width; jobs are de-duplicated per frame */
})();
