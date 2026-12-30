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
  /* an old genre link (#/search?genre=rap) opens the genre page it became */
  const LEGACY_G = { classical: ["classical"], ambient: ["electronic", "ambient"], dreampop: ["pop", "dream-pop"], indierock: ["rock", "indie-rock"], neosoul: ["funk-soul", "soul"], afrojazz: ["jazz-blues", "afro-jazz"],
    folk: ["folk-regional", "western-folk"], techno: ["electronic", "techno"], piano: ["classical", "modern-classical"], rap: ["hiphop"] };
  NV.ui.genreHref = (gid) => { const G = D().G[gid]; if (G && G.parent) return "#/genre/" + G.parent + "?sub=" + gid; if (D().TX[gid]) return "#/genre/" + gid; const L = LEGACY_G[gid]; return L ? "#/genre/" + L[0] + (L[1] ? "?sub=" + L[1] : "") : "#/genres"; };
  V.search = function (params, query) {
    const genre = query.get("genre");
    if (genre) { const to = genre === "persian" ? "#/open/persian" : NV.ui.genreHref(genre); history.replaceState(history.state, "", to); return NV.route().name === "open" ? V.open(["persian"], new URLSearchParams()) : V.genre([NV.route().params[0]], NV.route().query); }
    const see = query.get("see"), C = see && NV.ui.collections()[see];
    if (C) { /* a whole collection from Home or Search, as the songs block (list or grid, sorting, pages) */
      const v = NV.ui.view(C.title);
      v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow", text: "Collection" }), h("h1", { class: "display", text: C.title }), h("p", { class: "sec-sub", text: C.sub })));
      v.append(NV.ui.songs(C.ids, { label: C.title, href: "#/search?see=" + see }, "Songs"));
      return v; }
    const v = NV.ui.view("Search", { avatar: true });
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
      }
      /* fixed order (2026-12-15): recent searches, genres, moods, playlists, artists */
      const sec = (label, ...kids) => h("section", { class: "sec", "aria-label": label }, ...kids);
      /* 2026-12-20: Search holds the browsing Home used to carry: collections, every genre, the larger styles */
      { const C = NV.ui.collections(), EX = [["popular", "#5a1d0e", "#f2a541"], ["new", "#0e3a2e", "#5fd0a0"], ["instrumental", "#1d2550", "#8fa8ff"]];
        wrap.append(sec("Explore", h("div", { class: "sec-head" }, h("h2", { text: "Explore" })),
          h("div", { class: "tiles" }, EX.filter(([k]) => C[k].ids.length >= 8).map(([k, c1]) => tileIcon(h("a", { class: "tile", href: "#/search?see=" + k, style: { backgroundColor: c1, backgroundImage: `linear-gradient(135deg, ${c1}, #15131a)` }, text: C[k].title }), { instrumental: "piano" }[k] || k))))); }
      wrap.append(sec("Genres", h("div", { class: "sec-head" }, h("h2", { text: "Genres" }), h("div", { class: "sec-acts" }, h("a", { class: "lnk", href: "#/genres", text: "All genres" }))),
        h("div", { class: "tiles" }, D().genreTree().map((g) => NV.ui.genreTile(g)))));
      { const subs = []; D().genreTree().forEach((g) => (g.subs || []).filter((x) => x.ids.length >= 24).forEach((x) => subs.push([g, x])));
        subs.sort((a, b) => b[1].ids.length - a[1].ids.length);
        if (subs.length) wrap.append(sec("Styles", h("div", { class: "sec-head" }, h("h2", { text: "Styles" })),
          h("div", { class: "moods nv-subs s-chips", role: "group", "aria-label": "Styles" }, subs.slice(0, 30).map(([g, x]) => h("a", { class: "chip", href: "#/genre/" + g.id + "?sub=" + x.id, text: x.name + " · " + x.ids.length }))))); }
      wrap.append(sec("Moods", h("div", { class: "sec-head" }, h("h2", { text: "Moods" })),
        h("div", { class: "tiles" }, D().MOODS.map((m) => { const mt = MOOD_TILE[m] || ["#3a2a14", "#15131a"]; return tileIcon(h("a", { class: "tile mood-tile", href: "#/drift?mood=" + m, style: { backgroundColor: mt[0], backgroundImage: "linear-gradient(135deg, " + mt[0] + ", " + mt[1] + ")" }, text: m }), m); }))));
      if (compact) return wrap;
      wrap.append(NV.ui.shelf("NAVA playlists", D().playlists.map(NV.ui.plCard)) || "");
      const sim = NV.recommend.similarArtists().map((x) => x.id), seenA = new Set(sim);
      const cnt = {}; D().tracks.forEach((t) => { if (t.artistId) cnt[t.artistId] = (cnt[t.artistId] || 0) + 1; });
      const more = D().artists.filter((a) => !seenA.has(a.id) && (a.img || a.art) && !(NV.data.tracks.find((t) => t.artistId === a.id) || {}).vpn).sort((a, b) => (cnt[b.id] || 0) - (cnt[a.id] || 0) || a.name.localeCompare(b.name)).map((a) => a.id);
      const firstT = {}; D().tracks.forEach((t) => { if (t.artistId && !firstT[t.artistId]) firstT[t.artistId] = t; });
      const artBal = NV.balance(sim.concat(more.filter((id) => !sim.includes(id))).map((id) => ({ id, src: NV.srcOf(firstT[id]), artist: id, added: (firstT[id] || {}).added })), { n: 16, seed: "search-artists", perArtist: 1 });
      wrap.append(NV.ui.shelf("Artists", artBal.map((x) => NV.ui.artistCard(D().A[x.id])), { more: "#/artists", moreLabel: "All artists" }) || "");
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
    /* 2026-12-29 (Ali: some genre and Explore tiles showed a plain ring): every genre in data/taxonomy.json and every
       Explore tile has its own drawing. tools/build.mjs fails when a taxonomy genre has none (G_ICON or this map). */
    hiphop: '<rect x="5" y="15" width="38" height="24" rx="4"/><path d="M15 15v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4"/><circle cx="15" cy="28" r="6"/><circle cx="33" cy="28" r="6"/><circle cx="15" cy="28" r="1.8" fill="currentColor"/><circle cx="33" cy="28" r="1.8" fill="currentColor"/><path d="M21 20h6"/>',
    "persian-traditional": '<path d="M30 4l4 4-10 14"/><path d="M22 19c-3-2-8-1-10 3-2 3-1 6 1 8-3 2-4 6-1 9 3 4 9 3 12 0 3-3 2-7 0-9 2-2 3-5 1-8-1-2-2-3-3-3z"/><path d="M14 34l6-6M27 6l-2 3"/>',
    cinematic: '<rect x="6" y="18" width="36" height="24" rx="3"/><path d="M6 18l4-11 34 8-2 3"/><path d="M15 9l4 11M25 11.5l4 8M35 14l3 5"/><path d="M20 27l9 3.5-9 3.5z" fill="currentColor"/>',
    world: '<circle cx="24" cy="24" r="18"/><path d="M6 24h36M24 6c-6 5-6 31 0 36M24 6c6 5 6 31 0 36M9 14h30M9 34h30"/>',
    spoken: '<path d="M8 10h32a3 3 0 0 1 3 3v17a3 3 0 0 1-3 3H22l-9 8v-8H8a3 3 0 0 1-3-3V13a3 3 0 0 1 3-3z"/><path d="M13 18h22M13 25h15"/>',
    other: '<path d="M18 36V10l20-4v26"/><circle cx="13" cy="36" r="5"/><circle cx="33" cy="32" r="5"/><path d="M18 17l20-4"/>',
    popular: '<path d="M24 44c-8 0-13-6-13-13 0-8 7-11 7-19 4 2 7 6 7 10 2-1 3-3 3-6 5 4 8 9 8 15 0 7-5 13-12 13z"/><path d="M24 44c-3 0-5-2-5-5 0-4 5-6 5-10 3 2 5 5 5 9 0 3-2 6-5 6z"/>',
    new: '<path d="M22 6l3 10 10 3-10 3-3 10-3-10-10-3 10-3z"/><path d="M37 28l1.6 5 5 1.6-5 1.6L37 41l-1.6-4.8-5-1.6 5-1.6z"/><path d="M10 34v6M7 37h6"/>',
  };
  /* Mood tiles (2026-12-16): each mood gets its own deep hue in the dark theme; the paper theme keeps its colours in refine.css */
  const MOOD_TILE = {
    Chill: ["#1e6b66", "#0f1c1b"], Focus: ["#2f55a4", "#10162b"], Melancholy: ["#565b85", "#171926"],
    Energy: ["#b84a1c", "#2a1209"], Romance: ["#a63d68", "#24101a"], Night: ["#43307e", "#120e24"],
  };
  /* a genre added later without its own drawing gets the closest one by its id and name, never the plain ring */
  const TILE_GUESS = [[/rap|hip|trap|drill|beat/, "hiphop"], [/persian|irani|dastgah|tradition|setar|santur|kamanche/, "persian-traditional"], [/film|score|cinem|sound ?track|trailer|epic|game/, "cinematic"],
    [/world|latin|reggae|afric|arab|middle|asia|ethnic|global/, "world"], [/spoken|poetry|podcast|word|story|speech/, "spoken"], [/class|orchestr|baroque|opera|symphon/, "classical"],
    [/electr|techno|house|edm|trance|dnb|bass|synth/, "techno"], [/ambient|experiment|drone|noise/, "ambient"], [/jazz|blues|swing/, "afrojazz"], [/soul|funk|r&b|rnb|gospel/, "neosoul"],
    [/rock|metal|punk|grunge|indie/, "indierock"], [/pop|dream/, "dreampop"], [/folk|country|acoustic|regional/, "folk"], [/piano|instrument|lo-?fi|chill/, "piano"], [/\bnew\b|fresh/, "new"], [/popular|top|trend|hot/, "popular"]];
  function tileKey(key, name) { if (TILE_ICONS[key]) return key; const s = (String(key || "") + " " + String(name || "")).toLowerCase(); const hit = TILE_GUESS.find(([re]) => re.test(s)); return hit ? hit[1] : "other"; }
  NV.ui.tileKey = tileKey;
  function tileIcon(el, key) {
    const svg = TILE_ICONS[tileKey(key, el.textContent)];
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
  /* ---------- GENRES (2026-12-15) ----------
     #/genres: every main genre that has tracks, with its subgenres; #/genre/<id>[?sub=<id>]: one genre, a chip per
     subgenre that has tracks, then its albums and tracks. Built from the catalogue each time, so it follows bot updates. */
  const G_ICON = { classical: "classical", electronic: "techno", pop: "dreampop", rock: "indierock", "jazz-blues": "afrojazz", "funk-soul": "neosoul", "folk-regional": "folk", experimental: "ambient", hiphop: "hiphop", "persian-traditional": "persian-traditional", cinematic: "cinematic", world: "world", spoken: "spoken", other: "other" };
  NV.ui.genreTile = (g, href) => tileIcon(h("a", { class: "tile", href: href || "#/genre/" + g.id, style: { backgroundColor: g.hue, backgroundImage: `linear-gradient(135deg, ${g.hue}, #15131a)` }, text: g.name }), G_ICON[g.id] || g.id);
  V.genres = function () {
    const v = NV.ui.view("All genres");
    const tree = D().genreTree();
    v.append(h("h1", { class: "title", style: { margin: "4px 0 4px" }, text: "All genres" }),
      h("nav", { class: "nv-xlinks", "aria-label": "Browse", style: { marginBottom: "12px" } }, h("a", { class: "lnk", href: "#/artists", text: "Artists" }), h("a", { class: "lnk", href: "#/albums", text: "Albums" })),
      h("div", { class: "nv-genres" }, tree.map((g) => h("section", { class: "nv-genre", "aria-label": g.name },
        NV.ui.genreTile(g),
        h("p", { class: "note nv-genre-n", text: g.ids.length + (g.ids.length === 1 ? " track" : " tracks") }),
        g.subs.length ? h("div", { class: "moods nv-subs" }, g.subs.map((x) => h("a", { class: "chip", href: "#/genre/" + g.id + "?sub=" + x.id, text: x.name }))) : null))));
    return v;
  };
  V.genre = function ([gid], query) {
    const g = D().genreTree().find((x) => x.id === gid);
    if (!g) return V.notfound();
    const sub = g.subs.find((x) => x.id === query.get("sub")) || null;
    const ids = sub ? sub.ids : g.ids, name = sub ? sub.name : g.name, href = "#/genre/" + gid + (sub ? "?sub=" + sub.id : "");
    const v = NV.ui.view(name, { spec: { c1: g.hue, c2: g.hue } });
    v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow" }, h("a", { href: "#/genres", text: "All genres" }), sub ? [" · ", h("a", { href: "#/genre/" + gid, text: g.name })] : null), h("h1", { class: "display", text: name })));
    if (g.subs.length) v.append(h("div", { class: "moods nv-subs", role: "group", "aria-label": "Subgenres" },
      h("a", { class: "chip", href: "#/genre/" + gid, "aria-current": sub ? null : "true", text: "All " + g.name }),
      g.subs.map((x) => h("a", { class: "chip", href: "#/genre/" + gid + "?sub=" + x.id, "aria-current": sub && sub.id === x.id ? "true" : null, text: x.name }))));
    if (gid === "classical") v.append(h("p", { class: "note" }, h("a", { class: "lnk", href: "#/classics", text: "NAVA Classics: the recordings, composers and collections" })));
    v.append(h("div", { class: "actions-row" }, h("button", { class: "play-fab", type: "button", "aria-label": "Play " + name, "data-play-ctx": href, onclick: () => P().playList(ids, 0, { label: name, href }) }, icon("play")), NV.iconBtn("shuffle", "Shuffle", () => P().playList(ids, 0, { label: name, href }, { shuffle: true, random: true }))));
    const set = new Set(ids);
    v.append(NV.ui.shelf("Albums", NV.balanceAlbums(D().albums.filter((a) => a.tracks.some((t) => set.has(t))), { n: 30, seed: "genre-" + gid + (sub ? "-" + sub.id : "") }).map(NV.ui.albumCard)) || "");
    v.append(NV.ui.songs(ids, { label: name, href }));
    return v;
  };

  /* ---------- Songs block (2026-12-20, Ali: long lists need a grid view and more ways to browse) ----------
     A list or grid view (remembered on this device), five orders, and pages of 60 with "Show more", so every track of a
     genre is reachable. Play from any row or card queues the whole list in the order shown. */
  NV.ui.songs = (allIds, ctx, title, extra = {}) => {
    const STEP = 60, SORTS = [["mix", extra.first || "Suggested"], ["new", "Newest"], ["pop", "Most played"], ["az", "A–Z"], ["short", "Shortest"]];
    let sort = "mix";
    const body = h("div", { class: "nv-songs-body" });
    const viewB = h("button", { class: "icon-btn sm nv-songs-view", type: "button" });
    const chips = SORTS.map(([k, l]) => h("button", { class: "chip", type: "button", "data-sort": k, text: l, onclick: () => { sort = k; render(); } }));
    const tools = h("div", { class: "nv-songs-tools" }, h("div", { class: "moods nv-subs s-chips nv-bchips", role: "group", "aria-label": "Sort songs" }, chips), viewB);
    const order = () => {
      const T = allIds.map((id) => NV.track(id)).filter(Boolean);
      if (sort === "new") T.sort((a, b) => String(b.added || "").localeCompare(String(a.added || "")) || (+b.year || 0) - (+a.year || 0));
      else if (sort === "pop") T.sort((a, b) => (b.plays || 0) - (a.plays || 0));
      else if (sort === "az") { const c = (() => { try { return new Intl.Collator(undefined, { sensitivity: "base", numeric: true }); } catch (e) { return null; } })(); T.sort((a, b) => (c ? c.compare(a.title, b.title) : a.title < b.title ? -1 : 1)); }
      else if (sort === "short") T.sort((a, b) => (a.dur || 1e9) - (b.dur || 1e9));
      else if (!extra.first) { /* Suggested: one track per album in turn, so a page never fills with a single release */
        const by = new Map(); T.forEach((t) => { const k = t.albumId || t.artistId || t.id; if (!by.has(k)) by.set(k, []); by.get(k).push(t); });
        const qs = [...by.values()]; T.length = 0; for (let i = 0; qs.some((q) => q.length > i); i++) qs.forEach((q) => { if (q[i]) T.push(q[i]); }); }
      return T.map((t) => t.id);
    };
    function render() {
      const grid = NV.store.pref("songsView") === "grid", ids = order();
      NV.clear(viewB); viewB.appendChild(icon(grid ? "list" : "grid")); viewB.setAttribute("aria-label", grid ? "Switch to list view" : "Switch to grid view");
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.sort === sort)));
      NV.clear(body);
      const playAt = (i) => P().playList(ids, i, ctx);
      const box = grid ? h("div", { class: "cardgrid nv-songs-grid" }) : h("div", { class: "nv-songs-list" });
      body.append(box);
      let shown = 0;
      const more = h("button", { class: "btn nv-more", type: "button", text: "Show more", onclick: () => add() });
      const moreRow = h("div", { class: "actions-row", style: { justifyContent: "center" } }, more);
      function add() {
        const part = ids.slice(shown, shown + STEP), base = shown;
        if (grid) part.forEach((id, j) => { const t = NV.track(id); box.append(NV.card({ href: t.albumId && D().AL[t.albumId] ? "#/album/" + t.albumId : t.artistId ? "#/artist/" + t.artistId : "#/home", title: t.title, sub: NV.artistName(t), art: NV.artFor(t), track: t.id, vpn: NV.needsVpn(t), onPlay: () => playAt(base + j) })); });
        else box.append(NV.trackList(part, { ctx, start: base, header: base === 0, onPlay: (j) => playAt(base + j), menuCtx: extra.menuCtx ? (j) => extra.menuCtx(part[j]) : undefined }));
        shown = Math.min(ids.length, shown + STEP);
        if (shown >= ids.length) moreRow.remove();
      }
      add(); if (shown < ids.length) body.append(moreRow);
    }
    viewB.addEventListener("click", () => { NV.store.setPref("songsView", NV.store.pref("songsView") === "grid" ? "list" : "grid"); render(); });
    render();
    return h("section", { class: "sec nv-songs" }, h("div", { class: "sec-head" }, h("div", null, h("h2", { text: title || "Songs" }), h("p", { class: "sec-sub nv-songs-count", text: allIds.length + " tracks" }))), tools, body);
  };

  /* ---------- ARTISTS and ALBUMS (2026-12-16): every artist and every album/EP/single in NAVA (NAVA Classics, NAVA
     sketches, Jamendo, Audius, Internet Archive, Incompetech, ccMixter), classified by main genre (an artist's genre is
     the one most of their tracks have) and sorted A-Z in each name's own language, or by most tracks / newest.
     Chips only for genres and types that have something; long lists open 48 at a time. ---------- */
  const coll = (() => { try { return new Intl.Collator(undefined, { sensitivity: "base", numeric: true }); } catch (e) { return { compare: (a, b) => (a < b ? -1 : a > b ? 1 : 0) }; } })();
  const sortKey = (x) => String(x || "").replace(/^[\s"'“”‘’«»(\[_.\-]+/, "");
  function mainGenre(ids) { const c = {}; ids.forEach((id) => { const t = NV.track(id); if (t && t.g) c[t.g] = (c[t.g] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b))[0] || "other"; }
  function pagedGrid(items, make, step, cls) {
    const grid = h("div", { class: "cardgrid" + (cls ? " " + cls : "") }), wrap = h("div", null, grid); let shown = 0;
    const more = h("button", { class: "btn nv-more", type: "button", text: "Show more", onclick: () => add() });
    function add() { items.slice(shown, shown + step).forEach((x) => grid.append(make(x))); shown = Math.min(items.length, shown + step); if (shown >= items.length) more.remove(); }
    add(); if (shown < items.length) wrap.append(h("div", { class: "actions-row", style: { justifyContent: "center" } }, more));
    return wrap;
  }
  function browseHead(title, here) {
    /* 2026-12-16: the three browse pages are linked by pill buttons (the current one filled), not underlined text */
    return h("header", { class: "greet" }, h("nav", { class: "nv-xlinks", "aria-label": "Browse" }, [["#/genres", "All genres", "genres"], ["#/artists", "Artists", "artists"], ["#/albums", "Albums", "albums"]]
      .map((x) => h("a", { class: "lnk", href: x[0], text: x[1], "aria-current": x[2] === here ? "page" : null }))), h("h1", { class: "display", text: title }));
  }
  function chipRow(label, opts, cur, hrefOf) {
    return h("div", { class: "moods nv-subs s-chips nv-bchips", role: "group", "aria-label": label }, opts.map(([k, l]) => h("a", { class: "chip", href: hrefOf(k), "aria-current": k === cur ? "true" : null, text: l })));
  }
  V.artists = function (params, query) {
    const tree = D().genreTree(), byA = {};
    D().tracks.forEach((t) => { if (t.artistId && D().A[t.artistId]) (byA[t.artistId] = byA[t.artistId] || []).push(t.id); });
    const list = Object.keys(byA).map((id) => ({ a: D().A[id], n: byA[id].length, g: mainGenre(byA[id]), added: byA[id].map((x) => NV.track(x).added || "").sort().pop() }));
    const gs = tree.filter((g) => list.some((x) => x.g === g.id));
    const g = gs.some((x) => x.id === query.get("g")) ? query.get("g") : "all", sort = ["az", "n", "new"].includes(query.get("sort")) ? query.get("sort") : "az";
    const href = (gg, ss) => "#/artists" + "?" + new URLSearchParams(Object.assign(gg !== "all" ? { g: gg } : {}, ss !== "az" ? { sort: ss } : {})).toString();
    const items = list.filter((x) => g === "all" || x.g === g).sort((x, y) => (sort === "n" ? y.n - x.n : sort === "new" ? (y.added > x.added ? 1 : y.added < x.added ? -1 : 0) : 0) || coll.compare(sortKey(x.a.name), sortKey(y.a.name)));
    const v = NV.ui.view("Artists");
    v.append(browseHead("Artists", "artists"),
      chipRow("Genres", [["all", "All"]].concat(gs.map((x) => [x.id, x.name])), g, (k) => href(k, sort)),
      chipRow("Sort", [["az", "A–Z"], ["n", "Most tracks"], ["new", "Newest"]], sort, (k) => href(g, k)),
      h("p", { class: "note", text: items.length + (items.length === 1 ? " artist" : " artists") }),
      pagedGrid(items, (x) => NV.ui.artistCard(x.a, x.n + (x.n === 1 ? " track" : " tracks")), 48, "nv-agrid"));
    return v;
  };
  V.albums = function (params, query) {
    const TYPES = [["Album", "Albums"], ["EP", "EPs"], ["Single", "Singles"], ["Collection", "Collections"]];
    const list = D().albums.filter((a) => a.tracks.length && a.tracks.some((id) => NV.track(id))).map((a) => ({ a, g: mainGenre(a.tracks), added: a.tracks.map((x) => (NV.track(x) || {}).added || (a.kind === "gen" ? a.year : "")).sort().pop() || "" }));
    const types = TYPES.filter(([k]) => list.some((x) => x.a.type === k));
    const ty = types.some(([k]) => k === query.get("type")) ? query.get("type") : "all", sort = ["az", "new"].includes(query.get("sort")) ? query.get("sort") : "az";
    const href = (tt, ss) => "#/albums" + "?" + new URLSearchParams(Object.assign(tt !== "all" ? { type: tt } : {}, ss !== "az" ? { sort: ss } : {})).toString();
    const items = list.filter((x) => ty === "all" || x.a.type === ty).sort((x, y) => (sort === "new" ? (y.added > x.added ? 1 : y.added < x.added ? -1 : 0) : 0) || coll.compare(sortKey(x.a.title), sortKey(y.a.title)));
    const v = NV.ui.view("Albums");
    v.append(browseHead("Albums", "albums"),
      chipRow("Type", [["all", "All"]].concat(types), ty, (k) => href(k, sort)),
      chipRow("Sort", [["az", "A–Z"], ["new", "Newest"]], sort, (k) => href(ty, k)),
      h("p", { class: "note", text: items.length + (items.length === 1 ? " release" : " releases") }),
      pagedGrid(items, (x) => NV.ui.albumCard(x.a), 48));
    return v;
  };

  /* ---------- CLASSICS (2026-12-15): NAVA Classics on one page, real public-domain and Creative Commons recordings
     from Wikimedia Commons (performer and licence on every track). Uses the gold Classics styling. ---------- */
  V.classics = function () {
    const tr = D().tracks.filter((t) => t.kind === "classic" && t.cat !== "open"), ids = tr.map((t) => t.id);
    const albums = D().albums.filter((a) => a.kind === "classic" && a.cat !== "open");
    const composers = D().artists.filter((a) => a.kind === "classic" && a.cat !== "open" && tr.some((t) => t.artistId === a.id));
    const v = NV.ui.view("NAVA Classics", { art: albums[0] && albums[0].cover });
    v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow", text: "Public domain & Creative Commons · Wikimedia Commons" }), h("h1", { class: "display", text: "NAVA Classics" })),
      h("div", { class: "actions-row" }, h("button", { class: "play-fab", type: "button", "aria-label": "Play NAVA Classics", "data-play-ctx": "#/classics", onclick: () => P().playList(ids, 0, { label: "NAVA Classics", href: "#/classics" }) }, icon("play")),
        NV.iconBtn("shuffle", "Shuffle", () => P().playList(ids, 0, { label: "NAVA Classics", href: "#/classics" }, { shuffle: true, random: true }))));
    const cl = D().genreTree().find((g) => g.id === "classical");
    if (cl && cl.subs.length) v.append(h("div", { class: "moods nv-subs", role: "group", "aria-label": "Periods" }, cl.subs.filter((x) => x.ids.some((id) => ids.includes(id))).map((x) => h("a", { class: "chip", href: "#/genre/classical?sub=" + x.id, text: x.name }))));
    v.append(NV.ui.shelf("Collections", albums.map(NV.ui.albumCard)) || "");
    v.append(NV.ui.shelf("Composers", composers.map((a) => NV.ui.artistCard(a, "Composer"))) || "");
    const om = D().P["old-masters"];
    if (om) v.append(NV.ui.shelf("Playlist", [NV.ui.plCard(om)]) || "");
    v.append(NV.ui.songs(ids, { label: "NAVA Classics", href: "#/classics" }, "Recordings", { first: "Collection order" }));
    return v;
  };

  /* ---------- LIBRARY ---------- */
  V.library = function (params) {
    if (params[0] === "imports") return importsView();
    /* one header row (title + search, sort, view, add) and four tabs: Songs, Albums, Artists, Playlists (2026-12-15) */
    const TABS_L = [["songs", "Songs"], ["albums", "Albums"], ["artists", "Artists"], ["playlists", "Playlists"]];
    const v = NV.ui.view("Library", { avatar: true });
    let tab = TABS_L.some(([k]) => k === NV.store.pref("libTab")) ? NV.store.pref("libTab") : "playlists", sort = "recent", q = "";
    const out = h("div", { class: "nv-libpanel", role: "tabpanel", id: "lib-panel", tabindex: "-1" });
    const search = h("input", { class: "input", type: "search", placeholder: "Search in Library", "aria-label": "Search in Library" });
    const sRow = h("div", { class: "nv-libsearch", hidden: true }, search);
    const sBtn = NV.iconBtn("search", "Search in Library", () => { sRow.hidden = !sRow.hidden; sBtn.setAttribute("aria-expanded", String(!sRow.hidden)); if (!sRow.hidden) search.focus(); else if (q) { search.value = ""; q = ""; draw(); } });
    sBtn.setAttribute("aria-expanded", "false");
    const sortB = NV.iconBtn("sort", "Sort", (e) => NV.menuAt(e.currentTarget, [["recent", "Recently added"], ["alpha", "Alphabetical"]].map(([k, l]) => ({ label: l, icon: sort === k ? "check" : null, fn: () => { sort = k; draw(); } }))));
    const viewB = NV.iconBtn("grid", "Toggle grid / list", () => { NV.store.setPref("libView", NV.store.pref("libView") === "grid" ? "list" : "grid"); draw(); });
    const addB = NV.iconBtn("plus", "Add", (e) => NV.menuAt(e.currentTarget, [
      { label: "New playlist", icon: "plus", fn: () => NV.ui.newPlaylist() },
      { label: "Smart playlist", icon: "sparkle", fn: () => NV.smart && NV.smart.create() },
      { label: "Import music", icon: "upload", fn: () => NV.go("#/import") }]));
    const tabs = h("div", { class: "nv-libtabs", role: "tablist", "aria-label": "Library" });
    TABS_L.forEach(([k, l]) => tabs.appendChild(h("button", { type: "button", role: "tab", id: "lib-tab-" + k, "aria-controls": "lib-panel", "aria-selected": String(k === tab), tabindex: k === tab ? "0" : "-1", "data-t": k, text: l, onclick: () => pick(k) })));
    tabs.addEventListener("keydown", (e) => { const i = TABS_L.findIndex(([k]) => k === tab); const rtl = getComputedStyle(tabs).direction === "rtl";
      const d = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, Home: -99, End: 99 }[e.key]; if (d === undefined) return; e.preventDefault();
      const n = Math.max(0, Math.min(TABS_L.length - 1, d === -99 ? 0 : d === 99 ? TABS_L.length - 1 : i + d)); pick(TABS_L[n][0]); tabs.querySelector('[data-t="' + TABS_L[n][0] + '"]').focus(); });
    function pick(k) { if (k === tab) return; const from = TABS_L.findIndex(([x]) => x === tab), to = TABS_L.findIndex(([x]) => x === k);
      /* 2026-12-29 (Ali): the four Library tabs slide in like the main tabs (css/motion.css nv-tab-in, same duration and
         easing, 20 px toward the tab's side, mirrored in RTL); reduced motion is an instant cut */
      const dir = (to > from ? 1 : -1) * (getComputedStyle(tabs).direction === "rtl" ? -1 : 1);
      out.style.setProperty("--nv-lib-x", "calc(var(--nv-swap-dx) * " + dir + ")"); out.classList.remove("nv-lib-swap"); void out.offsetWidth; out.classList.add("nv-lib-swap");
      tab = k; NV.store.setPref("libTab", k); placeInd(true); tabs.querySelectorAll("[role=tab]").forEach((b) => { const on = b.dataset.t === k; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }); out.setAttribute("aria-labelledby", "lib-tab-" + k); draw(); }
    out.setAttribute("aria-labelledby", "lib-tab-" + tab);
    /* sliding pill (css/motion.css 2c): placed without motion on first draw and on resize, slides on a tab change */
    const ind = h("span", { class: "nv-lib-ind", "aria-hidden": "true" }); tabs.prepend(ind); tabs.classList.add("has-ind");
    let indW = "";
    function placeInd(animate) {
      const b = tabs.querySelector('[data-t="' + tab + '"]'); if (!b || !b.offsetWidth) return;
      const w = b.offsetWidth + "x" + b.offsetHeight, snap = !animate || w !== indW;
      if (snap) ind.style.transition = "none";
      if (w !== indW) { ind.style.width = b.offsetWidth + "px"; ind.style.height = b.offsetHeight + "px"; indW = w; }
      ind.style.transform = "translate3d(" + b.offsetLeft + "px, " + b.offsetTop + "px, 0)";
      if (snap) { void ind.offsetWidth; ind.style.transition = ""; }
    }
    requestAnimationFrame(() => placeInd(false));
    if (window.ResizeObserver) new ResizeObserver(() => placeInd(false)).observe(tabs);
    v.append(h("div", { class: "nv-libhead" }, h("h1", { class: "title", text: "Library" }), h("div", { class: "nv-libacts" }, sBtn, sortB, viewB, addB)), tabs, sRow, out,
      /* bring your own music (moved here from Home, 2026-12-15) */
      h("section", { class: "sec nv-byo", "aria-label": "Your own music" },
        h("div", null, h("h2", { text: "Play your own music" }), h("p", { class: "sec-sub", text: "Add files from your device. They stay on this device and are never uploaded." })),
        h("a", { class: "btn", href: "#/import", text: "Add files" })));
    search.addEventListener("input", NV.debounce(() => { q = search.value; draw(); }, 150));
    const empty = (ic, title, text) => h("div", { class: "empty" }, icon(ic), h("h2", { text: title }), h("p", { text }), h("div", { class: "links", style: { display: "flex", gap: "8px", flexWrap: "wrap", justifyContent: "center" } }, h("a", { class: "btn btn-primary", href: "#/search", text: "Browse" })));
    function draw() {
      NV.clear(out);
      const grid = NV.store.pref("libView") === "grid";
      viewB.setAttribute("aria-label", grid ? "Switch to list view" : "Switch to grid view"); NV.clear(viewB); viewB.appendChild(icon(grid ? "list" : "grid"));
      if (tab === "songs") return drawSongs();
      let items = NV.ui.libItems(tab, q);
      if (sort === "alpha") items.sort((a, b) => (a.href === "#/liked" ? -1 : b.href === "#/liked" ? 1 : a.title.localeCompare(b.title)));
      if (!items.length) { out.append(q ? h("div", { class: "empty" }, icon("library"), h("h2", { text: "No matches" }), h("p", { text: "Try another search." }))
        : tab === "albums" ? empty("disc", "No saved albums yet", "Save an album with the heart on its page and it appears here.")
        : empty("user", "No artists followed yet", "Follow an artist on their page and they appear here.")); return; }
      if (grid) out.append(h("div", { class: "cardgrid nv-libgrid" }, items.map((i) => NV.card({ href: i.href, title: i.title, sub: i.sub, art: i.art, round: i.round, badge: NV.ui.libBadge(i.badge, true) }))));
      else out.append(h("div", { class: "nv-liblist" }, items.map((i) => h("a", { class: "lib-item lib-card", href: i.href, title: i.title }, h("div", { class: "art" + (i.round ? " round" : ""), style: { width: "56px", height: "56px" } }, h("img", { src: i.art, alt: "", width: 56, height: 56, loading: "lazy" })), h("div", { class: "meta", style: { minWidth: 0 } }, NV.ui.libBadge(i.badge), h("div", { class: "t", text: i.title }), i.sub ? h("div", { class: "s", text: i.sub }) : null)))));
    }
    function drawSongs() {
      const nq = NV.norm(q);
      const match = (t) => !nq || NV.norm(t.title + " " + NV.artistName(t)).includes(nq);
      let liked = NV.store.list("likes").slice().sort((a, b) => b.at - a.at).map((x) => x.id).filter((id) => NV.track(id) && match(NV.track(id)));
      if (sort === "alpha") liked.sort((a, b) => NV.track(a).title.localeCompare(NV.track(b).title));
      const imp = NV.store.imports().filter(match).map((t) => t.id);
      if (liked.length) out.append(h("section", { class: "sec", "aria-label": "Liked Songs" }, h("div", { class: "sec-head" }, h("h2", { text: "Liked Songs" }), h("div", { class: "sec-acts" }, h("a", { class: "lnk", href: "#/liked", text: "Show all" }))),
        NV.trackList(liked.slice(0, 50), { header: false, ctx: { label: "Liked Songs", href: "#/liked" } })));
      if (imp.length) out.append(h("section", { class: "sec", "aria-label": "Imported music" }, h("div", { class: "sec-head" }, h("h2", { text: "Imported music" }), h("div", { class: "sec-acts" }, h("a", { class: "lnk", href: "#/library/imports", text: "Show all" }))),
        NV.trackList(imp.slice(0, 50), { header: false, ctx: { label: "Imported music", href: "#/library/imports" } })));
      if (!liked.length && !imp.length) out.append(q ? h("div", { class: "empty" }, icon("library"), h("h2", { text: "No matches" }), h("p", { text: "Try another search." }))
        : empty("heart", "No liked songs yet", "Tap the heart on any song and it is saved here, on this device."));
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
    const v = NV.ui.view("Drift", { avatar: true, spec: { c1: "#0f1630", c2: "#f2a541" } });
    const prof = NV.recommend.profile();
    v.append(h("header", { class: "hero", style: { marginTop: "4px" } },
      h("div", null, h("p", { class: "eyebrow", text: "Your endless mix" }), h("h1", { class: "display", style: { marginTop: "8px" }, text: mood ? "Drift · " + mood : "Drift" }),
        h("p", { class: "lede", text: prof.signals ? `Learning from ${prof.signals} signals on this device — likes, plays, completions, early skips and follows.` : "Drift learns from what you like, finish and skip — on this device only. Start anywhere; it adapts as you listen." })),
      h("div", { style: { justifySelf: "center" } }, orbEl())));
    const disc = NV.store.pref("discover");
    const out = h("div");
    const slider = NV.ui.rangeSlider("Familiar to Discover", 0, 1, 0.05, disc, NV.debounce((x) => { NV.store.setPref("discover", x); drawList(); }, 200), (x) => x < 0.34 ? "Mostly familiar" : x > 0.66 ? "Mostly discovery" : "Balanced");
    v.append(h("section", { class: "sec drift-ctl", "aria-label": "Drift controls" },
      h("div", { class: "moods", role: "group", "aria-label": "Mood" }, h("button", { class: "chip", type: "button", "aria-pressed": String(!mood), text: "Any mood", onclick: () => NV.go("#/drift") }), D().MOODS.map((m) => h("button", { class: "chip", type: "button", "aria-pressed": String(mood === m), text: m, onclick: () => NV.go("#/drift?mood=" + m) }))),
      h("div", { class: "slider-row" }, h("span", { text: "Familiar" }), slider, h("span", { text: "Discover" })),
      h("div", { style: { display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" } },
        h("button", { class: "btn btn-primary", type: "button", "data-play-src": "drift" + (mood ? ":" + mood : ""), onclick: start }, icon("play"), "Start Drift"),
        h("span", { class: "note", text: "Plays endlessly: when the queue runs low, Drift adds more with the same settings." }))));
    /* 2026-12-17 (Drift review): Start plays the list shown under "Up next in your Drift", in that order (one seed per
       visit; before, Start drew a different random mix than the one on screen). A row tapped there starts the same
       endless Drift session from that row, so Drift keeps refilling with the same mood instead of turning into
       plain Autoplay. */
    const round = Date.now() % 997;
    const driftList = () => NV.recommend.mix({ mood, discover: NV.store.pref("discover"), n: 20, round });
    let shown = null;
    function playDrift(ids, i) {
      P().drift = { mood, discover: NV.store.pref("discover") };
      if (!NV.store.pref("autoplay")) NV.store.setPref("autoplay", true);
      P().playList(ids, i, { label: "Drift" + (mood ? " · " + mood : ""), href: "#/drift" + (mood ? "?mood=" + mood : "") }, { shuffle: false });
    }
    function start() { playDrift((shown || driftList()).map((r) => r.id), 0); }
    function drawList() {
      NV.clear(out);
      let list, title = "Up next in your Drift", sub = "Each pick shows its strongest real signal — tap “Why?” for the full breakdown.";
      const mixes = mixId ? NV.recommend.madeForYou() : [];
      const m = mixes.find((x) => x.id === mixId);
      if (m) { list = m.ids.map((id) => ({ id })); title = m.title; sub = m.why; }
      else { shown = driftList(); list = shown.slice(0, 12); }
      const playAt = (i) => m ? P().playList(list.map((x) => x.id), i, { label: title, href: "#/drift?mix=" + m.id }) : playDrift(shown.map((x) => x.id), i);
      out.append(h("section", { class: "sec", "aria-label": title }, h("div", { class: "sec-head" }, h("div", null, h("h2", { text: title }), h("p", { class: "sec-sub", text: sub })),
        m ? h("button", { class: "btn btn-primary btn-sm", type: "button", "data-play-ctx": "#/drift?mix=" + m.id, onclick: () => P().playList(m.ids, 0, { label: m.title, href: "#/drift?mix=" + m.id }) }, icon("play"), "Play mix") : null),
        h("div", { role: "list", style: { display: "grid", gap: "2px" } }, list.map((r, i) => {
          const t = NV.track(r.id), reasons = r.reasons || NV.recommend.why(r.id, { mood }), top = reasons.find((x) => x.w > 0);
          return h("div", { class: "qrow nv-drow", role: "listitem", style: { gridTemplateColumns: "48px minmax(0,1fr) auto" } }, NV.coverPlay(NV.artEl(t, "track", { size: 48 }), r.id, () => playAt(i)),
            h("button", { type: "button", class: "nv-drow-main", "aria-label": "Play " + t.title, onclick: () => playAt(i) },
              h("span", { class: "t", text: t.title }), h("span", { class: "s" }, NV.trackFlags(t), NV.artistName(t)), top ? h("span", { class: "nv-why-tag", text: top.label }) : null),
            h("div", { class: "nv-drow-acts" }, h("button", { class: "btn btn-sm", type: "button", text: "Why?", "aria-label": "Why? " + t.title /* unique name per row, visible label first (WCAG 2.5.3) */, onclick: () => NV.ui.why(r.id, { mood, discover: NV.store.pref("discover") }) }), NV.iconBtn("more", "More", (e) => NV.menuAt(e.currentTarget, NV.trackMenu(r.id)), { cls: "sm" })));
        }))));
    }
    drawList();
    v.append(out);
    /* Drift is for discovery only (2026-12-15): the daily mix, recent favourites and "Discover more" are on Home
       (For you / Continue listening), so Drift keeps what Home does not have: new music, artists you don't know yet
       and how Drift reads your taste. */
    const nf = NV.recommend.newForYou().map((r) => r.id);
    v.append(NV.ui.shelf("New for you", nf.map((id, i) => NV.ui.trackCard(NV.track(id), nf, i, "New for you")), { sub: "Recently added, not played by you yet" }) || "");
    v.append(NV.ui.shelf("Similar artists", NV.recommend.similarArtists().map((s) => NV.ui.artistCard(D().A[s.id], s.because ? "Related to " + D().A[s.because].name : "Artist"))) || "");
    v.append(h("section", { class: "sec", "aria-label": "Your taste" },
      h("div", { class: "box", style: { display: "grid", gap: "10px", padding: "20px", maxWidth: "640px" } }, h("h2", { text: "Your taste, as Drift sees it" }), tasteBars(prof),
        h("button", { class: "btn btn-sm btn-danger", type: "button", style: { justifySelf: "start" }, text: "Reset taste data", onclick: async () => { if (await NV.confirm("Reset taste data?", "Clears likes, follows and listening history on this device. Playlists and imports stay.", "Reset")) { await NV.store.resetTaste(); NV.rerender(); NV.toast("Taste data reset"); } } }))));
    return v;
  };
  /* the orb spins only while it is on screen: an IntersectionObserver pauses it when scrolled away (MDN
     IntersectionObserver); reduced motion stills it altogether (chrome.css), a hidden tab is not drawn at all */
  let orbIO = null;
  function orbEl() {
    const o = h("div", { class: "orb", "aria-hidden": "true" });
    if (window.IntersectionObserver) {
      if (!orbIO) orbIO = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("nv-off", !e.isIntersecting)));
      orbIO.disconnect(); orbIO.observe(o); /* one orb per page: the old one left with its view */
    }
    return o;
  }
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
