/* NAVA — Command palette (Ctrl/Cmd+K): fuzzy search over tracks, albums, artists, playlists, routes and actions.
   ARIA combobox + listbox, arrow keys + Enter, Esc closes, focus stays inside. Scoring reuses NV.search. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});

  const ROUTES = [
    ["home", "Home", "home", "start"], ["search", "Search", "search", "find browse"], ["drift", "Drift", "drift", "mix flow radio"],
    ["library", "Library", "library", "playlists albums your library"], ["stats", "Stats", "stats", "statistics minutes top wrapped your sound"],
    ["history", "History", "clock", "recent plays"], ["classics", "NAVA Classics", "note", "classical composers wikimedia public domain"], ["genres", "All genres", "search", "genre browse styles"], ["artists", "Artists", "user", "all artists a-z browse"], ["albums", "Albums", "disc", "all albums eps singles browse"], ["settings", "Settings", "gear", "preferences options eq"], ["about", "About", "about", "self-test help licences"],
  ].map(([r, label, ic, kw]) => ({ type: "route", id: "route-" + r, label: "Go to " + label, sub: "Page", icon: ic, kw, run: () => NV.go("#/" + r) }));

  const act = (id, label, ic, kw, run, sub) => ({ type: "action", id: "act-" + id, label, sub: sub || "Action", icon: ic, kw, run });
  function actions() {
    const playing = P() && P().isPlaying();
    const paper = document.documentElement.getAttribute("data-theme") === "paper";
    const sleep = (m) => act("sleep-" + m, `Sleep timer: ${m} minutes`, "moon", "sleep timer stop " + m, () => { P().setSleep(m); NV.toast("Sleep timer: " + m + " minutes"); });
    return [
      act("toggle", playing ? "Pause" : "Play", playing ? "pause" : "play", "play pause resume toggle", () => { if (!P().cur) { NV.toast("Pick something to play first"); return; } P().toggle(); }),
      act("next", "Next track", "next", "skip forward", () => P().next()),
      act("shuffle", P() && P().shuffle ? "Turn shuffle off" : "Turn shuffle on", "shuffle", "shuffle random", () => { P().setShuffle(!P().shuffle); NV.toast(P().shuffle ? "Shuffle on" : "Shuffle off", { ms: 1000 }); }),
      act("theme", paper ? "Switch to dark theme (Nocturne)" : "Switch to light theme (Paper)", paper ? "moon" : "sparkle", "toggle theme dark light mode appearance", () => NV.store.setPref("theme", paper ? "nocturne" : "paper")),
      act("ambience", "Open Ambience mixer", "ambience", "ambient rain fire ocean waves night soundscape", () => NV.ambient && NV.ambient.open()),
      sleep(15), sleep(30), sleep(60),
      act("new-pl", "Create playlist", "plus", "new playlist", () => ui.newPlaylist()),
      act("new-smart", "Create smart playlist", "sparkle", "new smart rules auto", () => NV.smart && NV.smart.create()),
      act("room", "Open Listening Room", "room", "lyrics visualiser now playing fullscreen", () => ui.openRoom()),
    ].concat((NV.cmdkExtras || []).flatMap((f) => { try { return f() || []; } catch (e) { return []; } }).map((x) => act(x.id, x.label, x.icon, x.kw, x.run, x.sub)));
  }

  /* ---------- matching ---------- */
  function match(q) {
    const S = NV.search, nq = S.norm(q);
    const fixed = ROUTES.concat(actions());
    const fa = NV.isFa && NV.isFa() && NV.t ? (l) => S.norm(NV.t(l).replace(/[\u2066-\u2069\ue000\ue001]/g, "")) : null;
    if (!nq) return fixed.map((x) => Object.assign({ s: 0 }, x));
    const out = [];
    fixed.forEach((x) => {
      /* the English label and keywords always match (aliases); in Persian the translated label matches too («تنظیمات») */
      const bare = x.label.replace(/^Go to /, "");
      let s = Math.max(S.score(nq, S.norm(bare)) + 4, S.score(nq, S.norm(x.label)), S.score(nq, S.norm(x.kw)) * 0.75);
      if (fa) s = Math.max(s, S.score(nq, fa(bare)) + 4, S.score(nq, fa(x.label)));
      if (s > 0) out.push(Object.assign({ s }, x));
    });
    S.query(q).all.slice(0, 24).forEach((e) => {
      const ic = { track: "note", album: "disc", artist: "user", playlist: "list" }[e.type];
      const sub = { track: "Track · " + e.sub, album: "Album · " + e.sub, artist: "Artist", playlist: e.sub }[e.type];
      out.push({ type: e.type, id: e.type + "-" + e.id, label: e.title, sub, icon: ic, s: e.s, run: () => {
        if (e.type === "track") { const t = NV.track(e.id); P().playList([e.id], 0, { label: "Quick actions" }); NV.toast("Playing " + t.title, { ms: 1400 }); }
        else NV.go(`#/${e.type}/${e.id}`);
      } });
    });
    return out.sort((a, b) => b.s - a.s || a.label.localeCompare(b.label)).slice(0, 30);
  }

  /* ---------- UI ---------- */
  let openEl = null;
  function open(byKey) {
    if (openEl) { openEl.input.focus(); return; }
    NV.closeMenu && NV.closeMenu();
    const prev = document.activeElement;
    const input = h("input", { class: "x-cmdk-in", type: "text", role: "combobox", "aria-expanded": "true", "aria-controls": "cmdk-list", "aria-autocomplete": "list", "aria-label": "Type a command or search", placeholder: "Type a command, page, track, artist…", autocomplete: "off", spellcheck: "false" });
    const list = h("ul", { class: "x-cmdk-list", id: "cmdk-list", role: "listbox", "aria-label": "Results" });
    const count = h("p", { class: "sr", role: "status", "aria-live": "polite" });
    const box = h("div", { class: "x-cmdk", role: "dialog", "aria-modal": "true", "aria-label": "Quick actions" },
      h("div", { class: "x-cmdk-top" }, icon("search"), input, h("button", { type: "button", class: "icon-btn sm x-cmdk-x", "aria-label": "Close", title: "Close", onclick: () => close() }, icon("close"))), list, count,
      h("p", { class: "x-cmdk-foot", "aria-hidden": "true" }, h("kbd", { text: "↑" }), h("kbd", { text: "↓" }), " move · ", h("kbd", { text: "Enter" }), " run · ", h("kbd", { text: "Esc" }), " close"));
    const scrim = h("div", { class: "scrim x-cmdk-scrim" }, box);
    let items = [], active = 0;

    function render() {
      items = match(input.value);
      NV.clear(list);
      if (!items.length) list.appendChild(h("li", { class: "x-cmdk-none", role: "presentation", text: "No matches — try fewer letters." }));
      items.forEach((it, i) => list.appendChild(h("li", { id: "cmdk-o-" + i, role: "option", class: "x-cmdk-opt", "aria-selected": String(i === active), onmousedown: (e) => e.preventDefault(), onclick: () => run(i), onmousemove: () => { if (active !== i) setActive(i, false); } },
        h("span", { class: "x-cmdk-ic" }, icon(it.icon)), h("span", { class: "x-cmdk-t", text: it.label }), h("span", { class: "x-cmdk-s", text: it.sub }))));
      count.textContent = items.length ? `${items.length} result${items.length === 1 ? "" : "s"}` : "No results";
      setActive(Math.min(active, Math.max(0, items.length - 1)), true);
    }
    function setActive(i, scroll) {
      active = i;
      list.querySelectorAll("[role='option']").forEach((o, k) => o.setAttribute("aria-selected", String(k === i)));
      const el = document.getElementById("cmdk-o-" + i);
      if (el) { input.setAttribute("aria-activedescendant", el.id); if (scroll !== false) el.scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
    }
    function run(i) { const it = items[i]; if (!it) return; close(); setTimeout(() => it.run(), 0); }
    function close() {
      if (!openEl) return;
      NV.dismiss(scrim); document.removeEventListener("keydown", key, true); openEl = null;
      if (prev && prev.focus && document.contains(prev)) prev.focus();
    }
    function key(e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === "Tab") { e.preventDefault(); input.focus(); return; }
      /* touch screens open without the on-screen keyboard; a key typed on a hardware keyboard then goes into the box */
      if (e.target !== input && (e.target === box || !box.contains(e.target)) && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
        e.preventDefault(); e.stopPropagation(); input.focus(); input.value += e.key; input.dispatchEvent(new Event("input")); return;
      }
      if (e.target !== input) return;
      const n = items.length;
      if (e.key === "ArrowDown" && n) { e.preventDefault(); setActive((active + 1) % n); }
      else if (e.key === "ArrowUp" && n) { e.preventDefault(); setActive((active - 1 + n) % n); }
      else if (e.key === "Home" && n && e.ctrlKey) { e.preventDefault(); setActive(0); }
      else if (e.key === "End" && n && e.ctrlKey) { e.preventDefault(); setActive(n - 1); }
      else if (e.key === "Enter") { e.preventDefault(); run(active); }
      e.stopPropagation();
    }
    input.addEventListener("input", () => { active = 0; render(); });
    scrim.addEventListener("mousedown", (e) => { if (e.target === scrim) close(); });
    scrim.addEventListener("click", (e) => { if (e.target === scrim) close(); });
    document.addEventListener("keydown", key, true);
    document.body.appendChild(scrim);
    openEl = { input, close };
    render();
    /* phones: no keyboard popping over the list until the search box is tapped; opened with Ctrl+K there is a keyboard */
    if (!byKey && matchMedia("(pointer: coarse)").matches) box.focus && (box.tabIndex = -1, box.focus()); else setTimeout(() => input.focus(), 10);
  }

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      if (openEl) openEl.close(); else open(true);
    }
  });

  NV.cmdk = { open, match, close: () => openEl && openEl.close() };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Command palette fuzzy match", fn: async () => {
    const top = (q) => (match(q)[0] || {}).id;
    const ok = (c, m) => { if (!c) throw new Error(m); };
    ok(top("stats") === "route-stats", "“stats” → Stats page (got " + top("stats") + ")");
    ok(top("ambience") === "act-ambience", "“ambience” → mixer");
    ok(match("tggl theme").some((x) => x.id === "act-theme"), "typo “tggl theme” → toggle theme");
    ok(match("sleep 30").slice(0, 3).some((x) => x.id === "act-sleep-30"), "“sleep 30” → 30-minute timer");
    ok(match("clair de lune")[0].id === "track-c04", "track by title");
    ok(match("beethovn").some((x) => x.id === "artist-beethoven"), "typo → artist");
    ok(match("").length >= ROUTES.length + 10, "empty query lists pages and actions");
    return "routes, actions, typos, tracks and artists";
  } });
})();
