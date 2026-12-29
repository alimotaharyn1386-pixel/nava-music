/* NAVA — "Your Sound": listening stats computed from local play history (route #/stats). Pure CSS/SVG charts, each with a text summary. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const P = () => NV.player, D = () => NV.data;
  const V = (NV.views = NV.views || {});
  const DAY = 86400000;
  const RANGES = [["1", "Today"], ["7", "7 days"], ["30", "30 days"], ["all", "All time"]]; /* "1" = today only (2026-12-29, Ali) */
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const DAYS_LONG = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];

  const dayKey = (ts) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const hr = (n) => String(n).padStart(2, "0") + ":00";
  /* One rule for every duration on this page: under 60 s → "<1 min", else nearest minute (hours above 60 min in long form). */
  const minFig = (secs) => (secs > 0 && secs < 60 ? "<1" : Math.round((secs || 0) / 60).toLocaleString());
  const mins = (secs) => minFig(secs) + " min";
  const minsLong = (secs) => { if (secs < 60) return "<1 min"; const m = Math.round(secs / 60), hh = Math.floor(m / 60); return hh ? `${hh} hr ${m % 60} min` : `${m} min`; };
  NV.fmtMins = mins;

  /* ---------- pure computation ---------- */
  function compute(history, range, now, resolve) {
    resolve = resolve || NV.track;
    const since = range === "all" ? -Infinity : dayKey(now) - (+range - 1) * DAY;
    const list = history.filter((e) => e && e.at >= since && e.at <= now + 60000 && resolve(e.id));
    const tracks = new Map(), artists = new Map(), genres = new Map(), moods = new Map();
    const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
    const days = new Set();
    let secs = 0, first = null;
    for (const e of list) {
      const t = resolve(e.id), s = Math.max(0, e.secs || 0);
      secs += s;
      const tr = tracks.get(e.id) || { id: e.id, plays: 0, secs: 0 }; tr.plays++; tr.secs += s; tracks.set(e.id, tr);
      const ak = t.artistId || "name:" + NV.artistName(t);
      const ar = artists.get(ak) || { key: ak, id: t.artistId || null, name: NV.artistName(t), plays: 0, secs: 0 }; ar.plays++; ar.secs += s; artists.set(ak, ar);
      const gname = (D().G[t.genre] && D().G[t.genre].name) || (t.kind === "import" ? "Imported" : "Other");
      genres.set(gname, (genres.get(gname) || 0) + s);
      (t.moods || []).forEach((m) => moods.set(m, (moods.get(m) || 0) + s));
      const d = new Date(e.at);
      heat[(d.getDay() + 6) % 7][d.getHours()] += s / 60;
      days.add(dayKey(e.at));
      if (!first || e.at < first.at) first = e;
    }
    const byPlays = (a, b) => b.plays - a.plays || b.secs - a.secs;
    const toBars = (m) => [...m.entries()].map(([name, s]) => ({ name, secs: s })).filter((x) => x.secs > 0).sort((a, b) => b.secs - a.secs);
    const sorted = [...days].sort((a, b) => a - b);
    let longest = 0, run = 0, prev = null, longestEnd = null;
    for (const k of sorted) {
      run = prev != null && Math.round((k - prev) / DAY) === 1 ? run + 1 : 1;
      if (run > longest) { longest = run; longestEnd = k; }
      prev = k;
    }
    let current = 0;
    const playedToday = days.has(dayKey(now));
    let k0 = dayKey(now); if (!playedToday) k0 = dayKey(k0 - DAY / 2); /* yesterday's streak is still alive */
    for (let k = k0; days.has(k); k = dayKey(k - DAY / 2)) current++;
    return {
      plays: list.length, secs, minutes: Math.round(secs / 60), distinct: tracks.size, activeDays: days.size,
      topTracks: [...tracks.values()].sort(byPlays).slice(0, 5),
      topArtists: [...artists.values()].sort(byPlays).slice(0, 5),
      genres: toBars(genres), moods: toBars(moods), heat,
      streak: { longest, current, end: longestEnd, playedToday }, first,
    };
  }

  /* ---------- summaries (text alternatives) ---------- */
  function heatSummary(heat) {
    let best = { d: 0, h: 0, v: 0 }, tot = 0;
    const parts = { "mornings (6–12)": 0, "afternoons (12–18)": 0, "evenings (18–24)": 0, "nights (0–6)": 0 };
    heat.forEach((row, d) => row.forEach((v, hh) => {
      tot += v; if (v > best.v) best = { d, h: hh, v };
      parts[hh < 6 ? "nights (0–6)" : hh < 12 ? "mornings (6–12)" : hh < 18 ? "afternoons (12–18)" : "evenings (18–24)"] += v;
    }));
    if (!tot) return "No listening in this range.";
    const top = Object.entries(parts).sort((a, b) => b[1] - a[1])[0];
    return `Busiest slot: ${DAYS_LONG[best.d]} around ${hr(best.h)} (${mins(best.v * 60)}). ${pct(top[1], tot)}% of your listening happens in the ${top[0]}.`;
  }
  const barSummary = (bars, what) => {
    if (!bars.length) return `No ${what} data in this range.`;
    const tot = bars.reduce((s, b) => s + b.secs, 0);
    return `Mostly ${bars[0].name} (${pct(bars[0].secs, tot)}%)` + (bars[1] ? `, then ${bars.slice(1, 3).map((b) => `${b.name} (${pct(b.secs, tot)}%)`).join(" and ")}.` : ".");
  };

  /* ---------- chart pieces ---------- */
  function hbars(bars, label, summary) {
    const max = Math.max(1, ...bars.map((b) => b.secs));
    const tot = bars.reduce((s, b) => s + b.secs, 0);
    return h("figure", { class: "x-chart" },
      h("figcaption", null, h("h3", { text: label }), h("p", { class: "note", text: summary })),
      h("ul", { class: "x-hbars", "aria-label": label }, bars.slice(0, 8).map((b, i) => h("li", null,
        h("span", { class: "x-hb-l", text: b.name }),
        h("span", { class: "x-hb-t", "aria-hidden": "true" }, h("i", { style: { width: Math.max(2, (b.secs / max) * 100) + "%", animationDelay: i * 50 + "ms" } })),
        h("span", { class: "x-hb-v", text: `${mins(b.secs)} · ${pct(b.secs, tot)}%` })))));
  }
  function heatmap(heat) {
    const max = Math.max(0.0001, ...heat.flat());
    const NS = "http://www.w3.org/2000/svg", cw = 16, ch = 16, gap = 3, lw = 34, th = 16;
    const svg = document.createElementNS(NS, "svg");
    const W = lw + 24 * (cw + gap), H = th + 7 * (ch + gap);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("class", "x-heat"); svg.setAttribute("role", "img");
    const summary = heatSummary(heat);
    svg.setAttribute("aria-label", "Listening heatmap by day and hour. " + summary);
    const el = (tag, at, txt) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); if (txt != null) n.textContent = txt; svg.appendChild(n); return n; };
    [0, 6, 12, 18, 23].forEach((x) => el("text", { x: lw + x * (cw + gap) + cw / 2, y: 11, "text-anchor": "middle", class: "x-heat-ax" }, String(x).padStart(2, "0")));
    heat.forEach((row, d) => {
      el("text", { x: 0, y: th + d * (ch + gap) + 12, class: "x-heat-ax" }, DAYS[d]);
      row.forEach((v, hh) => {
        const r = el("rect", { x: lw + hh * (cw + gap), y: th + d * (ch + gap), width: cw, height: ch, rx: 3, class: "x-heat-c" + (v ? "" : " z"), style: v ? `fill-opacity:${(0.18 + 0.82 * Math.sqrt(v / max)).toFixed(3)}` : "" });
        const t = document.createElementNS(NS, "title"); t.textContent = `${DAYS[d]} ${hr(hh)} — ${mins(v * 60)}`; r.appendChild(t);
      });
    });
    return h("figure", { class: "x-chart" }, h("figcaption", null, h("h3", { text: "When you listen" }), h("p", { class: "note", text: summary })),
      (() => { const w = h("div", { class: "x-heat-wrap compact", role: "button", tabindex: "0", "aria-expanded": "false", title: "Tap to enlarge" }, svg);
        const t = () => { const big = w.classList.toggle("compact") === false; w.setAttribute("aria-expanded", String(big)); w.title = big ? "Tap to shrink" : "Tap to enlarge"; };
        w.addEventListener("click", t); w.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); t(); } });
        return w; })(),
      h("p", { class: "x-heat-key note", "aria-hidden": "true" }, "Less ", h("i", { style: { opacity: 0.18 } }), h("i", { style: { opacity: 0.5 } }), h("i", { style: { opacity: 1 } }), " More"));
  }
  function topList(rows, kind) {
    const max = Math.max(1, ...rows.map((r) => r.plays));
    return h("ol", { class: "x-top" }, rows.map((r, i) => {
      const t = kind === "track" ? NV.track(r.id) : null;
      const a = kind === "artist" && r.id ? D().A[r.id] : null;
      const art = kind === "track" ? NV.coverPlay(NV.artEl(t, "track", { size: 48 }), r.id, () => NV.player.playList(rows.map((x) => x.id), i, { label: "Stats", href: "#/stats" })) : a ? NV.artEl(a, "artist", { size: 48, round: true }) : h("div", { class: "art round x-ph" }, icon("user"));
      const title = kind === "track" ? t.title : r.name;
      const sub = kind === "track" ? NV.artistName(t) : `${r.plays} play${r.plays === 1 ? "" : "s"}`;
      const href = kind === "track" ? (t.albumId ? "#/album/" + t.albumId : "#/library/imports") : a ? "#/artist/" + a.id : null;
      return h("li", null, h("span", { class: "x-rank", text: String(i + 1) }), art,
        h("div", { class: "x-tt" }, href ? h("a", { class: "t", href, text: title }) : h("span", { class: "t", text: title }), h("span", { class: "s" }, t ? NV.trackFlags(t) : null, sub),
          h("span", { class: "x-mini", "aria-hidden": "true" }, h("i", { style: { width: (r.plays / max) * 100 + "%" } }))),
        h("span", { class: "x-val", text: `${r.plays}× · ${mins(r.secs)}` }),
        kind === "track" ? NV.iconBtn("play", "Play " + title, () => P().playList(rows.map((x) => x.id), i, { label: "Stats", href: "#/stats" }), { cls: "sm", attrs: { "data-play-track": r.id } }) : null);
    }));
  }

  /* ---------- view ---------- */
  V.stats = function () {
    let range = String(NV.store.pref("statsRange") || "30");
    if (!RANGES.some((r) => r[0] === range)) range = "30";
    const v = NV.ui.view("Stats", { avatar: true });
    const all = NV.store.history();
    v.append(h("header", { class: "greet" }, h("p", { class: "eyebrow", text: "Computed on this device" }), h("h1", { class: "display", text: "Stats" })));
    if (!all.some((e) => NV.track(e.id))) {
      v.append(h("div", { class: "empty x-empty" }, icon("stats"), h("h2", { text: "Your story starts with one song" }),
        h("p", { text: "Play anything — minutes, favourites, streaks and your listening rhythm will build up here. Nothing leaves this browser." }),
        h("div", { class: "row-end", style: { justifyContent: "center" } }, h("a", { class: "btn btn-primary", href: "#/drift", text: "Start a Drift" }), h("a", { class: "btn", href: "#/search", text: "Browse music" }))));
      return v;
    }
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Time range" }, RANGES.map(([k, l]) =>
      h("button", { type: "button", "aria-pressed": String(k === range), text: l, onclick: () => { NV.store.setPref("statsRange", k); NV.rerender(); } })));
    v.append(h("div", { class: "actions-row" }, seg));
    const s = compute(all, range, Date.now());
    const rl = RANGES.find((r) => r[0] === range)[1].toLowerCase();
    if (!s.plays) {
      v.append(h("div", { class: "empty" }, icon("clock"), h("h2", { text: range === "1" ? "Quiet day" : "Quiet " + (range === "7" ? "week" : "month") }), h("p", { text: range === "1" ? "No plays today." : `No plays in the last ${rl}.` }),
        h("button", { class: "btn btn-primary", type: "button", text: "Show all time", onclick: () => { NV.store.setPref("statsRange", "all"); NV.rerender(); } })));
      return v;
    }
    const tiles = [[minFig(s.secs), s.secs < 60 || Math.round(s.secs / 60) === 1 ? "minute listened" : "minutes listened"], [s.plays.toLocaleString(), "plays"], [s.distinct.toLocaleString(), "different tracks"], [s.streak.longest + (s.streak.longest === 1 ? " day" : " days"), "longest streak"]];
    v.append(h("section", { class: "x-tiles", "aria-label": "Totals" }, tiles.map(([f, l]) => h("div", { class: "x-tile" }, h("b", { text: f }), h("span", { text: l })))));
    v.append(h("p", { class: "note x-sum", text: range === "1" ? `Today you listened for ${minsLong(s.secs)}.` : `In ${range === "all" ? "all your history" : "the last " + rl} you listened for ${minsLong(s.secs)} across ${s.activeDays} day${s.activeDays === 1 ? "" : "s"}${s.streak.current ? `, and you're on a ${s.streak.current}-day streak` : ""}.` }));

    v.append(h("section", { class: "sec x-two", "aria-label": "Top tracks and artists" },
      h("div", null, h("div", { class: "sec-head" }, h("h2", { text: "Top tracks" })), topList(s.topTracks, "track")),
      h("div", null, h("div", { class: "sec-head" }, h("h2", { text: "Top artists" })), topList(s.topArtists, "artist"))));
    v.append(h("section", { class: "sec x-two", "aria-label": "Genres and moods" },
      hbars(s.genres, "Genres", barSummary(s.genres, "genre")), hbars(s.moods, "Moods", barSummary(s.moods, "mood"))));
    v.append(h("section", { class: "sec", "aria-label": "Listening rhythm" }, heatmap(s.heat)));

    const f = s.first, ft = f && NV.track(f.id);
    const ago = f ? Math.round((dayKey(Date.now()) - dayKey(f.at)) / DAY) : 0;
    v.append(h("section", { class: "sec x-two", "aria-label": "Streak and memory" },
      h("div", { class: "x-card" }, h("p", { class: "eyebrow", text: "Longest streak" }), h("p", { class: "x-big", text: String(s.streak.longest) }),
        h("p", { class: "note", text: s.streak.longest > 1 ? `${s.streak.longest} days in a row, ending ${new Date(s.streak.end).toLocaleDateString(undefined, { month: "long", day: "numeric" })}.` : "Listen on two days in a row to start a streak." }),
        h("p", { class: "note", text: s.streak.current ? `Current streak: ${s.streak.current} day${s.streak.current === 1 ? "" : "s"}${s.streak.playedToday ? "." : " — listen today to keep it going."}` : "No current streak — play something today to start one." })),
      ft ? h("div", { class: "x-card x-memory" }, NV.artEl(ft, "track", { size: 96 }),
        h("div", null, h("p", { class: "eyebrow", text: range === "all" ? "First played" : range === "1" ? "First play today" : "First play this " + (range === "7" ? "week" : "month") }),
          h("h3", { text: ft.title }), h("p", { class: "note", text: `${NV.artistName(ft)} · ${new Date(f.at).toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}, ${new Date(f.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` }),
          h("p", { class: "x-ago", text: ago === 0 ? "That was today." : ago === 1 ? "That was yesterday." : `That was ${ago} days ago.` }),
          h("button", { class: "btn btn-sm", type: "button", "data-play-track": ft.id, onclick: () => P().playList([ft.id], 0, { label: "Stats", href: "#/stats" }) }, icon("play"), "Play it again"))) : null));
    return v;
  };
  NV.bus.on("history", NV.debounce(() => { if (NV.route().name === "stats") NV.rerender(); }, 400));
  NV.stats = { compute, heatSummary };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Stats from history", fn: async () => {
    const now = new Date(2026, 0, 15, 12, 0).getTime();
    const at = (daysAgo, hh) => { const d = new Date(now - daysAgo * DAY); d.setHours(hh, 0, 0, 0); return d.getTime(); };
    const fake = [
      { id: "c01", at: at(0, 9), secs: 120 }, { id: "c01", at: at(1, 9), secs: 120 }, { id: "c01", at: at(2, 22), secs: 120 },
      { id: "c04", at: at(5, 22), secs: 60 }, { id: "c05", at: at(40, 8), secs: 300 },
    ];
    const res = (id) => NV.data.T[id];
    const a = compute(fake, "all", now, res), w = compute(fake, "7", now, res);
    const ok = (c, m) => { if (!c) throw new Error(m); };
    ok(a.minutes === 12 && w.minutes === 7, `minutes ${a.minutes}/${w.minutes}`);
    ok(a.topTracks[0].id === "c01" && a.topTracks[0].plays === 3, "top track");
    ok(a.topArtists[0].id === "beethoven" && a.topArtists[0].plays === 3, "top artist");
    ok(a.streak.longest === 3 && a.streak.current === 3, "streak");
    ok(a.first.id === "c05" && w.first.id === "c04", "first played");
    ok(Math.abs(a.heat.flat().reduce((x, y) => x + y, 0) - 12) < 1e-9, "heatmap sum");
    ok(a.genres[0].name === "Classical" && a.moods.length > 0, "genres/moods");
    /* minFig writes digits with toLocaleString, which gives Persian digits in the Persian interface: expect the same */
    const L = (n) => n.toLocaleString();
    ok(mins(8) === "<1 min" && minFig(8) === "<1" && minsLong(8) === "<1 min" && mins(89) === L(1) + " min" && mins(91) === L(2) + " min" && minsLong(3690) === "1 hr 2 min", "duration format (<1 min / nearest minute)");
    return "minutes, top 5s, genres/moods, 7×24 heatmap, streak, first play";
  } });
})();
