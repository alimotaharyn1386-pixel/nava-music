/* NAVA — profile avatar (2026-12-17, PR "Drift review + avatar").
   - NV.avatar.el(size): the user's picture, or the generic person silhouette in a circle (no initials: SAP Fiori's avatar
     guideline shows initials only for A–Z names and falls back to "a gender-neutral person icon" for scripts that do not
     build on initials; NAVA names are often Persian, so one silhouette keeps every avatar the same kind of mark).
   - NV.avatar.crop(file): a crop dialog. A circle over the picture; drag (Pointer Events, touch-action: none) and pinch or
     wheel to place it; arrow keys, +/−, a zoom slider and move buttons do the same without dragging (WCAG 2.5.7).
     The picture moves by transform only. Save draws the circle's square from the decoded bitmap (createImageBitmap,
     EXIF orientation applied) onto a 256×256 canvas and keeps it as WebP (JPEG where WebP encoding is missing).
   Everything stays on this device. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const OUT = 256;
  /* person silhouette in a circle (Material "account_circle" / Lucide circle-user-round shape), theme colours */
  const SIL = '<circle cx="20" cy="20" r="20" class="b"/><circle cx="20" cy="15.2" r="7.2"/><path d="M6.6 34.8c2.3-6.1 7.6-9.8 13.4-9.8s11.1 3.7 13.4 9.8a19.95 19.95 0 0 1-26.8 0z"/>';
  function silhouette(size) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 40 40"); s.setAttribute("width", size); s.setAttribute("height", size);
    s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false"); s.setAttribute("class", "nv-av-sil");
    s.innerHTML = SIL; // static, trusted markup
    return s;
  }
  function el(size) {
    const src = NV.store.pref("profileAvatar");
    if (src) return h("img", { class: "nv-avatar", src, alt: "", width: size, height: size, decoding: "async", loading: "lazy", draggable: "false" });
    const w = h("span", { class: "nv-avatar nv-avatar-sil" }); w.appendChild(silhouette(size)); return w;
  }

  function crop(file) {
    return new Promise(async (resolve) => {
      let bmp;
      try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { resolve(null); NV.toast("That picture couldn't be used. Try a JPEG or PNG.", { err: true }); return; }
      const bw = bmp.width, bh = bmp.height;
      /* preview: the bitmap drawn once, at most 1024 px on its long side; it is then only moved and scaled with transform */
      const k = Math.min(1, 1024 / Math.max(bw, bh));
      const cv = h("canvas", { class: "nv-crop-img", width: Math.round(bw * k), height: Math.round(bh * k), "aria-hidden": "true" });
      cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      const stage = h("div", { class: "nv-crop-stage", tabindex: "0", role: "group", "aria-label": "Picture position", "aria-describedby": "nv-crop-help" }, cv, h("div", { class: "nv-crop-ring", "aria-hidden": "true" }));
      let S = 280, C0 = 0, D = 0, s = 1, sMin = 1, sMax = 4, tx = 0, ty = 0, raf = 0;
      const clamp = () => { tx = Math.min(C0, Math.max(C0 + D - bw * s, tx)); ty = Math.min(C0, Math.max(C0 + D - bh * s, ty)); };
      const paint = () => { raf = 0; cv.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${s / k})`; };
      const draw = () => { clamp(); if (!raf) raf = requestAnimationFrame(paint); syncSlider(); };
      /* zoom to scale n, keeping the stage point (px, py) still */
      const zoomTo = (n, px = C0 + D / 2, py = C0 + D / 2) => { n = Math.min(sMax, Math.max(sMin, n)); tx = px - (px - tx) * (n / s); ty = py - (py - ty) * (n / s); s = n; draw(); };
      const move = (dx, dy) => { tx += dx; ty += dy; draw(); };
      /* slider: 0–100 on a log scale between "circle just covered" and 4× that */
      const zr = h("input", { type: "range", min: 0, max: 100, step: 1, value: 0, "aria-label": "Zoom", class: "nv-crop-zoom" });
      const toV = (x) => Math.round((Math.log(x / sMin) / Math.log(sMax / sMin)) * 100);
      function syncSlider() { const v = toV(s); zr.value = v; zr.style.setProperty("--p", v + "%"); zr.setAttribute("aria-valuetext", Math.round((s / sMin) * 100) + "%"); }
      zr.addEventListener("input", () => zoomTo(sMin * Math.pow(sMax / sMin, zr.value / 100)));
      const ib = (name, label, fn, cls) => { const b = NV.iconBtn(name, label, fn, { cls: "sm" + (cls ? " " + cls : "") }); return b; };
      const STEP = 12;
      const zoomBy = (f) => zoomTo(s * f);
      const pad = h("div", { class: "nv-crop-pad", dir: "ltr" },
        ib("up", "Move up", () => move(0, -STEP), "u"), ib("left", "Move left", () => move(-STEP, 0), "l"), ib("right", "Move right", () => move(STEP, 0), "r"), ib("down", "Move down", () => move(0, STEP), "d"));
      const zrow = h("div", { class: "nv-crop-zrow" }, ib("minus", "Zoom out", () => zoomBy(1 / 1.15)), zr, ib("plus", "Zoom in", () => zoomBy(1.15)));
      /* Pointer Events: one pointer pans, two pinch (scale by the change in their distance, about their midpoint) */
      const pts = new Map(); let last = null;
      const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      const gesture = () => { const a = [...pts.values()]; if (a.length === 1) return { x: a[0][0], y: a[0][1], d: 0 }; return { x: (a[0][0] + a[1][0]) / 2, y: (a[0][1] + a[1][1]) / 2, d: Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) }; };
      stage.addEventListener("pointerdown", (e) => { if (pts.size >= 2) return; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); last = gesture(); stage.classList.add("grab"); e.preventDefault(); });
      stage.addEventListener("pointermove", (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, local(e)); const g = gesture();
        if (last && g.d && last.d) { const n = Math.min(sMax, Math.max(sMin, s * (g.d / last.d))); tx = g.x - (last.x - tx) * (n / s); ty = g.y - (last.y - ty) * (n / s); s = n; }
        else if (last) { tx += g.x - last.x; ty += g.y - last.y; }
        last = g; draw(); });
      const up = (e) => { if (!pts.delete(e.pointerId)) return; last = pts.size ? gesture() : null; if (!pts.size) stage.classList.remove("grab"); };
      stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
      stage.addEventListener("wheel", (e) => { e.preventDefault(); const [x, y] = local(e); zoomTo(s * Math.exp(-e.deltaY * 0.0015), x, y); }, { passive: false });
      stage.addEventListener("keydown", (e) => {
        const st = e.shiftKey ? STEP * 3 : STEP;
        const m = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
        if (m) { e.preventDefault(); move(m[0], m[1]); return; }
        if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomBy(1.15); }
        else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomBy(1 / 1.15); }
      });
      async function save() {
        const c = document.createElement("canvas"); c.width = c.height = OUT;
        const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
        const sx = (C0 - tx) / s, sy = (C0 - ty) / s, sw = D / s;
        g.drawImage(bmp, sx, sy, sw, sw, 0, 0, OUT, OUT);
        const blob = (t) => new Promise((r) => c.toBlob(r, t, 0.86));
        let b = await blob("image/webp"); if (!b || b.type !== "image/webp") b = await blob("image/jpeg");
        const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result)); fr.onerror = () => r(""); fr.readAsDataURL(b); });
        NV.avatar._last = { sx, sy, sw, bw, bh }; /* read by the test suite */
        return url;
      }
      let done = false;
      const finish = (v) => { if (done) return; done = true; try { bmp.close(); } catch (e) {} resolve(v || null); };
      const close = NV.dialog({ title: "Adjust your picture", label: "Adjust your picture",
        body: h("div", { class: "nv-crop" }, stage,
          h("p", { class: "note", id: "nv-crop-help", text: "Drag the picture, or use the arrow keys or buttons, to place it in the circle. Pinch, scroll, the slider or + and − zoom." }),
          h("div", { class: "nv-crop-ctl" }, zrow, pad)),
        actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, onClick: () => { save().then((u) => { finish(u); close(); }); return false; } }],
        onClose: (v) => finish(v) });
      /* lay out once the dialog is in the page: circle = 84% of the stage, picture starts covering it, centred */
      requestAnimationFrame(() => {
        S = stage.clientWidth || 280; D = Math.round(S * 0.84); C0 = (S - D) / 2;
        sMin = D / Math.min(bw, bh); sMax = sMin * 4; s = sMin;
        tx = (S - bw * s) / 2; ty = (S - bh * s) / 2; draw();
        NV.avatar._state = () => ({ S, D, C0, s, sMin, sMax, tx, ty, bw, bh });
      });
      setTimeout(() => stage.focus(), 40); /* after NV.dialog's own first-focus (20 ms): the picture area takes focus */
    });
  }
  NV.avatar = { el, silhouette, crop };
})();
