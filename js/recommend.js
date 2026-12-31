/* NAVA — Drift: a transparent local recommender. Every score is the sum of named signals, so "Why this?" shows real reasons. */
(function () {
  const NV = (window.NV = window.NV || {});
  const DAY = 86400000;

  function profile() {
    const st = NV.store.stats();
    const likes = new Set(NV.store.list("likes").map((x) => x.id));
    const follows = new Set(NV.store.list("follows").map((x) => x.id));
    const saved = new Set(NV.store.list("savedAlbums").map((x) => x.id));
    const genre = {}, mood = {}, artist = {};
    const bump = (t, w) => {
      if (!t) return;
      genre[t.genre] = (genre[t.genre] || 0) + w;
      (t.moods || []).forEach((m) => (mood[m] = (mood[m] || 0) + w * 0.6));
      if (t.artistId) artist[t.artistId] = (artist[t.artistId] || 0) + w;
    };
    for (const id in st) { const s = st[id], t = NV.track(id); bump(t, s.plays * 0.5 + s.done * 0.8 - s.skips * 0.9); }
    likes.forEach((id) => bump(NV.track(id), 2));
    follows.forEach((a) => (artist[a] = (artist[a] || 0) + 2.5));
    saved.forEach((al) => { const A = NV.data.AL[al]; if (A) A.tracks.forEach((id) => bump(NV.track(id), 0.4)); });
    /* what you play lately counts more than what you played months ago, and what you play at this hour of the day
       (± 2 h) shapes a separate "around now" taste: calm at night, energy in the morning, whatever your own habit is */
    const nowH = new Date().getHours(), hourG = {}, hourM = {};
    NV.store.history().slice(0, 400).forEach((e) => {
      const t = NV.track(e.id); if (!t) return;
      const age = (Date.now() - e.at) / DAY, w = (e.done ? 1 : 0.5) * Math.exp(-age / 21);
      bump(t, 0.6 * w);
      const dh = Math.abs(new Date(e.at).getHours() - nowH), near = Math.min(dh, 24 - dh) <= 2;
      if (near) { hourG[t.genre] = (hourG[t.genre] || 0) + w; (t.moods || []).forEach((m) => (hourM[m] = (hourM[m] || 0) + w)); }
    });
    const normalize = (o) => { const mx = Math.max(0.001, ...Object.values(o).map(Math.abs)); for (const k in o) o[k] /= mx; return o; };
    const signals = Object.keys(st).length + likes.size + follows.size + saved.size;
    const hourN = Object.values(hourG).reduce((a, b) => a + b, 0);
    return { st, likes, follows, saved, genre: normalize(genre), mood: normalize(mood), artist: normalize(artist), hourG: hourN >= 1.5 ? normalize(hourG) : {}, hourM: hourN >= 1.5 ? normalize(hourM) : {}, signals };
  }

  /* 2026-12-31 (Ali, issue 4): "More like this" and Up next follow the track that is playing. Its likeness (artist,
     album, fine genre, style, tags, mood, voice, energy, era, shelf) now leads; your own taste and "new to you" still
     count but at 40 %, and the random spread is small, so a Persian rap track no longer brings ambient classical. */
  const PERSIAN = new Set(["persian", "persian-rap"]);
  function likeness(t, ref, an) {
    const out = [], add = (w, label) => { if (Math.abs(w) > 0.05) out.push({ w, label }); };
    if (ref.artistId && ref.artistId === t.artistId) add(2, `Same artist as “${ref.title}”`);
    else { const A = NV.data.A[ref.artistId]; if (A && A.related && A.related.includes(t.artistId)) add(1.6, `${an} is related to ${NV.artistName(ref)}`); }
    if (ref.albumId && ref.albumId === t.albumId) add(1, `From the same release as “${ref.title}”`);
    if (ref.g && ref.g === t.g) add(2.2, `Same style as “${ref.title}”`);
    else if (ref.genre === t.genre) add(1, `Same genre as “${ref.title}”`);
    else add(-2, "Different genre");
    if (ref.sub && ref.sub === t.sub) add(1.8, `Both ${ref.sub}`);
    if (ref.shelf && ref.shelf === t.shelf) add(0.8, "Same shelf");
    if (PERSIAN.has(ref.shelf) !== PERSIAN.has(t.shelf)) add(-1.5, PERSIAN.has(ref.shelf) ? "Not Persian" : "Persian, unlike this one");
    if ((ref.shelf === "historic") !== (t.shelf === "historic")) add(-2, "Different era of recording");
    const a = ref.stags || [], b = t.stags || [];
    if (a.length && b.length) { const sh = b.filter((x) => a.includes(x)); if (sh.length) add(3 * sh.length / (a.length + b.length - sh.length), `Shares ${sh.slice(0, 3).join(", ")}`); }
    const shared = (t.moods || []).filter((m) => (ref.moods || []).includes(m));
    if (shared.length) add(0.7 * shared.length, `Shares the ${shared.join(" & ")} mood`);
    if (ref.vocal && t.vocal) add(ref.vocal === t.vocal ? 0.8 : -1.2, ref.vocal === t.vocal ? (t.vocal === "vocal" ? "Has vocals too" : "Instrumental too") : (t.vocal === "vocal" ? "Has vocals" : "Instrumental"));
    add(-Math.abs((t.energy || 0.5) - (ref.energy || 0.5)) * 3, "Energy difference");
    if (ref.year && t.year && Math.abs(ref.year - t.year) > 25) add(-0.6, "Far apart in time");
    return out;
  }

  function score(t, P, o = {}) {
    const r = [];
    const ref = o.like ? NV.track(o.like) : null, k = ref ? 0.4 : 1;     /* your taste weighs 40 % while following a track */
    const add = (w, label) => { w *= k; if (Math.abs(w) > 0.05) r.push({ w, label }); };
    const s = P.st[t.id];
    const d = o.discover == null ? 0.5 : o.discover;
    const an = NV.artistName(t), gn = (NV.data.G[t.genre] || {}).name || t.genre;
    if (P.likes.has(t.id)) add(3 * (1 - d * 0.5), "You liked this track");
    if (s) {
      const comp = s.plays ? s.done / s.plays : 0;
      add(Math.log2(1 + s.plays) * 1.1 * (0.4 + comp) * (1 - d * 0.6), `Played ${s.plays}× · finished ${Math.round(comp * 100)}%`);
      if (s.skips) add(-1.6 * s.skips, `Skipped in under 30s ${s.skips}×`);
      const age = (Date.now() - s.last) / DAY;
      if (age < 1) add(-1.2 * (0.5 + d), "Played in the last day — giving it a rest");
      else add(0.4 * Math.exp(-age / 14) * (1 - d), "Played recently");
      add((1 - d) * 1.6, "Familiar: you've played it before");
    } else add(d * 3, "New to you");
    if (t.artistId && P.follows.has(t.artistId)) add(2, `You follow ${an}`);
    if (t.artistId && P.artist[t.artistId] > 0.05) add(P.artist[t.artistId] * 1.8, `You often play ${an}`);
    if (P.genre[t.genre]) add(P.genre[t.genre] * 2, `Matches your taste for ${gn}`);
    const mAff = (t.moods || []).reduce((a, m) => a + (P.mood[m] || 0), 0);
    if (mAff) add(mAff * 0.8, "Fits moods you play");
    const hAff = (P.hourG && P.hourG[t.genre] || 0) + (t.moods || []).reduce((a, m) => a + ((P.hourM && P.hourM[m]) || 0), 0) * 0.5;
    if (hAff > 0.15) add(Math.min(1.6, hAff * 1.1), "You usually play music like this around now");
    if (o.mood) { if ((t.moods || []).includes(o.mood)) add(2.6, `Fits the mood: ${o.mood}`); else add(-3, `Off-mood for ${o.mood}`); }
    if (ref) likeness(t, ref, an).forEach((x) => r.push(x));
    if (t.year && +t.year >= 2026) add(0.4, "New release");
    const jitter = (NV.hash((o.seed || "") + t.id) % 1000) / 1000 * (o.jitter == null ? (ref ? 0.3 : 0.9) : o.jitter);
    const total = r.reduce((a, x) => a + x.w, 0) + jitter;
    return { id: t.id, score: total, reasons: r.sort((a, b) => Math.abs(b.w) - Math.abs(a.w)) };
  }

  function pool(opts = {}) {
    const ex = new Set(opts.exclude || []);
    const only = opts.only;
    const list = NV.data.tracks.concat(NV.store.imports()).filter((t) => !ex.has(t.id) && (!only || only(t)));
    return opts.kind ? list.filter((t) => t.kind === opts.kind) : list;
  }
  function rank(opts = {}) {
    const P = opts.P || profile();
    return pool(opts).map((t) => score(t, P, opts)).sort((a, b) => b.score - a.score);
  }
  /* spread artists so one doesn't dominate */
  /* instrumental tracks at most NV.INS_CAP (30 %) while vocal ones are left (Ali, 2026-12-30); insCap 1 = no cap */
  function diversify(ranked, n, perArtist = 2, insCap) {
    const out = [], cnt = {}, spill = [], cap = insCap == null ? (NV.INS_CAP || 0.3) : insCap;
    let ins = 0;
    for (const r of ranked) {
      const t = NV.track(r.id), a = t.artistId || r.id;
      if ((cnt[a] || 0) >= perArtist) continue;
      const isI = t.vocal === "instrumental";
      if (isI && cap < 1 && ins + 1 > Math.floor((out.length + 1) * cap)) { if (spill.length < n) spill.push(r); continue; }
      cnt[a] = (cnt[a] || 0) + 1; if (isI) ins++; out.push(r); if (out.length >= n) break;
    }
    for (const r of spill) { if (out.length >= n) break; const a = NV.track(r.id).artistId || r.id; if ((cnt[a] || 0) >= perArtist) continue; cnt[a] = (cnt[a] || 0) + 1; out.push(r); }
    return out;
  }
  /* ranked order is the preference; NV.balance keeps it within each source (keepOrder) */
  function fair(ranked, n, perArtist = 2, insCap) {
    if (!NV.balance) return diversify(ranked, n, perArtist, insCap);
    const by = new Map(ranked.map((r) => [r.id, r]));
    const items = ranked.slice(0, Math.max(n * 6, 120)).map((r) => { const t = NV.track(r.id); return { id: r.id, src: NV.srcOf(t), artist: t.artistId || r.id, ins: t.vocal === "instrumental" }; });
    return NV.balance(items, { n, perArtist, keepOrder: true, insCap }).map((x) => by.get(x.id));
  }
  const today = () => new Date().toISOString().slice(0, 10);

  NV.recommend = {
    profile, score, rank,
    /* discovery lists (Drift, Daily, Discover More, New for you) also go through the shelf balance: NAVA sketches
       and Classics at most 15% each, no source over half while others have tracks, at most 2 per artist */
    mix(opts = {}) { return fair(rank({ ...opts, seed: opts.seed || "drift" + (opts.round || 0) }), opts.n || 20, opts.perArtist || 2, opts.mood === "Focus" ? 1 : undefined); },
    autoplay(curId, exclude, n) {
      const pl = NV.player;
      if (pl && pl.drift && pl.ctx && /^Drift/.test(pl.ctx.label || "")) {
        // infinite Drift: keep the session's mood & balance, avoid repeats from this session
        /* tracks whose stream failed this session (player.bad) are never offered again */
        let ex = [curId, ...(exclude || []), ...(pl.bad || [])];
        const ic = pl.drift.mood === "Focus" ? 1 : undefined;
        let out = diversify(rank({ mood: pl.drift.mood, discover: pl.drift.discover, exclude: ex, seed: "drift" + Date.now() }), n, 2, ic).filter((r) => r.score > -1);
        if (out.length < 3) out = diversify(rank({ mood: pl.drift.mood, discover: pl.drift.discover, exclude: ex.slice(-12).concat(curId, ...(pl.bad || [])), seed: "drift" + Date.now() }), n, 2, ic);
        return out.map((r) => r.id);
      }
      const res = diversify(rank({ like: curId, exclude: [curId, ...(exclude || []), ...((pl && pl.bad) || [])], discover: NV.store.pref("discover"), seed: "auto" + curId }), n, 2);
      return res.map((r) => r.id);
    },
    why(id, opts = {}) { const t = NV.track(id); return t ? score(t, profile(), opts).reasons.slice(0, 5) : []; },
    forNow() { const P = profile(); if (!P.signals) return []; return diversify(rank({ P, discover: 0.35, seed: "now" + today() + new Date().getHours() }), 10, 1); },
    dailyMix() { return this.mix({ discover: 0.45, seed: "daily" + today(), n: 18 }); },
    recentFavs() {
      const P = profile();
      const ids = Object.keys(P.st).filter((id) => NV.track(id)).sort((a, b) => P.st[b].done + (P.likes.has(b) ? 3 : 0) - (P.st[a].done + (P.likes.has(a) ? 3 : 0)) || P.st[b].last - P.st[a].last);
      const liked = [...P.likes].filter((id) => !ids.includes(id) && NV.track(id));
      return ids.concat(liked).slice(0, 16);
    },
    discoverMore() { const P = profile(); return fair(rank({ P, discover: 1, seed: "disc" + today(), exclude: Object.keys(P.st).concat([...P.likes]) }), 16, 2); },
    /* new on NAVA and not played by you: catalogue tracks the bot added in the last 21 days, and NAVA's newest originals */
    /* the filter runs before scoring (opts.only), so only the few new tracks are scored, not the whole catalogue */
    newForYou() { const P = profile(), now = Date.now(); return fair(rank({ P, discover: 0.8, seed: "new" + today(), only: (t) => !P.st[t.id] &&
      ((t.kind === "gen" && t.year && +t.year >= 2025) || (t.added && now - Date.parse(t.added) < 21 * 864e5)) }), 12, 2); },
    similarArtists() {
      const P = profile();
      /* 2026-12-19: only artists still in the catalogue. A play, like or follow can point at an artist a catalogue
         update removed; reading it threw and Search and Drift showed "Something went wrong". */
      const A = NV.data.A, seedA = Object.entries(P.artist).filter(([a]) => A[a]).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 4);
      const sc = {};
      seedA.forEach((a) => (A[a].related || []).forEach((r) => { if (A[r] && !P.follows.has(r) && !seedA.includes(r)) sc[r] = (sc[r] || 0) + 1 + (P.genre[(A[r].genres || [])[0]] || 0); }));
      const out = Object.entries(sc).sort((a, b) => b[1] - a[1]).map(([id]) => ({ id, because: seedA.find((a) => (A[a].related || []).includes(id)) }));
      if (!out.length) return [];   /* no taste yet: the balanced Artists shelf in Search picks (it used to show NAVA's own sketch artists first) */
      return out.slice(0, 8);
    },
    madeForYou() {
      const P = profile();
      const mixes = [];
      mixes.push({ id: "daily", title: "Daily Drift", sub: "A fresh blend for " + new Date().toLocaleDateString(undefined, { weekday: "long" }), ids: this.dailyMix().map((r) => r.id), why: P.signals ? "Built from your likes, plays and skips, re-seeded every day." : "You have no listening history yet, so this mixes NAVA's catalogue evenly. It adapts as you play, like and skip." });
      const topG = Object.entries(P.genre).sort((a, b) => b[1] - a[1])[0];
      if (topG && topG[1] > 0) { const g = NV.data.G[topG[0]]; mixes.push({ id: "g-" + topG[0], title: (g ? g.name : topG[0]) + " Mix", sub: "Your most-played genre", ids: rank({ P, seed: "g" + today() }).filter((r) => NV.track(r.id).genre === topG[0]).slice(0, 15).map((r) => r.id), why: `${g ? g.name : topG[0]} is your strongest genre signal (${Math.round(topG[1] * 100)}% of your top genre weight).` }); }
      const disc = this.discoverMore();
      mixes.push({ id: "discover", title: "Discover More", sub: "Tracks you haven't played yet", ids: disc.map((r) => r.id), why: "Only tracks with no plays or likes from you, ranked by how well they fit your genres and moods." });
      const night = this.mix({ mood: "Night", discover: 0.5, seed: "night" + today(), n: 15 });
      mixes.push({ id: "night", title: "Night Drift", sub: "Moody, late, unhurried", ids: night.map((r) => r.id), why: "Tracks tagged Night, ranked with your taste signals." });
      return mixes.filter((m) => m.ids.length);
    },
  };
})();
