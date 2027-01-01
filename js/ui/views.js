/* NAVA — views: Home, Album, Artist, Playlist, Liked Songs. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const D = () => NV.data, P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});
  const V = (NV.views = NV.views || {});

  /* ---------- shared view chrome ---------- */
  /* one mobile brand mark, moved from topbar to topbar, so a tab change never paints a freshly built SVG gradient */
  let brandNode = null;
  const mbrand = () => { if (!NV.logo) return null; if (!brandNode) brandNode = h("a", { class: "nv-mbrand only-m", href: "#/home", "aria-label": "NAVA" }, NV.logo.svg(30)); return brandNode; };
  /* 2026-12-17 (PR #39): the profile avatar is ONE element, built once and moved into whichever top-level tab's app bar
     is showing (Home, Search, Drift, Library, Stats), like the brand mark above: a tab switch only re-parents it (no
     new <img> to fetch or decode, nothing to lay out but a fixed 40 px box). Its picture has one source of truth, the
     "profileAvatar" pref: a new picture saved in Settings swaps the child here once, so every tab shows it at once. */
  let avNode = null;
  const avBtn = () => {
    if (!avNode) {
      avNode = h("a", { class: "nv-av-btn", href: "#/settings?s=profile", "aria-label": "Profile", title: "Profile" }, NV.avatar.el(32));
      NV.bus.on("pref", ({ k }) => { if (k === "profileAvatar" || k === "profileName") avNode.replaceChildren(NV.avatar.el(32)); });
    }
    return avNode;
  };
  ui.view = function (title, opts = {}) {
    const ttl = h("span", { class: "ttl", text: title });
    const bar = h("div", { class: "topbar" },
      mbrand(),
      (() => { const b = NV.iconBtn("left", "Go back", () => NV.back()); b.classList.add("nv-histbtn"); return b; })(), (() => { const b = NV.iconBtn("right", "Go forward", () => history.forward()); b.classList.add("nv-histbtn"); return b; })(), ttl, h("span", { class: "sp" }),
      opts.tools || null,
      NV.iconBtn("qmenu", "Quick actions", () => NV.cmdk && NV.cmdk.open(), { cls: "x-cmdk-btn nv-qa", attrs: { title: "Quick actions (Ctrl+K)", "aria-keyshortcuts": "Control+K" } }),
      h("a", { class: "icon-btn only-m nv-set-btn", href: "#/settings", "data-route": "settings", "aria-label": "Settings", title: "Settings" }, icon("gear")),
      /* M3 app bar: the account avatar is the trailing element (m3.material.io/components/top-app-bar/guidelines).
         Every top-level tab (opts.avatar); a fixed 40 px box, so nothing shifts when the picture decodes. */
      opts.avatar ? avBtn() : null);
    const v = h("div", { class: "view" }, bar);
    v.topbar = bar;
    if (opts.art || opts.spec) NV.tint(v, opts.art, opts.spec);
    return v;
  };
  ui.shelf = (title, items, opts = {}) => {
    if (!items.length) return document.createDocumentFragment();
    const row = h("div", { class: opts.grid ? "cardgrid" : "shelf" }, items);
    if (!opts.grid) NV.watchScroll(row);
    let nav = null;
    if (!opts.grid) {
      const go = (d) => { const r = document.documentElement.dataset.motion === "reduce"; const rtl = getComputedStyle(row).direction === "rtl"; row.scrollBy({ left: (rtl ? -d : d) * Math.max(200, row.clientWidth * 0.8), behavior: r ? "auto" : "smooth" }); };
      const prev = h("button", { class: "icon-btn sm sh-nav", type: "button", "aria-label": "Scroll " + title + " left", onclick: () => go(-1) }, NV.icon("left"));
      const next = h("button", { class: "icon-btn sm sh-nav", type: "button", "aria-label": "Scroll " + title + " right", onclick: () => go(1) }, NV.icon("right"));
      nav = h("div", { class: "sh-navs" }, prev, next);
      /* read first, write after, batched with every other shelf in the same frame (NV.measure, PR motion) */
      const upd = () => { if (!row.isConnected) return null; const max = row.scrollWidth - row.clientWidth - 2, sl = Math.abs(row.scrollLeft); /* RTL scrollLeft runs from 0 to negative */
        return () => { nav.hidden = max <= 0; prev.disabled = sl <= 2; next.disabled = sl >= max; }; };
      const q = () => NV.measure(upd);
      row.addEventListener("scroll", q, { passive: true }); row._nvNav = q; /* Home lazy rows call it after filling */
      if (window.ResizeObserver) new ResizeObserver(q).observe(row); /* first report arrives after the row's first layout */
      else { window.addEventListener("resize", q); q(); }
      /* drag with the mouse to scroll sideways (touch already swipes natively) */
      let sx = 0, sl = 0, down = false, moved = false;
      row.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0) return; down = true; moved = false; sx = e.clientX; sl = row.scrollLeft; });
      row.addEventListener("pointermove", (e) => {
        if (!down) return;
        if (!(e.buttons & 1)) { end(); return; } /* button released outside the window: never keep following the mouse */
        const dx = e.clientX - sx;
        if (!moved && Math.abs(dx) > 6 && row.classList.contains("can-scroll")) { moved = true; row.classList.add("dragging"); try { row.setPointerCapture(e.pointerId); } catch (_) {} const ae = document.activeElement; if (ae && row.contains(ae)) ae.blur(); const sel = window.getSelection && window.getSelection(); if (sel && sel.rangeCount) sel.removeAllRanges(); }
        if (moved) row.scrollLeft = sl - dx;
      });
      function end() { if (!down) return; down = false; if (moved) { const x = row.scrollLeft; row.classList.remove("dragging"); row.scrollLeft = x; setTimeout(() => { moved = false; }, 0); } }
      window.addEventListener("pointerup", end); window.addEventListener("blur", end);
      row.addEventListener("pointerup", end); row.addEventListener("pointercancel", end); row.addEventListener("lostpointercapture", end);
      row.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
      row.addEventListener("dragstart", (e) => e.preventDefault());
    }
    return h("section", { class: "sec", "aria-label": title },
      h("div", { class: "sec-head" }, h("div", null, h("h2", { text: title }), opts.sub ? h("p", { class: "sec-sub", text: opts.sub }) : null),
        (opts.more || opts.links || nav) ? h("div", { class: "sec-acts" }, (opts.links || []).map(([href, l]) => h("a", { class: "lnk", href, text: l })), opts.more ? h("a", { class: "lnk", href: opts.more, text: opts.moreLabel || "Show all" }) : null, nav) : null),
      row);
  };
  const albumCard = (a) => NV.card({ href: "#/album/" + a.id, title: a.title, sub: `${a.type} · ${a.artistId ? D().A[a.artistId].name : a.byline}`, art: NV.artUrl(a, "album"), vpn: a.vpn, track: a.tracks.length === 1 ? a.tracks[0] : undefined, onPlay: () => P().playList(a.tracks, 0, { label: a.title, href: "#/album/" + a.id }) });
  const plCard = (p) => NV.card({ href: "#/playlist/" + p.id, title: p.title, sub: p.desc || (p.tracks.length + " tracks"), art: NV.artUrl(p, "playlist"), onPlay: () => P().playList(p.tracks, 0, { label: p.title, href: "#/playlist/" + p.id }) });
  const artistCard = (a, sub) => NV.card({ href: "#/artist/" + a.id, title: a.name, sub: sub || "Artist", art: NV.artUrl(a, "artist"), round: true, onPlay: () => playArtist(a.id) });
  const trackCard = (t, ctxIds, i, label) => NV.card({ href: t.albumId ? "#/album/" + t.albumId : "#/library/imports", title: t.title, sub: NV.artistName(t), art: NV.artFor(t), track: t.id, vpn: t.vpn, onPlay: () => P().playList(ctxIds, i, { label: label || "Recently played" }) });
  ui.albumCard = albumCard; ui.plCard = plCard; ui.artistCard = artistCard; ui.trackCard = trackCard;
  function artistTracks(aid) { return D().tracks.filter((t) => t.artistId === aid).map((t) => t.id); }
  function playArtist(aid, shuffle) { const a = D().A[aid]; P().playList(artistTracks(aid), 0, { label: a.name, href: "#/artist/" + aid }, shuffle ? { shuffle: true, random: true } : {}); }
  ui.playArtist = playArtist;
  function totalDur(ids) { let s = 0, unknown = 0; ids.forEach((id) => { const d = P().durationOf(id); if (d) s += d; else unknown++; }); return unknown === ids.length ? "" : (unknown ? "about " : "") + NV.fmtLong(s).replace(/ \d+ sec$/, "") + (unknown ? "+" : ""); }
  ui.totalDur = totalDur;
  const playFab = (label, fn, ctxHref) => h("button", { class: "play-fab", type: "button", "aria-label": label, "data-play-ctx": ctxHref || null, onclick: fn }, icon("play"));
  const shuffleBtn = (fn) => NV.iconBtn("shuffle", "Shuffle play", fn);

  /* ---------- HOME ---------- */
  V.home = function () {
    const hr = new Date().getHours();
    const greet = hr < 5 ? "Still up?" : hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : hr < 22 ? "Good evening" : "Good night";
    const albums = D().albums.filter((a) => a.kind === "gen");
    const day = Math.floor(Date.now() / 86400000);
    const feat = albums[day % albums.length];
    const fa = D().A[feat.artistId];
    const v = ui.view("Home", { art: feat.cover, avatar: true });
    v.append(h("header", { class: "greet" },
      h("p", { class: "eyebrow", text: new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) }),
      h("h1", { class: "display" }, greet, NV.store.pref("profileName") ? [NV.isFa && NV.isFa() ? "، " : ", ", h("span", { translate: "no", text: NV.store.pref("profileName") })] : null)));

    /* Home (2026-12-17, PR 4a, approved by Ali): Continue listening, Track of the day, For you, then one row per
       category the catalogue really supports (New this week, Persian, Rediscover, Artists, Albums, each main genre,
       source-tagged moods, NAVA Classics); thin rows are hidden. */
    const hist = NV.store.history(); const seen = new Set(), recent = [];
    for (const e of hist) { if (!seen.has(e.id) && NV.track(e.id)) { seen.add(e.id); recent.push(e); } if (recent.length >= 6) break; }
    const first = !recent.length;
    /* every tile works the same way: tap the tile to open it, tap the round play button to play it */
    const tile = (href, artNode, title, playLabel, onPlay, extra, dataPlay) => h("div", { class: "cont nv-qt" },
      h("a", { class: "nv-qt-open", href }, artNode, h("span", { class: "t" }, title)),
      h("button", Object.assign({ class: "icon-btn sm nv-qt-play", type: "button", "aria-label": playLabel, onclick: onPlay }, dataPlay || {}), icon("play")), extra || null);

    // 1. Continue listening: where you left off (first visit: one obvious way to start instead)
    if (!first) {
      const quick = recent.map((e, i) => { const t = NV.track(e.id); const at = e.pos != null ? e.pos : e.secs; /* where playback stopped (older entries only know listening time) */ const pct = e.dur ? Math.min(100, (at / e.dur) * 100) : 0;
        const href = t.albumId && D().AL[t.albumId] ? "#/album/" + t.albumId : t.artistId ? "#/artist/" + t.artistId : "#/history";
        const qp = () => P().playList(recent.map((x) => x.id), i, { label: "Continue listening" }, { at: !e.done && e.dur && at > 5 && at < e.dur - 10 ? at : 0 });
        return tile(href, NV.coverPlay(NV.artEl(t, "track", { size: 64 }), t.id, qp), [NV.trackFlags(t), t.title], "Play " + t.title, qp,
          pct > 0 && !e.done ? h("i", { class: "prog", style: { width: pct + "%" }, "aria-hidden": "true" }) : null, { "data-play-track": t.id }); });
      v.append(h("section", { class: "sec quick", "aria-label": "Continue listening", style: { marginTop: "4px" } },
        h("div", { class: "sec-head" }, h("h2", { text: "Continue listening" }), h("div", { class: "sec-acts" }, h("a", { class: "lnk", href: "#/history", text: "History" }))),
        h("div", { class: "continue" }, quick)));
    } else {
      v.append(h("section", { class: "sec nv-intro", "aria-label": "Start listening" },
        h("div", { class: "actions" },
          h("button", { class: "btn btn-primary nv-start", type: "button", "data-play-src": "drift", onclick: () => {
            const ids = NV.recommend.mix({ discover: NV.store.pref("discover"), n: 20, round: Date.now() % 997 }).map((r) => r.id);
            P().drift = { mood: null, discover: NV.store.pref("discover") }; if (!NV.store.pref("autoplay")) NV.store.setPref("autoplay", true);
            P().playList(ids, 0, { label: "Drift", href: "#/drift" }, { shuffle: false }); } }, NV.icon("play"), "Start Drift"))));
    }

    // 2. Track of the day: one recording, the same for everyone all day (local date), changes at midnight
    const totd = trackOfDay();
    if (totd) v.append(totdSection(totd));

    // 3. For you: a mood starts Drift in that mood; mixes learned on this device (first visit: NAVA's mood playlists)
    const mixList = NV.recommend.madeForYou();
    const forYou = mixList.map((m) => NV.card({ href: "#/drift?mix=" + m.id, title: m.title, sub: m.sub, art: NV.mixArt(m),
      onPlay: () => P().playList(m.ids, 0, { label: m.title, href: "#/drift?mix=" + m.id }), why: () => ui.whyText(m.title, m.why) }));
    if (!first) { const now = NV.recommend.forNow ? NV.recommend.forNow() : [];
      now.slice(0, 8).forEach((r, i) => { const t = NV.track(r.id); forYou.push(NV.card({ href: t.albumId ? "#/album/" + t.albumId : "#/drift", title: t.title, sub: NV.artistName(t), art: NV.artFor(t), track: t.id, vpn: NV.needsVpn(t),
        onPlay: () => P().playList(now.map((x) => x.id), i, { label: "For you", href: "#/home" }), why: () => NV.ui.why(r.id, { discover: 0.35 }) })); }); }
    else D().playlists.filter((p) => p.mood).forEach((p) => forYou.push(plCard(p)));
    const fy = ui.shelf("For you", forYou, { sub: first ? "Mixes to start with, they learn from what you play" : "Built on this device from your listening" });
    const moodRow = h("div", { class: "moods-sec" }, h("div", { class: "moods", role: "group", "aria-label": "Moods" }, D().MOODS.map((m) => h("a", { class: "chip", href: "#/drift?mood=" + m, text: m }))));
    const fyHead = fy.querySelector && fy.querySelector(".sec-head");
    if (fyHead) fyHead.after(moodRow); else v.append(moodRow);
    v.append(fy);

    // 4. Category rows (2026-12-17, PR 4a): built only from catalogue data, a row is hidden when its pool is thin.
    //    Every Home load shows a fresh random sample of each category in a random order (homeSample below).
    const rows = homeRows(recent);
    const lazy = [];
    let k = 0;
    rows.forEach((r) => {
      const ids = homeSample(r.key, r.pool, r.n || ROW_N, r.kind);
      if (ids.length < SHOW_MIN) return; /* the artist cap left too few: a thin row is hidden */
      const makers = () => r.kind === "artist" ? ids.map((id) => () => artistCard(D().A[id]))
        : r.kind === "album" ? ids.map((id) => () => albumCard(D().AL[id]))
        : ids.map((id, i) => () => { const t = NV.track(id); return NV.card({ href: t.albumId && D().AL[t.albumId] ? "#/album/" + t.albumId : t.artistId ? "#/artist/" + t.artistId : "#/home", title: t.title, sub: NV.artistName(t), art: NV.artFor(t), track: t.id, vpn: NV.needsVpn(t),
            onPlay: () => P().playList(ids, i, { label: r.title, href: r.href || "#/home" }) }); });
      if (k++ < EAGER_ROWS) { v.append(ui.shelf(r.title, makers().map((f) => f()), { sub: r.sub, more: r.more, moreLabel: r.moreLabel, links: r.links })); return; }
      const ph = h("div", { class: "nv-ph", "aria-hidden": "true" });
      const sec = ui.shelf(r.title, [ph], { sub: r.sub, more: r.more, moreLabel: r.moreLabel, links: r.links });
      sec.classList.add("nv-lz"); const row = sec.querySelector(".shelf"); if (row) row.classList.add("nv-cv");
      lazy.push({ sec, row, make: makers }); v.append(sec);
    });
    if (lazy.length) fillLater(v, lazy);
    homeState.fresh = false;
    return v;
  };

  /* ---------- Home rows (2026-12-17, PR 4a) ----------
     Only real catalogue data: a row exists when its pool has at least ROW_MIN items (mood rows: only tracks whose
     source carries a mood tag of its own; derived moods never make a row). The first EAGER_ROWS rows are built
     with the page, the rest are built on demand (fillLater below), and
     the placeholder holds the exact row height (css/home.css). */
  const ROW_N = 16, ROW_MIN = 8, SHOW_MIN = 6, EAGER_ROWS = 1, DAY = 864e5;
  const homeState = { fresh: true };
  NV.bus && NV.bus.on("route", (r) => { if (r && r.name !== "home") homeState.fresh = true; });
  ui.homeFresh = () => { homeState.fresh = true; };
  const localDay = (d) => { const x = d || new Date(); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const isHouse = (t) => !!t && (t.kind === "gen" || (t.kind === "classic" && t.cat !== "open"));
  function trackOfDay() {
    const pool = D().tracks.filter((t) => t.kind !== "import" && !NV.needsVpn(t) && !t.coverOff && (t.cat === "open" ? !!(D().AL[t.albumId] || {}).cover : t.kind === "classic"))
      .map((t) => t.id).sort();
    return pool.length ? NV.track(pool[NV.hash("totd|" + localDay()) % pool.length]) : null;
  }
  function totdSection(t) {
    const play = () => P().playList([t.id], 0, { label: "Track of the day", href: "#/home" });
    const g = t.g && D().G[t.g];
    const href = t.albumId && D().AL[t.albumId] ? "#/album/" + t.albumId : t.artistId ? "#/artist/" + t.artistId : "#/home";
    return h("section", { class: "sec nv-totd", "aria-label": "Track of the day" },
      h("div", { class: "sec-head" }, h("div", null, h("h2", { text: "Track of the day" }), h("p", { class: "sec-sub", text: "One recording for everyone today, a new one tomorrow" }))),
      h("div", { class: "nv-totd-card" },
        NV.coverPlay(NV.artEl(t, "track", { size: 120 }), t.id, play),
        h("div", { class: "nv-totd-meta" },
          h("a", { class: "t", href, text: t.title }),
          t.artistId ? h("a", { class: "s", href: "#/artist/" + t.artistId, text: NV.artistName(t) }) : h("span", { class: "s", text: NV.artistName(t) }),
          h("p", { class: "s2" }, g ? h("span", { text: g.name }) : null, g && NV.srcOf(t) ? " · " : null, h("span", { text: NV.srcOf(t) }))),
        h("button", { class: "play-fab nv-totd-play", type: "button", "aria-label": "Play " + t.title, "data-play-track": t.id, onclick: play }, icon("play"))));
  }
  /* the collections Home rows and Search tiles share; "Show all" opens them whole (Search, ?see=) */
  ui.collections = function () {
    const T = D().tracks.filter((t) => t.kind !== "import"), y = new Date().getFullYear() - 2;
    const bySrc = {}; T.filter((t) => t.cat === "open" && t.plays > 0).forEach((t) => (bySrc[t.source] = bySrc[t.source] || []).push(t));
    const top = []; Object.values(bySrc).forEach((arr) => { arr.sort((a, b) => b.plays - a.plays); top.push(...arr.slice(0, Math.max(8, Math.ceil(arr.length * 0.12)))); });
    top.sort((a, b) => b.plays / ((bySrc[b.source][0] || b).plays || 1) - a.plays / ((bySrc[a.source][0] || a).plays || 1));
    return {
      popular: { title: "Popular", sub: "Most played where they were published", ids: top.map((t) => t.id) },
      new: { title: "New releases", sub: `Released in ${y} or later`, ids: T.filter((t) => t.cat === "open" && +t.year >= y).sort((a, b) => b.year - a.year).map((t) => t.id) },
      instrumental: { title: "Instrumental", sub: "No vocals, for focus and work", ids: T.filter((t) => t.vocal === "instrumental").map((t) => t.id) },
    };
  };
  function homeRows(recent) {
    const T = D().tracks.filter((t) => t.kind !== "import"), rows = [], now = Date.now();
    const add = (r) => { if (r.pool.length >= (r.min || ROW_MIN)) rows.push(r); };
    const week = localDay(new Date(now - 7 * DAY));
    add({ key: "new", title: "New this week", sub: "Added to NAVA in the last 7 days", pool: T.filter((t) => t.added && t.added >= week).map((t) => t.id) });
    add({ key: "persian", title: "Persian", sub: "Persian rap and Persian music from independent artists", links: [["#/open/persian-rap", "Persian rap"], ["#/open/persian", "Persian music"]], pool: T.filter((t) => t.shelf === "persian-rap" || t.shelf === "persian").map((t) => t.id) });
    { /* rediscover: what you played more than a week ago and not since (or liked and not played this week) */
      const st = NV.store.stats(), likes = NV.store.list ? NV.store.list("likes") : [], skip = new Set(recent.map((e) => e.id));
      const old = (id) => !skip.has(id) && NV.track(id) && (!st[id] || now - st[id].last > 7 * DAY);
      const pool = [...new Set(Object.keys(st).concat((likes || []).map((x) => (typeof x === "string" ? x : x && x.id))))].filter((id) => id && old(id));
      add({ key: "rediscover", title: "Rediscover", sub: "Played or liked before, not this week", more: "#/history", moreLabel: "History", pool, min: 6 }); }
    const counts = {}; D().tracks.forEach((t) => { if (t.artistId) counts[t.artistId] = (counts[t.artistId] || 0) + 1; });
    add({ key: "artists", kind: "artist", title: "Artists", sub: "Artists with more than one recording on NAVA", more: "#/artists", moreLabel: "All artists", pool: D().artists.filter((a) => counts[a.id] >= 2).map((a) => a.id) });
    add({ key: "albums", kind: "album", title: "Albums", sub: "Albums and collections, not singles", more: "#/albums", moreLabel: "All albums", pool: D().albums.filter((a) => a.tracks.length >= 2).map((a) => a.id) });
    /* 2026-12-20 (Ali 15:42: Home was crowded; genres belong in Search). Home is for passive discovery (popular, new,
       personal), Search for browsing by genre and style: Spotify and YouTube Music split it the same way
       (IJOC 2024 "Critically Analyzing Platform Interfaces"; 9to5google 2026-06-10). */
    { const C = ui.collections();
      rows.splice(Math.min(1, rows.length), 0, ...[{ key: "popular", title: C.popular.title, sub: C.popular.sub, more: "#/search?see=popular", moreLabel: "Show all", pool: C.popular.ids }].filter((r) => r.pool.length >= ROW_MIN));
      add({ key: "fresh", title: C.new.title, sub: C.new.sub, more: "#/search?see=new", moreLabel: "Show all", pool: C.new.ids }); }
    { /* more of what you play: the genre you played or liked most, tracks you have not played yet */
      const st = NV.store.stats(), likes = (NV.store.list ? NV.store.list("likes") : []).map((x) => (typeof x === "string" ? x : x && x.id));
      const w = {}; Object.keys(st).concat(likes).forEach((id) => { const t = NV.track(id); if (t && t.g) w[t.g] = (w[t.g] || 0) + 1; });
      const g = Object.keys(w).sort((a, b) => w[b] - w[a])[0], G = g && D().G[g];
      if (G && w[g] >= 3) add({ key: "like:" + g, title: "More " + G.name, sub: "Because you listen to " + G.name, more: "#/genre/" + g, moreLabel: "Show all", pool: T.filter((t) => t.g === g && !st[t.id]).map((t) => t.id) }); }
    { const C = ui.collections(); add({ key: "instr", title: C.instrumental.title, sub: C.instrumental.sub, more: "#/search?see=instrumental", moreLabel: "Show all", pool: C.instrumental.ids }); }
    /* mood rows moved to Search › Moods (2026-12-20, Ali: Home was crowded) */
    add({ key: "classics", title: "NAVA Classics", sub: "Public-domain and Creative Commons recordings", more: "#/classics", moreLabel: "Show all", href: "#/classics", pool: T.filter((t) => t.kind === "classic" && t.cat !== "open").map((t) => t.id) });
    const ORDER = ["new", "popular", "fresh", "persian", "like:", "rediscover", "instr", "artists", "albums", "classics"];
    const rank = (r) => { const k = ORDER.findIndex((o) => r.key === o || (o.endsWith(":") && r.key.startsWith(o))); return k < 0 ? ORDER.length : k; };
    rows.sort((a, b) => rank(a) - rank(b));
    return rows;
  }

  /* ---------- random sample per row ----------
     Durstenfeld's Fisher–Yates shuffle with crypto.getRandomValues and rejection sampling (no modulo bias). Items
     the previous Home load showed in this row go last, so a row with enough items shows new ones every time.
     House rules kept from the shelf balance (js/data.js): at most 2 per artist, never the same artist twice in a
     row, NAVA sketches/Classics at most 15% while other items are left, plays without a VPN first. The sample is
     kept until you leave Home, so an in-place refresh (like, save) never reshuffles under your finger. */
  const PREV_KEY = "nava.homePrev";
  let PREV = null;
  const prevLoad = () => { if (PREV) return PREV; try { PREV = JSON.parse(localStorage.getItem(PREV_KEY) || "{}") || {}; } catch (e) { PREV = {}; } return PREV; };
  const prevSave = () => { try { localStorage.setItem(PREV_KEY, JSON.stringify(PREV)); } catch (e) {} };
  const rbuf = new Uint32Array(1);
  function randInt(n) {
    if (!(window.crypto && crypto.getRandomValues)) return Math.floor(Math.random() * n);
    const lim = Math.floor(4294967296 / n) * n;
    let x; do { crypto.getRandomValues(rbuf); x = rbuf[0]; } while (x >= lim);
    return x % n;
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  ui.shuffle = shuffle;
  const sampleCache = {};
  function homeSample(key, pool, n, kind) {
    if (!homeState.fresh && sampleCache[key] && sampleCache[key].every((id) => pool.includes(id))) return sampleCache[key];
    const info = (id) => { if (kind === "artist") { const a = D().A[id]; return { a: id, h: a && a.cat !== "open", v: false }; }
      if (kind === "album") { const al = D().AL[id], t = al && NV.track(al.tracks[0]); return { a: (al && (al.artistId || al.byline)) || id, h: isHouse(t), v: !!(al && al.vpn) }; }
      const t = NV.track(id); return { a: (t && t.artistId) || id, h: isHouse(t), v: NV.needsVpn(t), i: key !== "instr" && !!t && t.vocal === "instrumental" }; };
    const I = {}; pool.forEach((id) => (I[id] = info(id)));
    const prevIds = (prevLoad()[key] || []), prev = new Set(prevIds);
    let out = [];
    for (let attempt = 0; attempt < 5; attempt++) {
      const order = shuffle(pool.filter((id) => !prev.has(id))).concat(shuffle(pool.filter((id) => prev.has(id))));
      const m = Math.min(n, pool.length), cap = Math.max(1, Math.floor(m * 0.15)), perA = {}, got = new Set();
      const icap = Math.floor(m * (NV.INS_CAP || 0.3));   /* instrumental at most 30 % while vocal tracks are left (Ali, 2026-12-30) */
      let house = 0, ins = 0;
      const take = (relax) => { for (const id of order) { if (got.size >= m) break; if (got.has(id)) continue; const x = I[id];
        if ((perA[x.a] || 0) >= 2) continue; if (x.h && house >= cap && !relax) continue; if (x.i && ins >= icap && !relax) continue;
        got.add(id); perA[x.a] = (perA[x.a] || 0) + 1; if (x.h) house++; if (x.i) ins++; } };
      take(0); if (got.size < m) take(1); /* the artist cap is never relaxed (shelf balance rule) */
      out = [];
      for (const vg of [false, true]) { /* plays without a VPN first; inside each group a random order with no artist twice in a row where possible */
        const rest = shuffle([...got].filter((id) => I[id].v === vg));
        while (rest.length) {
          const last = out.length ? I[out[out.length - 1]].a : null, left = {};
          rest.forEach((id) => (left[I[id].a] = (left[I[id].a] || 0) + 1));
          let j = rest.findIndex((id) => I[id].a !== last && left[I[id].a] * 2 > rest.length); /* an artist that would otherwise end up adjacent goes now */
          if (j < 0) j = rest.findIndex((id) => I[id].a !== last);
          out.push(rest.splice(j < 0 ? 0 : j, 1)[0]);
        }
      }
      if (out.length < 2 || out.join() !== prevIds.join()) break;
    }
    sampleCache[key] = out; PREV[key] = out; prevSave();
    return out;
  }
  ui.homeSample = homeSample;
  /* lazy rows (2026-12-17, PR 4a fix): nothing beyond the first rows is built with the page.
     - A row is queued when it comes within one screen of the viewport (IntersectionObserver on #scroller).
     - Background: once the page has been quiet for a while, the rest are queued one by one, so most rows are ready
       before you reach them.
     - A row already on screen (fast fling, jump) is finished at once (one row ~30 ms at 4x CPU, under the 50 ms
       long-task line).
     - The queue runs in idle time and is time-sliced: cards are made while the idle deadline has time left (at most
       ~12 ms per slice), then the finished row is swapped in with one DOM write. No task builds a whole Home.
     web.dev/articles/optimize-long-tasks (yield, break up work), MDN IntersectionObserver (rootMargin on a scroll root). */
  const SLICE_MS = 12;
  function fillLater(v, lazy) {
    const sc = document.getElementById("scroller");
    const ric = window.requestIdleCallback ? (f, o) => requestIdleCallback(f, o) : (f) => setTimeout(() => { const t0 = performance.now(); f({ timeRemaining: () => Math.max(0, SLICE_MS - (performance.now() - t0)), didTimeout: false }); }, 16);
    const queue = []; let running = false, io = null;
    /* a filled row re-checks its sideways overflow: drag cursor (NV.markScroll) and the desktop arrows (ui.shelf's
       row._nvNav); a ResizeObserver does not see new cards inside a row whose height is unchanged */
    const refresh = (it) => { if (it.row) { NV.markScroll && NV.markScroll(it.row); if (it.row._nvNav) it.row._nvNav(); } }; /* both batch into the next frame */
    const alive = () => v.isConnected || !v.dataset.started;
    const enqueue = (it, front) => { if (it.done || it.queued) return; it.queued = true; if (io) io.unobserve(it.sec); front ? queue.unshift(it) : queue.push(it); pump(); };
    const pump = () => { if (running || !queue.length) return; running = true; ric(work, { timeout: 400 }); };
    function work(dl) {
      running = false;
      if (!alive()) return;
      const t0 = performance.now(), left = () => Math.min(dl.timeRemaining(), SLICE_MS - (performance.now() - t0));
      do {
        const it = queue[0]; if (!it) break;
        if (!it.items) { it.items = it.make(); it.cards = []; }
        while (it.cards.length < it.items.length && (left() > 1 || !it.cards.length)) it.cards.push(it.items[it.cards.length]());
        if (it.cards.length >= it.items.length) { queue.shift(); it.done = true; if (vis) vis.unobserve(it.sec); if (it.row) it.row.replaceChildren(...it.cards); it.sec.classList.add("nv-filled"); refresh(it); it.items = it.cards = null; break; }
      } while (left() > 1);
      if (queue.length) pump(); else if (bg) bgNext();
    }
    /* a row that is already on screen (a fast fling, a jump) is finished at once: one row is ~30 ms at 4x CPU */
    const now = (it) => { if (it.done) return; const qi = queue.indexOf(it); if (qi >= 0) queue.splice(qi, 1); it.queued = true; if (io) io.unobserve(it.sec); if (vis) vis.unobserve(it.sec);
      if (!it.items) { it.items = it.make(); it.cards = []; } while (it.cards.length < it.items.length) it.cards.push(it.items[it.cards.length]());
      it.done = true; if (it.row) it.row.replaceChildren(...it.cards); it.sec.classList.add("nv-filled"); refresh(it); it.items = it.cards = null; };
    let vis = null;
    /* background fill: one row at a time, only after load has settled */
    let bg = false;
    const bgNext = () => { if (!alive()) return; const it = lazy.find((x) => !x.done && !x.queued); if (it) enqueue(it); };
    requestAnimationFrame(() => {
      v.dataset.started = "1"; if (!v.isConnected) return;
      if ("IntersectionObserver" in window) {
        io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const it = lazy.find((x) => x.sec === e.target); if (it) enqueue(it, true); } }), { root: sc || null, rootMargin: "0px 0px 100% 0px" });
        vis = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { const it = lazy.find((x) => x.sec === e.target); if (it) now(it); } }), { root: sc || null });
        lazy.forEach((it) => { io.observe(it.sec); vis.observe(it.sec); });
      } else lazy.forEach((it) => enqueue(it));
      setTimeout(() => ric(() => { bg = true; if (!queue.length) bgNext(); }, { timeout: 6000 }), window.__nvBgDelay || 2500);
    });
  }

  /* ---------- ALBUM ---------- */
  V.album = function ([id]) {
    const a = D().AL[id];
    if (!a) return NV.live && NV.live.pending ? NV.live.pending("album", id) : V.notfound();
    const art = NV.artUrl(a, "album");
    const v = ui.view(a.title, { art: a.cover, spec: a.art });
    const artist = a.artistId && D().A[a.artistId];
    const saved = NV.store.has("savedAlbums", a.id);
    const saveB = h("button", { class: "icon-btn" + (saved ? " liked" : ""), type: "button", "aria-pressed": String(saved), "aria-label": saved ? "Remove from Library" : "Save to Library", title: saved ? "Remove from Library" : "Save to Library", onclick: () => { ui.saveAlbum(a.id); NV.rerender(); } }, icon(saved ? "check" : "plus"));
    v.append(h("header", { class: "phead" }, h("div", { class: "art" }, h("img", { src: art, alt: a.title + " cover", width: 232, height: 232 })),
      h("div", { class: "meta" }, h("p", { class: "eyebrow" }, a.vpn ? NV.vpnBadge(true) : null, a.type + (a.cat === "open" ? " · " + NV.track(a.tracks[0]).source : ""), a.kind === "classic" && a.cat !== "open" ? [" · ", h("a", { href: "#/classics", text: "NAVA Classics" })] : null), h("h1", { class: "display", text: a.title }),
        h("p", { class: "byline" }, artist ? [h("img", { src: NV.artUrl(artist, "artist"), alt: "", width: 24, height: 24, style: { width: "24px", height: "24px", borderRadius: "50%", objectFit: "cover" } }), h("a", { href: "#/artist/" + artist.id, text: artist.name })] : h("span", { text: a.byline }),
          h("span", { text: "· " + (a.kind === "gen" ? new Date(a.year).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : a.year) }),
          h("span", { text: `· ${a.tracks.length} track${a.tracks.length > 1 ? "s" : ""}` }), h("span", { "data-total": "1", text: totalDur(a.tracks) ? "· " + totalDur(a.tracks) : "" })))));
    v.append(h("div", { class: "actions-row" }, playFab("Play " + a.title, () => P().playList(a.tracks, 0, { label: a.title, href: "#/album/" + a.id }, { shuffle: false }), "#/album/" + a.id),
      shuffleBtn(() => P().playList(a.tracks, 0, { label: a.title, href: "#/album/" + a.id }, { shuffle: true, random: true })), saveB,
      NV.iconBtn("more", "More options", (e) => NV.menuAt(e.currentTarget, [{ label: "Add to queue", icon: "queue", fn: () => { P().addToQueue(a.tracks); NV.toast("Added " + a.tracks.length + " tracks to queue"); } }, { label: "Add to playlist", icon: "plus", sub: () => NV.addToPlaylistItems(a.tracks) }]))));
    v.append(NV.trackList(a.tracks, { album: false, showArtist: !a.artistId || a.kind === "classic", ctx: { label: a.title, href: "#/album/" + a.id }, label: a.title + " tracks" }));
    const cred = h("section", { class: "sec", "aria-label": "Credits" }, h("div", { class: "sec-head" }, h("h2", { text: "Credits & provenance" })));
    if (a.cat === "open") { const ts = a.tracks.map((id) => NV.track(id)).filter(Boolean), t = ts[0];
      const copy = t.shard || t.rel || (t.alt && t.alt.length);
      cred.append(h("div", { class: "credits" },
        a.text ? h("p", { dir: "auto", text: a.text }) : null,
        ts.map((x) => h("div", { class: "nv-prov" }, h("p", null, h("strong", { text: x.title }), " — " + NV.artistName(x)), NV.provenance(x))),
        h("p", { class: "footnote", text: t.source === "Audius" ? "Streams from Audius through its official API. Title, cover and text come from the artist's own Audius page and update weekly."
          : copy && t.alt && t.alt.length ? "Plays from NAVA's own copy on GitHub Pages, so it works without a VPN and with EQ; the source's own stream is the fallback. Title, artist and licence come from the source."
          : copy ? "Plays from NAVA's own copy on GitHub Pages, so it works without a VPN and with EQ. Title, artist and licence come from the source."
          : "Streams from Jamendo under the track's Creative Commons licence. Found with Openverse; details update weekly." }))); }
    else if (a.kind === "classic") cred.append(h("div", { class: "credits" }, a.tracks.map((tid) => { const t = NV.track(tid); return h("p", null, h("strong", { text: t.title }), ` — ${NV.artistName(t)}; performed by ${t.performer}. ${t.licence}. `, h("a", { href: t.page, target: "_blank", rel: "noopener", text: "Commons file page", style: { textDecoration: "underline" } })); })),
      a.tracks.some((tid) => (NV.track(tid) || {}).shard) ? h("p", { class: "footnote", text: "Some recordings play from NAVA's own copy on GitHub Pages (transcoded to 64 kbps MP3); Wikimedia Commons is the fallback." }) : null,
      h("p", { class: "footnote", text: "Streams the MP3 transcode Wikimedia Commons serves for each file. Needs an internet connection; Wikimedia may rate-limit." }));
    else cred.append(h("div", { class: "credits" }, (a.credits || []).map((c) => h("p", { text: c })), h("p", null, h("strong", { text: "Label: " }), (a.label || "—") + " (fictional)"),
      h("p", null, h("strong", { text: "Audio: " }), "NAVA generative sketch — original audio rendered on your device. Artwork supplied."), h("p", { text: "© " + String(a.year).slice(0, 4) + " " + (artist ? artist.name : "") + ". Artist and label are fictional." })));
    v.append(cred);
    if (artist) { const more = D().albums.filter((x) => x.id !== a.id && (x.artistId === artist.id || x.tracks.some((t) => NV.track(t).artistId === artist.id))); if (more.length) v.append(ui.shelf("More by " + artist.name, more.map(albumCard))); }
    if (a.kind === "gen") v.append(ui.shelf("You might also like", D().albums.filter((x) => x.kind === "gen" && x.id !== a.id && (D().A[a.artistId].related || []).includes(x.artistId)).map(albumCard)));
    return v;
  };

  /* ---------- ARTIST ---------- */
  /* Artist header picture, sharp (2026-12-17). Every size the source officially offers goes in srcset with its true width
     (Audius: 480x480 and 1000x1000; Jamendo: imagesize up to 600, here the usercontent width= of the cover URL), and
     the browser picks one for the displayed size × device pixel ratio. The picture is never shown larger than its
     largest native size in CSS px: if covering the whole header would enlarge it, it sits sharp at native size (or
     smaller) over a soft, tinted blur of itself. A source that fails to load falls back to the plain (local) copy. */
  function heroSet(a) {
    const u = a.img, m = /^(https:\/\/[^?#]+\/)(?:150x150|480x480|1000x1000)\.jpg$/.exec(u);
    /* NAVA's own artist art is a 400×400-viewBox SVG: vector, sharp at any size, but with no width/height its natural
       size reads as 150 px, so it is given its design size here instead */
    if (/^data:image\/svg\+xml/.test(u)) return { lo: u, set: null, max: 400, frame: true }; /* a poster with a light centre disc: kept framed, never under the title */
    if (m) return { lo: m[1] + "480x480.jpg", set: [[m[1] + "480x480.jpg", 480], [m[1] + "1000x1000.jpg", 1000]], max: 1000 };
    const jm = a.imgHi || (/^https:\/\/usercontent\.jamendo\.com\//.test(u) ? u : null);
    if (jm) { const hi = jm.replace(/([?&]width=)\d+/, "$1600"); return { lo: u, set: u !== hi ? [[u, u === jm ? +(/[?&]width=(\d+)/.exec(u) || [0, 300])[1] : 300], [hi, 600]] : [[hi, 600]], max: 600 }; }
    return { lo: u, set: null, max: 0 };
  }
  function heroFit(hero, hs) {
    const fg = h("img", { class: "fg", alt: "", src: hs.lo, fetchpriority: "high", decoding: "async" });
    if (hs.set) fg.srcset = hs.set.map((c) => c[0] + " " + c[1] + "w").join(", ");
    fg.onerror = () => { if (fg.srcset) { fg.removeAttribute("srcset"); fg.removeAttribute("sizes"); fg.src = hs.lo; hs.max = 0; last = ""; if (bg.complete) fit(); else bg.addEventListener("load", fit, { once: true }); } };
    hero.insertBefore(fg, hero.children[1]);
    const bg = hero.firstChild, txt = hero.lastChild;
    let last = "";
    const fit = () => {
      if (!hero.isConnected) return;
      const W = hero.clientWidth, H = hero.clientHeight, nw = hs.max || bg.naturalWidth, nh = hs.max || bg.naturalHeight;
      if (!W || !H || !nw || !nh) return;
      const key = W + "x" + H; if (key === last) return; last = key;
      if (!hs.frame && Math.max(W / nw, H / nh) <= 1) { hero.classList.remove("framed"); hero.classList.add("bleed"); fg.sizes = Math.ceil(Math.max(W, H * nw / nh)) + "px"; fg.style.width = fg.style.height = ""; return; }
      hero.classList.remove("bleed"); hero.classList.add("framed");
      const pad = W < 720 ? 16 : 24, side = W >= 720, top = 72; /* clear the floating back/forward and menu buttons */
      const room = side ? H - top - pad : H - top - txt.offsetHeight - 24;
      let dh = Math.max(64, Math.min(nh, room, side ? H : W * 0.6)), dw = dh * nw / nh;
      if (dw > W * (side ? 0.4 : 0.8)) { dw = W * (side ? 0.4 : 0.8); dh = dw * nh / nw; }
      dw = Math.floor(Math.min(dw, nw)); dh = Math.floor(dw * nh / nw);
      fg.sizes = dw + "px"; fg.style.width = dw + "px"; fg.style.height = dh + "px";
      hero.style.setProperty("--fgw", side ? dw + pad + "px" : "0px"); hero.style.setProperty("--fgpad", pad + "px"); hero.style.setProperty("--fgtop", top + "px");
    };
    if (!hs.max && !bg.complete) bg.addEventListener("load", fit, { once: true });
    requestAnimationFrame(fit);
    if (window.ResizeObserver) new ResizeObserver(() => fit()).observe(hero);
  }
  V.artist = function ([id]) {
    const a = D().A[id];
    if (!a) return NV.live && NV.live.pending ? NV.live.pending("artist", id) : V.notfound();
    const albums = D().albums.filter((x) => x.artistId === id || x.tracks.some((t) => NV.track(t).artistId === id));
    const heroImg = a.img || (albums[0] && albums[0].cover) || NV.artUrl(a, "artist");
    const v = ui.view(a.name, { art: heroImg, spec: a.img ? null : (albums[0] && !albums[0].cover ? albums[0].art : null) || (a.art && !albums[0].cover ? a.art : null) });
    const st = NV.store.stats();
    const ids = artistTracks(id);
    const plays = ids.reduce((s, t) => s + ((st[t] && st[t].plays) || 0), 0);
    /* 2026-12-17 (PR #39): an artist without a photo (its first album's cover, else NAVA's own artist art) gets the
       same treatment as a photo (PR #35): a sharp copy, from the picture's real sizes (srcset/sizes) and never shown
       larger than it is, over the soft blur of itself. Before, the fallback was only the 28 px blur. */
    const hs = heroSet(a.img ? a : { img: heroImg });
    const hero = h("header", { class: "artist-hero" + (hs ? " framed" : "") }, h("img", { class: "bg" + (a.img && !hs ? "" : " blur"), src: hs ? hs.lo : heroImg, alt: "", width: 1200, height: 500, decoding: "async" }),
      h("div", null, a.kind === "classic" && a.cat !== "open" ? h("p", { class: "eyebrow" }, "Composer", " · ", h("a", { href: "#/classics", text: "NAVA Classics" })) : h("p", { class: "eyebrow", text: a.cat === "open" ? "Artist · " + a.source : "NAVA artist · " + a.genres.map((g) => D().G[g].name).join(", ") }),
        h("h1", { class: "display", style: { fontSize: "clamp(40px, 8vw, 88px)" }, text: a.name }),
        h("p", { style: { marginTop: "8px", opacity: 0.85 }, text: plays ? `${plays} play${plays > 1 ? "s" : ""} on this device` : "Not played on this device yet" })));
    if (hs) heroFit(hero, hs);
    v.append(hero);
    const fol = NV.store.has("follows", id);
    v.append(h("div", { class: "actions-row" }, playFab("Play " + a.name, () => playArtist(id), "#/artist/" + id), shuffleBtn(() => playArtist(id, true)),
      h("button", { class: "btn", type: "button", "aria-pressed": String(fol), text: fol ? "Following" : "Follow", onclick: () => { ui.follow(id); NV.rerender(); } })));
    const popular = ids.slice().sort((x, y) => ((st[y] && st[y].plays) || 0) - ((st[x] && st[x].plays) || 0)).slice(0, 5);
    const anyPlays = popular.some((t) => st[t]);
    v.append(h("section", { class: "sec", "aria-label": "Popular" }, h("div", { class: "sec-head" }, h("div", null, h("h2", { text: "Popular" }), h("p", { class: "sec-sub", text: anyPlays ? "By plays on this device" : "No local plays yet — shown in catalogue order" }))),
      NV.trackList(popular, { header: false, album: true, showArtist: false, ctx: { label: a.name, href: "#/artist/" + id } })));
    v.append(ui.shelf("Discography", albums.map(albumCard)));
    const thisIs = { id: "this-" + id, title: "This is " + (a.short || a.name), desc: "The essential " + (a.short || a.name) + ", in one place.", tracks: ids, art: { k: "mono", t: (a.short || a.name).slice(0, 10), c1: (a.art && a.art.c1) || "#2a1d10", c2: (a.art && a.art.c2) || "#f2a541" } };
    /* About shows only the source's own text. An artist without one gets no empty box and no
       half-empty two-column grid: the tags and "This is ..." take the full width and start at the
       reading edge (right in Persian), so nothing sits alone on the far left (2026-12-16). */
    const bio = String(a.bio || "").trim();
    const genreList = a.gs && a.gs.length ? a.gs : a.genres;
    const tags = h("div", { class: "nv-about-tags", style: { display: "flex", gap: "6px", flexWrap: "wrap" } }, genreList.map((g) => h("a", { class: "tag", href: NV.ui.genreHref(g), text: D().G[g].name })));
    const thisIsBlock = h("div", null, h("div", { class: "sec-head" }, h("h2", { text: thisIs.title })), h("div", { class: "cardgrid", style: { gridTemplateColumns: "minmax(0, 220px)" } },
      NV.card({ href: "#/artist/" + id, title: thisIs.title, sub: ids.length + " tracks", art: NV.artUrl(a, "artist"), onPlay: () => P().playList(ids, 0, { label: thisIs.title, href: "#/artist/" + id }) })));
    if (bio) v.append(h("section", { class: "sec split", "aria-label": "About" },
      h("div", { class: "box nv-about", style: { padding: "24px", display: "grid", gap: "12px" } }, h("p", { class: "eyebrow", text: "About" }), h("p", { class: "serif", style: { fontSize: "20px", lineHeight: 1.5 }, text: bio }), tags),
      thisIsBlock));
    else v.append(h("section", { class: "sec nv-artist-more", "aria-label": "More by this artist" }, genreList.length ? tags : null, thisIsBlock));
    v.append(ui.shelf("Fans also like", (a.related || []).map((r) => D().A[r]).filter(Boolean).map((r) => artistCard(r))));
    return v;
  };

  /* ---------- PLAYLIST ---------- */
  V.liked = function () {
    const ids = NV.store.list("likes").map((x) => x.id).filter((id) => NV.track(id));
    const v = ui.view("Liked Songs", { spec: { c1: "#3a1c0a", c2: "#f2a541" } });
    v.append(h("header", { class: "phead" }, h("div", { class: "art" }, h("img", { src: NV.svgArt({ k: "liked" }), alt: "", width: 232, height: 232 })),
      h("div", { class: "meta" }, h("p", { class: "eyebrow", text: "Playlist · local only" }), h("h1", { class: "display", text: "Liked Songs" }), h("p", { class: "byline", text: ((d) => `${ids.length} song${ids.length === 1 ? "" : "s"}${d ? " · " + d : ""}`)(ids.length ? totalDur(ids) : "") }))));
    if (!ids.length) { v.append(h("div", { class: "empty" }, icon("heart"), h("h2", { text: "Songs you like will appear here" }), h("p", { text: "Save songs by tapping the heart, or press L while something plays." }), h("a", { class: "btn btn-primary", href: "#/search", text: "Find songs" }))); return v; }
    v.append(h("div", { class: "actions-row" }, playFab("Play Liked Songs", () => P().playList(ids, 0, { label: "Liked Songs", href: "#/liked" }, { shuffle: false }), "#/liked"), shuffleBtn(() => P().playList(ids, 0, { label: "Liked Songs", href: "#/liked" }, { shuffle: true, random: true }))));
    /* 2026-12-20: list or grid, sorting and pages (NV.ui.songs); the saved order is "Recently liked" */
    v.append(NV.ui.songs(ids, { label: "Liked Songs", href: "#/liked" }, "Songs", { first: "Recently liked", menuCtx: (id) => ({ remove: () => ui.like(id), removeLabel: "Remove from Liked Songs" }) }));
    return v;
  };

  V.playlist = function ([id]) {
    const user = NV.store.playlist(id), p = user || D().P[id];
    if (!p) return V.notfound();
    const v = ui.view(p.title, { art: p.cover || null, spec: p.art || (!p.cover ? { c1: NV.PALETTES[(p.palette || 0) % 8][0], c2: NV.PALETTES[(p.palette || 0) % 8][1] } : null) });
    const ids = p.tracks.filter((t) => NV.track(t));
    const ctx = { label: p.title, href: "#/playlist/" + id };
    const artBox = h("div", { class: "art" }, h("img", { src: NV.artUrl(p, "playlist"), alt: p.title + " cover", width: 232, height: 232 }));
    if (user) { artBox.setAttribute("role", "button"); artBox.tabIndex = 0; artBox.title = "Edit details & cover"; artBox.addEventListener("click", () => ui.editPlaylist(id)); artBox.addEventListener("keydown", (e) => e.key === "Enter" && ui.editPlaylist(id)); }
    v.append(h("header", { class: "phead" }, artBox, h("div", { class: "meta" },
      h("p", { class: "eyebrow", text: user ? `${p.visibility === "public" ? "Public" : "Private"} playlist · local only` : "Editorial playlist · NAVA" }),
      h("h1", { class: "display", text: p.title }), p.desc ? h("p", { class: "desc", text: p.desc }) : null,
      h("p", { class: "byline", text: `${user ? "You" : "NAVA Editors"} · ${ids.length} track${ids.length === 1 ? "" : "s"}${ids.length && totalDur(ids) ? " · " + totalDur(ids) : ""}` }))));
    const menu = user ? [
      { label: "Edit details", icon: "edit", fn: () => ui.editPlaylist(id) },
      { label: "Add to queue", icon: "queue", fn: () => { P().addToQueue(ids); NV.toast("Added to queue"); } },
      { label: "Duplicate", icon: "plus", fn: () => ui.duplicatePlaylist(p) },
      "-", { label: "Delete playlist", icon: "trash", fn: () => ui.deletePlaylist(id) }] : [
      { label: "Add to queue", icon: "queue", fn: () => { P().addToQueue(ids); NV.toast("Added to queue"); } },
      { label: "Save a copy to Library", icon: "plus", fn: () => ui.duplicatePlaylist(p) }];
    v.append(h("div", { class: "actions-row" }, ids.length ? playFab("Play " + p.title, () => P().playList(ids, 0, ctx, { shuffle: false }), ctx.href) : null, ids.length ? shuffleBtn(() => P().playList(ids, 0, ctx, { shuffle: true, random: true })) : null,
      user ? h("button", { class: "btn", type: "button", "aria-pressed": String(p.visibility === "public"), title: "NAVA has no server: visibility is stored on this device only", text: p.visibility === "public" ? "Public (local only)" : "Private (local only)", onclick: () => { p.visibility = p.visibility === "public" ? "private" : "public"; NV.store.savePlaylist(p); NV.rerender(); } }) : null,
      NV.iconBtn("more", "Playlist options", (e) => NV.menuAt(e.currentTarget, menu))));
    if (!ids.length) v.append(h("div", { class: "empty" }, icon("note"), h("h2", { text: "Let's find something for your playlist" }), h("p", { text: "Search below, or use “Add to playlist” in any track's ⋯ menu." })));
    else if (user) {
      const move = (from, to, kb) => { if (to < 0 || to >= p.tracks.length) return; const [x] = p.tracks.splice(from, 1); p.tracks.splice(to, 0, x); NV.store.savePlaylist(p); NV.rerender(); if (kb) setTimeout(() => { const r = document.querySelector(`.trow[data-i="${to}"]`); r && r.focus(); }, 30); };
      v.append(h("p", { class: "note", style: { marginBottom: "8px" }, text: "Drag rows, use the ↑ button, or press Alt+↑/↓ on a focused row to reorder." }));
      v.append(NV.trackList(ids, { handles: true, onMove: move, ctx, menuCtx: (i) => ({ remove: () => { const before = p.tracks.slice(); p.tracks.splice(p.tracks.indexOf(ids[i]), 1); NV.store.savePlaylist(p); NV.rerender(); NV.toast("Removed from " + p.title, { undo: () => { p.tracks = before; NV.store.savePlaylist(p); NV.rerender(); } }); } }) }));
    } else v.append(NV.ui.songs(ids, ctx, "Songs", { first: "Playlist order" }));
    if (user) v.append(addSongs(p));
    return v;
  };
  function addSongs(p) {
    const q = h("input", { class: "input", type: "search", id: "pl-add-q", placeholder: "Search for songs to add", "aria-label": "Search songs to add", autocomplete: "off" });
    const out = h("div", { role: "list" });
    const run = () => {
      NV.clear(out);
      const ids = q.value.trim() ? NV.search.query(q.value).track.map((r) => r.id) : NV.recommend.autoplay(p.tracks[p.tracks.length - 1] || "c04", p.tracks, 6);
      out.append(h("p", { class: "note", style: { margin: "6px 0" }, text: q.value.trim() ? (ids.length ? "" : "No songs match.") : "Recommended for this playlist" }));
      ids.slice(0, 10).forEach((id) => { const t = NV.track(id); out.append(h("div", { class: "qrow", role: "listitem" }, NV.artEl(t, "track", { size: 40 }), h("div", { style: { minWidth: 0 } }, h("span", { class: "t", text: t.title }), h("span", { class: "s" }, NV.trackFlags(t), NV.artistName(t))),
        h("button", { class: "btn btn-sm", type: "button", text: p.tracks.includes(id) ? "Added" : "Add", disabled: p.tracks.includes(id), onclick: () => { ui.addToPlaylist(p.id, [id]); NV.rerender(); } }))); });
    };
    q.addEventListener("input", NV.debounce(run, 200));
    run();
    return h("section", { class: "sec", "aria-label": "Add songs" }, h("div", { class: "sec-head" }, h("h2", { text: "Add songs" })), h("div", { style: { maxWidth: "520px" } }, q), out);
  }
  ui.duplicatePlaylist = function (p) {
    const c = NV.store.savePlaylist({ id: "pl-" + Date.now().toString(36), user: true, title: p.title + (p.user ? " (copy)" : ""), desc: p.desc || "", tracks: p.tracks.slice(), palette: p.palette != null ? p.palette : NV.hash(p.id) % 8, cover: p.cover || null, visibility: "private", created: Date.now() });
    NV.toast("Saved “" + c.title + "”", { action: { label: "Open", fn: () => NV.go("#/playlist/" + c.id) } });
  };
  ui.deletePlaylist = async function (id) {
    const p = NV.store.playlist(id);
    if (!(await NV.confirm("Delete playlist?", `“${p.title}” will be removed from this device.`, "Delete", true, { hold: true }))) return;
    NV.store.deletePlaylist(id); NV.go("#/library");
    NV.toast("Deleted " + p.title, { undo: () => NV.store.savePlaylist(p) });
  };
  ui.editPlaylist = function (id) {
    const p = NV.store.playlist(id); if (!p) return;
    let cover = p.cover, palette = p.palette || 0, paletteSet = !!p.paletteSet;
    const name = h("input", { class: "input", id: "ep-name", maxlength: 100, value: p.title });
    const desc = h("textarea", { class: "textarea", id: "ep-desc", maxlength: 300 }); desc.value = p.desc || "";
    const prev = h("img", { src: NV.artUrl(p, "playlist"), alt: "Cover preview", width: 96, height: 96, style: { width: "96px", height: "96px", borderRadius: "8px", objectFit: "cover" } });
    const refresh = () => (prev.src = NV.artUrl({ ...p, title: name.value || p.title, cover, palette, paletteSet }, "playlist"));
    const pal = h("div", { class: "palette", role: "group", "aria-label": "Cover artwork" }, NV.PALETTES.map((c, i) => h("button", { type: "button", "aria-label": "Artwork " + (i + 1), "aria-pressed": String(!cover && paletteSet && palette === i), style: { background: `center / cover no-repeat url("${NV.playlistArt(i)}"), linear-gradient(135deg, ${c[0]}, ${c[1]})` }, onclick: (e) => { cover = null; palette = i; paletteSet = true; pal.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); refresh(); } })));
    const err = h("p", { class: "note", role: "alert", style: { color: "var(--danger)" } });
    const file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", id: "ep-file", class: "sr" });
    file.addEventListener("change", async () => {
      err.textContent = ""; const f = file.files[0]; if (!f) return;
      if (f.size > 2 * 1024 * 1024) { err.textContent = "Image is larger than 2 MB."; return; }
      const b = new Uint8Array(await f.slice(0, 12).arrayBuffer());
      const kind = b[0] === 0x89 && b[1] === 0x50 ? "png" : b[0] === 0xff && b[1] === 0xd8 ? "jpeg" : b[0] === 0x47 && b[1] === 0x49 ? "gif" : b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 ? "webp" : null;
      if (!kind) { err.textContent = "That file isn't a PNG, JPEG, WebP or GIF image."; return; }
      const r = new FileReader(); r.onload = () => { cover = String(r.result).replace(/^data:[^;]*;/, `data:image/${kind};`); refresh(); }; r.readAsDataURL(f);
    });
    name.addEventListener("input", refresh);
    const body = h("div", { style: { display: "grid", gap: "14px" } },
      h("div", { style: { display: "flex", gap: "14px", alignItems: "center" } }, prev, h("div", { style: { display: "grid", gap: "8px" } }, pal,
        h("div", { style: { display: "flex", gap: "8px" } }, h("label", { class: "btn btn-sm", for: "ep-file", tabindex: "0", onkeydown: (e) => e.key === "Enter" && file.click(), text: "Upload image" }), file,
          h("button", { class: "btn btn-sm", type: "button", text: "Remove image", onclick: () => { cover = null; refresh(); } })))),
      err, h("label", { class: "f", for: "ep-name" }, "Name", name), h("label", { class: "f", for: "ep-desc" }, "Description", desc),
      h("p", { class: "note", text: "Images up to 2 MB. Everything stays on this device." }));
    NV.dialog({ title: "Edit details", body, actions: [{ label: "Cancel" }, { label: "Save", primary: true, onClick: () => { if (!name.value.trim()) { name.focus(); return false; } p.title = name.value.trim(); p.desc = desc.value.trim(); p.cover = cover; p.palette = palette; p.paletteSet = paletteSet; NV.store.savePlaylist(p); NV.rerender(); NV.toast("Playlist updated"); } }] });
  };

  V.notfound = function () {
    const v = ui.view("Not found");
    v.append(h("div", { class: "empty" }, icon("disc"), h("h1", { class: "title", text: "Nothing here" }), h("p", { text: "This page doesn't exist — or it lived on another device." }), h("a", { class: "btn btn-primary", href: "#/home", text: "Go home" })));
    return v;
  };
})();
