/* NAVA — views: Search, Library, Drift, History. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const D = () => NV.data, P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});
  const V = (NV.views = NV.views || {});

  /* ---------- SEARCH ---------- */
  function addRecent(q) {
    q = q.trim(); if (!q) return;
    const r = NV.store.pref("recentSearches").filter((x) => NV.norm(x) !== NV.norm(q));
    r.unshift(q.slice(0, 80)); NV.store.setPref("recentSearches", r.slice(0, 10));
  }
  V.search = function (params, query) {
    const genre = query.get("genre");
    if (genre && D().G[genre]) return genreView(genre, query.get("sub"));
    const v = NV.ui.view("Search");
    const input = h("input", { class: "input", id: "search-q", type: "search", placeholder: "What do you want to hear?", autocomplete: "off", role: "combobox", "aria-expanded": "false", "aria-controls": "sugg", "aria-autocomplete": "list", "aria-label": "Search NAVA", value: query.get("q") || "" });
    const sugg = h("ul", { class: "sugg", id: "sugg", role: "listbox", hidden: true, "aria-label": "Suggestions" });
    const results = h("div", { "aria-live": "polite" });
    let filter = "all", active = -1, items = [];
    v.append(h("h1", { class: "title", style: { margin: "4px 0 12px" }, text: "Search" }), h("div", { class: "sbox", style: { margin: "4px 0 8px" } }, icon("search"), input, sugg), results);
    function hideSugg() { sugg.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; input.removeAttribute("aria-activedescendant"); }
    function openItem(e) {
      addRecent(input.value); hideSugg();
      if (e.type === "track") { const t = NV.track(e.id); P().playList([e.id], 0, { label: "Search" }); if (t.albumId) NV.go("#/album/" + t.albumId); }
      else NV.go(`#/${e.type}/${e.id}`);
    }
    function showSugg() {
      NV.clear(sugg); items = input.value.trim() ? NV.search.suggest(input.value) : [];
      if (!items.length || document.activeElement !== input) return hideSugg();
      items.forEach((e, i) => sugg.appendChild(h("li", { role: "option", id: "sg-" + i, "aria-selected": String(i === active), onmousedown: (ev) => { ev.preventDefault(); openItem(e); } },
        icon({ track: "note", artist: "user", album: "disc", playlist: "list" }[e.type]), h("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, h("b", { text: e.title }), h("span", { class: "faint", text: " · " + (e.type === "track" ? e.sub : e.type) })))));
      sugg.hidden = false; input.setAttribute("aria-expanded", "true");
    }
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (sugg.hidden) showSugg(); if (!items.length) return;
        e.preventDefault(); active = (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        [...sugg.children].forEach((li, i) => li.setAttribute("aria-selected", String(i === active))); input.setAttribute("aria-activedescendant", "sg-" + active);
      } else if (e.key === "Enter") { e.preventDefault(); if (active >= 0 && items[active]) openItem(items[active]); else { addRecent(input.value); hideSugg(); run(); } }
      else if (e.key === "Escape") { if (!sugg.hidden) { e.stopPropagation(); hideSugg(); } else if (input.value) { input.value = ""; run(); } }
    });
    input.addEventListener("blur", () => setTimeout(hideSugg, 120));
    const run = () => {
      history.replaceState(history.state, "", "#/search" + (input.value.trim() ? "?q=" + encodeURIComponent(input.value.trim()) : ""));
      NV.clear(results); const q = input.value.trim();
      if (!q) return results.append(browse());
      const r = NV.search.query(q);
      if (NV.live && q.length >= 2) { const lq = q; NV.live.search(lq).then((ids) => { if (input.value.trim() !== lq || !ids.length) return; const known = new Set(r.album.map((e) => e.id)); const fresh = ids.filter((id) => !known.has(id) && D().AL[id]);
        if (!fresh.length) return; const old = results.querySelector(".live-res"); if (old) old.remove();
        results.append(h("section", { class: "sec live-res", "aria-label": "From Audius and Jamendo" }, h("div", { class: "sec-head" }, h("h2", { text: "From Audius and Jamendo" })), h("div", { class: "cardgrid" }, fresh.slice(0, 24).map((id) => NV.ui.albumCard(D().AL[id]))))); }); }
      const chips = h("div", { class: "moods s-chips", role: "group", "aria-label": "Filter results" }, [["all", "All"], ["track", "Songs"], ["artist", "Artists"], ["album", "Albums"], ["playlist", "Playlists"]].map(([k, l]) =>
        h("button", { class: "chip", type: "button", "aria-pressed": String(filter === k), text: l + (k !== "all" ? ` (${r[k].length})` : ""), onclick: () => { filter = k; run(); } })));
      results.append(chips);
      if (!r.all.length) { results.append(h("div", { class: "empty" }, icon("search"), h("h2", null, "No results for “", q, "”"), h("p", { text: "Check the spelling, try fewer words, or browse a genre below." })), browse(true)); return; }
      const click = () => addRecent(q);
      if (filter === "all") {
        const top = r.top;
        const topEl = h("a", { class: "top-result", href: top.type === "track" ? "#/album/" + (NV.track(top.id).albumId || "") : `#/${top.type}/${top.id}`, onclick: click },
          (() => { const ar = h("div", { class: "art" + (top.type === "artist" ? " round" : "") }, h("img", { src: artFor(top), alt: "", width: 96, height: 96 })); return top.type === "track" ? NV.coverPlay(ar, top.id, () => { click(); playEntity(top); }) : ar; })(), h("p", { class: "t", text: top.title }), h("p", { class: "muted" }, top.type === "track" ? NV.trackFlags(NV.track(top.id), { pill: true, inline: true }) : null, h("span", { class: "tag", text: top.type === "track" ? "Song" : top.type[0].toUpperCase() + top.type.slice(1) }), " ", top.sub),
          h("button", { class: "play-fab", type: "button", "aria-label": "Play " + top.title, onclick: (e) => { e.preventDefault(); click(); playEntity(top); } }, icon("play")));
        results.append(h("div", { class: "split" }, h("section", { "aria-label": "Top result" }, h("div", { class: "sec-head" }, h("h2", { text: "Top result" })), topEl),
          r.track.length ? h("section", { "aria-label": "Songs" }, h("div", { class: "sec-head" }, h("h2", { text: "Songs" })), NV.trackList(r.track.slice(0, 4).map((x) => x.id), { header: false, album: false, ctx: { label: "Search: " + q } })) : h("div")));
        results.append(NV.ui.shelf("Artists", r.artist.map((e) => NV.ui.artistCard(D().A[e.id]))) || "", NV.ui.shelf("Albums", r.album.map((e) => NV.ui.albumCard(D().AL[e.id]))) || "", NV.ui.shelf("Playlists", r.playlist.map((e) => NV.ui.plCard(NV.store.playlist(e.id) || D().P[e.id]))) || "");
      } else if (filter === "track") results.append(NV.trackList(r.track.map((x) => x.id), { ctx: { label: "Search: " + q } }));
      else {
        const make = { artist: (e) => NV.ui.artistCard(D().A[e.id]), album: (e) => NV.ui.albumCard(D().AL[e.id]), playlist: (e) => NV.ui.plCard(NV.store.playlist(e.id) || D().P[e.id]) }[filter];
        results.append(r[filter].length ? h("div", { class: "cardgrid" }, r[filter].map(make)) : h("p", { class: "note", text: "No " + filter + "s match." }));
      }
    };
    // Suggestions open only on ArrowUp/Down while focused; rendering results closes them so they never cover the results.
    const deb = NV.debounce(() => { hideSugg(); run(); }, 180);
    input.addEventListener("input", () => { active = -1; hideSugg(); deb(); });
    const onScroll = () => { if (!sugg.hidden) hideSugg(); };
    const sc = document.getElementById("scroller");
    if (sc) sc.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    run();
    setTimeout(() => { if (NV.route().name === "search" && !matchMedia("(max-width: 699px)").matches) input.focus(); }, 30);
    return v;

    function browse(compact) {
      const wrap = h("div");
      if (!compact) {
        const rec = NV.store.pref("recentSearches");
        if (rec.length) wrap.append(h("section", { class: "sec", "aria-label": "Recent searches", style: { marginTop: "16px" } }, h("div", { class: "sec-head" }, h("h2", { text: "Recent searches" }), h("button", { class: "lnk", type: "button", text: "Clear all", onclick: () => { NV.store.setPref("recentSearches", []); run(); } })),
          h("div", { class: "recent" }, rec.map((q) => h("span", { class: "chip" }, h("button", { type: "button", text: q, onclick: () => { input.value = q; run(); } }), h("button", { class: "icon-btn sm", type: "button", "aria-label": "Remove " + q, onclick: () => { NV.store.setPref("recentSearches", NV.store.pref("recentSearches").filter((x) => x !== q)); run(); } }, icon("close")))))));
        const week = Date.now() - 7 * 86400000, cnt = {};
        NV.store.history().forEach((e) => { if (e.at > week && NV.track(e.id)) cnt[e.id] = (cnt[e.id] || 0) + 1; });
        const trend = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 5);
        if (trend.length) wrap.append(h("section", { class: "sec", "aria-label": "Trending on this device" }, h("div", { class: "sec-head" }, h("div", null, h("h2", { text: "Trending on this device" }), h("p", { class: "sec-sub", text: "Your most-played tracks this week" }))), NV.trackList(trend, { header: false, ctx: { label: "Trending on this device" } })));
      }
      wrap.append(h("section", { class: "sec", "aria-label": "Browse all" }, h("div", { class: "sec-head" }, h("h2", { text: "Browse all" })),
        h("h3", { class: "tiles-sub", text: "Genres" }),
        h("div", { class: "tiles" }, browseGenres().map((g) => tileIcon(h("a", { class: "tile", href: "#/search?genre=" + g.id, style: { backgroundColor: g.hue, backgroundImage: `linear-gradient(135deg, ${g.hue}, #15131a)` }, text: g.name }), g.id))),
        h("h3", { class: "tiles-sub", text: "Moods" }),
        h("div", { class: "tiles" }, D().MOODS.map((m) => tileIcon(h("a", { class: "tile", href: "#/drift?mood=" + m, style: { backgroundColor: "#3a2a14", backgroundImage: "linear-gradient(135deg, #3a2a14, #15131a)" }, text: m }), m)))));
      /* moved here from Home: NAVA playlists, classics and artists */
      if (!compact) {
        wrap.append(NV.ui.shelf("Playlists from NAVA", D().playlists.map(NV.ui.plCard)));
        wrap.append(NV.ui.shelf("NAVA Classics", D().albums.filter((a) => a.kind === "classic" && a.cat !== "open").map(NV.ui.albumCard), { sub: "Real public-domain recordings from Wikimedia Commons" }));
        const sim = NV.recommend.similarArtists().slice(0, 8), because = sim.find((x) => x.because);
        wrap.append(NV.ui.shelf(because ? "Because you listened to " + D().A[because.because].name : "Artists to know", sim.map((x) => NV.ui.artistCard(D().A[x.id], "Artist"))));
      }
      return wrap;
    }
  };
  /* Browse all: a drawn icon for each genre and mood (replaces the plain ring). 48x48 line art, currentColor. */
  const TILE_ICONS = {
    classical: '<path d="M24 5v6M21 11h6"/><path d="M24 11c-4 0-7 2-7 5.5 0 2 1.2 3.2 1.2 4.5S15 23 15 28c0 7 4 13 9 13s9-6 9-13c0-5-3.2-5.7-3.2-7S31 18.5 31 16.5C31 13 28 11 24 11z"/><path d="M20 25.5c.8 1 .8 2.5 0 3.5M28 25.5c-.8 1-.8 2.5 0 3.5M24 17v19"/><path d="M21 41l3 3 3-3"/>',
    ambient: '<path d="M5 30c3.5-3 6.5-3 10 0s6.5 3 10 0 6.5-3 10 0 6.5 3 9 1"/><path d="M5 38c3.5-3 6.5-3 10 0s6.5 3 10 0 6.5-3 10 0 6.5 3 9 1"/><path d="M33 8a8 8 0 1 0 7 12 7 7 0 0 1-7-12z"/>',
    dreampop: '<path d="M14 34h21a7 7 0 0 0 0-14 10 10 0 0 0-19-2 8 8 0 0 0-2 16z"/><path d="M9 9v5M6.5 11.5h5M39 7v4M37 9h4M41 38v4M39 40h4"/>',
    indierock: '<rect x="5" y="12" width="38" height="25" rx="3"/><circle cx="15" cy="24.5" r="5"/><circle cx="33" cy="24.5" r="5"/><path d="M15 24.5h18M12 37l2.5-5h19l2.5 5"/>',
    neosoul: '<rect x="18" y="5" width="12" height="20" rx="6"/><path d="M12 21a12 12 0 0 0 24 0M24 33v8M17 43h14M18 12h4M18 17h4"/>',
    afrojazz: '<path d="M25 5l7 4v20a9 9 0 0 1-18 0v-4"/><path d="M9 20l5 5 5-5z"/><circle cx="32" cy="15" r="1.6" fill="currentColor"/><circle cx="32" cy="21" r="1.6" fill="currentColor"/><circle cx="32" cy="27" r="1.6" fill="currentColor"/><path d="M21 4l4 1"/>',
    folk: '<path d="M29 6l5 5-9 9"/><path d="M25 20a9 9 0 0 0-11 2 6 6 0 0 1-6 2c-4 3-4 10 1 15s12 5 15 1a6 6 0 0 1 2-6 9 9 0 0 0 2-11z"/><circle cx="20" cy="30" r="3"/><path d="M14 36l2-2"/>',
    techno: '<rect x="5" y="8" width="38" height="32" rx="4"/><circle cx="20" cy="24" r="10"/><circle cx="20" cy="24" r="2.5"/><path d="M37 13v10l-6 7M37 34h.01"/>',
    piano: '<rect x="5" y="10" width="38" height="28" rx="3"/><path d="M14.5 10v28M24 10v28M33.5 10v28"/><path d="M11 10v15h7V10M20.5 10v15h7V10M30 10v15h7V10" fill="currentColor"/>',
    Chill: '<path d="M10 20h24v8a12 12 0 0 1-24 0z"/><path d="M34 22h3a5 5 0 0 1 0 10h-4M8 44h28M17 6c-2 3 2 5 0 9M25 6c-2 3 2 5 0 9"/>',
    Focus: '<path d="M7 30v-6a17 17 0 0 1 34 0v6"/><rect x="5" y="28" width="8" height="13" rx="3"/><rect x="35" y="28" width="8" height="13" rx="3"/>',
    Melancholy: '<path d="M13 28h22a7 7 0 0 0 0-14 10 10 0 0 0-19-2 7 7 0 0 0-3 16z"/><path d="M16 34l-2 5M24 34l-2 5M32 34l-2 5"/>',
    Energy: '<path d="M27 4L10 27h13l-3 17 17-23H24z"/>',
    Romance: '<path d="M24 41S7 31 7 18.5A9.5 9.5 0 0 1 24 13a9.5 9.5 0 0 1 17 5.5C41 31 24 41 24 41z"/>',
    Night: '<path d="M30 7a15 15 0 1 0 12 23A13 13 0 0 1 30 7z"/><path d="M12 9v4M10 11h4M40 6v3M38.5 7.5h3"/>',
  };
  const TILE_ALIAS = { electronic: "techno", "funk-soul": "neosoul", hiphop: "indierock", pop: "dreampop", "jazz-blues": "afrojazz", "folk-regional": "folk", rock: "folk" };
  function tileIcon(el, key) {
    const svg = TILE_ICONS[key] || TILE_ICONS[TILE_ALIAS[key]]; if (!svg) return el;
    const s = document.createElement("span"); s.className = "tile-ic"; s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" focusable="false">' + svg + "</svg>";
    el.classList.add("has-ic"); el.appendChild(s); return el;
  }
  NV.ui.tileIcon = tileIcon;
  function artFor(e) { return e.type === "track" ? NV.artFor(NV.track(e.id)) : e.type === "artist" ? NV.artUrl(D().A[e.id], "artist") : e.type === "album" ? NV.artUrl(D().AL[e.id], "album") : NV.artUrl(NV.store.playlist(e.id) || D().P[e.id], "playlist"); }
  function playEntity(e) {
    if (e.type === "track") P().playList([e.id], 0, { label: "Search" });
    else if (e.type === "artist") NV.ui.playArtist(e.id);
    else if (e.type === "album") { const a = D().AL[e.id]; P().playList(a.tracks, 0, { label: a.title, href: "#/album/" + a.id }); }
    else { const p = NV.store.playlist(e.id) || D().P[e.id]; P().playList(p.tracks, 0, { label: p.title, href: "#/playlist/" + p.id }); }
  }
  /* Browse tiles: main genres only, each with at least 6 tracks that play here (in Persian, without a VPN) */
  const playableHere = (t) => !(t.vpn && NV.isFa && NV.isFa());
  function browseGenres() {
    const n = {}; D().tracks.forEach((t) => { if (playableHere(t)) { const m = D().mainOf(t); n[m] = (n[m] || 0) + 1; } });
    return D().GENRES.filter((g) => g.main && g.id !== "other" && (n[g.id] || 0) >= 6).sort((a, b) => n[b.id] - n[a.id]);
  }
  function genreView(gid, sub) {
    const g = D().G[gid], isMain = !!g.main;
    const v = NV.ui.view(g.name, { spec: { c1: g.hue, c2: g.hue } });
    const inG = (t) => (isMain ? D().mainOf(t) === gid : t.genre === gid);
    const all = D().tracks.filter(inG);
    const subs = isMain ? (g.sub || []).map((s) => ({ s, n: all.filter((t) => t.sub === s.id).length })).filter((x) => x.n > 0) : [];
    const pick = sub && subs.some((x) => x.s.id === sub) ? sub : null;
    const ids = all.filter((t) => !pick || t.sub === pick).sort((a, b) => playableHere(b) - playableHere(a)).map((t) => t.id);
    const href = "#/search?genre=" + gid + (pick ? "&sub=" + pick : "");
    v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow", text: "Genre" }), h("h1", { class: "display", text: g.name })));
    if (subs.length > 1) v.append(h("div", { class: "moods", role: "group", "aria-label": "Subgenres" }, [h("a", { class: "chip", href: "#/search?genre=" + gid, "aria-current": pick ? null : "page", text: "All" })].concat(subs.map((x) => h("a", { class: "chip", href: "#/search?genre=" + gid + "&sub=" + x.s.id, "aria-current": pick === x.s.id ? "page" : null, text: x.s.en })))));
    v.append(h("div", { class: "actions-row" }, h("button", { class: "play-fab", type: "button", "aria-label": "Play " + g.name, "data-play-ctx": href, onclick: () => P().playList(ids, 0, { label: g.name, href }) }, icon("play")), NV.iconBtn("shuffle", "Shuffle", () => P().playList(ids, 0, { label: g.name }, { shuffle: true, random: true }))));
    const alb = D().albums.filter((a) => a.tracks.some((id) => ids.includes(id)) || (gid === "classical" && !pick && a.kind === "classic" && a.cat !== "open"));
    v.append(NV.ui.shelf("Albums", alb.map(NV.ui.albumCard)) || "");
    v.append(h("section", { class: "sec" }, h("div", { class: "sec-head" }, h("h2", { text: "Tracks" })), NV.trackList(ids, { ctx: { label: g.name, href } })));
    return v;
  }

  /* ---------- LIBRARY ---------- */
  V.library = function (params) {
    if (params[0] === "imports") return importsView();
    const v = NV.ui.view("Your Library", { tools: [h("button", { class: "btn btn-sm", type: "button", "aria-label": "Smart playlist", title: "Smart playlist", onclick: () => NV.smart && NV.smart.create() }, icon("sparkle"), h("span", { class: "lbl", text: "Smart playlist" })), h("button", { class: "btn btn-sm", type: "button", "aria-label": "New playlist", title: "New playlist", onclick: () => NV.ui.newPlaylist() }, icon("plus"), h("span", { class: "lbl", text: "New playlist" }))] });
    let filter = "all", sort = "recent", q = "";
    const out = h("div");
    const seg = h("div", { class: "seg lib-filter", role: "group", "aria-label": "Filter" });
    const FILTERS = [["all", "All"], ["playlists", "Playlists"], ["albums", "Albums"], ["artists", "Artists"], ["imports", "Imported"], ["smart", "Smart"]];
    const sel = h("select", { class: "select", "aria-label": "Sort", style: { width: "auto", minHeight: "40px" } }, [["recent", "Recently added"], ["alpha", "Alphabetical"], ["kind", "Type"]].map(([k, l]) => h("option", { value: k, text: l })));
    const search = h("input", { class: "input", type: "search", placeholder: "Search in Your Library", "aria-label": "Search in Your Library", style: { maxWidth: "260px", minHeight: "40px" } });
    const viewB = NV.iconBtn("grid", "Toggle grid / list", () => { NV.store.setPref("libView", NV.store.pref("libView") === "grid" ? "list" : "grid"); draw(); });
    /* Your Sound left the phone tab bar; it opens from a card at the top of the Library */
    const sound = h("a", { class: "lib-sound", href: "#/stats" }, h("span", { class: "lib-sound-ic", "aria-hidden": "true" }, icon("stats")), h("span", null, h("b", { text: "Your Sound" }), h("small", { text: "Minutes, favourites and your listening rhythm" })), icon("right"));
    v.append(h("h1", { class: "title", style: { margin: "8px 0 16px" }, text: "Your Library" }), sound, h("div", { style: { display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center", marginBottom: "18px" } }, seg, search, sel, viewB), out);
    FILTERS.forEach(([k, l]) => seg.appendChild(h("button", { type: "button", "aria-pressed": String(k === filter), "data-f": k, text: l, onclick: () => { filter = k; seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === k))); draw(); } })));
    sel.addEventListener("change", () => { sort = sel.value; draw(); });
    search.addEventListener("input", NV.debounce(() => { q = search.value; draw(); }, 150));
    function draw() {
      NV.clear(out);
      let items = NV.ui.libItems(filter, q);
      if (sort === "alpha") items.sort((a, b) => a.title.localeCompare(b.title));
      if (sort === "kind") items.sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title));
      if (!items.length) { out.append(h("div", { class: "empty" }, icon("library"), h("h2", { text: q ? "No matches" : "Nothing here yet" }), h("p", { text: q ? "Try another search." : "Like songs, save albums, follow artists, create playlists or import your own files." }), h("div", { class: "links", style: { display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center" } }, h("a", { class: "btn btn-primary", href: "#/search", text: "Browse" }), h("a", { class: "btn", href: "#/import", text: "Import music" })))); return; }
      const grid = NV.store.pref("libView") === "grid";
      if (grid) out.append(h("div", { class: "cardgrid" }, items.map((i) => NV.card({ href: i.href, title: i.title, sub: i.sub, art: i.art, round: i.round }))));
      else out.append(h("div", { style: { display: "grid", gap: "2px", maxWidth: "860px" } }, items.map((i) => h("a", { class: "lib-item", href: i.href }, h("div", { class: "art" + (i.round ? " round" : ""), style: { width: "56px", height: "56px" } }, h("img", { src: i.art, alt: "", width: 56, height: 56, loading: "lazy" })), h("div", { style: { minWidth: 0 } }, h("div", { class: "t", text: i.title }), h("div", { class: "s", text: i.sub }))))));
      const recent = NV.store.history().slice(0, 30); const seen = new Set(); const rids = recent.map((e) => e.id).filter((id) => !seen.has(id) && seen.add(id) && NV.track(id)).slice(0, 8);
      if (filter === "all" && !q && !NV.store.list("likes").length) { /* nothing liked yet: three songs to start with */
        const sug = NV.recommend.mix({ discover: 0.3, n: 3, seed: "lib" }).map((r) => r.id);
        if (sug.length) out.append(h("section", { class: "sec", "aria-label": "Songs you might like" }, h("div", { class: "sec-head" }, h("div", null, h("h2", { text: "Songs you might like" }), h("p", { class: "sec-sub", text: "Tap the heart to keep one in Liked Songs" }))), NV.trackList(sug, { ctx: { label: "Songs you might like" } })));
      }
      if (filter === "all" && rids.length) out.append(NV.ui.shelf("Recently played", rids.map((id, i) => NV.ui.trackCard(NV.track(id), rids, i)), { more: "#/history" }));
    }
    draw();
    return v;
  };
  function importsView() {
    const v = NV.ui.view("Imported music");
    const ids = NV.store.imports().map((t) => t.id);
    v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow", text: "Stays on this device · not synced" }), h("h1", { class: "display", text: "Imported music" })),
      h("div", { class: "actions-row" }, ids.length ? h("button", { class: "play-fab", type: "button", "aria-label": "Play imported music", "data-play-ctx": "#/library/imports", onclick: () => P().playList(ids, 0, { label: "Imported music", href: "#/library/imports" }) }, icon("play")) : null, h("a", { class: "btn", href: "#/import" }, icon("upload"), "Import files")));
    if (!ids.length) v.append(h("div", { class: "empty" }, icon("upload"), h("h2", { text: "No imported files" }), h("p", { text: "Import MP3, M4A/AAC, OGG/Opus, WAV, FLAC or WebM files from your device." })));
    else v.append(NV.trackList(ids, { ctx: { label: "Imported music", href: "#/library/imports" }, menuCtx: (i) => ({ remove: async () => { if (await NV.confirm("Delete import?", "The file will be removed from this device.", "Delete")) { await NV.store.deleteImport(ids[i]); NV.rerender(); NV.toast("Import deleted"); } }, removeLabel: "Delete from this device" }) }));
    return v;
  }

  /* ---------- DRIFT ---------- */
  V.drift = function (params, query) {
    let mood = query.get("mood"); if (mood && !D().MOODS.includes(mood)) mood = null;
    const mixId = query.get("mix");
    const v = NV.ui.view("Drift", { spec: { c1: "#0f1630", c2: "#f2a541" } });
    const prof = NV.recommend.profile();
    v.append(h("header", { class: "hero", style: { marginTop: "4px" } },
      h("div", null, h("p", { class: "eyebrow", text: "Your endless mix" }), h("h1", { class: "display", style: { marginTop: "8px" }, text: mood ? "Drift · " + mood : "Drift" }),
        h("p", { class: "lede", text: prof.signals ? `Learning from ${prof.signals} signals on this device — likes, plays, completions, early skips and follows.` : "Drift learns from what you like, finish and skip — on this device only. Start anywhere; it adapts as you listen." })),
      h("div", { style: { justifySelf: "center" } }, h("div", { class: "orb", "aria-hidden": "true" }))));
    const disc = NV.store.pref("discover");
    const out = h("div");
    const slider = NV.ui.rangeSlider("Familiar to Discover", 0, 1, 0.05, disc, NV.debounce((x) => { NV.store.setPref("discover", x); drawList(); }, 200), (x) => x < 0.34 ? "Mostly familiar" : x > 0.66 ? "Mostly discovery" : "Balanced");
    v.append(h("section", { class: "sec drift-ctl", "aria-label": "Drift controls" },
      h("div", { class: "moods", role: "group", "aria-label": "Mood" }, h("button", { class: "chip", type: "button", "aria-pressed": String(!mood), text: "Any mood", onclick: () => NV.go("#/drift") }), D().MOODS.map((m) => h("button", { class: "chip", type: "button", "aria-pressed": String(mood === m), text: m, onclick: () => NV.go("#/drift?mood=" + m) }))),
      h("div", { class: "slider-row" }, h("span", { text: "Familiar" }), slider, h("span", { text: "Discover" })),
      h("div", { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
        h("button", { class: "btn btn-primary", type: "button", "data-play-src": "drift" + (mood ? ":" + mood : ""), onclick: start }, icon("play"), "Start Drift"),
        h("span", { class: "note", text: "Plays endlessly: when the queue runs low, Drift adds more with the same settings." }))));
    function start() {
      const ids = NV.recommend.mix({ mood, discover: NV.store.pref("discover"), n: 20, round: Date.now() % 997 }).map((r) => r.id);
      P().drift = { mood, discover: NV.store.pref("discover") };
      if (!NV.store.pref("autoplay")) NV.store.setPref("autoplay", true);
      P().playList(ids, 0, { label: "Drift" + (mood ? " · " + mood : ""), href: "#/drift" + (mood ? "?mood=" + mood : "") }, { shuffle: false });
    }
    function drawList() {
      NV.clear(out);
      let list, title = "Up next in your Drift", sub = "Each pick shows its strongest real signal — tap “Why?” for the full breakdown.";
      const mixes = mixId ? NV.recommend.madeForYou() : [];
      const m = mixes.find((x) => x.id === mixId);
      if (m) { list = m.ids.map((id) => ({ id })); title = m.title; sub = m.why; }
      else list = NV.recommend.mix({ mood, discover: NV.store.pref("discover"), n: 12 });
      out.append(h("section", { class: "sec", "aria-label": title }, h("div", { class: "sec-head" }, h("div", null, h("h2", { text: title }), h("p", { class: "sec-sub", text: sub })),
        m ? h("button", { class: "btn btn-primary btn-sm", type: "button", "data-play-ctx": "#/drift?mix=" + m.id, onclick: () => P().playList(m.ids, 0, { label: m.title, href: "#/drift?mix=" + m.id }) }, icon("play"), "Play mix") : null),
        h("div", { role: "list", style: { display: "grid", gap: "2px" } }, list.map((r, i) => {
          const t = NV.track(r.id), reasons = r.reasons || NV.recommend.why(r.id, { mood }), top = reasons.find((x) => x.w > 0);
          return h("div", { class: "qrow nv-drow", role: "listitem", style: { gridTemplateColumns: "48px minmax(0,1fr) auto" } }, NV.coverPlay(NV.artEl(t, "track", { size: 48 }), r.id, () => P().playList(list.map((x) => x.id), i, { label: title, href: "#/drift" })),
            h("button", { type: "button", class: "nv-drow-main", "aria-label": "Play " + t.title, onclick: () => P().playList(list.map((x) => x.id), i, { label: title, href: "#/drift" }) },
              h("span", { class: "t", text: t.title }), h("span", { class: "s" }, NV.trackFlags(t), NV.artistName(t)), top ? h("span", { class: "nv-why-tag", text: top.label }) : null),
            h("div", { class: "nv-drow-acts" }, h("button", { class: "btn btn-sm", type: "button", text: "Why?", onclick: () => NV.ui.why(r.id, { mood, discover: NV.store.pref("discover") }) }), NV.iconBtn("more", "More", (e) => NV.menuAt(e.currentTarget, NV.trackMenu(r.id)), { cls: "sm" })));
        }))));
    }
    drawList();
    v.append(out);
    const daily = NV.recommend.dailyMix().map((r) => r.id);
    v.append(h("section", { class: "sec split", "aria-label": "Daily Mix" },
      h("div", { class: "hero", style: { gridTemplateColumns: "1fr" } }, h("p", { class: "eyebrow", text: "Daily Mix · " + new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" }) }), h("h2", { class: "serif", style: { fontSize: "var(--fs-h1s)" }, text: "Today's blend" }),
        h("p", { class: "note", text: `${daily.length} tracks, re-seeded each day from the date and your taste.` }),
        h("div", { class: "actions" }, h("button", { class: "play-fab", type: "button", "aria-label": "Play Daily Mix", onclick: () => P().playList(daily, 0, { label: "Daily Mix", href: "#/drift" }) }, icon("play")))),
      h("div", { class: "box", style: { display: "grid", gap: "10px", padding: "20px" } }, h("h3", { text: "Your taste, as Drift sees it" }), tasteBars(prof),
        h("button", { class: "btn btn-sm btn-danger", type: "button", style: { justifySelf: "start" }, text: "Reset taste data", onclick: async () => { if (await NV.confirm("Reset taste data?", "Clears likes, follows and listening history on this device. Playlists and imports stay.", "Reset")) { await NV.store.resetTaste(); NV.rerender(); NV.toast("Taste data reset"); } } }))));
    const favs = NV.recommend.recentFavs();
    v.append(NV.ui.shelf("Recent favourites", favs.map((id, i) => NV.ui.trackCard(NV.track(id), favs, i, "Recent favourites"))) || "");
    const dm = NV.recommend.discoverMore().map((r) => r.id);
    v.append(NV.ui.shelf("Discover more", dm.map((id, i) => NV.ui.trackCard(NV.track(id), dm, i, "Discover more")), { sub: "Nothing here has been played or liked by you yet" }) || "");
    v.append(NV.ui.shelf("Similar artists", NV.recommend.similarArtists().map((s) => NV.ui.artistCard(D().A[s.id], s.because ? "Related to " + D().A[s.because].name : "Artist"))) || "");
    const nf = NV.recommend.newForYou().map((r) => r.id);
    v.append(NV.ui.shelf("New for you", nf.map((id, i) => NV.ui.trackCard(NV.track(id), nf, i, "New for you"))) || "");
    return v;
  };
  function tasteBars(prof) {
    const g = Object.entries(prof.genre).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (!g.length) return h("p", { class: "note", text: "No taste signals yet. Play, like or skip a few tracks and this fills in." });
    return h("ul", { class: "why", style: { listStyle: "none", padding: 0, margin: 0 } }, g.map(([k, w]) => h("li", { style: { display: "grid", gap: "4px" } }, h("span", { text: (D().G[k] || { name: k }).name }), h("span", { class: "w", style: { width: Math.round(w * 100) + "%" } }))));
  }

  /* ---------- HISTORY ---------- */
  V.history = function () {
    const v = NV.ui.view("History");
    const all = NV.store.history().filter((e) => NV.track(e.id));
    v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow", text: "On this device" }), h("h1", { class: "display", text: "History" })));
    if (!all.length) { v.append(h("div", { class: "empty" }, icon("clock"), h("h2", { text: "No plays yet" }), h("p", { text: "Everything you listen to will appear here, grouped by day." }))); return v; }
    v.append(h("div", { class: "actions-row" }, h("span", { class: "note", text: `${all.length} plays` }), h("button", { class: "btn btn-sm btn-danger", type: "button", text: "Clear history", onclick: async () => { if (await NV.confirm("Clear listening history?", "This also resets Drift's play-count signals.", "Clear")) { await NV.store.clearHistory(); NV.rerender(); NV.toast("History cleared"); } } })));
    const groups = new Map();
    const dayKey = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const today = dayKey(Date.now());
    all.slice(0, 500).forEach((e) => { const k = dayKey(e.at); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); });
    groups.forEach((list, k) => {
      const label = k === today ? "Today" : k === today - 86400000 ? "Yesterday" : new Date(k).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
      const ids = list.map((e) => e.id);
      v.append(h("section", { class: "sec", "aria-label": label }, h("div", { class: "sec-head" }, h("h2", { text: label })),
        h("div", { role: "list", style: { display: "grid", gap: "2px", maxWidth: "860px" } }, list.map((e, i) => { const t = NV.track(e.id);
          return h("div", { class: "qrow", role: "listitem", style: { gridTemplateColumns: "56px 40px minmax(0,1fr) auto" } }, h("span", { class: "mono faint", style: { fontSize: "12px" }, text: new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }), NV.coverPlay(NV.artEl(t, "track", { size: 40 }), e.id, () => P().playList(ids, i, { label: "History · " + label, href: "#/history" })),
            h("button", { type: "button", style: { textAlign: "start", minWidth: 0, minHeight: "44px" }, "aria-label": "Play " + t.title, onclick: () => P().playList(ids, i, { label: "History · " + label, href: "#/history" }) }, h("span", { class: "t", text: t.title }), h("span", { class: "s" }, NV.trackFlags(t), NV.artistName(t))),
            h("span", { class: "tag", text: e.done ? "Finished" : e.skip ? "Skipped · " + NV.fmt(e.secs) : "Listened " + NV.fmt(e.secs) })); }))));
    });
    return v;
  };
})();
