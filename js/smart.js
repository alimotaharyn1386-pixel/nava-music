/* NAVA — Smart playlists: rule engine (any/all), create/edit dialog with live preview, auto-updating view, Library integration. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const P = () => NV.player, D = () => NV.data;
  const ui = (NV.ui = NV.ui || {});
  const V = (NV.views = NV.views || {});
  const DAY = 86400000;

  const SOURCES = [["classic", "NAVA Classics"], ["gen", "NAVA Sketch"], ["import", "Imported"]];
  const SORTS = [["plays", "Most played"], ["recent", "Recently played"], ["title", "Title"], ["random", "Random"]];
  const FIELDS = [
    ["genre", "Genre"], ["mood", "Mood"], ["artist", "Artist"], ["source", "Source"], ["liked", "Liked"],
    ["plays", "Play count ≥"], ["never", "Never played"], ["added", "Added in last"],
  ];
  const HAS_OP = { genre: 1, mood: 1, artist: 1, source: 1 };

  function universe() { return D().tracks.concat(NV.store.imports()); }
  /* main genres that have tracks (the genre tree); a rule saved with an older genre id still matches */
  function genreOpts() { const o = D().genreTree().map((g) => [g.id, g.name]); if (NV.store.imports().length) o.push(["imported", "Imported (no genre)"]); return o; }
  function artistOpts() { const s = new Set(); universe().forEach((t) => s.add(NV.artistName(t))); return [...s].sort((a, b) => a.localeCompare(b)).map((n) => [n, n]); }
  function valueOpts(f) {
    if (f === "genre") return genreOpts();
    if (f === "mood") return D().MOODS.map((m) => [m, m]);
    if (f === "artist") return artistOpts();
    if (f === "source") return SOURCES;
    if (f === "liked") return [["yes", "is liked"], ["no", "is not liked"]];
    return null;
  }
  function defaultRule(f) {
    const o = valueOpts(f);
    if (f === "plays") return { f, v: 2 };
    if (f === "added") return { f, v: 30 };
    if (f === "never") return { f };
    return { f, op: "is", v: o && o[0] ? o[0][0] : "" };
  }

  /* ---------- engine ---------- */
  function liveCtx() {
    const likes = new Map(NV.store.list("likes").map((x) => [x.id, x.at]));
    return { stats: NV.store.stats(), likes, now: Date.now() };
  }
  function addedAt(t, c) { return t.kind === "import" ? t.added || null : c.likes.get(t.id) || null; }
  function test(r, t, c) {
    const st = c.stats[t.id];
    let ok;
    switch (r.f) {
      case "genre": ok = t.genre === r.v || t.g === r.v || t.sub === r.v; break;
      case "mood": ok = (t.moods || []).includes(r.v); break;
      case "artist": ok = NV.artistName(t) === r.v; break;
      case "source": ok = t.kind === r.v; break;
      case "liked": return c.likes.has(t.id) === (r.v !== "no");
      case "plays": return ((st && st.plays) || 0) >= Math.max(0, +r.v || 0);
      case "never": return !st || !st.plays;
      case "added": { const a = addedAt(t, c); return !!a && c.now - a <= Math.max(0, +r.v || 0) * DAY; }
      default: return false;
    }
    return r.op === "not" ? !ok : ok;
  }
  function evaluate(def, c) {
    c = c || liveCtx();
    const rules = (def.rules || []).filter((r) => r && r.f);
    const pool = c.tracks || universe();
    const any = def.match === "any";
    let out = pool.filter((t) => !rules.length || (any ? rules.some((r) => test(r, t, c)) : rules.every((r) => test(r, t, c))));
    const st = (id) => c.stats[id] || {};
    const seed = (def.seed || "") + new Date(c.now).toDateString();
    const sorters = {
      plays: (a, b) => (st(b.id).plays || 0) - (st(a.id).plays || 0) || (st(b.id).last || 0) - (st(a.id).last || 0) || a.title.localeCompare(b.title),
      recent: (a, b) => (st(b.id).last || 0) - (st(a.id).last || 0) || a.title.localeCompare(b.title),
      title: (a, b) => a.title.localeCompare(b.title),
      random: (a, b) => NV.hash(seed + a.id) - NV.hash(seed + b.id),
    };
    out.sort(sorters[def.sort] || sorters.plays);
    const lim = Math.max(0, Math.floor(+def.limit || 0));
    if (lim) out = out.slice(0, lim);
    return out.map((t) => t.id);
  }
  function labelOf(list, k) { const x = (list || []).find((o) => o[0] === k); return x ? x[1] : k; }
  function describe(def) {
    const parts = (def.rules || []).map((r) => {
      if (r.f === "plays") return `played ${r.v}+ times`;
      if (r.f === "never") return "never played";
      if (r.f === "added") return `added in the last ${r.v} days`;
      if (r.f === "liked") return r.v === "no" ? "not liked" : "liked";
      return `${labelOf(FIELDS, r.f).toLowerCase()} ${r.op === "not" ? "is not" : "is"} ${labelOf(valueOpts(r.f), r.v)}`;
    });
    const head = parts.length ? (def.match === "any" ? "Any of: " : "All of: ") + parts.join(" · ") : "Every track";
    return `${head}. Sorted by ${labelOf(SORTS, def.sort).toLowerCase()}${+def.limit ? `, limit ${def.limit}` : ""}.`;
  }
  const isSmart = (p) => !!(p && p.smart);
  const smartLists = () => NV.store.playlists().filter(isSmart);

  /* ---------- dialog ---------- */
  function dialog(existing) {
    const def = existing ? JSON.parse(JSON.stringify(existing.smart)) : { match: "all", rules: [defaultRule("genre")], sort: "plays", limit: 25 };
    const name = h("input", { class: "input", id: "sp-name", maxlength: 100, value: existing ? existing.title : (NV.t ? NV.t("Smart playlist #" + (smartLists().length + 1)) : "Smart playlist #" + (smartLists().length + 1)) });
    const match = h("select", { class: "select", id: "sp-match", "aria-label": "Match" }, [["all", "all rules"], ["any", "any rule"]].map(([k, l]) => h("option", { value: k, text: l, selected: def.match === k })));
    const rulesBox = h("div", { class: "x-rules", role: "list", "aria-label": "Rules" });
    const sort = h("select", { class: "select", id: "sp-sort" }, SORTS.map(([k, l]) => h("option", { value: k, text: l, selected: def.sort === k })));
    const limit = h("input", { class: "input", id: "sp-limit", type: "number", min: 0, max: 500, step: 1, value: def.limit || 0, inputmode: "numeric" });
    const preview = h("p", { class: "x-preview", role: "status", "aria-live": "polite" });
    const err = h("p", { class: "note", role: "alert", style: { color: "var(--danger)" } });

    function sel(label, opts, val, on) {
      const s = h("select", { class: "select", "aria-label": label }, opts.map(([k, l]) => h("option", { value: k, text: l, selected: String(val) === String(k) })));
      s.addEventListener("change", () => on(s.value));
      return s;
    }
    function drawRules() {
      NV.clear(rulesBox);
      def.rules.forEach((r, i) => {
        const n = i + 1;
        const cells = [sel("Rule " + n + " field", FIELDS, r.f, (f) => { def.rules[i] = defaultRule(f); drawRules(); update(); })];
        if (HAS_OP[r.f]) cells.push(sel("Rule " + n + " condition", [["is", "is"], ["not", "is not"]], r.op || "is", (v) => { r.op = v; update(); }));
        const vo = valueOpts(r.f);
        if (vo) cells.push(sel("Rule " + n + " value", vo, r.v, (v) => { r.v = v; update(); }));
        else if (r.f === "plays" || r.f === "added") {
          const inp = h("input", { class: "input", type: "number", min: r.f === "added" ? 1 : 0, max: 9999, step: 1, value: r.v, "aria-label": "Rule " + n + (r.f === "added" ? " days" : " minimum plays"), inputmode: "numeric" });
          inp.addEventListener("input", () => { r.v = Math.max(0, Math.floor(+inp.value || 0)); update(); });
          cells.push(h("span", { class: "x-num" }, inp, h("span", { class: "note", text: r.f === "added" ? "days" : "plays" })));
        } else cells.push(h("span", { class: "note", text: "no play in history" }));
        cells.push(NV.iconBtn("close", "Remove rule " + n, () => { def.rules.splice(i, 1); drawRules(); update(); }, { cls: "sm" }));
        rulesBox.appendChild(h("div", { class: "x-rule", role: "listitem" }, cells));
      });
    }
    function update() {
      def.match = match.value; def.sort = sort.value; def.limit = Math.max(0, Math.floor(+limit.value || 0));
      const ids = evaluate(Object.assign({ seed: existing ? existing.id : "new" }, def));
      NV.clear(preview);
      preview.append(h("b", { text: `${ids.length} track${ids.length === 1 ? "" : "s"} match` }),
        ids.length ? " — " + ids.slice(0, 3).map((id) => NV.track(id).title).join(", ") + (ids.length > 3 ? "…" : "") : " — try loosening a rule.");
    }
    match.addEventListener("change", update); sort.addEventListener("change", update); limit.addEventListener("input", update);
    const addB = h("button", { class: "btn btn-sm", type: "button", onclick: () => { def.rules.push(defaultRule("mood")); drawRules(); update(); const s = rulesBox.querySelectorAll(".x-rule select"); s.length && s[s.length - 1].focus(); } }, icon("plus"), "Add rule");
    const body = h("div", { class: "x-smart" },
      h("label", { class: "f", for: "sp-name" }, "Name", name),
      h("div", { class: "x-line" }, h("label", { for: "sp-match", text: "Include tracks that match" }), match),
      rulesBox, h("div", null, addB),
      h("div", { class: "x-line" }, h("label", { class: "f", for: "sp-sort" }, "Sort by", sort), h("label", { class: "f", for: "sp-limit" }, "Limit (0 = none)", limit)),
      preview, err,
      h("p", { class: "note", text: "“Added” means imported, or liked, on this device. Smart playlists update by themselves as you listen." }));
    drawRules(); update();
    const save = () => {
      const title = name.value.trim();
      if (!title) { err.textContent = "Give it a name."; name.focus(); return false; }
      if (!def.rules.length) { err.textContent = "Add at least one rule."; return false; }
      update();
      const clean = { match: def.match, rules: def.rules.map((r) => ({ ...r })), sort: def.sort, limit: def.limit };
      const p = existing || { id: "sp-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user: true, desc: "", cover: null, visibility: "private", palette: Math.floor(Math.random() * NV.PALETTES.length), created: Date.now() };
      p.title = title; p.smart = clean; p.tracks = evaluate(Object.assign({ seed: p.id }, clean));
      NV.store.savePlaylist(p);
      NV.toast(existing ? "Rules updated" : "Created smart playlist " + title);
      if (!existing) NV.go("#/playlist/" + p.id); else NV.rerender();
    };
    name.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = name.closest(".dialog").querySelector(".btn-primary"); b && b.click(); } });
    NV.dialog({ title: existing ? "Edit smart playlist" : "New smart playlist", body, actions: [{ label: "Cancel" }, { label: existing ? "Save rules" : "Create", primary: true, onClick: save }] });
  }

  async function remove(id) {
    const p = NV.store.playlist(id); if (!p) return;
    if (!(await NV.confirm("Delete smart playlist?", `“${p.title}” and its rules will be removed. Your tracks stay where they are.`, "Delete"))) return;
    NV.store.deletePlaylist(id); NV.go("#/library");
    NV.toast("Deleted " + p.title, { undo: () => NV.store.savePlaylist(p) });
  }

  /* ---------- view (takes over #/playlist/:id for smart playlists) ---------- */
  let shownId = null;
  function smartView(p) {
    shownId = p.id;
    const ids = evaluate(Object.assign({ seed: p.id }, p.smart));
    const v = ui.view(p.title, { spec: { c1: NV.PALETTES[(p.palette || 0) % 8][0], c2: NV.PALETTES[(p.palette || 0) % 8][1] } });
    const ctx = { label: p.title, href: "#/playlist/" + p.id };
    v.append(h("header", { class: "phead" }, h("div", { class: "art" }, h("img", { src: NV.artUrl(p, "playlist"), alt: "", width: 232, height: 232 })),
      h("div", { class: "meta" },
        h("p", { class: "eyebrow" }, h("span", { class: "badge x-smart-badge", text: "Smart" }), " Auto-updating · local only"),
        h("h1", { class: "display", text: p.title }),
        h("p", { class: "desc", text: describe(p.smart) }),
        h("p", { class: "byline", text: `${ids.length} track${ids.length === 1 ? "" : "s"}${ids.length && ui.totalDur(ids) ? " · " + ui.totalDur(ids) : ""}` }))));
    const menu = [
      { label: "Edit rules", icon: "edit", fn: () => dialog(p) },
      { label: "Add to queue", icon: "queue", fn: () => { P().addToQueue(ids); NV.toast("Added to queue"); } },
      { label: "Save a snapshot as a playlist", icon: "plus", fn: () => ui.duplicatePlaylist({ ...p, smart: undefined, tracks: ids, user: false }) },
      "-", { label: "Delete smart playlist", icon: "trash", fn: () => remove(p.id) }];
    v.append(h("div", { class: "actions-row" },
      ids.length ? h("button", { class: "play-fab", type: "button", "aria-label": "Play " + p.title, "data-play-ctx": ctx.href, onclick: () => P().playList(ids, 0, ctx, { shuffle: false }) }, icon("play")) : null,
      ids.length ? NV.iconBtn("shuffle", "Shuffle play", () => P().playList(ids, 0, ctx, { shuffle: true, random: true })) : null,
      h("button", { class: "btn", type: "button", onclick: () => dialog(p) }, icon("edit"), "Edit rules"),
      NV.iconBtn("more", "Smart playlist options", (e) => NV.menuAt(e.currentTarget, menu))));
    if (!ids.length) v.append(h("div", { class: "empty" }, icon("sparkle"), h("h2", { text: "Nothing matches these rules yet" }), h("p", { text: "Listen, like or import more — or loosen a rule." }), h("button", { class: "btn btn-primary", type: "button", text: "Edit rules", onclick: () => dialog(p) })));
    else v.append(NV.trackList(ids, { ctx }));
    return v;
  }
  const origPlaylist = V.playlist;
  V.playlist = function (params, query) {
    const p = NV.store.playlist(params[0]);
    if (isSmart(p)) return smartView(p);
    shownId = null;
    return origPlaylist(params, query);
  };
  const refresh = NV.debounce(() => { const r = NV.route(); if (shownId && r.name === "playlist" && r.params[0] === shownId) NV.rerender(); }, 300);
  ["history", "lib", "imports"].forEach((ev) => NV.bus.on(ev, refresh));

  /* ---------- library integration ---------- */
  const origLib = ui.libItems;
  const smartBadge = { label: "Smart playlist", short: "Smart", icon: "sparkle", tone: "mist" };
  ui.libItems = function (filter, q) {
    const items = filter === "smart" ? [] : origLib(filter, q);
    const c = liveCtx();
    if (filter === "smart") smartLists().forEach((p) => { const n = evaluate(Object.assign({ seed: p.id }, p.smart), c).length; items.push({ kind: "smart", href: "#/playlist/" + p.id, title: p.title, sub: `${n} track${n === 1 ? "" : "s"} · auto-updating`, badge: smartBadge, art: NV.artUrl(p, "playlist"), at: p.updated || 0 }); });
    items.forEach((i) => {
      const m = /^#\/playlist\/(.+)$/.exec(i.href); const p = m && NV.store.playlist(m[1]);
      if (isSmart(p)) { const n = evaluate(Object.assign({ seed: p.id }, p.smart), c).length; i.kind = "smart"; i.sub = `${n} track${n === 1 ? "" : "s"} · auto-updating`; i.badge = smartBadge; }
    });
    const nq = NV.norm(q);
    return filter === "smart" ? items.filter((i) => !nq || NV.norm(i.title + " " + i.sub + " " + (i.badge ? i.badge.label : "")).includes(nq)).sort((a, b) => b.at - a.at) : items;
  };
  /* "Add to playlist" never offers smart playlists (their tracks come from rules) */
  NV.addToPlaylistItems = function (ids) {
    const pls = NV.store.playlists().filter((p) => !isSmart(p));
    return [{ label: "New playlist…", icon: "plus", fn: () => ui.newPlaylist(ids) }, pls.length ? "-" : null,
      ...pls.map((p) => ({ label: p.title, icon: "list", fn: () => ui.addToPlaylist(p.id, ids) }))].filter(Boolean);
  };

  NV.smart = { FIELDS, SORTS, SOURCES, evaluate, describe, test, create: () => dialog(null), edit: (id) => { const p = NV.store.playlist(id); if (isSmart(p)) dialog(p); }, remove, isSmart };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Smart playlist rules", fn: async () => {
    const now = Date.now(), tracks = D().tracks;
    const c = { tracks, now, stats: { c01: { plays: 3, last: now - 1000 }, c04: { plays: 1, last: now } }, likes: new Map([["c05", now - 2 * DAY], ["c12", now - 40 * DAY]]) };
    const eq = (a, b, m) => { if (a.slice().sort().join() !== b.slice().sort().join()) throw new Error(m + ": got " + a.join(",")); };
    eq(evaluate({ match: "all", rules: [{ f: "genre", op: "is", v: "classical" }, { f: "mood", op: "is", v: "Night" }] }, c),
      tracks.filter((t) => (t.genre === "classical" || t.g === "classical") && t.moods.includes("Night")).map((t) => t.id), "all: genre ∧ mood");
    eq(evaluate({ match: "any", rules: [{ f: "plays", v: 2 }, { f: "liked", v: "yes" }] }, c), ["c01", "c05", "c12"], "any: plays ∨ liked");
    eq(evaluate({ match: "all", rules: [{ f: "liked", v: "yes" }, { f: "added", v: 7 }] }, c), ["c05"], "added in 7 days");
    const nev = evaluate({ match: "all", rules: [{ f: "source", op: "is", v: "classic" }, { f: "never" }] }, c);
    if (nev.length !== tracks.filter((t) => t.kind === "classic").length - 2) throw new Error("never played");
    const top = evaluate({ match: "all", rules: [{ f: "plays", v: 1 }], sort: "plays", limit: 1 }, c);
    eq(top, ["c01"], "sort + limit");
    if (evaluate({ match: "all", rules: [{ f: "source", op: "not", v: "gen" }] }, c).some((id) => D().T[id].kind === "gen")) throw new Error("negation");
    return "all/any, genre, mood, source, liked, plays ≥ n, never, added N days, sort, limit";
  } });
})();
