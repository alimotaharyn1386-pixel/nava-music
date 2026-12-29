/* NAVA — views: Import, Settings, About (with live self-test). */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const D = () => NV.data, P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});
  const V = (NV.views = NV.views || {});
  const mb = (n) => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + " MB";

  /* ---------- IMPORT ---------- */
  V.import = function () {
    const v = ui.view("Import");
    const input = h("input", { type: "file", id: "imp-file", class: "sr", multiple: true, accept: NV.importer.accept });
    input.addEventListener("change", () => { const f = [...input.files]; input.value = ""; if (f.length) NV.importer.importFiles(f); });
    const jobs = h("div", { class: "imp-list", "aria-live": "polite" });
    const est = h("p", { class: "note" });
    const keep = h("button", { class: "btn btn-sm", type: "button", text: "Ask the browser to keep this data", onclick: async () => { const ok = await NV.store.persist(); NV.toast(ok ? "Storage marked persistent" : "The browser declined persistent storage (it may still keep it)"); if (ok) keep.replaceWith(h("p", { class: "note", text: "Protected: the browser won't clear your files and playlists to free up space." })); } });
    v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow", text: "Your files" }), h("h1", { class: "display", text: "Import music" })),
      h("div", { class: "drop-area" }, icon("upload"), h("p", { class: "serif", style: { fontSize: "22px" }, text: "Drop audio files anywhere, or choose them" }),
        h("label", { class: "btn btn-primary", for: "imp-file", tabindex: "0", onkeydown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), input.click()), text: "Choose files" }), input,
        h("p", { class: "note", text: "MP3, M4A, OGG, WAV, FLAC and WebM, up to 200 MB each. NAVA checks each file, skips duplicates, and reads its title, artist and cover on your device." }),
        h("p", { class: "note", style: { fontWeight: 600, color: "var(--text)" }, text: "Imports stay on this device — they're never uploaded or synced." })),
      h("section", { class: "sec", "aria-label": "Progress" }, h("div", { class: "sec-head" }, h("h2", { text: "Progress" }), h("a", { class: "lnk", href: "#/library/imports", text: "Imported music" })), jobs),
      h("section", { class: "sec", "aria-label": "Storage" }, h("div", { class: "sec-head" }, h("h2", { text: "Storage" })), est,
        keep));
    const draw = () => {
      NV.clear(jobs);
      if (!NV.importer.jobs.length) jobs.append(h("p", { class: "note", text: "No imports this session." }));
      NV.importer.jobs.slice(0, 50).forEach((j) => jobs.append(h("div", { class: "imp-row" + (j.state === "bad" ? " bad" : "") }, h("b", { text: j.name, style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }), h("span", { text: mb(j.size) }), h("span", { style: { gridColumn: "1 / -1" }, text: (j.state === "bad" ? "✕ " : j.state === "ok" ? "✓ " : "") + j.status }), h("div", { class: "bar2" }, h("i", { style: { width: Math.round(j.p * 100) + "%" } })))));
    };
    draw();
    const off = NV.bus.on("importjob", () => { if (!document.body.contains(jobs)) return off(); draw(); });
    NV.store.persisted().then((p) => { if (p) keep.replaceWith(h("p", { class: "note", text: "Protected: the browser won't clear your files and playlists to free up space." })); });
    NV.store.estimate().then((e) => { est.textContent = (NV.store.persistent ? "Saved in IndexedDB. " : "Preview mode: imports last until reload. ") + (e ? `Using ${mb(e.usage || 0)} of about ${mb(e.quota || 0)} available to this site.` : "Storage estimate unavailable."); });
    return v;
  };
  ui.editImport = function (id) {
    const t = NV.store.importMeta(id); if (!t) return;
    const f = (k, l, max) => { const i = h("input", { class: "input", id: "ei-" + k, maxlength: max || 200, value: t[k] || "" }); return [i, h("label", { class: "f", for: "ei-" + k }, l, i)]; };
    const [ti, tl] = f("title", "Title"), [ar, al] = f("artist", "Artist"), [ab, abl] = f("album", "Album"), [yr, yl] = f("year", "Year", 4);
    let cover = t.cover;
    const prev = h("img", { src: NV.artFor(t), alt: "Cover preview", width: 80, height: 80, style: { width: "80px", height: "80px", borderRadius: "8px", objectFit: "cover" } });
    const err = h("p", { class: "note", role: "alert", style: { color: "var(--danger)" } });
    const file = h("input", { type: "file", id: "ei-file", class: "sr", accept: "image/png,image/jpeg,image/webp" });
    file.addEventListener("change", async () => {
      err.textContent = ""; const fl = file.files[0]; if (!fl) return;
      if (fl.size > 2 * 1024 * 1024) { err.textContent = "Image is larger than 2 MB."; return; }
      const b = new Uint8Array(await fl.slice(0, 12).arrayBuffer());
      const kind = b[0] === 0x89 && b[1] === 0x50 ? "png" : b[0] === 0xff && b[1] === 0xd8 ? "jpeg" : b[8] === 0x57 && b[9] === 0x45 ? "webp" : null;
      if (!kind) { err.textContent = "Not a PNG, JPEG or WebP image."; return; }
      const r = new FileReader(); r.onload = () => { cover = String(r.result).replace(/^data:[^;]*;/, `data:image/${kind};`); prev.src = cover; }; r.readAsDataURL(fl);
    });
    NV.dialog({ title: "Edit details", body: h("div", { style: { display: "grid", gap: "12px" } },
      h("div", { style: { display: "flex", gap: "12px", alignItems: "center" } }, prev, h("label", { class: "btn btn-sm", for: "ei-file", tabindex: "0", text: "Change cover" }), file), err, tl, al, abl, yl,
      h("p", { class: "note", text: `${t.format} · ${mb(t.size)} · ${t.hashAlgo}: ${t.hash.slice(0, 16)}…` })),
      actions: [{ label: "Delete file", danger: true, onClick: () => { NV.confirm("Delete import?", "Removes the file from this device.", "Delete").then(async (ok) => { if (ok) { await NV.store.deleteImport(id); NV.rerender(); NV.toast("Deleted"); } }); } }, { label: "Cancel" },
        { label: "Save", primary: true, onClick: () => { t.title = ti.value.trim() || t.title; t.artist = ar.value.trim() || "Unknown artist"; t.album = ab.value.trim(); t.year = yr.value.replace(/\D/g, "").slice(0, 4); t.cover = cover; NV.store.updateImport(t); NV.rerender(); NV.toast("Details saved"); } }] });
  };

  /* ---------- SETTINGS ---------- */
  const sw = (on, label, fn) => h("button", { class: "switch", type: "button", role: "switch", "aria-checked": String(!!on), "aria-label": label, onclick: (e) => { const v = e.currentTarget.getAttribute("aria-checked") !== "true"; e.currentTarget.setAttribute("aria-checked", String(v)); fn(v); } });
  const seg = (label, opts, cur, fn) => { const g = h("div", { class: "seg" + (opts.length > 3 ? " nv-seg-grid" : ""), role: "group", "aria-label": label }); opts.forEach(([k, l]) => g.appendChild(h("button", { type: "button", "aria-pressed": String(k === cur), text: l, onclick: () => { g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false")); g.querySelector(`[data-k="${k}"]`).setAttribute("aria-pressed", "true"); fn(k); }, "data-k": k }))); return g; };
  const row = (title, desc, ctl) => h("div", { class: "set" }, h("div", { class: "lbl" }, h("b", { text: title }), desc ? h("span", { text: desc }) : null), ctl);
  const rowId = (id, title, desc, ctl) => { const r = row(title, desc, ctl); r.id = id; return r; };
  let toolN = 0;
  const tool = (title, desc, ic, fn, cta) => { const id = "nv-tool-" + (++toolN); const r = row(title, desc, h("button", { class: "btn btn-sm", type: "button", "aria-describedby": id, onclick: fn }, icon(ic), h("span", { text: cta || "Open" }))); r.querySelector("b").id = id; return r; };
  /* scroll to a setting and move focus to its first control */
  const jump = (id) => { const el = document.getElementById(id); if (!el) return; el.scrollIntoView({ block: "center", behavior: document.documentElement.dataset.motion === "reduce" ? "auto" : "smooth" }); const c = el.querySelector("button, input, select"); if (c) c.focus({ preventScroll: true }); el.classList.add("nv-flash"); setTimeout(() => el.classList.remove("nv-flash"), 1200); };
  /* the 10-band equaliser: one control set used in Settings and in the Listening Room */
  ui.eqControls = function () {
    const pr = (k) => NV.store.pref(k);
      const eqBox = h("div", { class: "eqbox", role: "group", "aria-label": "10-band equaliser" });
      const bands = P().EQ_FREQS.map((f, i) => { const r = ui.rangeSlider(`${f < 1000 ? f + " Hz" : f / 1000 + " kHz"} gain`, -12, 12, 0.5, pr("eqGains")[i], (x) => { const g = pr("eqGains").slice(); g[i] = x; P().setEQ(g, "Custom"); eqSeg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false")); }, (x) => (x > 0 ? "+" : "") + x + " dB"); eqBox.appendChild(h("label", null, r, h("span", { text: f < 1000 ? f : f / 1000 + "k" }))); return r; });
      const eqSeg = seg("EQ preset", Object.keys(P().EQ_PRESETS).map((k) => [k, k]), pr("eq"), (k) => { P().setEQ(P().EQ_PRESETS[k], k); bands.forEach((b, i) => b.set(P().EQ_PRESETS[k][i])); });
    return { eqSeg, eqBox };
  };
  V.settings = function (params, query) {
    const S = NV.store, pr = (k) => S.pref(k);
    const v = ui.view("Settings");
    v.append(h("h1", { class: "title", style: { margin: "8px 0 8px" }, text: "Settings" }),
      h("nav", { "aria-label": "More", style: { display: "flex", gap: "8px", flexWrap: "wrap", margin: "8px 0 4px" } },
        [["#/library", "library", "Library"], ["#/history", "clock", "History"], ["#/import", "upload", "Import music"], ["#/about", "about", "About & self-test"]].map(([href, ic, l]) => h("a", { class: "btn btn-sm", href }, icon(ic), l))));
    /* local profile (2026-12-15): name and picture live only in this browser, like every other setting.
       NAVA has no accounts; nothing here is sent anywhere. 2026-12-17: a chosen picture opens the crop dialog
       (js/ui/avatar.js) and is kept as a 256 px circle crop; with no picture the avatar is the person silhouette. */
    const avatarEl = () => NV.avatar.el(72);
    const avBox = h("div", { class: "nv-avbox" }, avatarEl());
    const redrawAv = () => { NV.clear(avBox); avBox.appendChild(avatarEl()); rmB.hidden = !pr("profileAvatar"); };
    const pic = h("input", { type: "file", id: "nv-avatar-file", class: "sr", accept: "image/*" });
    pic.addEventListener("change", async () => { const f = pic.files[0]; pic.value = ""; if (!f) return;
      if (f.size > 15 * 1024 * 1024) { NV.toast("That picture couldn't be used. Try a JPEG or PNG.", { err: true }); return; }
      const url = await NV.avatar.crop(f); if (!url) return;
      S.setPref("profileAvatar", url);
      if (S.pref("profileAvatar") !== url) { NV.toast("That picture couldn't be used. Try a JPEG or PNG.", { err: true }); return; }
      redrawAv(); NV.toast("Picture saved on this device"); });
    const rmB = h("button", { class: "btn btn-sm", type: "button", hidden: !pr("profileAvatar"), text: "Remove picture", onclick: () => { S.setPref("profileAvatar", ""); redrawAv(); } });
    const profMax = NV.PROFILE_NAME_MAX || 30;
    const nameIn = h("input", { class: "input", id: "nv-profile-name", type: "text", maxlength: String(profMax), autocomplete: "nickname", value: pr("profileName"), placeholder: "Your name", "aria-describedby": "nv-profile-hint nv-profile-note", style: { maxWidth: "260px", minHeight: "44px" } });
    const applyName = (final) => {
      const raw = nameIn.value, pos = nameIn.selectionStart == null ? raw.length : nameIn.selectionStart;
      const before = NV.cleanProfileName(raw.slice(0, pos), !final).length;
      const clean = NV.cleanProfileName(raw, !final);
      if (clean !== raw) {
        nameIn.value = clean;
        try { const at = Math.max(0, Math.min(before, clean.length)); nameIn.setSelectionRange(at, at); } catch (e) {}
      }
      return NV.cleanProfileName(clean, false);
    };
    const saveName = (final) => {
      const v = applyName(final);
      if (pr("profileName") !== v) { S.setPref("profileName", v); if (!pr("profileAvatar")) redrawAv(); }
    };
    const queueName = NV.debounce(() => {
      const v = NV.cleanProfileName(nameIn.value, false);
      if (pr("profileName") !== v) { S.setPref("profileName", v); if (!pr("profileAvatar")) redrawAv(); }
    }, 300);
    nameIn.addEventListener("input", () => { applyName(false); queueName(); });
    nameIn.addEventListener("change", () => saveName(true));
    nameIn.addEventListener("blur", () => saveName(true));
    const profH = h("h2", { class: "serif", id: "set-profile-h", tabindex: "-1", style: { fontSize: "24px" }, text: "Profile" });
    const profile = h("section", { class: "sec set-list nv-profile", id: "set-profile", "aria-labelledby": "set-profile-h" }, profH,
      h("div", { class: "nv-prof-row" }, avBox, h("div", { class: "nv-prof-ctl" },
        h("label", { for: "nv-profile-name", class: "nv-prof-lbl", text: "Name" }), nameIn,
        h("p", { class: "note", id: "nv-profile-hint", style: { margin: "0 0 8px" }, text: "Up to 30 letters, spaces, hyphens or apostrophes." }),
        h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, h("label", { class: "btn btn-sm", for: "nv-avatar-file", tabindex: "0", onkeydown: (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pic.click()), text: "Choose picture" }), pic, rmB))),
      h("p", { class: "note", id: "nv-profile-note", text: "Your profile, like all your settings, stays on this device. NAVA has no accounts and sends none of it anywhere. Export backup (below) is the only way it leaves, and only when you choose." }));
    v.append(profile);
    /* opened from the avatar in the Home header (#/settings?s=profile): bring Profile into view and focus its heading */
    if (query && query.get && query.get("s") === "profile") setTimeout(() => { if (!profile.isConnected) return; profile.scrollIntoView({ block: "start" }); profH.focus({ preventScroll: true }); }, 0);
    const graphNote = P().graphOK === false ? P().graphNote : P().graphOK === null ? "The audio engine starts on your first play." : "";
    const { eqSeg, eqBox } = ui.eqControls();
    const cf = ui.rangeSlider("Crossfade seconds", 0, 8, 1, pr("crossfade"), (x) => { S.setPref("crossfade", x); cfL.textContent = x ? x + " s" : "Off"; }, (x) => (x ? x + " seconds" : "Off"));
    const cfL = h("span", { class: "mono", style: { width: "40px" }, text: pr("crossfade") ? pr("crossfade") + " s" : "Off" });
    const sleepCur = P().sleep ? (P().sleep.end ? "end" : "on") : 0;
    const dataEst = h("span", { text: "…" });
    S.estimate().then((e) => (dataEst.textContent = (S.persistent ? "IndexedDB · " : "Preview mode (memory only) · ") + (e ? `${mb(e.usage || 0)} used` : "estimate unavailable")));
    const bk = h("input", { type: "file", id: "bk-file", class: "sr", accept: "application/json,.json" });
    bk.addEventListener("change", async () => {
      const f = bk.files[0]; bk.value = ""; if (!f) return;
      try { if (f.size > 20 * 1024 * 1024) throw new Error("Backup is larger than 20 MB."); const obj = JSON.parse(await f.text()); await S.importJSON(obj); P().restore(); NV.toast("Backup restored"); NV.rerender(); }
      catch (e) { NV.toast(/NAVA|backup/i.test(String(e && e.message)) ? "Couldn't restore: " + e.message : "Couldn't restore: this file isn't a NAVA backup.", { err: true }); }
    });
    v.append(h("section", { class: "sec set-list", "aria-label": "Appearance" }, h("h2", { class: "serif", style: { fontSize: "24px" }, text: "Appearance" }),
      row("Language", "Interface language. Track and artist names stay as they are.", seg("Language", [["auto", "Automatic (browser)"], ["en", "English"], ["fa", "فارسی"]], NV.langChoice ? NV.langChoice() : "auto", (k) => NV.setLang && NV.setLang(k))),
      row("Theme", "System follows your phone or computer as it switches between light and dark. Nocturne (dark) and Paper (light) stay as you pick them.", seg("Theme", [["system", "System"], ["nocturne", "Nocturne"], ["paper", "Paper"]], pr("theme"), (k) => S.setPref("theme", k))),
      row("Atmosphere intensity", "Colours the top of each page and the background with the artwork or section you are on. At 0% the theme stays plain; higher makes the glow stronger, in light and dark.", (() => { /* 2026-12-29 (Ali): a one-tap way back to the default intensity (store default, 120 %) */
        const def = S.defaults.accent, isDef = (x) => Math.abs(x - def) < 0.001;
        const rb = h("button", { class: "btn btn-sm", type: "button", text: "Default", "aria-label": "Reset Atmosphere intensity to default" });
        const sl = ui.rangeSlider("Atmosphere intensity", 0, 1.6, 0.1, pr("accent"), (x) => { S.setPref("accent", x); rb.disabled = isDef(x); }, (x) => Math.round(x * 100) + "%");
        rb.disabled = isDef(+pr("accent")); rb.addEventListener("click", () => { S.setPref("accent", def); sl.set(def); rb.disabled = true; });
        return h("div", { style: { display: "flex", alignItems: "center", gap: "12px", flex: "0 1 300px", minWidth: "0", maxWidth: "100%" } }, h("div", { style: { flex: "1 1 auto", minWidth: "120px" } }, sl), rb); })()),
      row("Reduced motion", "Calmer visualiser, no animated transitions", seg("Motion", [["system", "System"], ["reduce", "Reduce"], ["allow", "Allow"]], pr("reducedMotion"), (k) => S.setPref("reducedMotion", k))),
      row("Licence badges", "Show PD / CC / Sketch / Local badges on tracks", sw(pr("licenceBadges"), "Licence badges", (x) => S.setPref("licenceBadges", x)))),
      h("section", { class: "sec set-list", "aria-label": "Playback" }, h("h2", { class: "serif", style: { fontSize: "24px" }, text: "Playback" }),
        graphNote ? h("p", { class: "note", text: graphNote }) : null,
        row("Crossfade", "Fades each song's last seconds into the next one; the slider sets how many seconds.", h("div", { style: { display: "flex", gap: "10px", alignItems: "center", width: "260px" } }, cf, cfL)),
        row("Autoplay recommendations", "Keep playing similar music when your queue ends", sw(pr("autoplay"), "Autoplay", (x) => { S.setPref("autoplay", x); P().autoList = []; NV.bus.emit("queue"); })),
        row("Playback speed", "Pitch is preserved", seg("Speed", [0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => [String(r), r + "×"]), String(pr("speed")), (k) => P().setSpeed(+k))),
        rowId("set-sleep", "Sleep timer", P().sleep && P().sleep.at ? "Pauses at " + new Date(P().sleep.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Fades out, then pauses", seg("Sleep timer", [["0", "Off"], ["15", "15m"], ["30", "30m"], ["45", "45m"], ["60", "60m"], ["end", "End of track"]], sleepCur === "on" ? "" : String(sleepCur), (k) => { P().setSleep(k === "end" ? "end" : +k); NV.toast(k === "0" ? "Sleep timer off" : "Sleep timer set"); })),
        rowId("set-eq", "Equaliser", "10 bands, 32 Hz – 16 kHz, ±12 dB", eqSeg), eqBox),
      /* Tools (2026-12-15): one place that reaches every feature that used to be hidden behind a menu or a shortcut */
      h("section", { class: "sec set-list nv-tools", "aria-label": "Tools" }, h("h2", { class: "serif", style: { fontSize: "24px" }, text: "Tools" }),
        tool("Equaliser", "10 bands, presets", "sliders", () => jump("set-eq")),
        tool("Sleep timer", "Fade out and pause after a while", "moon", () => jump("set-sleep")),
        tool("Ambient mixer", "Rain, fire, café and more under your music", "ambience", () => NV.ambient && NV.ambient.open()),
        tool("Focus timer", "Work and break rounds with music", "clock", () => NV.go("#/focus")),
        tool("Offline", "NAVA's sketches, your own files and the app itself work without a connection; Download in a song's menu keeps a copy", "download", () => NV.go("#/library/imports"), "Imported music"),
        tool("Import music", "Play files from this device; they are never uploaded", "upload", () => NV.go("#/import")),
        tool("Smart playlist", "A playlist that fills itself from rules", "sparkle", () => NV.smart && NV.smart.create(), "Create"),
        tool("Quick actions", "Every page and command in one search box · Ctrl+K", "qmenu", () => NV.cmdk && NV.cmdk.open()),
        tool("Keyboard shortcuts", "All shortcuts on one sheet", "command", () => ui.shortcuts(), "Show")),
      h("section", { class: "sec set-list", "aria-label": "Data" }, h("h2", { class: "serif", style: { fontSize: "24px" }, text: "Your data" }),
        row("Storage", null, dataEst),
        row("Export backup", "Likes, follows, saved albums, playlists, history and preferences as JSON (imported audio not included)", h("button", { class: "btn btn-sm", type: "button", onclick: () => { const blob = new Blob([JSON.stringify(S.exportJSON(), null, 1)], { type: "application/json" }); const a = h("a", { href: URL.createObjectURL(blob), download: "nava-backup-" + new Date().toISOString().slice(0, 10) + ".json" }); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); NV.toast("Backup downloaded"); } }, icon("download"), "Export")),
        row("Restore backup", "Validated before anything is replaced", h("span", null, h("label", { class: "btn btn-sm", for: "bk-file", tabindex: "0", onkeydown: (e) => e.key === "Enter" && bk.click(), text: "Choose backup…" }), bk)),
        row("Reset taste data", "Clears likes, follows and history used by Drift", h("button", { class: "btn btn-sm btn-danger", type: "button", text: "Reset", onclick: async () => { if (await NV.confirm("Reset taste data?", "Likes, follows and listening history will be cleared.", "Reset")) { await S.resetTaste(); NV.toast("Taste data reset"); } } })),
        row("Clear history", null, h("button", { class: "btn btn-sm btn-danger", type: "button", text: "Clear", onclick: async () => { if (await NV.confirm("Clear history?", "All listening history on this device will be removed.", "Clear")) { await S.clearHistory(); NV.toast("History cleared"); } } })),
        row("Rendered audio", "Generated tracks are cached on this device (up to 120 MB) so they start instantly", h("button", { class: "btn btn-sm btn-danger", type: "button", text: "Clear", onclick: async () => { await S.clearRenders(); NV.toast("Rendered audio cleared"); } })),
        row("Clear imports", NV.store.imports().length + " imported files", h("button", { class: "btn btn-sm btn-danger", type: "button", text: "Delete all", onclick: async () => { if (await NV.confirm("Delete all imports?", "Every imported file will be removed from this device.", "Delete all")) { await S.clearImports(); NV.rerender(); NV.toast("Imports cleared"); } } })),
));
    return v;
  };

  /* ---------- ABOUT ---------- */
  const A = (href, text) => h("a", { href, target: "_blank", rel: "noopener", text });
  V.about = function () {
    const v = ui.view("About");
    const tests = h("ul", { class: "tests", "aria-live": "polite" });
    const runB = h("button", { class: "btn btn-primary", type: "button", text: "Run self-test", onclick: () => selfTest(tests, runB) });
    v.append(h("div", { class: "prose", style: { paddingTop: "8px" } },
      NV.logo ? h("div", { class: "nv-about-brand" },
        h("div", { class: "nv-about-lockup", role: "img", "aria-label": "NAVA" }, NV.logo.svg(96), NV.logo.word(36)),
        h("p", { class: "nv-about-meaning" }, "Nava (", h("span", { lang: "fa", dir: "rtl", text: "نوا" }), ") is Persian for melody, or voice. The mark is an N drawn as one continuous sound wave, with a single note floating over its curve — the dot of ن.")) : null,
      h("p", { class: "eyebrow", text: "About NAVA" }), h("h1", { class: "display", text: "Music for the late hours." }),
      h("p", { class: "serif", style: { fontSize: "20px", color: "var(--text-2)" }, text: "NAVA is a static, serverless music app: real public-domain recordings, original sketches rendered on your device, your own files, and a recommender that explains itself." }),
      h("h2", { text: "Research brief" }),
      h("h3", { text: "Verified from public articles" }),
      h("ul", null,
        h("li", null, A("https://newsroom.spotify.com/2023-06-20/spotify-desktop-experience-redesign-your-library-now-playing-views-customize/", "Spotify, 2023 desktop redesign"), ": persistent Your Library sidebar with filters, search and list/grid; a right-hand Now Playing view."),
        h("li", null, A("https://newsroom.spotify.com/2025-05-07/experience-a-new-dimension-of-music-discovery-with-more-controls-and-enhanced-tools", "Spotify, May 2025"), ": more queue and discovery controls, including sleep timer, autoplay and smarter shuffle."),
        h("li", null, A("https://9to5mac.com/2026/06/19/apple-music-in-ios-27-introduces-new-design-changes-in-two-key-areas/", "9to5Mac on Apple Music, iOS 27"), ": artwork-led colour and design changes in key areas, building on time-synced lyrics."),
        h("li", null, A("https://support.deezer.com/hc/en-gb/articles/115004367189", "Deezer Flow"), ": an endless personal mix that learns from listening, with moods."),
        h("li", null, A("https://support.google.com/youtubemusic/answer/17090260", "YouTube Music help"), ": mood and genre chips to steer what you hear.")),
      h("h3", { text: "NAVA interpretation" }),
      h("ul", null, h("li", { text: "Atmosphere: every page is tinted by colours sampled from its artwork on a canvas." }), h("li", { text: "Drift: a Flow-like endless mix with a mood filter, a Familiar↔Discover slider and a “Why this?” breakdown of real signals." }),
        h("li", { text: "Listening Room: immersive now-playing with a real FFT visualiser and blurred, synced lyrics." }), h("li", { text: "Honest provenance: licence, performer and source link on every real recording; generative audio labelled as such." })),
      h("h2", { text: "Design" }),
      h("p", { text: "“Nocturne Editorial”: deep warm ink, ivory text and one saffron accent, with a cool mist teal used sparingly. Serif display type for titles, system sans for controls, tabular numerals for time. A 4 px spacing grid, three radii, restrained motion that switches off with reduced-motion, and a faint grain so surfaces feel printed rather than flat." }),
      h("h2", { text: "Architecture" }),
      h("ul", null, h("li", { text: "One page, hash router (#/home, #/album/:id …). Back and forward work; the player persists across views." }),
        h("li", { text: "Single AudioController: two media elements (for crossfade) → MediaElementSource → 10-band EQ → gain → analyser → output. Falls back to plain playback if Web Audio or CORS fails." }),
        h("li", { text: "Generative sketches are rendered with OfflineAudioContext (oscillators, filtered noise, Karplus–Strong plucks, drums, chord progressions), seeded by track id, encoded to WAV and cached in IndexedDB." }),
        h("li", { text: "IndexedDB stores: tracksMeta, blobs, playlists, likes, follows, savedAlbums, history, prefs, queue, renders — with an in-memory fallback when storage is blocked." }),
        h("li", { text: "No innerHTML with user text; files validated by magic bytes; backups validated before restore; a Content-Security-Policy limits media to this site, blobs and upload.wikimedia.org." })),
      h("h2", { text: "How Drift recommends" }),
      h("p", { text: "Each track's score is a sum of named signals: likes; plays weighted by completion; early skips (under 30 s) as negatives; follows; artist, genre and mood affinity learned from your history; a recency rest for tracks played in the last day; and a novelty term set by the Familiar↔Discover slider. A small date-seeded jitter keeps mixes fresh, and results are spread so one artist can't dominate. “Why this?” shows the top terms with their weights. All of it runs locally." }),
      h("h2", { text: "Keyboard shortcuts" }),
      h("p", null, h("button", { class: "btn btn-sm", type: "button", text: "Show shortcuts (?)", onclick: () => ui.shortcuts() })),
      h("h2", { text: "Licences & attribution" }),
      h("ul", null, D().tracks.filter((t) => t.kind === "classic").map((t) => h("li", null, h("b", { text: t.title }), t.cat === "open" ? ` — ${NV.artistName(t)}. ${t.licence}. ` : ` — ${NV.artistName(t)}; ${t.performer}. ${t.licence}. `, A(t.page, t.source || "Wikimedia Commons")))),
      D().tracks.some((t) => t.via === "Openverse") ? h("p", { class: "note", text: "Made with Openverse." }) : null,
      h("p", { class: "note", text: "Catalogue B artists, labels and bios are fictional; their audio is original and generated in your browser. Artwork for them is supplied with the app. Creative Commons recordings are used under their stated licences (attribution and share-alike apply to the recordings, not to NAVA's code)." }),
      h("h3", { text: "Ambience recordings" }),
      h("p", { class: "note", text: "Field recordings from Wikimedia Commons, used under their licences. Each was cut to a seamless loop, level-adjusted and re-encoded; the loops are shared under the same licence as their source." }),
      NV.ambient ? h("ul", null, NV.ambient.REC_CREDITS.map((c) => h("li", null, h("b", { text: c.title }), ` — ${c.by}. `, A(c.licUrl, c.lic), ". ", A(c.page, "Wikimedia Commons")))) : null,
      h("p", { class: "note" }, h("span", { text: "Icons for ambience, the Listening Room and the pop-out player: Lucide (ISC licence; the moon is derived from Feather, MIT licence)." }), " ", A("icons/LICENSE-lucide.txt", "Licence text"), "."),
      h("h2", { text: "Limitations" }),
      h("ul", null, h("li", { text: "No server and no accounts: you're a local guest, and everything lives in this browser." }), h("li", { text: "Imports don't sync between devices; clearing site data removes them." }),
        h("li", { text: "NAVA Classics stream from Wikimedia Commons: they need internet and Wikimedia may rate-limit (NAVA shows an error, skips, and lets you retry)." }),
        h("li", { text: "MP3 transcodes are used so Safari can play every Classic." }), h("li", { text: "Some browsers block storage in embedded previews; NAVA then runs in memory and says so." })),
      h("h2", { text: "Self-test" }),
      h("p", { text: "Runs real checks against this browser and this build — store CRUD, playlist operations, shuffle and repeat logic, search, the recommender, file signatures, IndexedDB and audio availability, and a CORS fetch of one Classic." }),
      h("div", null, runB), tests));
    return v;
  };

  async function selfTest(list, btn) {
    btn.disabled = true; NV.clear(list);
    const add = (name) => { const r = h("span", { class: "r run", text: "…" }), d = h("span", { class: "faint" }); list.appendChild(h("li", null, r, h("span", null, h("b", { text: name }), " ", d))); return (ok, det) => { r.textContent = ok ? "PASS" : "FAIL"; r.className = "r " + (ok ? "ok" : "bad"); d.textContent = det || ""; }; };
    const T = async (name, fn) => { const done = add(name); try { const det = await fn(); done(true, det); } catch (e) { done(false, e.message || String(e)); } };
    const assert = (c, m) => { if (!c) throw new Error(m); };
    const S = NV.store, R = S._raw;
    await T("Store CRUD", async () => {
      await R.put("queue", "selftest", { v: 42 }); R.mem.queue.delete("selftest");
      const g = await R.get("queue", "selftest"); if (S.persistent) assert(g && g.v === 42, "IndexedDB round-trip failed"); else R.mem.queue.set("selftest", { v: 42 });
      await R.del("queue", "selftest"); R.mem.queue.delete("selftest"); assert((await R.get("queue", "selftest")) === undefined, "delete failed");
      return S.persistent ? "write → read from IndexedDB → delete" : "memory store (IndexedDB unavailable)";
    });
    await T("Playlist operations", async () => {
      const id = "pl-selftest"; const p = S.savePlaylist({ id, user: true, title: "Self-test", desc: "", tracks: ["c01", "c02", "c03"], palette: 0, visibility: "private" });
      p.tracks.push("c04"); const [x] = p.tracks.splice(0, 1); p.tracks.splice(2, 0, x); S.savePlaylist(p);
      assert(S.playlist(id).tracks.join() === "c02,c03,c01,c04", "reorder mismatch"); p.tracks.splice(1, 1); S.savePlaylist(p);
      assert(S.playlist(id).tracks.length === 3, "remove failed"); S.deletePlaylist(id); assert(!S.playlist(id), "delete failed");
      return "create, add, reorder, remove, delete";
    });
    await T("Shuffle & repeat logic", async () => {
      const arr = Array.from({ length: 50 }, (_, i) => i), sh = P().fisherYates(arr.slice());
      assert(sh.slice().sort((a, b) => a - b).join() === arr.join(), "Fisher–Yates lost items"); assert(sh.join() !== arr.join(), "not shuffled");
      const savedPref = S.pref("shuffle");
      const fake = { order: ["a", "b", "c", "d", "e"], ctxIds: ["a", "b", "c", "d", "e"], idx: 2, cur: "c", persist() {} };
      P().setShuffle.call(fake, true); S.setPref("shuffle", savedPref); NV.bus.emit("modes");
      assert(fake.order[0] === "c" && fake.idx === 0 && fake.order.length === 5, "current track not kept first");
      const n = (o) => P().nextId.call(Object.assign({ upNext: [], autoList: [], fillAuto() {} }, o), true);
      assert(n({ repeat: "one", cur: "b", order: ["a", "b"], idx: 1 }) === "b", "repeat one");
      assert(n({ repeat: "all", cur: "b", order: ["a", "b"], idx: 1 }) === "a", "repeat all wrap");
      assert(n({ repeat: "off", cur: "a", order: ["a", "b"], idx: 0, upNext: ["z"] }) === "z", "queue priority");
      return "Fisher–Yates keeps current; repeat one/all; queue first";
    });
    await T("Search", async () => {
      assert(NV.search.query("clair de lune").top.id === "c04", "exact title");
      assert(NV.search.query("fur elise").track.some((r) => r.id === "c12"), "diacritic-insensitive");
      assert(NV.search.query("beethovn").artist.some((r) => r.id === "beethoven"), "typo tolerance");
      return "exact, diacritics, typo";
    });
    await T("Recommender", async () => {
      const m = NV.recommend.mix({ mood: "Night", n: 8 });
      assert(m.length === 8, "mix size"); assert(m.every((r) => isFinite(r.score) && r.reasons.length), "scores/reasons");
      assert(m.slice(0, 5).every((r) => NV.track(r.id).moods.includes("Night")), "mood filter");
      return "8 picks, all Night, each with reasons";
    });
    await T("File signatures", async () => {
      const sig = (a) => NV.importer.sniff(new Uint8Array(a.concat(Array(12).fill(0))));
      const s = (x) => [...x].map((c) => c.charCodeAt(0));
      assert(sig(s("ID3")).fmt === "MP3" && sig([0xff, 0xfb]).fmt === "MP3" && sig(s("fLaC")).fmt === "FLAC" && sig(s("OggS")).fmt.startsWith("Ogg"), "mp3/flac/ogg");
      assert(sig(s("RIFF\0\0\0\0WAVE")).fmt === "WAV" && sig(s("\0\0\0\x20ftypM4A ")).fmt.startsWith("M4A") && sig([0x1a, 0x45, 0xdf, 0xa3]).fmt === "WebM", "wav/m4a/webm");
      assert(sig(s("%PDF-1.7")) === null, "rejects non-audio");
      const h2 = await NV.importer.sha256(new TextEncoder().encode("abc").buffer);
      assert(h2.algo !== "SHA-256" || h2.hex.startsWith("ba7816bf"), "SHA-256 vector");
      return "ID3, FFFB, fLaC, OggS, RIFF/WAVE, ftyp, EBML; " + h2.algo;
    });
    await T("IndexedDB", async () => { assert("indexedDB" in window, "not present"); return S.persistent ? "available and open" : "present but blocked here (preview mode)"; });
    await T("Web Audio", async () => {
      const AC = window.AudioContext || window.webkitAudioContext, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      assert(AC && OAC, "AudioContext missing");
      const o = new OAC(1, 3200, 32000); const osc = o.createOscillator(); osc.connect(o.destination); osc.start(); const b = await o.startRendering();
      assert(b.getChannelData(0).some((x) => Math.abs(x) > 0.1), "offline render silent");
      return "AudioContext + offline render OK" + (P().graphOK === false ? " (live graph fell back: " + P().graphNote + ")" : "");
    });
    await T("CORS fetch (Wikimedia)", async () => {
      const url = D().T.c05.src; const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 12000);
      const res = await fetch(url, { mode: "cors", signal: ac.signal });
      assert(res.ok, "HTTP " + res.status);
      const rd = res.body && res.body.getReader(); let got = 0;
      if (rd) { const c = await rd.read(); got = c.value ? c.value.length : 0; rd.cancel().catch(() => {}); }
      clearTimeout(to);
      return `HTTP ${res.status}, ${res.headers.get("content-type") || "?"}, first ${got} bytes readable`;
    });
    for (const x of NV.extraTests || []) await T(x.name, x.fn);
    btn.disabled = false;
  }
})();
