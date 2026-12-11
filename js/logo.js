/* NAVA — brand: the single source of truth for the logo.
   Mark: a rounded-square badge holding an "N" drawn as ONE continuous rounded stroke — up the left stem, over a
   crest, down a steep wave diagonal, through a trough and up the right stem — i.e. one period of a sound wave
   ("Nava", نوا, is Persian for melody / voice). A single dot floats over the trough, so the N's lower-right half
   is literally «ن» (bowl + dot) — and the dot doubles as a note head. The stroke is point-symmetric about the centre (24, 24) with vertical tangents at both
   stems, so it reads as crafted rather than hand-wobbled. A heavier, larger cut is used at 24 px and below.
   Wordmark: N·A·V·A as monoline strokes; its N is the same wave, and each A's crossbar is replaced by a dot. The same path strings feed the inline SVG (NV.logo.svg / .word / .lockup), the canvas renderer
   (NV.logo.draw / .drawWord, used by the Share card) and the PNG apple-touch-icon made at runtime.
   Colours come from CSS custom properties (--logo-a, --logo-b, --logo-ink; see css/themes.css), so the mark follows
   each section's accent and turns monochrome in Paper and high-contrast modes.
   index.html carries static copies of this geometry for the favicon and the pre-JS splash (they must paint before JS);
   keep them in sync with GEOM below. */
(function () {
  const NV = (window.NV = window.NV || {});
  const NS = "http://www.w3.org/2000/svg";

  /* ---------- geometry (viewBox 0 0 48 48 for the mark, 0 0 66 20 for the wordmark) ---------- */
  const GEOM = {
    badge: { x: 1, y: 1, w: 46, h: 46, r: 13 },
    // full size: one stroke, stems at x 12.5 / 35.5, point-symmetric wave; the dot floats over the trough («ن»)
    full: { sw: 4.8, wave: "M12.5 35V21C12.5 11 23.4 11 24 24C24.6 37 35.5 37 35.5 27V13", dot: [29.2, 15, 2.8] },
    // small sizes (favicon, 16–24 px): heavier stroke, wider glyph so the dot keeps its gap from the strokes
    small: { sw: 5.6, wave: "M11.5 36V20C11.5 9.5 23.6 9.5 24 24C24.4 38.5 36.5 38.5 36.5 28V12", dot: [29.8, 13.8, 2.9] },
    word: {
      w: 68, h: 20, sw: 2.7,
      strokes: ["M2 18V7.5C2 1.5 6.7 1.5 7.5 10C8.3 18.5 13 18.5 13 12.5V2", "M18 18L24.5 2L31 18", "M35 2L41.5 18L48 2", "M52.5 18L59 2L65.5 18"],
      dots: [[24.5, 13], [59, 13]], dotR: 1.8,
    },
  };
  const AMBER = { a: "#f5a524", b: "#e2673c", ink: "#1b1006" };
  let uid = 0;

  function el(tag, attrs) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }

  /* Static SVG markup string. colors: fixed colours (for data URIs, where CSS variables do not apply). */
  function markup(size, opts = {}) {
    const simple = opts.simple != null ? opts.simple : size <= 24;
    const g = simple ? GEOM.small : GEOM.full, b = GEOM.badge, id = "nvlg" + ++uid;
    const c = opts.colors;
    const stopA = c ? `stop-color="${c.a}"` : `class="nv-la" stop-color="${AMBER.a}"`;
    const stopB = c ? `stop-color="${c.b}"` : `class="nv-lb" stop-color="${AMBER.b}"`;
    const ink = c ? `stroke="${c.ink}"` : `class="nv-lk" stroke="${AMBER.ink}"`;
    const dotFill = c ? `fill="${c.ink}"` : `class="nv-note" fill="${AMBER.ink}"`;
    const gloss = simple ? "" : `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="url(#${id}h)"/><rect x="${b.x + 0.5}" y="${b.y + 0.5}" width="${b.w - 1}" height="${b.h - 1}" rx="${b.r - 0.5}" fill="none" stroke="#fff" stroke-opacity=".14"/>`;
    const glossDef = simple ? "" : `<radialGradient id="${id}h" cx=".3" cy=".18" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
    return `<svg xmlns="${NS}" viewBox="0 0 48 48" width="${size}" height="${size}"${c ? "" : ` class="nv-logo${opts.cls ? " " + opts.cls : ""}" aria-hidden="true" focusable="false"`}>` +
      `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" ${stopA}/><stop offset="1" ${stopB}/></linearGradient>${glossDef}</defs>` +
      `<rect class="nv-lbadge" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="url(#${id})"/>${gloss}` +
      `<path class="nv-wave" d="${g.wave}" pathLength="1" fill="none" ${ink} stroke-width="${g.sw}" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle ${dotFill} cx="${g.dot[0]}" cy="${g.dot[1]}" r="${g.dot[2]}"/></svg>`;
  }

  /* The mark as a live, theme-following SVG element. */
  function svg(size, opts) {
    const tpl = document.createElement("template");
    tpl.innerHTML = markup(size || 32, Object.assign({}, opts, { colors: null })); // static, trusted markup
    return tpl.content.firstChild;
  }

  /* The wordmark as an SVG element; letters take currentColor, the A dots take the mark's accent. */
  function word(height, opts = {}) {
    const w = GEOM.word, hh = height || 18, s = el("svg", { viewBox: `0 0 ${w.w} ${w.h}`, width: String(Math.round((hh * w.w) / w.h)), height: String(hh), class: "nv-word" + (opts.cls ? " " + opts.cls : ""), "aria-hidden": "true", focusable: "false" });
    const g = el("g", { class: "nv-word-en", fill: "none", stroke: "currentColor", "stroke-width": String(w.sw), "stroke-linecap": "round", "stroke-linejoin": "round" });
    w.strokes.forEach((d) => g.appendChild(el("path", { d })));
    s.appendChild(g);
    w.dots.forEach(([cx, cy]) => g.appendChild(el("circle", { class: "nv-dot", cx: String(cx), cy: String(cy), r: String(w.dotR), fill: AMBER.a, stroke: "none" })));
    /* Persian wordmark «نوا»: shown instead of the strokes when the interface is in Persian (css/rtl.css);
       it sits against the mark, which is on its right in right-to-left layouts */
    const fa = el("text", { class: "nv-word-fa", x: String(w.w), y: "17", "font-size": "22", "text-anchor": "start", direction: "rtl", fill: "currentColor" });
    fa.textContent = "نوا";
    s.appendChild(fa);
    return s;
  }

  /* Mark + wordmark, both decorative; the caller's link or region carries the name "NAVA". */
  function lockup(size, opts = {}) {
    const wrap = document.createElement("span");
    wrap.className = "nv-lockup" + (opts.cls ? " " + opts.cls : "");
    wrap.append(svg(size), word(Math.round(size * 0.5), { cls: opts.wordCls || "" }));
    return wrap;
  }

  /* Favicon-style data URI with fixed colours. */
  const dataURI = (size, colors) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup(size || 64, { colors: colors || AMBER, simple: (size || 64) <= 24 }));

  /* ---------- canvas ---------- */
  function p2d(d) { try { return new Path2D(d); } catch (e) { return null; } }
  function rrect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  /* Draws the mark at (X, Y), size px square. colors: { a, b, ink } as CSS colour strings; bleed: square (unrounded) badge. */
  function draw(x, X, Y, size, colors = AMBER, bleed = false) {
    const g = size <= 24 ? GEOM.small : GEOM.full, b = GEOM.badge, k = size / 48;
    x.save(); x.translate(X, Y); x.scale(k, k);
    const grad = x.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    grad.addColorStop(0, colors.a); grad.addColorStop(1, colors.b || colors.a);
    rrect(x, b.x, b.y, b.w, b.h, bleed ? 0.01 : b.r); x.fillStyle = grad; x.fill(); /* bleed: square tile, the OS rounds it */
    if (size > 24) {
      const gl = x.createRadialGradient(b.x + b.w * 0.3, b.y + b.h * 0.18, 0, b.x + b.w * 0.3, b.y + b.h * 0.18, b.w * 0.75);
      gl.addColorStop(0, "rgba(255,255,255,0.26)"); gl.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gl; x.fill();
    }
    x.strokeStyle = colors.ink; x.lineWidth = g.sw; x.lineCap = "round"; x.lineJoin = "round";
    const p = p2d(g.wave); if (p) x.stroke(p);
    x.fillStyle = colors.ink; x.beginPath(); x.arc(g.dot[0], g.dot[1], g.dot[2], 0, Math.PI * 2); x.fill();
    x.restore();
  }
  /* Draws the wordmark with its top-left at (X, Y), height px tall. Returns the drawn width. */
  function drawWord(x, X, Y, height, color, dotColor) {
    const w = GEOM.word, k = height / w.h;
    if (NV.isFa && NV.isFa()) {
      x.save(); x.fillStyle = color; x.font = `800 ${Math.round(height * 1.15)}px Vazirmatn, sans-serif`; x.textBaseline = "alphabetic"; x.direction = "rtl"; x.textAlign = "left";
      const tw = x.measureText("نوا").width; x.fillText("نوا", X, Y + height * 0.88); x.restore();
      return tw;
    }
    x.save(); x.translate(X, Y); x.scale(k, k);
    x.strokeStyle = color; x.lineWidth = w.sw; x.lineCap = "round"; x.lineJoin = "round";
    w.strokes.forEach((d) => { const p = p2d(d); if (p) x.stroke(p); });
    x.fillStyle = dotColor || color;
    w.dots.forEach(([cx, cy]) => { x.beginPath(); x.arc(cx, cy, w.dotR, 0, Math.PI * 2); x.fill(); });
    x.restore();
    return w.w * k;
  }
  /* Dark or light glyph ink for a badge colour given as "r, g, b" or "rgb(r,g,b)". */
  function inkFor(rgb) {
    const m = String(rgb).match(/\d+(\.\d+)?/g) || [245, 165, 36];
    const [r, g, b] = m.slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.22 ? "#14100a" : "#f7f2ea";
  }

  NV.logo = { GEOM, AMBER, markup, svg, word, lockup, dataURI, draw, drawWord, inkFor };

  /* ---------- mount: fill every [data-nv-logo] slot in the static shell ---------- */
  function mount(root) {
    (root || document).querySelectorAll("[data-nv-logo]").forEach((slot) => {
      if (slot.firstChild) return;
      const kind = slot.getAttribute("data-nv-logo"), size = +slot.getAttribute("data-size") || 28;
      slot.appendChild(kind === "word" ? word(size) : svg(size));
    });
  }
  NV.logo.mount = mount;
  mount();

  /* apple-touch-icon: iOS ignores SVG icons, so draw a 180 px PNG once (a data URI, no file). */
  try {
    const link = document.querySelector('link[rel="apple-touch-icon"]');
    if (link) {
      const c = document.createElement("canvas"); c.width = c.height = 180;
      const x = c.getContext("2d");
      // iOS rounds the corners itself, so the badge fills the tile edge to edge (badge spans 46/48 of the mark)
      if (x) { x.fillStyle = AMBER.a; x.fillRect(0, 0, 180, 180); const s = (180 * 48) / 46; draw(x, -s / 48, -s / 48, s, AMBER, true); link.href = c.toDataURL("image/png"); }
    }
  } catch (e) { /* the SVG favicon still stands in */ }

  /* html.nv-playing while audio plays: the note dot gently bobs (CSS, transform only; off under reduced motion). */
  function onState() { const p = NV.player; document.documentElement.classList.toggle("nv-playing", !!(p && p.isPlaying && p.isPlaying())); }
  if (NV.bus && NV.bus.on) NV.bus.on("state", onState);
  else document.addEventListener("DOMContentLoaded", () => { if (NV.bus && NV.bus.on) NV.bus.on("state", onState); });
})();
