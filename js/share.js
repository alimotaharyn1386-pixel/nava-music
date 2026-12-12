/* NAVA — Share card: a 1080×1350 PNG drawn on a canvas from the track's artwork, title, artist, licence badge,
   waveform peaks and the artwork/section tint. Poster and Minimal styles; Download PNG; Web Share with files when supported.
   Nothing touches the network: artwork comes from the app's own (inlined) images. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const W = 1080, H = 1350;
  const STYLES = [["poster", "Poster"], ["minimal", "Minimal"]];

  const cssVar = (n, el) => getComputedStyle(el || document.body).getPropertyValue(n).trim();
  function badgeText(t) {
    if (t.kind === "classic") return /CC/.test(t.licence || "") ? t.licence : "Public domain";
    if (t.kind === "gen") return "NAVA sketch · original audio";
    if (t.kind === "import") return "Local file";
    return "";
  }
  function loadImg(url) {
    return new Promise((res) => {
      if (!url) return res(null);
      const im = new Image(); im.decoding = "async";
      im.onload = () => res(im); im.onerror = () => res(null); im.src = url;
    });
  }
  async function colours(t, url) {
    const al = NV.data.AL[t.albumId];
    let p = null; try { p = await NV.palette(url, al && al.art); } catch (e) {}
    const sec = [cssVar("--a1"), cssVar("--a2")].map((s) => s || "245, 165, 36");
    return p ? [p[0], p[1]] : sec;
  }
  function wrap(x, text, maxW, maxLines) {
    const words = String(text).split(/\s+/), lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? cur + " " + w : w;
      if (x.measureText(test).width <= maxW || !cur) cur = test; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { const keep = lines.slice(0, maxLines); let last = keep[maxLines - 1]; while (last && x.measureText(last + "…").width > maxW) last = last.slice(0, -1); keep[maxLines - 1] = last + "…"; return keep; }
    return lines;
  }
  function rrect(x, X, Y, w, hh, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + hh, r); x.arcTo(X + w, Y + hh, X, Y + hh, r); x.arcTo(X, Y + hh, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function wave(x, peaks, X, Y, w, hh, col, n) {
    x.fillStyle = col;
    const bw = w / n;
    for (let i = 0; i < n; i++) {
      const v = peaks ? peaks[Math.floor((i / n) * peaks.length)] || 0 : 0.5 + 0.35 * Math.sin(i * 0.37) * Math.sin(i * 0.11);
      const bh = Math.max(4, v * hh);
      rrect(x, X + i * bw + bw * 0.2, Y + (hh - bh) / 2, Math.max(2, bw * 0.6), bh, Math.min(3, bw * 0.3)); x.fill();
    }
  }

  /* ---------- render ---------- */
  async function render(canvas, id, style) {
    const t = NV.track(id); if (!t) throw new Error("No track");
    canvas.width = W; canvas.height = H;
    const x = canvas.getContext("2d");
    const url = NV.artFor(t);
    const [img, [c1, c2]] = await Promise.all([loadImg(url), colours(t, url)]);
    const serif = cssVar("--serif") || "Georgia, serif", sans = cssVar("--sans") || "system-ui, sans-serif";
    const title = t.title, artist = NV.artistName(t), badge = badgeText(t), peaks = P().peaks(id);
    const poster = style !== "minimal";

    // background
    if (poster) {
      const g = x.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, `rgb(${c1})`); g.addColorStop(0.55, `rgb(${c2})`); g.addColorStop(1, "#0b0a0e");
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      const r = x.createRadialGradient(W * 0.8, H * 0.15, 0, W * 0.8, H * 0.15, W * 0.9);
      r.addColorStop(0, `rgba(${c1},0.55)`); r.addColorStop(1, `rgba(${c1},0)`);
      x.fillStyle = r; x.fillRect(0, 0, W, H);
      x.fillStyle = "rgba(0,0,0,0.28)"; x.fillRect(0, 0, W, H);
    } else {
      x.fillStyle = "#0e0d12"; x.fillRect(0, 0, W, H);
      const g = x.createLinearGradient(0, H, W, 0);
      g.addColorStop(0, `rgba(${c1},0.22)`); g.addColorStop(1, `rgba(${c2},0.04)`);
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }

    // artwork
    const S = poster ? 800 : 600, AX = (W - S) / 2, AY = poster ? 110 : 150;
    x.save();
    x.shadowColor = "rgba(0,0,0,0.55)"; x.shadowBlur = poster ? 80 : 40; x.shadowOffsetY = poster ? 30 : 16;
    rrect(x, AX, AY, S, S, poster ? 28 : 12); x.fillStyle = `rgb(${c2})`; x.fill();
    x.restore();
    x.save(); rrect(x, AX, AY, S, S, poster ? 28 : 12); x.clip();
    if (img) x.drawImage(img, AX, AY, S, S);
    else { const g = x.createLinearGradient(AX, AY, AX + S, AY + S); g.addColorStop(0, `rgb(${c1})`); g.addColorStop(1, "#15131a"); x.fillStyle = g; x.fillRect(AX, AY, S, S); }
    x.restore();

    // text
    const ink = "#f3eee6", ink2 = "rgba(243,238,230,0.74)";
    const L = poster ? 140 : AX, maxW = W - L * 2;
    let y = AY + S + (poster ? 92 : 110);
    x.textBaseline = "alphabetic"; x.textAlign = poster ? "center" : "left";
    const tx = poster ? W / 2 : L;
    x.fillStyle = ink; x.font = `${poster ? 600 : 500} ${poster ? 64 : 56}px ${serif}`;
    const lines = wrap(x, title, poster ? W - 160 : maxW, 2);
    lines.forEach((ln, i) => x.fillText(ln, tx, y + i * (poster ? 72 : 64)));
    y += (lines.length - 1) * (poster ? 72 : 64) + (poster ? 56 : 54);
    x.fillStyle = ink2; x.font = `400 ${poster ? 36 : 34}px ${sans}`;
    x.fillText(wrap(x, artist, maxW, 1)[0], tx, y);

    // licence badge
    if (badge) {
      x.font = `600 24px ${sans}`;
      const bw = x.measureText(badge).width + 40, bh = 46;
      const bx = poster ? (W - bw) / 2 : L, by = y + 30;
      rrect(x, bx, by, bw, bh, 23); x.fillStyle = "rgba(255,255,255,0.14)"; x.fill();
      x.strokeStyle = "rgba(255,255,255,0.3)"; x.lineWidth = 2; x.stroke();
      x.fillStyle = ink; x.textAlign = "center"; x.fillText(badge, bx + bw / 2, by + 31);
      x.textAlign = poster ? "center" : "left";
    }

    // waveform strip
    const wy = H - (poster ? 190 : 170);
    if (poster) wave(x, peaks, 90, wy, W - 180, 70, "rgba(243,238,230,0.8)", 90);
    else { x.globalAlpha = 0.9; wave(x, peaks, L, wy, W - L * 2, 44, `rgb(${c1})`, 70); x.globalAlpha = 1; }

    // brand lockup: NV.logo mark + stroked wordmark (same geometry as the app's inline SVG)
    const my = H - 70, ms = 48, wh = 24, ww = (wh * NV.logo.GEOM.word.w) / NV.logo.GEOM.word.h, gap = 16, total = ms + gap + ww;
    const mx = poster ? (W - total) / 2 : L;
    const logoCol = poster ? { a: ink, b: "#d9d2c6", ink: "#14100a" } : { a: `rgb(${c1})`, b: `rgb(${c2})`, ink: NV.logo.inkFor(c1) };
    NV.logo.draw(x, mx, my - ms + 8, ms, logoCol);
    NV.logo.drawWord(x, mx + ms + gap, my - ms + 8 + (ms - wh) / 2, wh, ink, poster ? ink : `rgb(${c1})`);
    x.textAlign = "left";
    if (!poster) { x.textAlign = "right"; x.fillStyle = "rgba(243,238,230,0.5)"; x.font = `400 24px ${sans}`; x.fillText("Listening on NAVA", W - L, my); }
    return canvas;
  }
  const toBlob = (c) => new Promise((res, rej) => { try { c.toBlob((b) => (b ? res(b) : rej(new Error("Export failed"))), "image/png"); } catch (e) { rej(e); } });
  const slug = (s) => NV.norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "track";

  /* ---------- dialog ---------- */
  function open(id) {
    id = id || P().cur;
    const t = NV.track(id); if (!t) { NV.toast("Play something first"); return; }
    let style = NV.store.pref("shareStyle") || "poster", blob = null, busy = 0;
    const canvas = h("canvas", { class: "x-share-cv", width: W, height: H, role: "img", "aria-label": `Share card for ${t.title} by ${NV.artistName(t)}` });
    const status = h("p", { class: "note", role: "status", "aria-live": "polite", text: "Drawing…" });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Card style" });
    const dl = h("button", { class: "btn btn-primary", type: "button", disabled: true, onclick: download }, icon("download"), "Download PNG");
    const sh = h("button", { class: "btn", type: "button", hidden: true, onclick: share }, icon("link"), "Share");
    const fname = () => `nava-${slug(t.title)}-${style}.png`;
    async function draw() {
      const my = ++busy; dl.disabled = true; blob = null; status.textContent = "Drawing…";
      NV.clear(seg); STYLES.forEach(([k, l]) => seg.appendChild(h("button", { type: "button", "aria-pressed": String(style === k), text: l, onclick: () => { if (style !== k) { style = k; NV.store.setPref("shareStyle", k); draw(); } } })));
      try {
        await render(canvas, id, style); const b = await toBlob(canvas);
        if (my !== busy) return;
        blob = b; dl.disabled = false; status.textContent = `${style === "poster" ? "Poster" : "Minimal"} card ready · 1080 × 1350 PNG`;
        let can = false; try { can = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([b], fname(), { type: "image/png" })] })); } catch (e) {}
        sh.hidden = !can;
      } catch (e) { if (my === busy) status.textContent = "Couldn't draw this card. Try again."; }
    }
    function download() {
      if (!blob) return;
      const u = URL.createObjectURL(blob), a = h("a", { href: u, download: fname() });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      NV.toast("Saved " + fname(), { ms: 1600 });
    }
    async function share() {
      if (!blob) return;
      const file = new File([blob], fname(), { type: "image/png" });
      try { await navigator.share({ files: [file], title: t.title, text: `${t.title} — ${NV.artistName(t)} · on NAVA` }); }
      catch (e) { if (e && e.name !== "AbortError") NV.toast("Sharing didn't work on this device. Try saving the image instead.", { err: true }); }
    }
    NV.dialog({ title: "Share card", label: "Share card for " + t.title,
      body: h("div", { class: "x-share" }, h("div", { class: "x-share-pv" }, canvas), h("div", { class: "x-share-side" }, seg, status, h("div", { class: "x-share-btns" }, dl, sh),
        h("p", { class: "note", text: "Drawn in your browser from the artwork, title, licence and waveform. Nothing is uploaded." }))),
      actions: [{ label: "Close" }] });
    draw();
  }

  /* ---------- entry points ---------- */
  (NV.trackMenuExtras = NV.trackMenuExtras || []).push((id) => ({ label: "Share card…", icon: "share", fn: () => open(id) }));
  (NV.roomControls = NV.roomControls || []).push((t) => NV.iconBtn("share", "Share card", () => open(t.id)));
  (NV.cmdkExtras = NV.cmdkExtras || []).push(() => [{ id: "share", label: "Share card for the current track", icon: "share", kw: "share card image png poster export instagram story", run: () => open() }]);

  NV.share = { open, render };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Share card render (PNG)", fn: async () => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const id = (NV.data.tracks.find((t) => t.kind === "gen") || NV.data.tracks[0]).id;
    const out = [];
    for (const [k] of STYLES) {
      const c = document.createElement("canvas"); await render(c, id, k);
      ok(c.width === W && c.height === H, k + " size");
      const px = c.getContext("2d").getImageData(W / 2, 400, 1, 1).data; ok(px[3] === 255, k + " artwork pixel empty");
      const b = await toBlob(c); ok(b.type === "image/png" && b.size > 5000, k + " PNG export");
      out.push(`${k} ${Math.round(b.size / 1024)} KB`);
    }
    ok(NV.trackMenu(id).some((x) => x && x.label === "Share card…") && NV.cmdk.match("share card").some((x) => x.id === "act-share"), "entry points");
    return out.join(", ") + "; menu + palette";
  } });
})();
