/* ---- js/i18n.js ---- */
try {
/* NAVA — two languages: English and Persian (فارسی).
   The interface is written in English; in Persian every piece of interface text is swapped for its Persian
   version as it reaches the page (text, aria-label, title, placeholder, alt), so views need no changes.
   - What is translated comes from js/i18n-fa.js (exact strings, then patterns for text with names or numbers).
   - User content is left alone: track, album, artist and playlist names, lyrics, imported tags, anything inside
     [translate="no"], inputs and textareas.
   - Persian also gets lang="fa", dir="rtl", Persian digits and the Solar Hijri calendar for dates.
   - Switching language needs no reload: originals are kept, so text flips back and forth in place. */
(function () {
  const NV = (window.NV = window.NV || {});
  const KEY = "nava.lang";
  const read = () => { try { return localStorage.getItem(KEY) || "auto"; } catch (e) { return "auto"; } };
  const browserFa = () => { try { return (navigator.languages || [navigator.language || ""]).some((l) => /^fa\b/i.test(l)); } catch (e) { return false; } };
  let choice = read();
  const resolve = (c) => (c === "fa" || c === "en" ? c : browserFa() ? "fa" : "en");
  let lang = resolve(choice);

  NV.lang = () => lang;
  NV.langChoice = () => choice;
  NV.isFa = () => lang === "fa";
  NV.locale = () => (lang === "fa" ? "fa-IR" : "en-US");

  /* ---------- translation ---------- */
  const FA = () => NV.i18nFa || { dict: {}, patterns: [] };
  /* The Persian strings ship as data/i18n-fa.json (built from js/i18n-fa.js) and load only for Persian; the
     language script in index.html starts that fetch before the bundle. Nothing is translated until they arrive,
     so no English text is mistaken for a name. If they cannot load, this visit falls back to English. */
  let faState = NV.i18nFa ? "ready" : "none", faP = null;
  const faVer = () => { try { return JSON.parse(document.querySelector('meta[name="nava-build"]').content).fa || ""; } catch (e) { return ""; } };
  NV.loadFa = function () {
    if (NV.i18nFa) { faState = "ready"; return Promise.resolve(true); }
    if (!faP) faP = (window.NVFaP || Promise.reject(0)).catch(() => fetch("data/i18n-fa.json?v=" + faVer()).then((r) => { if (!r.ok) throw r.status; return r.json(); }))
      .then((j) => { NV.i18nFa = { dict: j.dict, patterns: (j.patterns || []).map((p) => [j.regex ? new RegExp(p[0]) : p[0], p[1]]) }; faState = "ready"; return true; })
      .catch((e) => { console.warn("[NAVA] Persian strings did not load", e); faState = "failed"; faP = null; return false; });
    return faP;
  };
  const LAT = /[A-Za-z]/;
  const DIG = "۰۱۲۳۴۵۶۷۸۹";
  /* Persian digits, but not inside Latin tokens such as MP3, ID3v2 or SHA-256 */
  const faDigits = (s) => s.replace(/(^|[^A-Za-z0-9\-_.\/])(\d+(?:[.,:]\d+)*)(?![A-Za-z0-9_])/g, (m, pre, num) => pre + num.replace(/\d/g, (d) => DIG[d]).replace(/\./g, "٫"));
  /* exact match first, then the first pattern that fits; a pattern's captures are translated in turn,
     so "Play This is Chopin" becomes "پخش بهترین‌های Chopin" while names stay as they are.
     Text with no translation (a track, artist or playlist name) is marked with U+E000…U+E001 so its digits
     stay as written ("Harbour at 4 A.M.", "Suite No. 3"); bare numbers are not names and do become Persian. */
  const KEEP_A = "\uE000", KEEP_B = "\uE001";
  let GN = null;
  const genreName = (n) => { if (!GN) { const G = NV.data && NV.data.G; if (!G) return false; GN = new Set(Object.values(G).map((g) => g && g.name).filter(Boolean)); } return GN.has(n); };
  const NUMERIC = /^[\d\s.,:\/%+\-–×]+$/;
  function core(c, depth) {
    const fa = FA();
    /* numbers already written in Persian (from toLocaleString) are read as 0–9 so the patterns still match */
    const orig = c;
    if (/[\u06f0-\u06f9]/.test(c)) c = c.replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/(\d)\u066b(\d)/g, "$1.$2");
    if (Object.prototype.hasOwnProperty.call(fa.dict, c)) return fa.dict[c];
    if (NUMERIC.test(c)) return c;
    /* NAVA's generated genre mixes ("Ambient Mix", recommend.madeForYou) are NAVA names, not track names: only
       "<a NAVA genre name> Mix" is translated, so a track called "Tehran (Night Mix)" keeps its own title. */
    if (/ Mix$/.test(c)) { const g = c.slice(0, -4); if (genreName(g) && Object.prototype.hasOwnProperty.call(fa.dict, g)) return "میکس " + fa.dict[g]; }
    if (depth <= 3) {
      for (const [re, tpl] of fa.patterns) {
        const m = re.exec(c);
        if (m) return tpl.replace(/\{(\d)\}/g, (_, i) => { const v = m[+i]; return v == null ? "" : core(v, depth + 1); });
      }
    }
    return LAT.test(orig) ? KEEP_A + orig + KEEP_B : orig;
  }
  const KEEP_RE = /\uE000[\s\S]*?\uE001/g;
  function digitsOutside(r) {
    let out = "", last = 0, m;
    KEEP_RE.lastIndex = 0;
    while ((m = KEEP_RE.exec(r))) { out += faDigits(r.slice(last, m.index)) + "\u2068" + m[0].slice(1, -1) + "\u2069"; /* name isolated inside the Persian sentence */ last = m.index + m[0].length; }
    return out + faDigits(r.slice(last));
  }
  function tr(s) {
    if (lang !== "fa" || !s) return s;
    if (!LAT.test(s)) return faDigits(s);
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    const r = core(m[2], 0);
    if (r === KEEP_A + m[2] + KEEP_B) return s; /* nothing to translate: leave it exactly as it is */
    return m[1] + digitsOutside(r) + m[3];
  }
  NV.t = (s) => tr(String(s == null ? "" : s));

  /* ---------- live DOM translation ---------- */
  const ATTRS = ["aria-label", "title", "placeholder", "alt", "aria-valuetext", "aria-roledescription", "data-tip"];
  const textOrig = new WeakMap(); /* text node -> { o: English, t: shown } */
  const attrOrig = new WeakMap(); /* element -> { attr: { o, t } } */
  const SKIP_TAGS = /^(SCRIPT|STYLE|TEXTAREA|INPUT|CODE|PRE|NOSCRIPT|TITLE|svg|SVG)$/; /* the tab title has its own sync below */;
  function skip(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (SKIP_TAGS.test(e.tagName)) return true;
      if (e.getAttribute("translate") === "no") return true;
    }
    return false;
  }
  /* one-line, cut-off names: these take their direction from their own text in CSS (css/rtl.css), so a long English
     title keeps its beginning and loses its end; they are not isolated here */
  const ELLIPSIS = ".lib-item .t, .lib-item .s, .topbar .ttl, .cont .t, .trow .tt .s > a, .trow .tt .s > span:not(.badge), .trow .tt .t, .trow .tt .s, .trow .alb, .now .s, .now .t, .qrow .t, .qrow .s, .mini .t, .mini .s, .x-tt .t, .x-tt .s, .x-hb-l, .x-cmdk-t, .x-cmdk-s, .x-pip-t, .x-pip-s";
  function doText(n) {
    const p = n.parentElement; if (!p) return;
    let rec = textOrig.get(n);
    if (!rec || (n.nodeValue !== rec.t)) { rec = { o: n.nodeValue, t: null }; textOrig.set(n, rec); }
    if (skip(p)) return;
    let want = lang === "fa" ? tr(rec.o) : rec.o;
    /* an English name left as it is (a track, artist, album) is isolated left-to-right, so in the right-to-left
       layout "Harbour at 4 A.M." keeps its full stop and brackets where they belong */
    if (lang === "fa" && want === rec.o && /^[^\u0590-\u08ff]*[A-Za-z]/.test(want) && !/[\u0600-\u06ff]/.test(want) && want.trim()) want = "\u2066" + want + "\u2069";
    /* a name that mixes scripts ("TAHAMTAN | تهمتن") is isolated with its own first-strong direction (like <bdi>), so it
       reads in its written order inside the right-to-left layout instead of being reordered or split */
    else if (lang === "fa" && want === rec.o && /[A-Za-z]/.test(want) && /[\u0600-\u06ff]/.test(want) && !/^[\u2066-\u2069]/.test(want)) want = "\u2068" + want + "\u2069";
    rec.t = want;
    if (n.nodeValue !== want) n.nodeValue = want;
    /* a cut-off one-line row runs left-to-right only when all of it is English (a bare name); a row that mixes in
       Persian ("Lumen Atlas · آلبوم") stays right-to-left with the name isolated, so no word jumps to the far end */
    /* an element holding nothing but an English name (a card title, a subtitle) runs left-to-right as a block, so a
       wrapped or cut-off name breaks and ends where English does; it stays aligned to the right like the Persian around it */
    if (!p.firstElementChild && !p.closest(ELLIPSIS)) {
      const ltr = lang === "fa" && /[A-Za-z]/.test(want) && !/[\u0600-\u06ff]/.test(p.textContent);
      if (p.hasAttribute("data-nv-ltr") !== ltr) {
        if (ltr && getComputedStyle(p).textAlign === "center") p.setAttribute("data-nv-c", "");
        p.toggleAttribute("data-nv-ltr", ltr);
      }
    }
    const row = p.closest(ELLIPSIS);
    if (row) { const t = row.textContent; const ltr = lang === "fa" && /[A-Za-z]/.test(t) && !/[\u0600-\u06ff]/.test(t); if (row.hasAttribute("data-nv-ltr") !== ltr) row.toggleAttribute("data-nv-ltr", ltr); }
  }
  function doAttr(el, a) {
    if (!el.hasAttribute(a)) return;
    const v = el.getAttribute(a);
    let all = attrOrig.get(el); if (!all) attrOrig.set(el, (all = {}));
    let rec = all[a];
    if (!rec || v !== rec.t) rec = all[a] = { o: v, t: null };
    if (el.closest('[translate="no"]')) { rec.t = v; return; }
    let want = lang === "fa" ? tr(rec.o) : rec.o;
    rec.t = want;
    if (v !== want) el.setAttribute(a, want);
  }
  /* original (English) value of an attribute, for code that keys on labels (playsync) */
  NV.origAttr = (el, a) => { const all = attrOrig.get(el); const v = el.getAttribute(a); return all && all[a] && all[a].t === v ? all[a].o : v; };
  NV.origText = (el) => { let s = ""; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const r = textOrig.get(n); s += r && r.t === n.nodeValue ? r.o : n.nodeValue; } return s; };

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    for (const a of ATTRS) if (root.hasAttribute(a)) doAttr(root, a);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) doText(n);
      else for (const a of ATTRS) if (n.hasAttribute(a)) doAttr(n, a);
    }
  }
  let busy = false;
  const mo = new MutationObserver((list) => {
    if (busy) return;
    busy = true;
    try {
      for (const m of list) {
        if (m.type === "characterData") doText(m.target);
        else if (m.type === "attributes") doAttr(m.target, m.attributeName);
        else m.addedNodes.forEach(walk);
      }
    } finally { mo.takeRecords(); busy = false; }
  });
  function observe() {
    mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  /* ---------- document direction, title, dates ---------- */
  function applyDoc() {
    const h = document.documentElement;
    h.lang = lang === "fa" ? "fa" : "en";
    h.dir = lang === "fa" ? "rtl" : "ltr";
    h.classList.toggle("lang-fa", lang === "fa");
  }
  /* dates and numbers follow the language when the caller did not name a locale */
  const wrapLoc = (proto, name) => {
    const orig = proto[name];
    proto[name] = function (loc, opts) { const auto = loc === undefined || (Array.isArray(loc) && !loc.length); return orig.call(this, auto ? (lang === "fa" ? "fa-IR" : "en-US") : loc, opts); };
  };
  /* Persian dates are put together in Persian order ("جمعه ۲۰ آذر ۱۴۰۵، ۰۷:۱۸") from their parts, since some browsers'
     built-in Persian format comes out in English order with English commas */
  const faDate = (d, opts, kind) => {
    const o = Object.assign({}, opts || {});
    const hasD = ["weekday", "year", "month", "day", "dateStyle"].some((k) => k in o), hasT = ["hour", "minute", "second", "timeStyle"].some((k) => k in o);
    if (kind === "date" && !hasD) Object.assign(o, { year: "numeric", month: "numeric", day: "numeric" });
    if (kind === "time" && !hasT) Object.assign(o, { hour: "2-digit", minute: "2-digit" });
    if (kind === "both" && !hasD && !hasT) Object.assign(o, { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    if (o.dateStyle || o.timeStyle) return null;
    let parts; try { parts = new Intl.DateTimeFormat("fa-IR", o).formatToParts(d); } catch (e) { return null; }
    const g = (t) => (parts.find((x) => x.type === t) || {}).value || "";
    const date = o.month && !/^(numeric|2-digit)$/.test(o.month)
      ? [g("weekday"), g("day"), g("month"), g("year")].filter(Boolean).join(" ")
      : [g("year"), g("month"), g("day")].filter(Boolean).join("/") + (g("weekday") ? "" : "");
    const dateFull = o.month && /^(numeric|2-digit)$/.test(o.month) && g("weekday") ? g("weekday") + " " + date : date;
    const time = [g("hour"), g("minute"), g("second")].filter(Boolean).join(":");
    return [kind === "time" ? "" : dateFull, kind === "date" ? "" : time].filter(Boolean).join("، ");
  };
  const wrapDate = (name, kind) => {
    const orig = Date.prototype[name];
    Date.prototype[name] = function (loc, opts) {
      const auto = loc === undefined || (Array.isArray(loc) && !loc.length);
      if (auto && lang === "fa" && !isNaN(this)) { const r = faDate(this, opts, kind); if (r) return r; }
      /* English always reads as Gregorian with Latin digits, whatever the phone's own region (a Persian phone would
         otherwise give a Solar Hijri date in the English interface) */
      return orig.call(this, auto ? (lang === "fa" ? "fa-IR" : "en-US") : loc, Object.assign(lang === "fa" ? {} : { calendar: "gregory", numberingSystem: "latn" }, opts || {}));
    };
  };
  wrapDate("toLocaleDateString", "date");
  wrapDate("toLocaleTimeString", "time");
  wrapDate("toLocaleString", "both");
  wrapLoc(Number.prototype, "toLocaleString");
  /* the tab title is always the app's name, both scripts side by side: never a page or the song playing */
  NV.setSiteTitle = () => { const t = lang === "fa" ? "نوا · NAVA" : "NAVA · نوا"; if (document.title !== t) document.title = t; };
  /* the tab title is set in English by the app; show it in the current language */
  let titleOrig = document.title, titleShown = document.title;
  const titleMade = new Map(); /* Persian titles this layer wrote -> their English source, so they are never taken as a new source */
  const titleSync = () => {
    const cur = document.title;
    if (cur !== titleShown) titleOrig = titleMade.has(cur) ? titleMade.get(cur) : cur;
    const want = /^(NAVA · نوا|نوا · NAVA)$/.test(titleOrig) ? (lang === "fa" ? "نوا · NAVA" : "NAVA · نوا") : lang === "fa" ? tr(titleOrig) : titleOrig;
    if (want !== titleOrig) { if (titleMade.size > 200) titleMade.clear(); titleMade.set(want, titleOrig); }
    titleShown = want; if (document.title !== want) document.title = want;
  };
  const tEl = document.querySelector("title");
  if (tEl) new MutationObserver(titleSync).observe(tEl, { childList: true, characterData: true, subtree: true });

  NV.setLang = function (c) {
    choice = c === "fa" || c === "en" ? c : "auto";
    try { localStorage.setItem(KEY, choice); } catch (e) {}
    const next = resolve(choice);
    if (next === lang) return;
    if (next === "fa" && faState !== "ready") { NV.loadFa().then((ok) => { if (ok) NV.setLang(c); }); return; }
    lang = next;
    applyDoc();
    busy = true; try { walk(document.body); titleSync(); } finally { mo.takeRecords(); busy = false; }
    /* dir="auto" marks (js/ui/core.js) only belong to the English interface */
    if (lang === "fa") document.querySelectorAll("[data-nv-ad]").forEach((e) => { e.removeAttribute("dir"); e.removeAttribute("data-nv-ad"); });
    else if (NV.autoDir) NV.autoDir(document.body);
    if (NV.logo && NV.logo.remount) NV.logo.remount();
    if (NV.bus && NV.bus.emit) NV.bus.emit("lang", lang);
  };

  applyDoc();
  const start = () => {
    if (lang === "fa" && faState !== "ready") { NV.loadFa().then((ok) => { if (!ok) { lang = "en"; applyDoc(); } start0(); }); return; }
    start0();
  };
  const start0 = () => { busy = true; try { walk(document.body); titleSync(); } finally { busy = false; } observe(); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();

} catch (e) { console.error('[NAVA] i18n', e); (window.__navaFailed = window.__navaFailed || []).push('i18n'); }
/* ---- js/data.js ---- */
try {
/* NAVA — catalog. Classic scripts share window.NV (the site is folded into one file on publish). */
(function () {
  const NV = (window.NV = window.NV || {});
  const WM = "https://upload.wikimedia.org/wikipedia/commons/";
  const CM = "https://commons.wikimedia.org/wiki/File:";

  const MOODS = ["Chill", "Focus", "Melancholy", "Energy", "Romance", "Night"];
  const GENRES = [
    { id: "classical", name: "Classical", hue: "#6f5a8a" },
    { id: "ambient", name: "Ambient", hue: "#2f6f7a" },
    { id: "dreampop", name: "Dream pop", hue: "#8a5a7a" },
    { id: "indierock", name: "Indie rock", hue: "#7a3d2e" },
    { id: "neosoul", name: "Neo-soul", hue: "#a06a1c" },
    { id: "afrojazz", name: "Afro-jazz", hue: "#9a4a1a" },
    { id: "folk", name: "Folk", hue: "#5a6a2e" },
    { id: "techno", name: "Techno", hue: "#3a3f55" },
    { id: "piano", name: "Modern classical", hue: "#4a4a4a" },
    { id: "rap", name: "Rap & hip-hop", hue: "#7a2e4a" },
    { id: "persian", name: "Persian", hue: "#2e6a5a" },
  ];

  /* Genre tree (2026-12-15): main genres and subgenres, the same ids and English names as data/taxonomy.json
     (tools/classify.py writes g/sub onto every catalogue track; tests/genres.py checks the two lists agree).
     Persian names come from js/i18n-fa.js. Region is never a genre: Persian music has its own Home section. */
  const TAX = [
    { id: "classical", name: "Classical", hue: "#6f5a8a", sub: [["baroque", "Baroque"], ["classical-era", "Classical era"], ["romantic", "Romantic"], ["impressionist", "Impressionist"], ["modern-classical", "Modern classical"]] },
    { id: "persian-traditional", name: "Persian classical & traditional", hue: "#6a4a2e", sub: [["dastgah", "Dastgah & radif"], ["avaz", "Vocal (avaz)"], ["instrumental-traditional", "Traditional instrumental"]] },
    { id: "folk-regional", name: "Folk & regional", hue: "#5a6a2e", sub: [["kurdish", "Kurdish"], ["lori-bakhtiari", "Lori & Bakhtiari"], ["azeri", "Azerbaijani/Turkic"], ["gilaki-mazani", "Gilaki & Mazandarani"], ["baluchi", "Baluchi"], ["khorasani", "Khorasani"], ["southern", "Southern (Bushehri, Bandari)"], ["western-folk", "Western folk & singer-songwriter"]] },
    { id: "pop", name: "Pop", hue: "#8a5a7a", sub: [["persian-pop", "Persian pop"], ["dream-pop", "Dream pop"], ["indie-pop", "Indie pop"], ["synth-pop", "Synth-pop"]] },
    { id: "hiphop", name: "Hip-hop & rap", hue: "#7a2e4a", sub: [["rap", "Rap"], ["trap", "Trap & drill"], ["boom-bap", "Boom bap"], ["lofi-hiphop", "Lo-fi hip-hop"], ["instrumental-beats", "Beats & instrumentals"]] },
    { id: "rock", name: "Rock & alternative", hue: "#7a3d2e", sub: [["indie-rock", "Indie & alternative"], ["metal", "Metal"], ["punk", "Punk"], ["post-rock", "Post-rock"]] },
    { id: "jazz-blues", name: "Jazz & blues", hue: "#9a4a1a", sub: [["jazz", "Jazz"], ["afro-jazz", "Afro-jazz & spiritual"], ["blues", "Blues"]] },
    { id: "funk-soul", name: "Funk, soul & R&B", hue: "#a06a1c", sub: [["funk", "Funk & disco"], ["soul", "Soul & neo-soul"], ["rnb", "R&B"]] },
    { id: "electronic", name: "Electronic", hue: "#3a3f55", sub: [["house", "House"], ["techno", "Techno"], ["trance", "Trance"], ["dnb", "Drum & bass / breaks"], ["bass", "Dubstep & bass"], ["ambient", "Ambient"], ["lofi", "Lo-fi & chill"], ["downtempo", "Downtempo & trip-hop"], ["synthwave", "Synthwave"]] },
    { id: "cinematic", name: "Cinematic & soundtrack", hue: "#2f4f6a", sub: [["score", "Film & game score"], ["epic", "Epic & trailer"]] },
    { id: "world", name: "World", hue: "#2e6a5a", sub: [["latin", "Latin"], ["reggae", "Reggae & dub"], ["middle-eastern", "Middle Eastern & Arabic"], ["african", "African"]] },
    { id: "experimental", name: "Experimental", hue: "#4a4a4a", sub: [] },
    { id: "other", name: "Eclectic", hue: "#444444", sub: [] },
  ];
  /* NAVA originals and Classics in the same tree (their own genre ids stay for the sketch synthesiser) */
  const GEN_TAX = { ambient: ["electronic", "ambient"], dreampop: ["pop", "dream-pop"], indierock: ["rock", "indie-rock"], neosoul: ["funk-soul", "soul"], afrojazz: ["jazz-blues", "afro-jazz"],
    folk: ["folk-regional", "western-folk"], techno: ["electronic", "techno"], piano: ["classical", "modern-classical"] };
  const COMPOSER_SUB = { bach: "baroque", vivaldi: "baroque", mozart: "classical-era", beethoven: "romantic", chopin: "romantic", debussy: "impressionist", satie: "impressionist" };

  /* ---------- Artists ---------- */
  const artists = [
    { id: "beethoven", img: "portrait_beethoven.webp", name: "Ludwig van Beethoven", short: "Beethoven", kind: "classic", genres: ["classical"], art: { k: "mono", t: "LvB", c1: "#2a2440", c2: "#c9a86a" }, bio: "German composer and pianist (1770–1827), a bridge between the Classical and Romantic eras. NAVA Classics carries public-domain and Creative Commons recordings of his piano works from Wikimedia Commons.", related: ["chopin", "mozart", "ines-morrow"] },
    { id: "debussy", img: "portrait_debussy.webp", name: "Claude Debussy", short: "Debussy", kind: "classic", genres: ["classical"], art: { k: "moon", t: "CD", c1: "#16283a", c2: "#cfe0ea" }, bio: "French composer (1862–1918) whose harmonic colour shaped Impressionism in music. Clair de lune is the third movement of the Suite bergamasque.", related: ["satie", "chopin", "ines-morrow"] },
    { id: "chopin", img: "portrait_chopin.webp", name: "Frédéric Chopin", short: "Chopin", kind: "classic", genres: ["classical"], art: { k: "staff", t: "FC", c1: "#3a1f2a", c2: "#e8c3a0" }, bio: "Polish composer and virtuoso pianist (1810–1849). His 21 nocturnes made the night-piece a defining Romantic form.", related: ["debussy", "beethoven", "satie"] },
    { id: "bach", img: "portrait_bach.webp", name: "Johann Sebastian Bach", short: "Bach", kind: "classic", genres: ["classical"], art: { k: "rings", t: "JSB", c1: "#2b2418", c2: "#e2b45a" }, bio: "German Baroque composer (1685–1750). The Air from Orchestral Suite No. 3 became famous as the “Air on the G String”.", related: ["vivaldi", "mozart"] },
    { id: "mozart", img: "portrait_mozart.webp", name: "Wolfgang Amadeus Mozart", short: "Mozart", kind: "classic", genres: ["classical"], art: { k: "mono", t: "WAM", c1: "#1f2f2a", c2: "#d9c48a" }, bio: "Austrian composer (1756–1791). Eine kleine Nachtmusik, K. 525 — “a little night music” — is a serenade for strings from 1787.", related: ["bach", "beethoven"] },
    { id: "vivaldi", img: "portrait_vivaldi.webp", name: "Antonio Vivaldi", short: "Vivaldi", kind: "classic", genres: ["classical"], art: { k: "staff", t: "AV", c1: "#1d2c1c", c2: "#b9d98a" }, bio: "Venetian Baroque composer and violinist (1678–1741). The Four Seasons are four violin concertos, each paired with a sonnet.", related: ["bach", "mozart"] },
    { id: "satie", img: "portrait_satie.webp", name: "Erik Satie", short: "Satie", kind: "classic", genres: ["classical"], art: { k: "moon", t: "ES", c1: "#232327", c2: "#e9e4d8" }, bio: "French composer (1866–1925) of spare, unhurried piano music. The three Gymnopédies (1888) anticipate ambient music by a century.", related: ["debussy", "ines-morrow", "lumen-atlas"] },
    { id: "lumen-atlas", name: "Lumen Atlas", kind: "gen", genres: ["ambient"], img: "artist_lumen_atlas.webp", bio: "Reykjavík producer of slow, glass-like synth worlds. Lumen Atlas records harbour hydrophones at night and then sculpts pads that move like weather over basalt. Tidal Glass is a second album about the light that lives inside cold water.", related: ["ines-morrow", "sora-vale", "satie"] },
    { id: "sora-vale", name: "Sora Vale", kind: "gen", genres: ["dreampop"], img: "artist_sora_vale.webp", bio: "Dream-pop songwriter who builds songs from tape-warped synths, chorus guitar and whispered harmonies. Paper Moons was written over a winter of late trains and folded letters.", related: ["lumen-atlas", "kian-rahe", "night-cartographers"] },
    { id: "night-cartographers", img: "artist_night_cartographers.webp", name: "The Night Cartographers", kind: "gen", genres: ["indierock"], bio: "Four-piece indie rock band that writes on the road between small-town venues. Northbound Static maps a winter tour in feedback, AM radio and stubborn hope.", related: ["sora-vale", "hollow-orchard", "veld"] },
    { id: "kian-rahe", name: "Kian Rahe", kind: "gen", genres: ["neosoul"], img: "artist_kian_rahe.webp", bio: "Neo-soul and lo-fi producer who folds Persian modes into warm, dusty grooves. Saffron Hours borrows from his grandmother's cassette collection and the long golden evenings of Shiraz.", related: ["marisol-okafor", "sora-vale", "lumen-atlas"] },
    { id: "marisol-okafor", name: "Marisol Okafor", kind: "gen", genres: ["afrojazz"], img: "artist_marisol_okafor.webp", bio: "Bandleader and saxophonist blending Afrobeat polyrhythm with spiritual jazz. Copper Rain was tracked live in a single afternoon as a storm crossed the city.", related: ["kian-rahe", "veld"] },
    { id: "hollow-orchard", img: "artist_hollow_orchard.webp", name: "Hollow Orchard", kind: "gen", genres: ["folk"], bio: "Folk duo recording in a converted apple barn. Kindling is a record of small fires — songs for the hour after the house goes quiet.", related: ["night-cartographers", "ines-morrow"] },
    { id: "veld", img: "artist_veld.webp", name: "VELD", kind: "gen", genres: ["techno"], bio: "Berlin-adjacent techno project working with modular sequences and field recordings from flyovers and car parks. Concrete Bloom imagines plants breaking through an empty city.", related: ["marisol-okafor", "night-cartographers", "lumen-atlas"] },
    { id: "ines-morrow", img: "artist_ines_morrow.webp", name: "Ines Morrow", kind: "gen", genres: ["piano"], bio: "Modern classical pianist who records on a felt-muted upright, close-miked so you hear the hammers and the room. Quiet Rooms is a suite of small, domestic spaces.", related: ["satie", "debussy", "lumen-atlas"] },
  ];

  /* ---------- Classics tracks ---------- */
  const C = (id, title, artistId, albumId, performer, licence, srcPath, page, genre, moods, energy) => ({
    id, title, artistId, albumId, performer, licence, kind: "classic", src: WM + srcPath, page: CM + page, genre: genre || "classical", moods, energy, year: null,
  });
  const PD = "Public domain";
  const tracks = [
    C("c01", "Moonlight Sonata: I. Adagio sostenuto", "beethoven", "moonlight", "Unknown performer (Wikimedia Commons)", PD, "transcoded/4/48/Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_%27moonlight%27%2C_op._27_no._2_-_i._adagio_sostenuto.ogg/Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_%27moonlight%27%2C_op._27_no._2_-_i._adagio_sostenuto.ogg.mp3", "Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_%27moonlight%27,_op._27_no._2_-_i._adagio_sostenuto.ogg", 0, ["Melancholy", "Night", "Focus"], 0.15),
    C("c02", "Moonlight Sonata: II. Allegretto", "beethoven", "moonlight", "Unknown performer (Wikimedia Commons)", PD, "transcoded/f/f5/Moonlight_Sonata_Allegretto.ogg/Moonlight_Sonata_Allegretto.ogg.mp3", "Moonlight_Sonata_Allegretto.ogg", 0, ["Romance", "Chill"], 0.4),
    C("c03", "Moonlight Sonata: III. Presto agitato", "beethoven", "moonlight", "Unknown performer (Wikimedia Commons)", PD, "transcoded/1/1d/Moonlight_Sonata_Presto.ogg/Moonlight_Sonata_Presto.ogg.mp3", "Moonlight_Sonata_Presto.ogg", 0, ["Energy", "Night"], 0.9),
    C("c04", "Clair de lune (Suite bergamasque)", "debussy", "nocturnes", "Unknown performer (Wikimedia Commons)", PD, "transcoded/b/be/Clair_de_lune_%28Claude_Debussy%29_Suite_bergamasque.ogg/Clair_de_lune_%28Claude_Debussy%29_Suite_bergamasque.ogg.mp3", "Clair_de_lune_(Claude_Debussy)_Suite_bergamasque.ogg", 0, ["Night", "Romance", "Chill"], 0.2),
    C("c05", "Nocturne in E-flat major, Op. 9 No. 2", "chopin", "nocturnes", "Unknown performer (Wikimedia Commons)", PD, "8/82/Nocturne_in_E_flat_major%2C_Op._9_no._2.mp3", "Nocturne_in_E_flat_major,_Op._9_no._2.mp3", 0, ["Romance", "Night", "Melancholy"], 0.25),
    C("c06", "Air (Orchestral Suite No. 3, “Air on the G String”)", "bach", "baroque", "Unknown performer (Wikimedia Commons)", PD, "transcoded/1/1e/Air_%28Bach%29.ogg/Air_%28Bach%29.ogg.mp3", "Air_(Bach).ogg", 0, ["Focus", "Chill"], 0.2),
    C("c07", "Air", "bach", "baroque", "Air Force Strings, United States Air Force Band", "Public domain (US Government work)", "e/ec/Air_-_Air_Force_Strings_-_United_States_Air_Force_Band.mp3", "Air_-_Air_Force_Strings_-_United_States_Air_Force_Band.mp3", 0, ["Focus", "Romance"], 0.25),
    C("c08", "Eine kleine Nachtmusik, K. 525: Romanze", "mozart", "serenades", "Unknown performer (Wikimedia Commons)", PD, "transcoded/4/40/Mozart_-_Serenade_No._13_for_strings_in_G_major%2C_K._525_-_Romanze.ogg/Mozart_-_Serenade_No._13_for_strings_in_G_major%2C_K._525_-_Romanze.ogg.mp3", "Mozart_-_Serenade_No._13_for_strings_in_G_major,_K._525_-_Romanze.ogg", 0, ["Romance", "Chill", "Night"], 0.3),
    C("c09", "Eine kleine Nachtmusik: I. Allegro", "mozart", "serenades", "Unknown performer (Wikimedia Commons)", "CC BY-SA 2.0", "transcoded/2/24/Mozart_-_Eine_kleine_Nachtmusik_-_1._Allegro.ogg/Mozart_-_Eine_kleine_Nachtmusik_-_1._Allegro.ogg.mp3", "Mozart_-_Eine_kleine_Nachtmusik_-_1._Allegro.ogg", 0, ["Energy", "Focus"], 0.7),
    C("c10", "The Four Seasons, Spring: I. Allegro", "vivaldi", "baroque", "John Harrison (violin)", "CC BY-SA 4.0", "transcoded/f/ff/Vivaldi_-_Four_Seasons_1_Spring_mvt_1_Allegro_-_John_Harrison_violin.oga/Vivaldi_-_Four_Seasons_1_Spring_mvt_1_Allegro_-_John_Harrison_violin.oga.mp3", "Vivaldi_-_Four_Seasons_1_Spring_mvt_1_Allegro_-_John_Harrison_violin.oga", 0, ["Energy", "Focus"], 0.75),
    C("c11", "The Four Seasons, Spring: II. Largo", "vivaldi", "baroque", "John Harrison (violin)", "CC BY-SA 4.0", "transcoded/9/9f/Vivaldi_-_Four_Seasons_1_Spring_mvt_2_Largo_-_John_Harrison_violin.oga/Vivaldi_-_Four_Seasons_1_Spring_mvt_2_Largo_-_John_Harrison_violin.oga.mp3", "Vivaldi_-_Four_Seasons_1_Spring_mvt_2_Largo_-_John_Harrison_violin.oga", 0, ["Chill", "Melancholy"], 0.2),
    C("c12", "Für Elise", "beethoven", "elise", "JMC Han", "CC BY-SA 4.0", "transcoded/1/15/For_Elise_%28F%C3%BCr_Elise%29_Beethoven_JMC_Han.ogg/For_Elise_%28F%C3%BCr_Elise%29_Beethoven_JMC_Han.ogg.mp3", "For_Elise_(F%C3%BCr_Elise)_Beethoven_JMC_Han.ogg", 0, ["Romance", "Melancholy"], 0.35),
    C("c13", "Gymnopédie No. 2", "satie", "nocturnes", "Michael Laucke", PD, "transcoded/3/3d/Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac/Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac.mp3", "Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac", 0, ["Chill", "Melancholy", "Focus"], 0.1),
  ];

  const albums = [
    { id: "moonlight", cover: "cover_moonlight.webp", title: "Moonlight Sonata", artistId: "beethoven", kind: "classic", type: "Collection", year: "Op. 27 No. 2 · 1801", art: { k: "moon", t: "Op. 27", c1: "#141a2c", c2: "#d8dcef" }, tracks: ["c01", "c02", "c03"] },
    { id: "nocturnes", cover: "cover_nocturnes.webp", title: "Nocturnes & Moonlight", artistId: null, byline: "Debussy, Chopin, Satie, Beethoven", kind: "classic", type: "Collection", year: "NAVA Classics", art: { k: "moon", t: "Nocturnes", c1: "#1c1430", c2: "#f2c98a" }, tracks: ["c04", "c05", "c13", "c01"] },
    { id: "baroque", cover: "cover_baroque.webp", title: "Baroque Light", artistId: null, byline: "Bach, Vivaldi", kind: "classic", type: "Collection", year: "NAVA Classics", art: { k: "rings", t: "Baroque", c1: "#2a2213", c2: "#f2c35a" }, tracks: ["c06", "c07", "c10", "c11"] },
    { id: "serenades", cover: "cover_serenades.webp", title: "Night Serenades", artistId: "mozart", kind: "classic", type: "Collection", year: "K. 525 · 1787", art: { k: "staff", t: "K. 525", c1: "#18262a", c2: "#9fd6cf" }, tracks: ["c08", "c09"] },
    { id: "elise", cover: "cover_elise.webp", title: "Für Elise", artistId: "beethoven", kind: "classic", type: "Single", year: "WoO 59 · 1810", art: { k: "mono", t: "Elise", c1: "#2c1a22", c2: "#f0b7a4" }, tracks: ["c12"] },
  ];

  /* ---------- Generative catalog ---------- */
  const GEN = [
    { a: "lumen-atlas", id: "tidal-glass", title: "Tidal Glass", cover: "cover_tidal_glass.webp", genre: "ambient", date: "2025-11-14", label: "Basalt Tapes", moods: ["Chill", "Focus", "Night"], energy: 0.15,
      t: ["Basalt Light", "Tidal Glass", "Hafgufa", "Slow Aurora", "Salt on the Lens", "Harbour at 4 A.M."] },
    { a: "sora-vale", id: "paper-moons", title: "Paper Moons", cover: "cover_paper_moons.webp", genre: "dreampop", date: "2026-02-06", label: "Lantern Records", moods: ["Romance", "Melancholy", "Night"], energy: 0.45,
      t: ["Paper Moons", "Fold Me Softly", "Neon Origami", "Static Valentine", "Lantern Weather"] },
    { a: "night-cartographers", id: "northbound-static", title: "Northbound Static", cover: "cover_northbound_static.webp", genre: "indierock", date: "2025-09-19", label: "Mile Marker", moods: ["Energy", "Melancholy"], energy: 0.8,
      t: ["Northbound Static", "Mile Marker Hymn", "Radio Ghosts", "Compass Rose", "Overpass Lights"] },
    { a: "kian-rahe", id: "saffron-hours", title: "Saffron Hours", cover: "cover_saffron_hours.webp", genre: "neosoul", date: "2026-01-23", label: "Rosewater Sound", moods: ["Chill", "Romance", "Focus"], energy: 0.4,
      t: ["Saffron Hours", "Tea at Dusk", "Shiraz Tape", "Rosewater Loop", "Golden Balcony"] },
    { a: "marisol-okafor", id: "copper-rain", title: "Copper Rain", cover: "cover_copper_rain.webp", genre: "afrojazz", date: "2025-10-10", label: "Storm Hall", moods: ["Energy", "Romance"], energy: 0.7,
      t: ["Copper Rain", "Lagos Drizzle", "Brass Umbrella", "Market Light", "Ochre"] },
    { a: "hollow-orchard", id: "kindling", title: "Kindling", cover: "cover_kindling.webp", genre: "folk", date: "2025-12-05", label: "Barnlight", moods: ["Melancholy", "Chill"], energy: 0.3,
      t: ["Kindling", "Orchard Gate", "Woodsmoke Letter", "Low Field Hymn"] },
    { a: "veld", id: "concrete-bloom", title: "Concrete Bloom", cover: "cover_concrete_bloom.webp", genre: "techno", date: "2026-03-13", label: "Flyover", moods: ["Energy", "Night", "Focus"], energy: 0.9,
      t: ["Concrete Bloom", "Rebar Garden", "Sodium", "Underpass 130", "Pollen Siren"] },
    { a: "ines-morrow", id: "quiet-rooms", title: "Quiet Rooms", cover: "cover_quiet_rooms.webp", genre: "piano", date: "2026-04-03", label: "Felt & Wood", moods: ["Focus", "Melancholy", "Chill"], energy: 0.12,
      t: ["Quiet Rooms", "The Second Window", "Felt Hammers", "Dust in Morning", "Hallway Light"] },
  ];
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  NV.hash = hash;

  const LRC = {
    "paper-moons-1": `[00:04.00]Cut a moon from yesterday's paper
[00:10.00]Pin it up where the ceiling cracks
[00:16.00]You said light is a thing we borrow
[00:22.00]I said I'd never give it back
[00:28.00]Paper moons, paper moons
[00:34.00]Fold the night in two
[00:40.00]Every crease a little window
[00:46.00]Every window, you
[00:52.00]Paper moons, paper moons
[00:58.00]Hold until it's through`,
    "paper-moons-2": `[00:05.00]Fold me softly, corner to corner
[00:11.00]Keep me flat inside your coat
[00:17.00]Rain is writing on the platform
[00:23.00]Words the trains will never quote
[00:30.00]Oh, I could be a letter
[00:36.00]Oh, I could be a boat
[00:42.00]Fold me softly
[00:48.00]Let me float
[00:55.00]Let me float`,
    "northbound-static-1": `[00:03.00]Northbound on the frozen interstate
[00:08.50]Every station sounds like someone's late
[00:14.00]Turn the dial till the dashboard glows
[00:19.50]Where the signal goes, nobody knows
[00:25.00]Static, static, carry me home
[00:30.50]Sing through the snow on the radio
[00:36.00]Static, static, I'm not alone
[00:41.50]Somebody's out there, I know, I know
[00:48.00]Northbound, northbound
[00:54.00]Till the morning comes around`,
    "saffron-hours-1": `[00:06.00]Saffron in the kettle, gold along the wall
[00:13.00]Grandmother's cassette hums through the hall
[00:20.00]Slow, slow, let the evening pour
[00:27.00]Nothing to be early for
[00:34.00]Saffron hours, stay a little more
[00:41.00]Light on the carpet, light on the floor
[00:48.00]Saffron hours
[00:55.00]Stay a little more`,
  };

  const credMap = {
    "lumen-atlas": ["Lumen Atlas — synthesisers, production", "Ásta Jónsdóttir — hydrophone recordings"],
    "sora-vale": ["Sora Vale — vocals, synths, production", "Mika Haru — guitars"],
    "night-cartographers": ["Jonah Brecker — vocals, guitar", "Ada Lune — bass", "Theo Marsh — drums", "Rin Calder — keys"],
    "kian-rahe": ["Kian Rahe — keys, production", "Shirin Rahe — tar (samples)"],
    "marisol-okafor": ["Marisol Okafor — tenor saxophone, composition", "Tunde Ade — percussion", "Eli Brandt — double bass"],
    "hollow-orchard": ["Wren Hollis — vocals, guitar", "Abe Orchard — fiddle, harmonium"],
    veld: ["VELD — modular, drum machines, production"],
    "ines-morrow": ["Ines Morrow — piano, composition"],
  };

  GEN.forEach((g) => {
    const ids = [];
    g.t.forEach((title, i) => {
      const id = `${g.id}-${i + 1}`;
      const dur = LRC[id] ? 64 : 30 + (hash(id) % 46); /* every sketch is instrumental: no lyrics; the Listening Room shows its notes */
      const lrc = null;
      const r = hash(id + "m");
      const moods = g.moods.filter((m, k) => k === 0 || (r >> k) & 1);
      tracks.push({ id, title, artistId: g.a, albumId: g.id, kind: "gen", genre: g.genre, moods, energy: Math.max(0.05, Math.min(1, g.energy + ((r % 21) - 10) / 100)), dur, lrc, year: g.date.slice(0, 4), licence: "Original — NAVA generative sketch", performer: artists.find((a) => a.id === g.a).name });
      ids.push(id);
    });
    albums.push({ id: g.id, title: g.title, artistId: g.a, kind: "gen", type: g.t.length < 5 ? "EP" : "Album", year: g.date, label: g.label, cover: g.cover, genre: g.genre, tracks: ids, credits: credMap[g.a] });
  });

  tracks.forEach((t) => { if (t.kind === "classic") { t.g = "classical"; t.sub = COMPOSER_SUB[t.artistId] || null; } else if (GEN_TAX[t.genre]) { t.g = GEN_TAX[t.genre][0]; t.sub = GEN_TAX[t.genre][1]; } });

  const playlists = [
    { id: "after-midnight", cover: "cover_after_midnight.webp", title: "After Midnight", desc: "Low lights, long thoughts. Nocturnes old and new for the small hours.", art: { k: "moon", t: "AM", c1: "#0f1630", c2: "#9fb4ff" }, tracks: ["c04", "tidal-glass-6", "c05", "paper-moons-1", "concrete-bloom-3", "c13", "quiet-rooms-2", "saffron-hours-3", "c01"] },
    { id: "deep-focus", cover: "cover_deep_focus.webp", title: "Deep Focus", desc: "Steady, wordless music that keeps the mind in one place.", art: { k: "rings", t: "Focus", c1: "#13241f", c2: "#7fc4c0" }, tracks: ["tidal-glass-1", "c06", "quiet-rooms-3", "concrete-bloom-2", "c11", "tidal-glass-4", "saffron-hours-4", "quiet-rooms-5", "c13"] },
    { id: "golden-hour", cover: "cover_golden_hour.webp", title: "Golden Hour", desc: "Warm grooves for the last light of the day.", art: { k: "sun", t: "Gold", c1: "#3a1c0a", c2: "#f2a541" }, tracks: ["saffron-hours-1", "copper-rain-4", "kindling-2", "c08", "saffron-hours-5", "copper-rain-1", "paper-moons-5", "c07"] },
    { id: "rainy-window", cover: "cover_rainy_window.webp", title: "Rainy Window", desc: "Streaked glass, a warm drink, and nowhere to be.", art: { k: "staff", t: "Rain", c1: "#1a232c", c2: "#b9c7d6" }, tracks: ["copper-rain-2", "quiet-rooms-1", "kindling-3", "c11", "paper-moons-2", "tidal-glass-5", "c12", "kindling-1"] },
    { id: "old-masters", cover: "cover_old_masters.webp", title: "Old Masters, New Night", desc: "Classics from Wikimedia Commons, threaded with NAVA's original sketches.", art: { k: "mono", t: "OM", c1: "#24161c", c2: "#e8c08a" }, tracks: ["c01", "quiet-rooms-4", "c06", "tidal-glass-2", "c10", "northbound-static-3", "c09", "c03"] },
  ];

  /* Images are declared statically in index.html (#assets) so they survive single-file publishing; read their resolved src here. */
  const asset = (name) => { try { const el = document.querySelector(`img[data-asset="${name}"]`); return (el && (el.getAttribute("data-src") || el.getAttribute("src"))) || name; } catch (e) { return name; } };
  NV.asset = asset;
  artists.forEach((a) => { if (a.img) a.img = asset(a.img); });
  albums.forEach((a) => { if (a.cover) a.cover = asset(a.cover); });
  playlists.forEach((p) => { if (p.cover) p.cover = asset(p.cover); });

  /* ---------- Open catalogue (2026-12-13): data/catalog.js is written weekly by tools/fetch_catalog.py from the
     sources themselves (Audius official API; Jamendo via Openverse). Title, artist, cover, text and licence are the
     source's own; audio streams from the source and is never re-hosted. ---------- */
  const openShelves = [];
  const CAT = window.NV_CATALOG;
  /* 2026-12-14 title clean-up for source data (Audius, Jamendo): display only, the source's own words stay.
     Decodes HTML entities, drops a leading track number ("11) ", "2.", "08_", "01 "), underscores, a leading
     "Artist - " that repeats the uploader (also "Persian Wave Music - " on pwmbeats), a leading emoji, and a
     "(Instrumental Version)" tail on an uploader name. The raw title is kept as origTitle (credits, search). */
  const ENT = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  const unent = (x) => String(x || "").replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] || m);
  const squash = (x) => String(x || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  function cleanArtist(name) { return unent(name).replace(/\s*\((?:instrumental )?version\)\s*$/i, "").trim() || unent(name); }
  function cleanTitle(raw, artist) {
    let t = unent(raw).trim(), performer = null;
    t = t.replace(/^\s*(?:\d{1,3}\s*[).]\s*-?|\d{1,3}_|0\d\s+)\s*/, "");
    if (/_/.test(t)) t = t.replace(/_+/g, " ");
    t = t.replace(/\s*>\s*/g, " · ").replace(/\s{2,}/g, " ").trim();
    const m = t.match(/^(.{2,60}?)\s+-\s+(.+)$/);
    if (m && artist) {
      const pre = squash(m[1]), a = squash(artist), ini = m[1].trim().split(/\s+/).map((w) => w[0] || "").join("").toLowerCase();
      if (pre === a) t = m[2];
      else if (pre.startsWith(a) && /\s(?:x|feat\.?|ft\.?|&)\s/i.test(m[1])) { t = m[2]; performer = m[1].trim(); }
      else if (ini.length >= 2 && a.startsWith(ini)) t = m[2];
    }
    t = t.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "").replace(/^[\s\-·._]+|[\s\-·._]+$/g, "").trim();
    return { title: t || unent(raw).trim(), performer };
  }
  NV.cleanTitle = cleanTitle;

  /* ---------- energy + moods (2026-12-15): a 1:1 port of mood_for() in tools/classify.py. The catalogue snapshot
     already carries these fields; this only runs for tracks fetched live in the browser (tests/moods.py checks that
     both give the same answer for every snapshot track). Deterministic: genre/subgenre, the source's own mood word,
     title/text keywords and an id-seeded offset. ---------- */
  const fnv = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
  const BASE = { rap: .74, trap: .82, "boom-bap": .64, "lofi-hiphop": .34, "instrumental-beats": .56, hiphop: .7, techno: .84, trance: .84, house: .78, dnb: .9, bass: .9, ambient: .14, lofi: .3, downtempo: .4,
    synthwave: .66, electronic: .64, funk: .7, soul: .44, rnb: .5, "funk-soul": .62, "dream-pop": .44, pop: .58, rock: .74, "indie-rock": .72, "jazz-blues": .5, "afro-jazz": .68, classical: .3,
    "modern-classical": .14, "folk-regional": .34, cinematic: .52, experimental: .5, other: .5 };
  const SRC_UP = new Set(["aggressive", "energizing", "fiery", "rowdy", "excited", "upbeat", "empowering", "defiant", "gritty"]);
  const SRC_DOWN = new Set(["peaceful", "easygoing", "cool", "sophisticated", "tender", "melancholy", "sentimental", "yearning", "brooding", "romantic", "sensual"]);
  const KW = { up: "energy|power|fire|hype|dance|party|club|drill|aggressive|banger|workout|run|rage|war|fight|انرژی|جنگ", down: "chill|relax|calm|sleep|soft|slow|ambient|piano|study|lofi|lo-fi|quiet|peace|آرام",
    mel: "sad|lonely|alone|rain|tears?|cry|broken|lost|miss|memor(?:y|ies)|goodbye|blue|غم|دل|تنها|گریه|دلتنگ|بارون|باران", rom: "love|heart|kiss|baby|darling|romance|romantic|honey|lover|عشق|عاشق|قلب|یار|دوستت",
    night: "night|midnight|moon|dark|late|noir|dream|shadow|neon|city|شب|ماه|تاریک", foc: "focus|study|work|instrumental|beat|piano|ambient|minimal|بی ?کلام" };
  const KWRE = Object.fromEntries(Object.entries(KW).map(([k, v]) => [k, new RegExp("(?<![a-z])(?:" + v + ")(?![a-z])")]));
  const SRC_MOOD = { Peaceful: "Chill", Easygoing: "Chill", Cool: "Night", Sophisticated: "Focus", Stirring: "Focus", Melancholy: "Melancholy", Brooding: "Melancholy", Yearning: "Melancholy", Sentimental: "Romance",
    Romantic: "Romance", Sensual: "Romance", Tender: "Romance", Aggressive: "Energy", Energizing: "Energy", Fiery: "Energy", Rowdy: "Energy", Excited: "Energy", Upbeat: "Energy", Empowering: "Energy", Defiant: "Night", Gritty: "Night" };
  const FOCUS_SUB = new Set(["instrumental-beats", "modern-classical", "ambient"]), CHILL_SUB = new Set(["lofi", "downtempo", "soul", "dream-pop"]);
  const INSTR_SUB = new Set(["lofi", "ambient", "instrumental-beats", "modern-classical", "downtempo", "lofi-hiphop"]);
  const normT = (s) => String(s || "").normalize("NFC").replace(/\u200c/g, " ").toLowerCase();
  function moodFor(t, g, sub, vocal) {
    const text = normT((t.title || "") + " " + Array.from(t.text || "").slice(0, 200).join(""));
    const src = t.mood || "", h = fnv(String(t.id) + "|mood");
    let e = BASE[sub || ""] !== undefined ? BASE[sub || ""] : BASE[g] !== undefined ? BASE[g] : .5;
    if (SRC_UP.has(src.toLowerCase())) e += .14;
    if (SRC_DOWN.has(src.toLowerCase())) e -= .14;
    const hit = {}; for (const k in KWRE) hit[k] = KWRE[k].test(text);
    if (hit.up) e += .12;
    if (hit.down) e -= .12;
    e += ((h % 21) - 10) / 100;
    e = Math.floor(Math.max(.05, Math.min(1, e)) * 100 + .5) / 100;
    const inst = vocal === "instrumental" || INSTR_SUB.has(sub) || g === "classical" || hit.foc;
    const sc = {}; MOODS.forEach((m) => (sc[m] = 0));
    if (SRC_MOOD[src]) sc[SRC_MOOD[src]] += 3;
    if (hit.mel) sc.Melancholy += 2.5;
    if (hit.rom) sc.Romance += 2.5;
    if (hit.night) sc.Night += 2.5;
    sc.Energy += 3 * Math.max(0, e - .62) / .38 * 1.4;
    sc.Chill += 3 * Math.max(0, .5 - e) / .45 * 1.2;
    const b = (k) => (h >>> k) & 1;
    if (inst && e >= .1 && e <= .66) sc.Focus += 1.6 + (FOCUS_SUB.has(sub) ? 1 : INSTR_SUB.has(sub) ? b(2) * .8 : 0);
    if (CHILL_SUB.has(sub)) sc.Chill += .8;
    if (g === "electronic" && sub !== "ambient" && sub !== "lofi" && e >= .55) sc.Night += 1.2 + b(3);
    if (["trap", "rap", "house", "techno", "downtempo", "synthwave"].includes(sub)) sc.Night += .8 + b(4);
    if (g === "funk-soul" || ["dream-pop", "rnb", "soul"].includes(sub) || g === "pop") sc.Romance += 1.0 + b(5) * .9;
    if (["lofi", "lofi-hiphop", "ambient", "soul", "dream-pop"].includes(sub) || g === "folk-regional" || g === "classical") sc.Melancholy += .7 + b(6) * 1.1;
    if (g === "hiphop" && e < .62) sc.Melancholy += .5 + b(7) * .8;
    if (g === "funk-soul" && e >= .6) sc.Energy += .8;
    const ranked = MOODS.slice().sort((a, c) => sc[c] - sc[a] || MOODS.indexOf(a) - MOODS.indexOf(c));
    const top = sc[ranked[0]];
    let out = ranked.slice(0, 2).filter((m) => sc[m] >= 1.0 && sc[m] >= top * .45);
    if (!out.length) out = [e >= .62 ? "Energy" : e <= .45 ? "Chill" : inst ? "Focus" : "Night"];
    return { energy: e, moods: out };
  }
  NV.moodFor = moodFor;
  /* main genre + subgenre for a live track that the classifier has not seen yet (the next bot run classifies it properly) */
  function gOf(x) {
    const s = (x.genre || "").toLowerCase();
    if (/trap|drill/.test(s)) return ["hiphop", "trap"];
    if (/lo-?fi hip|chillhop/.test(s)) return ["hiphop", "lofi-hiphop"];
    if (/hip-?hop\/rap|^rap$/.test(s) || x.cat === "persian-rap") return ["hiphop", "rap"];
    if (/hip.?hop|rap\b/.test(s)) return ["hiphop", null];
    if (/lo-?fi|chill/.test(s)) return ["electronic", "lofi"];
    if (/techno/.test(s)) return ["electronic", "techno"];
    if (/house/.test(s)) return ["electronic", "house"];
    if (/trance/.test(s)) return ["electronic", "trance"];
    if (/ambient/.test(s)) return ["electronic", "ambient"];
    if (/electro|edm|dubstep|drum/.test(s)) return ["electronic", null];
    if (/funk|disco/.test(s)) return ["funk-soul", "funk"];
    if (/soul|r&b|rnb/.test(s)) return ["funk-soul", "soul"];
    if (/pop/.test(s)) return ["pop", null];
    if (/rock|alternative|metal|punk/.test(s)) return ["rock", null];
    if (/jazz|blues/.test(s)) return ["jazz-blues", null];
    if (/classical|orchestr/.test(s)) return ["classical", null];
    if (/experimental/.test(s)) return ["experimental", null];
    return ({ hiphop: ["hiphop", null], funk: ["funk-soul", "funk"], lofi: ["electronic", "lofi"], electronic: ["electronic", null] })[x.cat] || ["other", null];
  }
  const isOpenLic = (l) => /^\s*(CC[ -]?(BY|0)|creative ?commons|public domain)/i.test(l || "");
  NV.isOpenLic = isOpenLic;
  /* a drawn cover for a track whose source publishes none: colours seeded by the id, same every visit */
  const DRAWN = [["#2a1435", "#ff8fb8", "#ffd166"], ["#0e2a3a", "#46e3c6", "#5aa9ff"], ["#26203f", "#9d8cff", "#ff9ee6"], ["#3a1a10", "#ffb347", "#ff6f61"], ["#1f2a0d", "#d4e157", "#ffb74d"], ["#0c2a20", "#69f0ae", "#26c6da"], ["#1a1040", "#7aa2ff", "#b388ff"], ["#2b1a10", "#ffab91", "#ffd54f"]];
  NV.DRAWN = DRAWN; /* 2026-12-29: shared with js/ui/core.js for covers whose image never loads */
  function drawn(id, k, t) { const p = DRAWN[hash(String(id)) % DRAWN.length]; return { k, t, c1: p[0], c2: p[1], c3: p[2] }; }
  const firstLetter = (name) => { const w = String(name || "").trim().replace(/^[^\p{L}\p{N}]+/u, ""); return w ? Array.from(w)[0] : "?"; };
  /* covers the owner has taken off (suggestive or partly nude source art): data/cover-overrides.json, copied into the
     catalogue as coverOverrides by tools/fetch_catalog.py / tools/cover_guard.py. Keyed by track id, album id, or artist
     id (artist picture only). The track keeps its source, licence and credits; only the picture is swapped for a drawn
     cover with its title and artist (never another image). Live tracks (js/live.js) pass through here too. */
  const COV = (CAT && CAT.coverOverrides) || {};
  const coverOff = (x) => !!((COV.tracks && COV.tracks[x.id]) || (x.album && x.album.id && COV.albums && COV.albums[x.album.id]));
  const artistImgOff = (x) => !!(COV.artists && COV.artists[x.artist.id]);
  NV.coverOff = coverOff;
  function paperCover(id, title, artist) { const p = DRAWN[hash("c" + String(id)) % DRAWN.length]; return { k: "cover", t: title || "", a: artist || "", c1: p[0], c2: p[1], c3: p[2] }; }
  /* NAVA Classics recordings that have a copy on a NAVA audio shard play from the copy (reachable in Iran, CORS for
     EQ); Wikimedia Commons stays as the fallback */
  if (CAT && CAT.classicsMirror) tracks.forEach((t) => { const m = CAT.classicsMirror[t.id]; if (m && t.kind === "classic") { t.alt = [t.src]; t.src = m; t.shard = 1; } });
  /* adds one source track (snapshot or live); returns true when it is new. Also used by js/live.js. */
  /* id indexes so adding thousands of catalogue tracks stays linear */
  const TID = new Set(tracks.map((t) => t.id)), AID = new Map(), ALID = new Map();
  /* 2027-01-01 (Ali): tracks resting under the instrumental ceiling (catalogue "rest": 1, tools/gate.py) are kept out of
     every list, shelf, genre, album and artist page and every mix, but stay playable by id, so a liked song, a playlist
     entry, the history or a shared link still opens them. Their artist/album, when not otherwise on the site, is
     known by id only (RA / RAL). */
  const resting = [], RA = new Map(), RAL = new Map();
  /* 2026-12-31 (issue 4): the source's descriptive tags, lower-cased, without format words or the artist's own name;
       "More like this" and autoplay compare them (shared style words such as ambient, techno, guitar, filmscore) */
    const TAG_SKIP = new Set(["single", "album", "ep", "lp", "music", "song", "track", "neutral", "free", "cc", "creative commons", "netlabel", "netlabels", "mp3", "jamendo", "audius", "various"]);
    function simTags(x, an) {
      const out = [], al = (an || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      for (const r of x.tags || []) {
        const k = String(r).toLowerCase().trim();
        if (!k || k.length > 24 || TAG_SKIP.has(k) || (al && k.replace(/[^a-z0-9]/g, "") === al) || out.includes(k)) continue;
        out.push(k); if (out.length >= 8) break;
      }
      return out.length ? out : undefined;
    }
  function addOpen(x) {
    const M = NV.data && NV.data.T ? NV.data : null;
      /* a track from NAVA's audio shards may have no cover from its source: it gets a drawn one (never a borrowed image) */
      /* 2026-12-20: Internet Archive tracks come without a cover (owner rule: IA art only after review) and show the drawn sleeve */
      if (!x || !x.id || !x.src || !(x.cover || x.shard || x.source === "Internet Archive") || !x.artist || !x.artist.id || TID.has(x.id)) return false;
      if (x.held) return false;   /* 2026-12-31: a new track stays off the site until NAVA's audio check has listened to it */
      TID.add(x.id);
      /* 2026-12-20: the VPN mark follows where the audio really comes from, so a catalogue run whose copy step failed
         can never drop it: only NAVA's own copies (relative paths, GitHub Pages/Releases) play in Iran without a VPN */
      if (!x.vpn && !/^(?!https?:)|^https:\/\/([a-z0-9-]+\.github\.io|github\.com|objects\.githubusercontent\.com)\//i.test(x.src)) x.vpn = true;
      if (coverOff(x) || artistImgOff(x)) {
        const off = coverOff(x), img = x.artist.img && (artistImgOff(x) || (off && x.artist.img === x.cover)) ? null : x.artist.img;
        x = Object.assign({}, x, { cover: off ? null : x.cover, coverOff: off || undefined, artist: Object.assign({}, x.artist, { img }) });
      }
      { const an = cleanArtist(x.artist.name), ct = cleanTitle(x.title, an), raw = unent(x.title).trim();
        x = Object.assign({}, x, { artist: Object.assign({}, x.artist, { name: an, bio: unent(x.artist.bio || "") }), title: ct.title, origTitle: ct.title !== raw ? raw : undefined, performer: ct.performer || undefined });
        if (x.album && x.album.title) x.album = Object.assign({}, x.album, { title: unent(x.album.title) }); }
      const g = genreOf(x);
      /* classified fields from tools/classify.py; a live track gets the same mood rules here */
      let tg = x.g, tsub = x.sub === undefined ? null : x.sub;
      if (!tg) { const r = gOf(x); tg = r[0]; tsub = r[1]; }
      /* the source's own word first, then the title, then what NAVA's audio check heard (catalogue "heard": v/i) */
      const vocal = x.vocal != null ? x.vocal : (/(?<![a-z])(instrumental|no vocals|type beat)(?![a-z])|بی ?کلام/.test(normT(x.title)) ? "instrumental" : x.heard === "i" ? "instrumental" : x.heard === "v" ? "vocal" : null);
      /* 2026-12-26: early 78 rpm recordings (shelf "historic") stay on their own shelf: no moods, so no mood playlist picks them */
      const mf = x.cat === "historic" ? { moods: [], energy: .4 } : Array.isArray(x.moods) && x.moods.length && typeof x.energy === "number" ? { moods: x.moods.filter((m) => MOODS.includes(m)), energy: x.energy } : moodFor(x, tg, tsub, vocal);
      /* the artist page header asks Jamendo for its largest official cover size when the picture is a locally mirrored (300 px) copy of a Jamendo cover */
      const hiOf = (y) => { const p = y.artist.img || y.cover; return p && p === y.cover && /^https:\/\/usercontent\.jamendo\.com\//.test(y.origCover || "") ? y.origCover : undefined; };
      const REST = !!x.rest;
      if (REST && !seenA.has(x.artist.id)) {
        if (!RA.has(x.artist.id)) RA.set(x.artist.id, { id: x.artist.id, name: x.artist.name, kind: "classic", cat: "open", source: x.source, page: x.artist.page, genres: [g], gs: [tg], img: x.artist.img || x.cover || null, bio: x.artist.bio || "",
          art: x.artist.img || x.cover ? undefined : drawn(x.artist.id, "initial", firstLetter(x.artist.name)), rest: 1 });
      } else if (!seenA.has(x.artist.id)) {
        seenA.add(x.artist.id); RA.delete(x.artist.id);
        artists.push({ id: x.artist.id, name: x.artist.name, kind: "classic", cat: "open", source: x.source, page: x.artist.page, genres: [g], gs: [tg], img: x.artist.img || x.cover || null, bio: x.artist.bio || "",
          art: x.artist.img || x.cover ? undefined : drawn(x.artist.id, "initial", firstLetter(x.artist.name)), imgOff: x.coverOff && !x.artist.img ? 1 : undefined, imgHi: hiOf(x) }); AID.set(x.artist.id, artists[artists.length - 1]);
      } else { const a = AID.get(x.artist.id) || artists.find((y) => y.id === x.artist.id);
        /* an artist whose first track lost its cover takes the picture of a later track of theirs that kept it */
        if (a && a.imgOff && !x.coverOff && !artistImgOff(x) && (x.artist.img || x.cover)) { a.img = x.artist.img || x.cover; a.imgHi = hiOf(x); a.art = undefined; a.imgOff = undefined; }
        if (a && !a.genres.includes(g)) a.genres.push(g); if (a && a.gs && !a.gs.includes(tg)) a.gs.push(tg); }
      // a track that belongs to an album on the source joins that album; otherwise it is a single
      const alId = x.album && x.album.id ? x.album.id : "al-" + x.id;
      const have = alId !== "al-" + x.id && (ALID.get(alId) || albums.find((y) => y.id === alId));
      if (REST) { const gh = RAL.get(alId); if (gh) gh.tracks.push(x.id); else if (!have) RAL.set(alId, { id: alId, cover: x.cover || null, art: x.cover ? undefined : paperCover(alId, (x.album && x.album.title) || x.title, x.artist.name), title: (x.album && x.album.title) || x.title, artistId: x.artist.id, kind: "classic", cat: "open", shelf: x.cat, genre: g, type: "Single", year: x.year || x.source, tracks: [x.id], text: "", page: x.album && x.album.page, vpn: !!x.vpn, rest: 1 }); }
      else if (have) { have.tracks.push(x.id); have.type = "Album"; have.vpn = have.vpn && !!x.vpn; }
      else if (!REST) albums.push({ id: alId, cover: x.cover || null, art: x.cover ? undefined : paperCover(alId, (x.album && x.album.title) || x.title, x.artist.name),   /* 2026-12-20: one typographic sleeve for every release without art */ title: (x.album && x.album.title) || x.title, artistId: x.artist.id, kind: "classic", cat: "open", shelf: x.cat, genre: g, type: "Single", year: x.year || x.source, tracks: [x.id], text: x.text || "", page: x.album && x.album.page, vpn: !!x.vpn });
      if (!have && !REST) ALID.set(alId, albums[albums.length - 1]);
      (REST ? resting : tracks).push({ id: x.id, title: x.title, origTitle: x.origTitle, artistId: x.artist.id, albumId: alId, performer: x.performer || x.artist.name, licence: x.licence, licenceUrl: x.licenceUrl, kind: "classic", cat: "open", source: x.source, via: x.via,
        src: x.src, alt: (() => { const a = (x.alt || []).map((u) => (u[0] === "@" ? "https://github.com/alimotaharyn1386-pixel/nava-music/releases/download/" + u.slice(1) + "/" + x.id + ".mp3" : u)).concat(x.origSrc ? [x.origSrc] : []).filter((u, i, all) => u && u !== x.src && all.indexOf(u) === i); return a.length ? a : undefined; })(), attribution: x.attribution || undefined, modified: x.modified || undefined, nc: x.nc || undefined, nd: x.nd || undefined, credits: x.credits || undefined, shard: x.shard || undefined,
        page: x.page, vpn: !!x.vpn, shelf: x.cat, added: x.added || "", genre: g, g: tg, sub: tsub, vocal, licenceKind: x.licenceKind || (isOpenLic(x.licence) ? "open" : "restricted"), tagMood: SRC_MOOD[x.mood] || undefined /* the source's own mood tag (Home mood rows use only this) */, stags: simTags(x, x.artist.name) /* 2026-12-31 issue 4: descriptive source tags for "More like this" */, moods: mf.moods, energy: mf.energy, year: x.year || null, dur: x.dur || undefined, plays: x.plays || 0, text: x.text || "", lrc: x.lrc || undefined /* official lyrics only (Jamendo API) */ });
      if (M && REST) { M.T[x.id] = resting[resting.length - 1]; const al = ALID.get(alId) || RAL.get(alId); if (al && !M.AL[al.id]) M.AL[al.id] = al; const ar = AID.get(x.artist.id) || RA.get(x.artist.id); if (ar && !M.A[ar.id]) M.A[ar.id] = ar; }
      else if (M) { M.T[x.id] = tracks[tracks.length - 1]; const al = albums.find((y) => y.id === (x.album && x.album.id ? x.album.id : "al-" + x.id)); if (al) M.AL[al.id] = al; const ar = artists.find((y) => y.id === x.artist.id); if (ar) M.A[ar.id] = ar; }
    return true;
  }
    const isRap = (g) => /hip-?hop|rap|trap|drill/i.test(g || "");
    const genreOf = (x) => (x.cat === "historic" ? "classical" : x.cat === "persian-rap" || isRap(x.genre) ? "rap" : x.cat === "persian" ? "persian" : /electro|techno|house|edm/i.test(x.genre || "") ? "techno" : /lo-?fi|ambient|chill/i.test(x.genre || "") ? "ambient" : /funk|soul|r&b/i.test(x.genre || "") ? "neosoul" : "persian");
    const seenA = new Set(artists.map((a) => a.id));
  /* the shelves are fixed; js/live.js fills them from the sources even when the weekly snapshot is missing */
  ((CAT && CAT.shelves) || [{ id: "persian-rap", title: "Persian rap" }, { id: "persian", title: "Persian music" }, { id: "hiphop", title: "Hip-hop" }, { id: "funk", title: "Funk & soul" }, { id: "lofi", title: "Lo-fi" }, { id: "electronic", title: "Electronic" }, { id: "more", title: "More open music" }]).forEach((s) => openShelves.push(s));
  if (CAT && Array.isArray(CAT.tracks)) CAT.tracks.forEach((x) => addOpen(x));
  /* ---------- paged catalogue (2026-12-26): data/catalog.js carries the first 4,000 tracks; the rest sits in
     data/pages/p1.js, p2.js ... (tools/catio.py). They load one after another once the page is idle, join search,
     artist, album and genre pages, and the open view redraws once at the end. Save-Data skips them. ---------- */
  window.NV_PAGE = (n, list) => { (list || []).forEach((x) => addOpen(x)); };
  if (CAT && Array.isArray(CAT.pages) && CAT.pages.length) {
    const ver = encodeURIComponent((CAT.updated || "").replace(/[^0-9TZ]/g, ""));
    const loadPages = () => {
      if ((navigator.connection || {}).saveData) return;
      let i = 0;
      const next = () => {
        if (++i > CAT.pages.length) { const r = NV.route && NV.route(); if (r && ["search", "artist", "genre", "open", "album"].includes(r.name) && !document.querySelector("input:focus")) NV.rerender && NV.rerender(); NV.bus && NV.bus.emit("pages", { n: CAT.pages.length }); return; }
        const sc = document.createElement("script"); sc.src = "data/pages/p" + i + ".js?v=" + ver; sc.async = true; sc.onload = sc.onerror = () => setTimeout(next, 50); document.head.appendChild(sc);
      };
      next();
    };
    const later = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(loadPages, { timeout: 6000 }) : loadPages()), 1500);
    if (document.readyState === "complete") later(); else window.addEventListener("load", later);
  }

  /* ---------- the ten NAVA playlists (2026-12-15): one per mood, one per shelf, built from the catalogue on every
     load, so they follow the bot's updates. Fixed names and order; tracks in a fixed, seeded order: plays without a
     VPN first, at most 3 tracks per artist and never the same artist twice in a row. Four keep the ids (and painted
     covers) of NAVA's first playlists, so old links still open. "Old Masters, New Night" stays on the Classics page. ---------- */
  const MOOD_PL = [
    { id: "golden-hour", mood: "Chill", title: "Golden Hour", desc: "Unhurried music for the last light of the day." },
    { id: "deep-focus", mood: "Focus", title: "Deep Focus", desc: "Steady, mostly wordless music that keeps the mind in one place." },
    { id: "rainy-window", mood: "Melancholy", title: "Rainy Window", desc: "Streaked glass, a warm drink and slower, sadder songs." },
    { id: "full-voltage", mood: "Energy", title: "Full Voltage", desc: "High-energy tracks to get moving." },
    { id: "slow-dance", mood: "Romance", title: "Slow Dance", desc: "Warm, tender songs for two." },
    { id: "after-midnight", mood: "Night", title: "After Midnight", desc: "Low lights, long thoughts: music for the small hours." },
  ];
  const SHELF_PL = [
    { id: "persian-now", cats: ["persian-rap", "persian"], title: "Persian Now", desc: "The newest Persian rap and Persian music on NAVA." },
    { id: "hiphop-now", cats: ["hiphop"], title: "Hip-hop Now", desc: "The newest hip-hop on NAVA." },
    { id: "funk-now", cats: ["funk"], title: "Funk & Soul Now", desc: "The newest funk and soul on NAVA." },
    { id: "electronic-now", cats: ["electronic", "lofi"], title: "Electronic Now", desc: "The newest electronic and lo-fi on NAVA." },
  ];
  const vpnOf = (t) => vpnOfT(t);
  /* ---------- shelf balance (2026-12-16) ----------
     Every shelf a listener browses goes through one rule set, so NAVA's own sketches and one prolific artist can no
     longer fill the first screen and new names get seen:
       - at most 2 items per artist on a shelf, never the same artist twice in a row;
       - NAVA sketches and NAVA Classics each take at most 15% of a shelf (none in its first 6 places), any other
         source at most half, while other sources still have items; sources take turns by fair share;
       - inside each source: plays without a VPN first, then tracks added in the last 21 days, then a rotation
         seeded by the day, so the same shelf shows different names on different days.
     A shelf only relaxes the source caps when nothing else is left (a genre with only sketches still lists them);
     the artist cap is never relaxed. tests/measure.py in the catalogue run records the distribution per shelf. */
  const SRC_CAP = { "NAVA sketch": 0.15, "NAVA Classics": 0.15 }, OTHER_CAP = 0.5, HOUSE = new Set(Object.keys(SRC_CAP));
  const srcOf = (t) => (!t ? "?" : t.kind === "gen" ? "NAVA sketch" : t.kind === "classic" && t.cat !== "open" ? "NAVA Classics" : t.source || "?");
  NV.srcOf = srcOf;
  /* 2026-12-30 (Ali, issue 1): instrumental tracks at most 30 % of Home shelves, mixes and Up next while vocal tracks
     are left; Focus lists and the Instrumental shelf pass insCap: 1. Nothing is removed from the catalogue. */
  const INS_CAP = 0.3; NV.INS_CAP = INS_CAP;
  const NEW_MS = 21 * 864e5, dayN = Math.floor(Date.now() / 864e5);
  /* items: [{ id, src, artist, vpn?, added? }] in the caller's order of preference; returns the chosen items */
  function balance(items, opts = {}) {
    const n = Math.min(opts.n || items.length, items.length), per = opts.perArtist || 2, seed = opts.seed || "shelf", relax = opts.relax !== false;
    const now = Date.now(), pos = new Map(items.map((x, i) => [x, i]));
    const key = (x) => [x.vpn ? 1 : 0, opts.keepOrder ? 0 : (x.added && now - Date.parse(x.added) < NEW_MS ? 0 : 1), opts.keepOrder ? pos.get(x) : hash(seed + "|" + dayN + "|" + x.id)];
    const cmp = (a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2]; };
    const buckets = new Map();
    items.forEach((x) => { if (!buckets.has(x.src)) buckets.set(x.src, []); buckets.get(x.src).push(x); });
    buckets.forEach((b) => b.sort(cmp));
    const total = items.length, share = {}, cnt = {}, perA = {}, out = [], icap = opts.insCap == null ? INS_CAP : opts.insCap;
    let ins = 0;
    const insOK = (x, i) => !x.ins || icap >= 1 || ins + 1 <= Math.floor((i + 1) * icap);
    buckets.forEach((b, s) => { share[s] = Math.min(SRC_CAP[s] != null ? SRC_CAP[s] : OTHER_CAP, b.length / total); cnt[s] = 0; });
    const capOK = (s, i) => { const c = SRC_CAP[s] != null ? SRC_CAP[s] : OTHER_CAP; const lim = HOUSE.has(s) ? Math.floor((i + 1) * c) : Math.max(1, Math.floor((i + 1) * c)); return cnt[s] + 1 <= lim; };
    let last = null;
    const pick = (i, useCap, noRepeat, useIns) => {
      let best = null, bestD = -Infinity;
      buckets.forEach((b, s) => {
        if (useCap && !capOK(s, i)) return;
        const j = b.findIndex((x) => (perA[x.artist] || 0) < per && (!noRepeat || x.artist !== last) && (!useIns || insOK(x, i)));
        if (j < 0) return;
        const d = share[s] * (i + 1) - cnt[s];
        if (d > bestD) { bestD = d; best = [s, j]; }
      });
      return best;
    };
    for (let i = 0; out.length < n; i++) {
      const tryAll = (u) => pick(i, true, true, u) || pick(i, true, false, u) || (relax ? pick(i, false, true, u) || pick(i, false, false, u) : null);
      const c = tryAll(true) || tryAll(false);   /* past the instrumental cap only when nothing else is left */
      if (!c) break;
      const x = buckets.get(c[0]).splice(c[1], 1)[0];
      if (x.ins) ins++;
      cnt[c[0]]++; perA[x.artist] = (perA[x.artist] || 0) + 1; last = x.artist; out.push(x);
    }
    return out;
  }
  NV.balance = balance;
  /* 2026-12-20: id maps instead of find() per track, so thousands of catalogue tracks build in linear time */
  let TMAP = null, ALMAP = null;
  const tOf = (id) => (NV.data ? NV.data.T[id] : (TMAP || (TMAP = new Map(tracks.map((t) => [t.id, t])))).get(id));
  const alOf = (id) => (NV.data ? NV.data.AL[id] : (ALMAP || (ALMAP = new Map(albums.map((a) => [a.id, a])))).get(id));
  const vpnOfT = (t) => !!(t.vpn || (t.albumId && (alOf(t.albumId) || {}).vpn));
  NV.balanceTracks = (ids, opts) => balance(ids.map((id) => tOf(id)).filter(Boolean).map((t) => ({ id: t.id, src: srcOf(t), artist: t.artistId || t.id, vpn: vpnOfT(t), added: t.added, ins: t.vocal === "instrumental" })), opts).map((x) => x.id);
  NV.balanceAlbums = (als, opts) => { const T = tOf;
    return balance(als.map((a) => { const t = T(a.tracks[0]); return { id: a.id, a, src: srcOf(t), artist: a.artistId || "by:" + (a.byline || a.id), vpn: !!a.vpn, added: t && t.added }; }), opts).map((x) => x.a); };

  const old = Object.fromEntries(playlists.map((p) => [p.id, p]));
  const navaLists = [];
  MOOD_PL.forEach((m) => { const pool = tracks.filter((t) => t.kind !== "import" && (t.moods || []).includes(m.mood)).map((t) => ({ t, k: hash(m.id + "|" + t.id), v: vpnOf(t) ? 1 : 0 }))
    .sort((a, b) => a.v - b.v || a.k - b.k).map((x) => x.t);
    navaLists.push(Object.assign({}, old[m.id] ? { cover: old[m.id].cover, art: old[m.id].art } : {}, { id: m.id, title: m.title, desc: m.desc, mood: m.mood, nava: true, tracks: NV.balanceTracks(pool.map((t) => t.id), { n: 40, seed: m.id, insCap: m.mood === "Focus" ? 1 : undefined }) })); });
  SHELF_PL.forEach((sh) => { const pool = tracks.filter((t) => t.cat === "open" && sh.cats.includes(t.shelf))
      .map((t) => ({ t, v: vpnOf(t) ? 1 : 0, d: t.added || "" })).sort((a, b) => a.v - b.v || (b.d > a.d ? 1 : b.d < a.d ? -1 : 0) || (a.t.id < b.t.id ? -1 : 1)).map((x) => x.t);
    navaLists.push({ id: sh.id, title: sh.title, desc: sh.desc, shelf: sh.cats[0], nava: true, tracks: NV.balanceTracks(pool.map((t) => t.id), { n: 40, seed: sh.id, keepOrder: true }) }); });
  const extraLists = playlists.filter((p) => !navaLists.some((n) => n.id === p.id));   /* old-masters: Classics page */
  playlists.length = 0; navaLists.forEach((p) => playlists.push(p));

  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  /* G names every genre id: the original NAVA ids first, then main genres and subgenres of the tree */
  const G = byId(GENRES);
  TAX.forEach((m) => { if (!G[m.id]) G[m.id] = { id: m.id, name: m.name, hue: m.hue }; m.sub.forEach(([id, name]) => { if (!G[id]) G[id] = { id, name, hue: m.hue, parent: m.id }; }); });
  { const gsBy = new Map(); tracks.forEach((t) => { if (t.g) { if (!gsBy.has(t.artistId)) gsBy.set(t.artistId, new Set()); gsBy.get(t.artistId).add(t.g); } });
    artists.forEach((a) => { if (!a.gs) a.gs = [...(gsBy.get(a.id) || [])]; }); }
  NV.data = {
    MOODS, GENRES, TAX, artists, albums, tracks, playlists, openShelves, addOpen, catalogUpdated: (CAT && CAT.updated) || null,
    A: Object.assign(byId([...RA.values()]), byId(artists)), AL: Object.assign(byId([...RAL.values()]), byId(albums)), T: Object.assign(byId(resting), byId(tracks)), resting, P: byId(playlists.concat(extraLists)), extraLists,
    G, TX: byId(TAX),
    /* main genres (or one main genre's subgenres) that have at least one track, with their track ids */
    genreTree() {
      const by = {}; NV.data.tracks.forEach((t) => { if (!t.g) return; (by[t.g] = by[t.g] || { ids: [], sub: {} }).ids.push(t.id); if (t.sub) (by[t.g].sub[t.sub] = by[t.g].sub[t.sub] || []).push(t.id); });
      return TAX.filter((m) => by[m.id]).map((m) => ({ id: m.id, name: m.name, hue: m.hue, ids: by[m.id].ids, subs: m.sub.filter(([id]) => by[m.id].sub[id]).map(([id, name]) => ({ id, name, ids: by[m.id].sub[id] })) }));
    },
  };
})();

} catch (e) { console.error('[NAVA] data', e); (window.__navaFailed = window.__navaFailed || []).push('data'); }
/* ---- js/store.js ---- */
try {
/* NAVA — event bus + persistence (IndexedDB with in-memory fallback). */
(function () {
  const NV = (window.NV = window.NV || {});

  /* Profile name (2026-12-18): a display name, not a message. Unicode letters in any script (Persian,
     Latin, Arabic, ...), combining marks, ZWNJ, spaces, hyphen and apostrophe; no digits, emoji, symbols or
     control characters; at most 30 characters. keepEdge lets the Settings field keep one trailing space while
     someone is typing a second word; everything saved is trimmed and collapsed. */
  const PROFILE_NAME_MAX = 30;
  function cleanProfileName(v, keepEdge) {
    if (typeof v !== "string") return "";
    let s = v.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").normalize("NFC");
    s = s.replace(/[’‘‚`´]/g, "'").replace(/[‐‑‒–—―]/g, "-");
    s = s.replace(/[^\p{L}\p{M}\u200c '\-]/gu, "");
    s = s.replace(/[ \t]+/g, " ");
    s = s.replace(/^[\s'\-\u200c]+/, "");
    if (!keepEdge) s = s.replace(/[\s'\-\u200c]+$/, "");
    s = Array.from(s).slice(0, PROFILE_NAME_MAX).join("");
    return keepEdge ? s : s.trim();
  }
  NV.cleanProfileName = cleanProfileName;
  NV.PROFILE_NAME_MAX = PROFILE_NAME_MAX;

  /* ---------- event bus ---------- */
  const handlers = {};
  NV.bus = {
    on(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); return () => NV.bus.off(ev, fn); },
    off(ev, fn) { handlers[ev] = (handlers[ev] || []).filter((f) => f !== fn); },
    emit(ev, d) { (handlers[ev] || []).slice().forEach((f) => { try { f(d); } catch (e) { console.error(e); } }); },
  };

  const DB_NAME = "nava";
  const DB_VERSION = 1;
  const STORES = ["tracksMeta", "blobs", "playlists", "likes", "follows", "savedAlbums", "history", "prefs", "queue", "renders"];
  let db = null;
  const mem = Object.fromEntries(STORES.map((s) => [s, new Map()]));

  function openDB() {
    return new Promise((res) => {
      let req;
      try {
        if (!("indexedDB" in window) || !window.indexedDB) return res(null);
        req = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (e) { return res(null); }
      const t = setTimeout(() => res(null), 2500);
      req.onupgradeneeded = () => {
        const d = req.result;
        STORES.forEach((s) => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); });
      };
      req.onsuccess = () => { clearTimeout(t); res(req.result); };
      req.onerror = () => { clearTimeout(t); res(null); };
      req.onblocked = () => { clearTimeout(t); res(null); };
    });
  }
  function tx(store, mode, fn) {
    return new Promise((res, rej) => {
      try {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        t.oncomplete = () => res(r && r.result);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      } catch (e) { rej(e); }
    });
  }
  /* raw ops — never throw */
  /* audio blobs and renders live only on disk when IndexedDB works, so RAM stays small */
  const HEAVY = new Set(["blobs", "renders"]);
  async function put(store, key, val) {
    if (!db || !HEAVY.has(store) || key === "__index") mem[store].set(key, val);
    if (!db) return true;
    try { await tx(store, "readwrite", (s) => s.put(val, key)); return true; } catch (e) { console.warn("idb put", store, e); return false; }
  }
  async function del(store, key) {
    mem[store].delete(key);
    if (!db) return;
    try { await tx(store, "readwrite", (s) => s.delete(key)); } catch (e) { console.warn("idb del", e); }
  }
  async function clear(store) {
    mem[store].clear();
    if (!db) return;
    try { await tx(store, "readwrite", (s) => s.clear()); } catch (e) { console.warn("idb clear", e); }
  }
  async function get(store, key) {
    if (mem[store].has(key)) return mem[store].get(key);
    if (!db) return undefined;
    try {
      const v = await tx(store, "readonly", (s) => s.get(key));
      if (v !== undefined && store !== "blobs" && store !== "renders") mem[store].set(key, v);
      return v;
    } catch (e) { return undefined; }
  }
  async function loadAll(store) {
    if (!db) return;
    try {
      await new Promise((res, rej) => {
        const t = db.transaction(store, "readonly");
        const req = t.objectStore(store).openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { mem[store].set(c.key, c.value); c.continue(); } else res(); };
        req.onerror = () => rej(req.error);
      });
    } catch (e) { console.warn("idb load", store, e); }
  }

  const DEFAULT_PREFS = {
    theme: "system" /* 2026-12-17: follow the device until you pick one; a stored choice is kept */, accent: 1.2, crossfade: 0, autoplay: true, speed: 1, eq: "Flat", eqGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    reducedMotion: "system", licenceBadges: true, volume: 0.8, muted: false, shuffle: false, repeat: "off",
    libView: "list", songsView: "list", libFilter: "all", libTab: "playlists", profileName: "", profileAvatar: "", recentSearches: [], durs: {}, lyrics: {}, discover: 0.5, panel: false, panelTab: "queue",
  };

  /* backup values are clamped to what the UI itself can set */
  const num = (v, lo, hi, d) => { const n = +v; return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  const CLAMP = {
    volume: (v) => num(v, 0, 1, 0.8),
    accent: (v) => num(v, 0, 1.6, 1.2),
    speed: (v) => ([0.5, 0.75, 1, 1.25, 1.5, 2].includes(+v) ? +v : 1),
    crossfade: (v) => Math.round(num(v, 0, 8, 0)),
    discover: (v) => num(v, 0, 1, 0.5),
    theme: (v) => (["nocturne", "paper", "system"].includes(v) ? v : "nocturne"),
    repeat: (v) => (["off", "all", "one"].includes(v) ? v : "off"),
    eqGains: (v) => Array.from({ length: 10 }, (_, i) => num(Array.isArray(v) ? v[i] : 0, -12, 12, 0)),
    reducedMotion: (v) => (["system", "reduce", "allow"].includes(v) ? v : "system"),
    muted: (v) => !!v, shuffle: (v) => !!v, autoplay: (v) => v !== false, licenceBadges: (v) => v !== false,
    durs: (v) => objOf(v, (x) => Number.isFinite(x) && x > 0 && x < 86400),
    lyrics: (v) => { const o = objOf(v, (x) => typeof x === "string"); for (const k in o) o[k] = o[k].slice(0, 20000); return o; },
    recentSearches: (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").map((x) => x.slice(0, 100)).slice(0, 20) : []),
    libView: (v) => (v === "grid" ? "grid" : "list"),
    songsView: (v) => (v === "grid" ? "grid" : "list"),
    libFilter: (v) => (typeof v === "string" ? v.slice(0, 20) : "all"),
    profileName: (v) => cleanProfileName(v),
    profileAvatar: (v) => (typeof v === "string" && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 120000 ? v : ""),
    libTab: (v) => (["songs", "albums", "artists", "playlists"].includes(v) ? v : "playlists"),
    eq: (v) => (typeof v === "string" ? v.slice(0, 40) : "Flat"),
    panelTab: (v) => (typeof v === "string" ? v.slice(0, 20) : "queue"),
    panel: (v) => !!v,
  };
  function objOf(v, ok, max = 5000) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const o = {}; for (const [k, x] of Object.entries(v).slice(0, max)) if (ok(x)) o[k] = x; return o;
  }
  /* a pref read is always the shape its default has, even if storage holds something else */
  function shapeOk(k, v) { const d = DEFAULT_PREFS[k]; if (d === undefined) return true; if (v === null || v === undefined) return false; return Array.isArray(d) ? Array.isArray(v) : typeof v === typeof d && !Array.isArray(v); }

  const store = {
    persistent: false,
    async init() {
      db = await openDB();
      this.persistent = !!db;
      if (db) await Promise.all(["tracksMeta", "playlists", "likes", "follows", "savedAlbums", "history", "prefs", "queue"].map(loadAll));
      if (db) setTimeout(() => this.reconcileRenders(), 4000);
      return this.persistent;
    },
    _raw: { put, del, get, clear, mem },

    /* prefs */
    pref(k) { if (mem.prefs.has(k)) { const v = mem.prefs.get(k); if (shapeOk(k, v)) return k === "profileName" ? cleanProfileName(v) : v; } return structuredCloneSafe(DEFAULT_PREFS[k]); },
    setPref(k, v) { put("prefs", k, v); NV.bus.emit("pref", { k, v }); },
    defaults: DEFAULT_PREFS,

    /* sets: likes / follows / savedAlbums */
    has(s, id) { return mem[s].has(id); },
    toggle(s, id, force) {
      const on = force === undefined ? !mem[s].has(id) : force;
      if (on) put(s, id, { id, at: Date.now() }); else del(s, id);
      NV.bus.emit("lib", { s, id, on });
      return on;
    },
    list(s) { return [...mem[s].values()].sort((a, b) => b.at - a.at); },

    /* playlists */
    playlists() { return [...mem.playlists.values()].sort((a, b) => (b.updated || 0) - (a.updated || 0)); },
    playlist(id) { return mem.playlists.get(id); },
    savePlaylist(p) { p.updated = Date.now(); put("playlists", p.id, JSON.parse(JSON.stringify(p))); NV.bus.emit("playlists", p.id); return p; },
    deletePlaylist(id) { const p = mem.playlists.get(id); del("playlists", id); NV.bus.emit("playlists", id); return p; },

    /* history */
    history() { return [...mem.history.values()].sort((a, b) => b.at - a.at); },
    addHistory(e) { const key = e.at + "-" + Math.random().toString(36).slice(2, 7); e.key = key; put("history", key, e); NV.bus.emit("history"); return e; },
    async clearHistory() { await clear("history"); NV.bus.emit("history"); },
    stats() {
      const st = {};
      for (const e of mem.history.values()) {
        const s = (st[e.id] = st[e.id] || { plays: 0, done: 0, skips: 0, last: 0, secs: 0 });
        s.plays++; s.secs += e.secs || 0;
        if (e.done) s.done++;
        if (e.skip) s.skips++;
        s.last = Math.max(s.last, e.at);
      }
      return st;
    },

    /* imports */
    imports() { return [...mem.tracksMeta.values()].sort((a, b) => b.added - a.added); },
    importMeta(id) { return mem.tracksMeta.get(id); },
    async putImport(meta, blob) {
      if (blob && !(await put("blobs", meta.id, blob))) { mem.blobs.delete(meta.id); throw new Error("Couldn't save the file: this browser has no storage space left for it."); }
      if (!(await put("tracksMeta", meta.id, meta))) { mem.tracksMeta.delete(meta.id); await del("blobs", meta.id); throw new Error("Couldn't save the file's details on this device."); }
      NV.bus.emit("imports");
    },
    async updateImport(meta) { await put("tracksMeta", meta.id, meta); NV.bus.emit("imports"); },
    getBlob(id) { return get("blobs", id); },
    async deleteImport(id) { await del("blobs", id); await del("tracksMeta", id); NV.bus.emit("imports"); },
    async clearImports() { await clear("blobs"); await clear("tracksMeta"); NV.bus.emit("imports"); },

    /* render cache */
    /* LRU index kept in the renders store itself (never in prefs, so it is not exported or imported) */
    RENDER_CAP: 120 * 1024 * 1024,
    async _renderIdx() { try { const i = await get("renders", "__index"); return Array.isArray(i) ? i : []; } catch (e) { return []; } },
    /* every read-modify-write of the index runs one at a time, so no entry is lost */
    _withIdx(fn) { const run = this._idxQ.then(fn, fn); this._idxQ = run.catch(() => {}); return run; },
    _idxQ: Promise.resolve(),
    async getRender(id) {
      const rec = await get("renders", id);
      if (rec) this._withIdx(async () => { const idx = await this._renderIdx(); const e = idx.find((x) => x.id === id); if (e) { e.at = Date.now(); idx.sort((a, b) => a.at - b.at); await put("renders", "__index", idx); } });
      return rec;
    },
    /* existence check from the index alone: no multi-MB blob read, no LRU touch */
    async hasRender(id) { if (!db) return mem.renders.has(id); return (await this._renderIdx()).some((e) => e.id === id); },
    putRender(id, rec) {
      return this._withIdx(async () => {
        const idx = (await this._renderIdx()).filter((e) => e.id !== id);
        idx.push({ id, size: rec && rec.blob ? rec.blob.size || 0 : 0, at: Date.now() });
        let total = idx.reduce((t, e) => t + (e.size || 0), 0);
        while (total > this.RENDER_CAP && idx.length > 1) { const old = idx.shift(); await del("renders", old.id); total -= old.size || 0; }
        const ok = await put("renders", id, rec);
        if (!ok) { const i = idx.findIndex((e) => e.id === id); if (i >= 0) idx.splice(i, 1); }
        await put("renders", "__index", idx);
        return ok;
      });
    },
    /* drop renders the index does not know (left by an older build or an interrupted write) */
    async reconcileRenders() {
      if (!db) return;
      try {
        const keys = await tx("renders", "readonly", (s) => s.getAllKeys());
        await this._withIdx(async () => {
          const idx = await this._renderIdx(), known = new Set(idx.map((e) => e.id));
          for (const k of keys || []) if (k !== "__index" && !known.has(k)) await del("renders", k);
          const have = new Set(keys || []); const kept = idx.filter((e) => have.has(e.id));
          if (kept.length !== idx.length) await put("renders", "__index", kept);
        });
      } catch (e) {}
    },
    clearRenders() { return this._withIdx(() => clear("renders")); },

    /* queue */
    queueState() { return mem.queue.get("state") || null; },
    saveQueue: debounce((st) => put("queue", "state", st), 400),

    /* backup */
    exportJSON() {
      const pick = (s) => [...mem[s].entries()];
      return { app: "NAVA", version: 1, exported: new Date().toISOString(), prefs: pick("prefs"), likes: pick("likes"), follows: pick("follows"), savedAlbums: pick("savedAlbums"), playlists: pick("playlists"), history: pick("history") };
    },
    async importJSON(obj) {
      if (!obj || obj.app !== "NAVA" || obj.version !== 1) throw new Error("Not a NAVA backup file (version 1).");
      const okEntries = (a) => Array.isArray(a) && a.every((e) => Array.isArray(e) && e.length === 2 && typeof e[0] === "string");
      for (const k of ["prefs", "likes", "follows", "savedAlbums", "playlists", "history"]) if (obj[k] !== undefined && !okEntries(obj[k])) throw new Error(`Backup section “${k}” is malformed.`);
      const T = NV.data.T;
      for (const [, p] of obj.playlists || []) {
        if (typeof p.title !== "string" || !Array.isArray(p.tracks)) throw new Error("A playlist in the backup is malformed.");
        p.title = p.title.slice(0, 100); p.desc = String(p.desc || "").slice(0, 300);
        p.tracks = p.tracks.filter((t) => typeof t === "string" && (T[t] || t.startsWith("imp-")));
        if (p.cover && !/^data:image\/(png|jpeg|webp|gif);base64,/.test(p.cover)) p.cover = null;
      }
      /* validate and clamp everything first, then replace all sections in one transaction (all or nothing) */
      const isSetEntry = (v) => v && typeof v === "object" && typeof v.id === "string" && Number.isFinite(v.at);
      const plan = {};
      for (const k of ["prefs", "likes", "follows", "savedAlbums", "playlists", "history"]) {
        if (!obj[k]) continue;
        const rows = [];
        for (const [key, v] of obj[k]) {
          if (k === "prefs") {
            if (!(key in DEFAULT_PREFS)) continue;
            const c = CLAMP[key] ? CLAMP[key](v) : v;
            if (shapeOk(key, c)) rows.push([key, c]);
          } else if (k === "history") {
            if (v && typeof v === "object" && typeof v.id === "string" && Number.isFinite(v.at)) rows.push([key, { ...v, secs: Number.isFinite(v.secs) ? Math.max(0, v.secs) : 0 }]);
          } else if (k === "playlists") rows.push([key, v]);
          else if (isSetEntry(v)) rows.push([key, v]);
        }
        plan[k] = rows;
      }
      const ks = Object.keys(plan);
      if (db && ks.length) {
        await new Promise((res, rej) => {
          let t;
          try { t = db.transaction(ks, "readwrite"); } catch (e) { return rej(e); }
          for (const k of ks) { const os = t.objectStore(k); os.clear(); for (const [key, v] of plan[k]) os.put(v, key); }
          t.oncomplete = res; t.onerror = () => rej(t.error || new Error("Restore failed")); t.onabort = () => rej(t.error || new Error("Restore failed: not enough storage space."));
        });
      }
      for (const k of ks) { mem[k].clear(); for (const [key, v] of plan[k]) mem[k].set(key, v); }
      NV.bus.emit("restored");
    },
    async resetTaste() { await clear("likes"); await clear("follows"); await clear("history"); NV.bus.emit("lib", {}); NV.bus.emit("history"); },
    async estimate() {
      try { if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate(); } catch (e) {}
      return null;
    },
    async persist() {
      try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
      return false;
    },
    async persisted() {
      try { if (navigator.storage && navigator.storage.persisted) return await navigator.storage.persisted(); } catch (e) {}
      return false;
    },
    /* the first time someone saves something of their own (an import, a playlist, a like), ask the browser once,
       quietly, not to clear this site's data when space runs low; Chrome decides silently, Firefox may ask */
    async keepData() {
      if (this._keepAsked || !db) return; this._keepAsked = true;
      if (await this.persisted()) return;
      const ok = await this.persist(); if (ok) NV.bus.emit("persisted");
    },
  };

  function structuredCloneSafe(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  NV.debounce = debounce;
  NV.store = store;
})();

} catch (e) { console.error('[NAVA] store', e); (window.__navaFailed = window.__navaFailed || []).push('store'); }
/* ---- js/logo.js ---- */
try {
/* NAVA — brand: the single source of truth for the logo.
   Mark: a rounded-square badge holding an "N" drawn as ONE continuous rounded stroke — up the left stem, over a
   crest, down a steep wave diagonal, through a trough and up the right stem — i.e. one period of a sound wave
   ("Nava", نوا, is Persian for melody / voice). A single dot floats over the trough, so the N's lower-right half
   is literally «ن» (bowl + dot) — and the dot doubles as a note head. The stroke is point-symmetric about the centre (24, 24) with vertical tangents at both
   stems, so it reads as crafted rather than hand-wobbled. A heavier, larger cut is used at 24 px and below.
   Wordmark: N·A·V·A as monoline strokes; its N is the same wave, and each A's crossbar is replaced by a dot. The same path strings feed the inline SVG (NV.logo.svg / .word / .lockup), the canvas renderer
   (NV.logo.draw / .drawWord, used by the Share card). The PNG icons in icons/ are rendered from the same geometry (tools/mkicons.py).
   Colours come from CSS custom properties (--logo-a, --logo-b, --logo-ink; see css/themes.css), so the mark follows
   each section's accent and turns monochrome in Paper and high-contrast modes.
   index.html carries static copies of this geometry for the favicon and the pre-JS splash (they must paint before JS);
   keep them in sync with GEOM below. */
(function () {
  const NV = (window.NV = window.NV || {});
  const NS = "http://www.w3.org/2000/svg";

  /* ---------- geometry (viewBox 0 0 48 48 for the mark, 0 0 66 20 for the wordmark) ---------- */
  const GEOM = {
    badge: { x: 1, y: 1, w: 46, h: 46, r: 13 },
    // full size: one stroke, stems at x 12.5 / 35.5, point-symmetric wave; the dot floats over the trough («ن»)
    full: { sw: 4.8, wave: "M12.5 35V21C12.5 11 23.4 11 24 24C24.6 37 35.5 37 35.5 27V13", dot: [29.2, 15, 2.8] },
    // small sizes (favicon, 16–24 px): heavier stroke, wider glyph so the dot keeps its gap from the strokes
    small: { sw: 5.6, wave: "M11.5 36V20C11.5 9.5 23.6 9.5 24 24C24.4 38.5 36.5 38.5 36.5 28V12", dot: [29.8, 13.8, 2.9] },
    word: {
      w: 68, h: 20, sw: 2.7,
      strokes: ["M2 18V7.5C2 1.5 6.7 1.5 7.5 10C8.3 18.5 13 18.5 13 12.5V2", "M18 18L24.5 2L31 18", "M35 2L41.5 18L48 2", "M52.5 18L59 2L65.5 18"],
      dots: [[24.5, 13], [59, 13]], dotR: 1.8,
    },
  };
  const AMBER = { a: "#f5a524", b: "#e2673c", ink: "#1b1006" };
  let uid = 0;

  function el(tag, attrs) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }

  /* Static SVG markup string. colors: fixed colours (for data URIs, where CSS variables do not apply). */
  function markup(size, opts = {}) {
    const simple = opts.simple != null ? opts.simple : size <= 24;
    const g = simple ? GEOM.small : GEOM.full, b = GEOM.badge, id = "nvlg" + ++uid;
    const c = opts.colors;
    const stopA = c ? `stop-color="${c.a}"` : `class="nv-la" stop-color="${AMBER.a}"`;
    const stopB = c ? `stop-color="${c.b}"` : `class="nv-lb" stop-color="${AMBER.b}"`;
    const ink = c ? `stroke="${c.ink}"` : `class="nv-lk" stroke="${AMBER.ink}"`;
    const dotFill = c ? `fill="${c.ink}"` : `class="nv-note" fill="${AMBER.ink}"`;
    const gloss = simple ? "" : `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="url(#${id}h)"/><rect x="${b.x + 0.5}" y="${b.y + 0.5}" width="${b.w - 1}" height="${b.h - 1}" rx="${b.r - 0.5}" fill="none" stroke="#fff" stroke-opacity=".14"/>`;
    const glossDef = simple ? "" : `<radialGradient id="${id}h" cx=".3" cy=".18" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
    return `<svg xmlns="${NS}" viewBox="0 0 48 48" width="${size}" height="${size}"${c ? "" : ` class="nv-logo${opts.cls ? " " + opts.cls : ""}" aria-hidden="true" focusable="false"`}>` +
      `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" ${stopA}/><stop offset="1" ${stopB}/></linearGradient>${glossDef}</defs>` +
      `<rect class="nv-lbadge" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="url(#${id})"/>${gloss}` +
      `<path class="nv-wave" d="${g.wave}" pathLength="1" fill="none" ${ink} stroke-width="${g.sw}" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<circle ${dotFill} cx="${g.dot[0]}" cy="${g.dot[1]}" r="${g.dot[2]}"/></svg>`;
  }

  /* The mark as a live, theme-following SVG element. */
  function svg(size, opts) {
    const tpl = document.createElement("template");
    tpl.innerHTML = markup(size || 32, Object.assign({}, opts, { colors: null })); // static, trusted markup
    return tpl.content.firstChild;
  }

  /* The wordmark as an SVG element; letters take currentColor, the A dots take the mark's accent. */
  function word(height, opts = {}) {
    const w = GEOM.word, hh = height || 18, s = el("svg", { viewBox: `0 0 ${w.w} ${w.h}`, width: String(Math.round((hh * w.w) / w.h)), height: String(hh), class: "nv-word" + (opts.cls ? " " + opts.cls : ""), "aria-hidden": "true", focusable: "false" });
    const g = el("g", { class: "nv-word-en", fill: "none", stroke: "currentColor", "stroke-width": String(w.sw), "stroke-linecap": "round", "stroke-linejoin": "round" });
    w.strokes.forEach((d) => g.appendChild(el("path", { d })));
    s.appendChild(g);
    w.dots.forEach(([cx, cy]) => g.appendChild(el("circle", { class: "nv-dot", cx: String(cx), cy: String(cy), r: String(w.dotR), fill: AMBER.a, stroke: "none" })));
    /* Persian wordmark «نوا»: shown instead of the strokes when the interface is in Persian (css/rtl.css);
       it sits against the mark, which is on its right in right-to-left layouts */
    const fa = el("text", { class: "nv-word-fa", x: String(w.w), y: "17", "font-size": "22", "text-anchor": "start", direction: "rtl", fill: "currentColor" });
    fa.textContent = "نوا";
    s.appendChild(fa);
    return s;
  }

  /* Mark + wordmark, both decorative; the caller's link or region carries the name "NAVA". */
  function lockup(size, opts = {}) {
    const wrap = document.createElement("span");
    wrap.className = "nv-lockup" + (opts.cls ? " " + opts.cls : "");
    wrap.append(svg(size), word(Math.round(size * 0.5), { cls: opts.wordCls || "" }));
    return wrap;
  }

  /* Favicon-style data URI with fixed colours. */
  const dataURI = (size, colors) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(markup(size || 64, { colors: colors || AMBER, simple: (size || 64) <= 24 }));

  /* ---------- canvas ---------- */
  function p2d(d) { try { return new Path2D(d); } catch (e) { return null; } }
  function rrect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  /* Draws the mark at (X, Y), size px square. colors: { a, b, ink } as CSS colour strings; bleed: square (unrounded) badge. */
  function draw(x, X, Y, size, colors = AMBER, bleed = false) {
    const g = size <= 24 ? GEOM.small : GEOM.full, b = GEOM.badge, k = size / 48;
    x.save(); x.translate(X, Y); x.scale(k, k);
    const grad = x.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    grad.addColorStop(0, colors.a); grad.addColorStop(1, colors.b || colors.a);
    rrect(x, b.x, b.y, b.w, b.h, bleed ? 0.01 : b.r); x.fillStyle = grad; x.fill(); /* bleed: square tile, the OS rounds it */
    if (size > 24) {
      const gl = x.createRadialGradient(b.x + b.w * 0.3, b.y + b.h * 0.18, 0, b.x + b.w * 0.3, b.y + b.h * 0.18, b.w * 0.75);
      gl.addColorStop(0, "rgba(255,255,255,0.26)"); gl.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gl; x.fill();
    }
    x.strokeStyle = colors.ink; x.lineWidth = g.sw; x.lineCap = "round"; x.lineJoin = "round";
    const p = p2d(g.wave); if (p) x.stroke(p);
    x.fillStyle = colors.ink; x.beginPath(); x.arc(g.dot[0], g.dot[1], g.dot[2], 0, Math.PI * 2); x.fill();
    x.restore();
  }
  /* Draws the wordmark with its top-left at (X, Y), height px tall. Returns the drawn width. */
  function drawWord(x, X, Y, height, color, dotColor) {
    const w = GEOM.word, k = height / w.h;
    if (NV.isFa && NV.isFa()) {
      x.save(); x.fillStyle = color; x.font = `800 ${Math.round(height * 1.15)}px Vazirmatn, sans-serif`; x.textBaseline = "alphabetic"; x.direction = "rtl"; x.textAlign = "left";
      const tw = x.measureText("نوا").width; x.fillText("نوا", X, Y + height * 0.88); x.restore();
      return tw;
    }
    x.save(); x.translate(X, Y); x.scale(k, k);
    x.strokeStyle = color; x.lineWidth = w.sw; x.lineCap = "round"; x.lineJoin = "round";
    w.strokes.forEach((d) => { const p = p2d(d); if (p) x.stroke(p); });
    x.fillStyle = dotColor || color;
    w.dots.forEach(([cx, cy]) => { x.beginPath(); x.arc(cx, cy, w.dotR, 0, Math.PI * 2); x.fill(); });
    x.restore();
    return w.w * k;
  }
  /* Dark or light glyph ink for a badge colour given as "r, g, b" or "rgb(r,g,b)". */
  function inkFor(rgb) {
    const m = String(rgb).match(/\d+(\.\d+)?/g) || [245, 165, 36];
    const [r, g, b] = m.slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.22 ? "#14100a" : "#f7f2ea";
  }

  NV.logo = { GEOM, AMBER, markup, svg, word, lockup, dataURI, draw, drawWord, inkFor };

  /* ---------- mount: fill every [data-nv-logo] slot in the static shell ---------- */
  function mount(root) {
    (root || document).querySelectorAll("[data-nv-logo]").forEach((slot) => {
      if (slot.firstChild) return;
      const kind = slot.getAttribute("data-nv-logo"), size = +slot.getAttribute("data-size") || 28;
      slot.appendChild(kind === "word" ? word(size) : svg(size));
    });
  }
  NV.logo.mount = mount;
  mount();


  /* html.nv-playing while audio plays: the note dot gently bobs (CSS, transform only; off under reduced motion). */
  function onState() { const p = NV.player; document.documentElement.classList.toggle("nv-playing", !!(p && p.isPlaying && p.isPlaying())); }
  if (NV.bus && NV.bus.on) NV.bus.on("state", onState);
  else document.addEventListener("DOMContentLoaded", () => { if (NV.bus && NV.bus.on) NV.bus.on("state", onState); });
})();

} catch (e) { console.error('[NAVA] logo', e); (window.__navaFailed = window.__navaFailed || []).push('logo'); }
/* ---- js/synth.js ---- */
try {
/* NAVA — deterministic generative sketch renderer (OfflineAudioContext → WAV Blob). */
(function () {
  const NV = (window.NV = window.NV || {});
  const ENGINE = "v1";
  let SR = 24000; /* full renders drop to 16 kHz on devices measured too slow to render ahead of playback */
  let FULL_SR = 24000;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10], hijaz: [0, 1, 4, 5, 7, 8, 10],
  };
  const PRESETS = {
    ambient: { bpm: [56, 66], scales: ["lydian", "minor"], roots: [45, 47, 50], progs: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 2, 5, 3]], pad: 1400, bells: 0.25, wet: 0.65, noise: 0.03 },
    dreampop: { bpm: [84, 96], scales: ["major", "lydian"], roots: [48, 50, 52], progs: [[0, 5, 3, 4], [0, 4, 5, 3], [5, 3, 0, 4]], pad: 2200, arp: 1, lead: "sine", wet: 0.45,
      drums: { k: "x.......x.x.....", s: "....x.......x...", h: "x.x.x.x.x.x.x.x." }, dv: 0.5 },
    indierock: { bpm: [126, 140], scales: ["minor", "mixo"], roots: [40, 43, 45], progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 3]], gtr: 1, bass: "8", wet: 0.2,
      drums: { k: "x.....x.x.......", s: "....x.......x...", h: "x.x.x.x.x.x.x.x.", c: "x..............." }, dv: 0.85 },
    neosoul: { bpm: [76, 86], scales: ["hijaz", "dorian"], roots: [45, 47, 50], progs: [[0, 3, 1, 4], [0, 5, 3, 1], [0, 1, 0, 6]], ep: 1, bass: "soul", tar: 1, swing: 0.18, crackle: 1, wet: 0.3,
      drums: { k: "x.........x.....", s: "....x.......x...", h: "x.x.x.x.x.x.x.xx" }, dv: 0.6 },
    afrojazz: { bpm: [106, 116], scales: ["dorian", "mixo"], roots: [43, 45, 46], progs: [[0, 3, 0, 4], [1, 4, 0, 0], [0, 6, 3, 4]], ep: 1, bass: "afro", horn: 1, wet: 0.28,
      drums: { k: "x..x....x..x..x.", s: "......x.......x.", h: "xxxxxxxxxxxxxxxx", b: "x.x.x..x.x.x..x." }, dv: 0.7 },
    folk: { bpm: [88, 100], scales: ["major", "mixo"], roots: [43, 45, 50], progs: [[0, 4, 5, 3], [0, 3, 0, 4], [5, 3, 0, 4]], ks: 1, drone: 1, fiddle: 1, wet: 0.35,
      drums: { k: "x.......x.......", s: "................", h: "....x.......x..." }, dv: 0.35 },
    techno: { bpm: [126, 132], scales: ["minor", "hijaz"], roots: [36, 38, 41], progs: [[0, 0, 5, 6], [0, 6, 5, 6], [0, 0, 0, 3]], acid: 1, stab: 1, wet: 0.25,
      drums: { k: "x...x...x...x...", s: "....x.......x...", h: "..x...x...x...x.", r: "x.x.x.x.x.x.x.x." }, dv: 0.9 },
    piano: { bpm: [60, 72], scales: ["minor", "major"], roots: [45, 48, 50], progs: [[0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 0, 4]], piano: 1, wet: 0.5 },
  };

  function chord(scale, root, deg, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const d = deg + i * 2;
      out.push(root + scale[d % 7] + 12 * Math.floor(d / 7));
    }
    return out;
  }

  async function renderTrack(track, opts = {}) {
    const rnd = mulberry32(NV.hash(track.id + ENGINE));
    const P = PRESETS[track.genre] || PRESETS.ambient;
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const bpm = P.bpm[0] + Math.floor(rnd() * (P.bpm[1] - P.bpm[0] + 1));
    const scale = SCALES[pick(P.scales)];
    const root = pick(P.roots);
    const prog = pick(P.progs);
    const dur = track.dur;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw new Error("OfflineAudioContext is not available in this browser.");
    /* render window: events starting in [from-1, to]; times offset by -O (O = from minus a pre-roll trimmed on encode) */
    const from = Math.max(0, opts.from || 0), to = Math.min(dur, opts.to == null ? dur : opts.to);
    const LV = opts.live || null; /* live: build the graph on the realtime AudioContext and play it straight away */
    const leadIn = LV ? 0 : Math.min(from, 1), O = LV ? LV.O : from - leadIn, tail = opts.tail || 0;
    const fadeOut = opts.fadeOut !== false && to >= dur;
    const lo = from - 1 - O, hi = to - O;
    const live = LV ? (t) => t >= from - O - 0.001 && t < hi : (t) => t >= lo && t <= hi;
    const srcs = [];
    const ctx = LV ? new Proxy(LV.ctx, { get(tg, k) { const v = tg[k]; if (typeof v !== "function") return v;
      return (...a) => { const n = v.apply(tg, a); if (k === "createOscillator" || k === "createBufferSource") srcs.push(n); return n; }; } })
      : new OAC(2, Math.ceil(SR * (to - O + tail)), SR);
    const beat = 60 / bpm, step = beat / 4, bar = beat * 4;

    /* master + reverb (a live session shares one chain across its windows) */
    const SH = LV && LV.shared;
    const comp = SH ? SH.comp : ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    const master = ctx.createGain(); /* per window, carries the fades */
    const g0 = LV ? from - O : 0;
    const fades = (g) => {
      if (from <= 0) { g.gain.setValueAtTime(0, g0); g.gain.linearRampToValueAtTime(0.8, g0 + 1.2); }
      else if (LV && LV.first) { g.gain.setValueAtTime(0, g0); g.gain.linearRampToValueAtTime(0.8, g0 + 0.08); }
      else g.gain.setValueAtTime(0.8, 0);
      if (fadeOut) { g.gain.setValueAtTime(0.8, Math.max(g0 + 1.3, dur - 4 - O)); g.gain.linearRampToValueAtTime(0, dur - 0.05 - O); }
    };
    fades(master);
    if (!SH) comp.connect(LV ? LV.out : ctx.destination);
    master.connect(comp);
    const irLen = Math.floor(SR * (1.5 + P.wet * 3));
    let verb;
    if (SH) { for (let i = 0; i < irLen * 2; i++) rnd(); verb = SH.verb; } /* same random draws, so the arrangement matches */
    else {
      verb = ctx.createConvolver();
      const ir = ctx.createBuffer(2, irLen, SR);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irLen; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / irLen, 2.6); }
      if (LV && ctx.sampleRate !== SR) { /* a realtime context runs at 44.1/48 kHz: resample the impulse for the convolver */
        const k = ctx.sampleRate / SR, n = Math.floor(irLen * k), ir2 = ctx.createBuffer(2, n, ctx.sampleRate);
        for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c), d = ir2.getChannelData(c); for (let i = 0; i < n; i++) { const x = i / k, j = x | 0, f = x - j; d[i] = a[j] * (1 - f) + (a[j + 1] || 0) * f; } }
        verb.buffer = ir2;
      } else verb.buffer = ir;
    }
    /* the window's sounds go through its own master gain into the shared compressor; reverb sits after the master */
    const wet = SH ? SH.wet : ctx.createGain(); if (!SH) { wet.gain.value = P.wet * 0.9; verb.connect(wet); wet.connect(LV ? comp : master); }
    const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(master);
    const dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master); // drums mostly dry
    const dsend = ctx.createGain(); dsend.gain.value = 0.15; dry.connect(dsend);
    if (LV) { const send = ctx.createGain(); send.gain.value = 1; bus.connect(send); dsend.connect(send); /* the window's fades apply to its reverb send too */
      const sendFade = ctx.createGain(); fades(sendFade); send.connect(sendFade); sendFade.connect(verb); }
    else { bus.connect(verb); dsend.connect(verb); }
    if (LV && !SH) LV.shared = { comp, verb, wet };

    const noiseBuf = ctx.createBuffer(1, SR, SR);
    { const d = noiseBuf.getChannelData(0); for (let i = 0; i < SR; i++) d[i] = rnd() * 2 - 1; }
    const pan = (node, p) => { if (ctx.createStereoPanner) { const s = ctx.createStereoPanner(); s.pan.value = p; node.connect(s); return s; } return node; };

    /* ---------- instruments ---------- */
    function env(g, t, a, peak, d, sus, rel, end) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + a);
      g.gain.setTargetAtTime(peak * sus, t + a, d);
      g.gain.setTargetAtTime(0.0001, end, rel);
    }
    function osc(type, f, t, end, out, detune) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (detune) o.detune.value = detune;
      o.connect(out); o.start(t); o.stop(end); return o;
    }
    function pad(notes, t, len, cutoff, vol) {
      if (!live(t)) { rnd(); return; }
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; f.Q.value = 0.7;
      const g = ctx.createGain(); env(g, t, len * 0.35, vol, 1, 0.9, len * 0.2, t + len * 0.8);
      f.connect(g); pan(g, (rnd() - 0.5) * 0.6).connect(bus);
      notes.forEach((m) => { osc("sawtooth", mtof(m), t, t + len * 1.6, f, -7); osc("sawtooth", mtof(m), t, t + len * 1.6, f, 7); });
    }
    function bell(m, t, vol) {
      if (!live(t)) { rnd(); return; }
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
      pan(g, (rnd() - 0.5) * 1.2).connect(bus);
      osc("sine", mtof(m), t, t + 3.6, g); const g2 = ctx.createGain(); g2.gain.value = 0.3; g2.connect(g); osc("sine", mtof(m) * 2.76, t, t + 1.5, g2);
    }
    function tone(type, m, t, len, vol, cutoff, p) {
      if (!live(t)) return;
      const g = ctx.createGain(); env(g, t, 0.01, vol, 0.15, 0.5, 0.08, t + len);
      let out = g;
      if (cutoff) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; f.connect(g); out = f; }
      pan(g, p || 0).connect(bus);
      osc(type, mtof(m), t, t + len + 0.6, out);
    }
    function epiano(m, t, len, vol) {
      if (!live(t)) { rnd(); return; }
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(vol * 0.25, t + 1.2); g.gain.setTargetAtTime(0.0001, t + len, 0.15);
      pan(g, (rnd() - 0.5) * 0.5).connect(bus);
      const car = ctx.createOscillator(); car.frequency.value = mtof(m);
      const mod = ctx.createOscillator(); mod.frequency.value = mtof(m) * 1; const mg = ctx.createGain();
      mg.gain.setValueAtTime(mtof(m) * 1.2, t); mg.gain.exponentialRampToValueAtTime(mtof(m) * 0.05, t + 0.6);
      mod.connect(mg); mg.connect(car.frequency); car.connect(g);
      car.start(t); mod.start(t); car.stop(t + len + 1); mod.stop(t + len + 1);
    }
    function piano(m, t, len, vol) {
      if (!live(t)) return;
      const decay = 1.2 + (90 - m) * 0.06;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay); pan(g, (m - 60) / 50).connect(bus);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(900, t + decay); lp.connect(g);
      [[1, 1], [2, 0.45], [3, 0.2], [4, 0.1]].forEach(([h, a]) => { const pg = ctx.createGain(); pg.gain.value = a; pg.connect(lp); osc("sine", mtof(m) * h * (1 + h * 0.0004), t, t + decay + 0.1, pg); });
    }
    function ksPluck(m, t, vol, bright) {
      const f = mtof(m), N = Math.max(2, Math.round(SR / f)), len = Math.floor(SR * 2.2);
      if (!live(t)) { for (let i = 0; i <= N; i++) rnd(); return; }
      const b = ctx.createBuffer(1, len, SR), d = b.getChannelData(0);
      for (let i = 0; i < N; i++) d[i] = rnd() * 2 - 1;
      const damp = bright || 0.996;
      for (let i = N; i < len; i++) d[i] = damp * 0.5 * (d[i - N] + d[i - N + 1 < i ? i - N + 1 : i - N]);
      const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = vol;
      s.connect(g); pan(g, (rnd() - 0.5) * 0.8).connect(bus); s.start(t);
    }
    function lead(type, m, t, len, vol, vib) {
      if (!live(t)) return;
      const g = ctx.createGain(); env(g, t, 0.05, vol, 0.3, 0.7, 0.12, t + len);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(type === "sawtooth" ? 1400 : 4000, t); f.connect(g);
      pan(g, 0.15).connect(bus);
      const o = osc(type, mtof(m), t, t + len + 0.6, f);
      if (vib) { const l = ctx.createOscillator(); l.frequency.value = 5.2; const lg = ctx.createGain(); lg.gain.value = vib; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + len + 0.6); }
    }
    function acid(m, t, len, vol, acc) {
      if (!live(t)) return;
      const g = ctx.createGain(); env(g, t, 0.003, vol, 0.08, 0.4, 0.03, t + len);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 11;
      f.frequency.setValueAtTime(acc ? 2600 : 1200, t); f.frequency.exponentialRampToValueAtTime(220, t + len + 0.05);
      f.connect(g); g.connect(bus); osc("sawtooth", mtof(m), t, t + len + 0.2, f);
    }
    const shaper = ctx.createWaveShaper();
    { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 512) - 1; c[i] = Math.tanh(x * 4); } shaper.curve = c; }
    const gtrBus = ctx.createBiquadFilter(); gtrBus.type = "lowpass"; gtrBus.frequency.value = 2400; const gtrG = ctx.createGain(); gtrG.gain.value = 0.16;
    shaper.connect(gtrBus); gtrBus.connect(gtrG); gtrG.connect(bus);
    function guitar(notes, t, len) {
      if (!live(t)) { notes.forEach(() => rnd()); return; }
      const g = ctx.createGain(); env(g, t, 0.005, 0.5, 0.2, 0.7, 0.04, t + len); g.connect(shaper);
      notes.forEach((m) => { osc("sawtooth", mtof(m), t, t + len + 0.3, g, (rnd() - 0.5) * 10); });
    }
    /* drums */
    function noise(t, len, type, freq, q, vol, out) {
      if (!live(t)) { rnd(); return; }
      const s = ctx.createBufferSource(); s.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      if (len > 0.45) s.loop = true;
      s.connect(f); f.connect(g); g.connect(out || dry); s.start(t, rnd() * 0.5); s.stop(t + len + 0.02);
    }
    function kick(t, v) { if (!live(t)) return; const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45); o.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.5); }
    function snare(t, v) { noise(t, 0.18, "bandpass", 1800, 0.8, v * 0.7); if (!live(t)) return; const o = ctx.createOscillator(); o.frequency.value = 190; const g = ctx.createGain();
      g.gain.setValueAtTime(v * 0.4, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.12); }
    const hat = (t, v, open) => noise(t, open ? 0.2 : 0.045, "highpass", 7500, 0.7, v * 0.35);
    const ride = (t, v) => noise(t, 0.35, "bandpass", 9000, 2, v * 0.12);
    function bellPerc(t, v) { if (!live(t)) return; const g = ctx.createGain(); g.gain.setValueAtTime(v * 0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); g.connect(dry); osc("square", 1320, t, t + 0.13, g); }

    /* ---------- arrangement ---------- */
    const bars = Math.ceil(dur / bar);
    const motif = Array.from({ length: 8 }, () => (rnd() < 0.72 ? Math.floor(rnd() * 7) : null));
    const motif2 = motif.map((d) => (d === null ? (rnd() < 0.3 ? Math.floor(rnd() * 7) : null) : (d + (rnd() < 0.4 ? 1 : 0)) % 7));
    const D = P.drums;
    const dv = P.dv || 0.6;
    for (let b = 0; b < bars; b++) {
      const tb = b * bar; if (tb > dur - 1 || tb > to) break;
      const t0 = tb - O;
      const deg = prog[b % prog.length];
      const ch = chord(scale, root + 12, deg, 4);
      const intro = b < 2, outro = tb > dur - bar * 1.5;
      if (P.pad || P.drone) pad(P.drone ? [root - 12 + scale[deg % 7], root + scale[deg % 7] + 7] : ch.slice(0, 3), t0, bar, P.pad || 900, P.drone ? 0.05 : 0.06);
      if (P.noise) noise(t0, bar * 1.2, "lowpass", 600, 0.5, P.noise, bus);
      if (P.bells) for (let s = 0; s < 8; s++) if (rnd() < P.bells) bell(ch[Math.floor(rnd() * 4)] + 12, t0 + s * beat / 2, 0.06);
      if (P.ep) { [0, 2.5].forEach((bt, i) => { if (i === 0 || rnd() < 0.6) ch.forEach((m) => epiano(m, t0 + bt * beat, beat * 1.4, 0.06)); }); }
      if (P.piano) {
        ch.slice(0, 3).forEach((m, i) => piano(m - 12, t0 + i * 0.03, bar, 0.12));
        piano(root - 12 + scale[deg % 7], t0, bar, 0.14);
      }
      if (P.gtr && !intro) for (let s = 0; s < 8; s++) guitar([ch[0] - 12, ch[0] - 5], t0 + s * beat / 2, beat / 2 * 0.9);
      if (P.stab && b % 2 === 1) ch.slice(0, 3).forEach((m) => tone("sawtooth", m, t0 + beat * 1.5, beat * 0.3, 0.05, 1800));
      if (P.ks) for (let s = 0; s < 8; s++) ksPluck(ch[[0, 2, 1, 3, 2, 1, 0, 2][s]] - (s % 4 === 0 ? 12 : 0), t0 + s * beat / 2 + rnd() * 0.01, 0.35);
      if (P.arp && !intro) for (let s = 0; s < 8; s++) tone("triangle", ch[s % 4] + 12, t0 + s * beat / 2, beat / 2 * 0.8, 0.05, 3000, s % 2 ? 0.4 : -0.4);
      /* bass */
      const bassM = root - 12 + scale[deg % 7];
      if (P.bass === "8") for (let s = 0; s < 8; s++) tone("sawtooth", bassM, t0 + s * beat / 2, beat / 2 * 0.85, 0.12, 600);
      if (P.bass === "soul") [0, 1.5, 2.5, 3.25].forEach((bt, i) => tone("sine", bassM + (i === 2 ? 7 : 0), t0 + bt * beat, beat * 0.7, 0.28));
      if (P.bass === "afro") [0, 0.75, 1.5, 2, 3, 3.5].forEach((bt, i) => tone("triangle", bassM + [0, 0, 7, 10, 12, 7][i], t0 + bt * beat, beat * 0.4, 0.22, 900));
      if (P.acid && !intro) for (let s = 0; s < 16; s++) if (rnd() < 0.7) acid(bassM + [0, 0, 12, 0, 7, 0, 10, 12][s % 8] - (s % 3 ? 0 : 12) + 12, t0 + s * step, step * 0.9, 0.08, s % 4 === 2);
      /* melody */
      const mel = b % 4 >= 2 ? motif2 : motif;
      if (!intro && !outro && (P.lead || P.horn || P.fiddle || P.tar || P.piano)) {
        mel.forEach((d, i) => {
          if (d === null) return;
          const m = root + 24 + scale[d] + (P.piano ? 0 : 0);
          const t = t0 + i * beat / 2;
          if (P.piano) { if (b % 2 === 0) piano(m, t, beat, 0.09); }
          else if (P.tar) { if (b % 2 === 1) ksPluck(m, t, 0.28, 0.993); }
          else if (P.horn) { if (b % 4 >= 2) lead("sawtooth", m - 12, t, beat / 2 * 0.9, 0.07, 6); }
          else if (P.fiddle) { if (b % 4 >= 2) lead("triangle", m, t, beat / 2, 0.06, 14); }
          else lead(P.lead, m, t, beat / 2 * 0.95, 0.06, 4);
        });
      }
      if (P.crackle) for (let i = 0; i < 18; i++) noise(t0 + rnd() * bar, 0.004, "highpass", 3000, 0.5, 0.05 + rnd() * 0.08, master);
      /* drums */
      if (D && !intro && !outro) {
        for (let s = 0; s < 16; s++) {
          const sw = P.swing && s % 2 === 1 ? step * P.swing : 0;
          const t = t0 + s * step + sw;
          if (D.k && D.k[s] === "x") kick(t, 0.9 * dv);
          if (D.s && D.s[s] === "x") snare(t, 0.55 * dv);
          if (D.h && D.h[s] === "x") hat(t, (s % 4 === 0 ? 0.7 : 0.45) * dv, false);
          if (D.r && D.r[s] === "x" && b % 8 >= 4) ride(t, dv);
          if (D.b && D.b[s] === "x") bellPerc(t, dv);
          if (D.c && D.c[s] === "x" && b % 4 === 0) noise(t, 1.2, "highpass", 5000, 0.5, 0.18 * dv);
        }
      }
    }
    if (LV) return { srcs };
    const buf = await ctx.startRendering();
    const sr0 = buf.sampleRate;
    if (opts.preview) return { blob: encodeWav(buf, Math.round(leadIn * sr0)), peaks: null, bpm };
    return { blob: encodeWav(buf, Math.round(leadIn * sr0)), peaks: peaksOf(buf, 240), bpm };
  }

  function peaksOf(buf, n) {
    const a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a;
    const size = Math.floor(a.length / n), out = new Array(n);
    let max = 0;
    for (let i = 0; i < n; i++) {
      let m = 0; const s = i * size;
      for (let j = 0; j < size; j += 8) { const v = Math.abs(a[s + j]) + Math.abs(b[s + j]); if (v > m) m = v; }
      out[i] = m; if (m > max) max = m;
    }
    return out.map((v) => +(v / (max || 1)).toFixed(3));
  }
  NV.peaksOf = peaksOf;

  function encodeWav(buf, start) {
    start = Math.max(0, Math.min(start || 0, buf.length));
    const ch = buf.numberOfChannels, len = buf.length - start, sr = buf.sampleRate;
    const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); data.setUint32(4, 36 + len * ch * 2, true); w(8, "WAVE"); w(12, "fmt ");
    data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true); data.setUint32(24, sr, true);
    data.setUint32(28, sr * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true); w(36, "data"); data.setUint32(40, len * ch * 2, true);
    const chans = []; for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, chans[c][i + start])); data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    return new Blob([data], { type: "audio/wav" });
  }

  /* render queue: one OfflineAudioContext at a time, so the track you are hearing never competes for CPU.
     prio 0 = preview / early segment of the current track, 1 = full render the player needs, 2 = prefetch.
     Jobs for tracks that are no longer current (or next) are dropped when their turn comes. */
  const queue = []; let busy = false, seqN = 0;
  function wanted(id, nextOk) {
    const P = NV.player; if (!P) return true;
    if (P.cur === id) return true;
    if (!nextOk) return false;
    const n = P.upNext[0] || P.order[P.idx + 1] || (P.repeat === "all" ? P.order[0] : null) || P.autoList[0];
    return n === id;
  }
  function pump() {
    if (busy) return;
    queue.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
    const j = queue.shift(); if (!j) return;
    if (j.stale && j.stale()) { const e = new Error("Render skipped (track changed)."); e.stale = true; j.reject(e); return pump(); }
    busy = true;
    Promise.resolve().then(j.run).then(j.resolve, j.reject).finally(() => { busy = false; pump(); });
  }
  function schedule(run, prio, stale) {
    let job; const p = new Promise((resolve, reject) => { job = { run, prio, stale, resolve, reject, seq: seqN++ }; });
    /* the start of the track you just pressed never waits behind a long render already in progress */
    if (prio === 0) { Promise.resolve().then(run).then(job.resolve, job.reject); p.job = job; return p; }
    queue.push(job); setTimeout(pump, 0); p.job = job; return p;
  }
  async function renderAt(track, opts, sr) { const keep = SR; SR = sr; try { return await renderTrack(track, opts); } finally { SR = keep; } }

  /* the notes a sketch plays, bar by bar: same seed and random draws as renderTrack, no audio */
  const SHARP = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"], FLAT = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
  let NOTE = SHARP;
  const SCALE_NAME = { major: "major", minor: "minor", dorian: "Dorian", lydian: "Lydian", mixo: "Mixolydian", hijaz: "Hijaz" };
  const nn = (m) => NOTE[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  function chordName(ch) {
    const a = ch[1] - ch[0], b = ch[2] - ch[0], r = NOTE[((ch[0] % 12) + 12) % 12];
    return r + (a === 3 && b === 6 ? "dim" : a === 4 && b === 8 ? "aug" : a === 3 ? "m" : "");
  }
  function score(track) {
    const rnd = mulberry32(NV.hash(track.id + ENGINE));
    const P = PRESETS[track.genre] || PRESETS.ambient;
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const bpm = P.bpm[0] + Math.floor(rnd() * (P.bpm[1] - P.bpm[0] + 1));
    const sname = pick(P.scales), scale = SCALES[sname];
    const root = pick(P.roots);
    const prog = pick(P.progs);
    const pc = root % 12, minorish = sname === "minor" || sname === "dorian" || sname === "hijaz";
    NOTE = [5, 10, 3, 8, 1].includes(pc) || (minorish && [2, 7, 0].includes(pc)) ? FLAT : SHARP; /* spell notes the way the key is written */
    const irLen = Math.floor(SR * (1.5 + P.wet * 3));
    for (let i = 0, n = irLen * 2 + SR; i < n; i++) rnd(); /* reverb + noise draws, as in renderTrack */
    const motif = Array.from({ length: 8 }, () => (rnd() < 0.72 ? Math.floor(rnd() * 7) : null));
    const motif2 = motif.map((d) => (d === null ? (rnd() < 0.3 ? Math.floor(rnd() * 7) : null) : (d + (rnd() < 0.4 ? 1 : 0)) % 7));
    const dur = track.dur, bar = (60 / bpm) * 4, out = [];
    const melOn = (b) => P.piano ? b % 2 === 0 : P.tar ? b % 2 === 1 : (P.horn || P.fiddle) ? b % 4 >= 2 : !!P.lead;
    for (let b = 0; b * bar <= dur - 1; b++) {
      const tb = b * bar, deg = prog[b % prog.length], ch = chord(scale, root + 12, deg, 4);
      const intro = b < 2, outro = tb > dur - bar * 1.5;
      const mel = !intro && !outro && melOn(b) ? (b % 4 >= 2 ? motif2 : motif).filter((d) => d !== null).map((d) => nn(root + 24 + scale[d] - (P.horn ? 12 : 0))) : [];
      out.push({ t: tb, chord: chordName(ch), notes: mel });
    }
    return { key: NOTE[root % 12] + " " + SCALE_NAME[sname], bpm, bars: out };
  }

  const memo = new Map(), pending = new Map(), previews = new Map(), stages = new Map();
  /* keep at most MEMO_CAP full renders as object URLs; older ones are revoked (they reload from the disk cache).
     The playing track and the newest one are never evicted, and a revoke waits so a fading element can finish. */
  const MEMO_CAP = 6, PREVIEW_CAP = 10, STAGE_CAP = 3;
  const revokeLater = (p) => Promise.resolve(p).then((x) => x && x.url && setTimeout(() => URL.revokeObjectURL(x.url), 120000)).catch(() => {});
  function dropStage(id) { const s = stages.get(id); stages.delete(id); if (s) revokeLater(s); }
  function trimMemo(keep) {
    const cur = NV.player && NV.player.cur;
    for (const id of [...memo.keys()]) {
      if (memo.size <= MEMO_CAP) break;
      if (id === keep || id === cur) continue;
      const out = memo.get(id); memo.delete(id);
      setTimeout(() => URL.revokeObjectURL(out.url), 120000);
    }
    for (const id of [...previews.keys()]) {
      if (previews.size <= PREVIEW_CAP) break;
      if (id === keep || id === cur) continue;
      const p = previews.get(id); previews.delete(id);
      revokeLater(p);
    }
    for (const id of [...stages.keys()]) {
      if (stages.size <= STAGE_CAP) break;
      if (id === keep || id === cur) continue;
      dropStage(id);
    }
  }
  NV.synth = {
    ENGINE,
    score,
    speed: null, /* seconds of render per second of audio, measured on the first preview */
    get slow() { return FULL_SR < 24000; },
    cached(id) { return memo.get(id) || null; },
    stageFor(id) { return stages.get(id) || null; },
    /* schedule track seconds [from, to) on a realtime context; O maps track time to context time (ctx = t - O) */
    liveWindow(track, session, from, to) { const keep = SR; SR = 24000; try { return renderTrack(track, { from, to, fadeOut: to >= track.dur, live: session }); } finally { SR = keep; } },
    /* first 8 s (fade-in kept, no fade-out), memory cache only. On a slow device it also queues
       a longer 0–24 s segment so playback never runs dry while the full render finishes. */
    preview(track) {
      if (!previews.has(track.id)) {
        const p = schedule(async () => {
          const t0 = performance.now();
          const r = await renderAt(track, { from: 0, to: Math.min(8, track.dur), fadeOut: false, preview: true }, 24000);
          const ratio = (performance.now() - t0) / 1000 / Math.min(8, track.dur);
          NV.synth.speed = NV.synth.speed == null ? ratio : Math.min(NV.synth.speed * 0.5 + ratio * 0.5, ratio * 2);
          if (NV.synth.speed > 0.07) FULL_SR = 16000;
          const estFull = NV.synth.speed * (FULL_SR / 24000) * track.dur * 2;
          const key = track.id + "@" + ENGINE + (FULL_SR === 24000 ? "" : "@" + FULL_SR);
          if (estFull > 5 && track.dur > 16 && !memo.has(track.id) && !stages.has(track.id) && !(await NV.store.hasRender(key).catch(() => false))) {
            const L = Math.min(track.dur - 2, 26);
            const sp = schedule(() => renderAt(track, { from: 0, to: L, fadeOut: false, preview: true }, FULL_SR).then((x) => ({ url: URL.createObjectURL(x.blob), to: L, partial: true })), 0, () => !wanted(track.id, false));
            sp.catch(() => stages.delete(track.id));
            stages.set(track.id, sp);
            trimMemo(track.id);
          }
          return { blob: r.blob, peaks: null, url: URL.createObjectURL(r.blob), to: Math.min(8, track.dur) };
        }, 0, () => !wanted(track.id, false));
        p.catch(() => previews.delete(track.id));
        previews.set(track.id, p);
        trimMemo(track.id);
      }
      return previews.get(track.id);
    },
    get(track, opts = {}) {
      if (memo.has(track.id)) return Promise.resolve(memo.get(track.id));
      if (pending.has(track.id)) { const pp = pending.get(track.id); if (!opts.prefetch && pp.job && pp.job.prio > 1) { pp.job.prio = 1; pp.job.stale = null; } return pp; }
      const run = async () => {
        let rec = null;
        for (const sr of [FULL_SR, 24000]) {
          try { rec = await NV.store.getRender(track.id + "@" + ENGINE + (sr === 24000 ? "" : "@" + sr)); } catch (e) {}
          if (rec && rec.blob instanceof Blob) break; rec = null;
        }
        if (!rec) {
          NV.bus.emit("rendering", { id: track.id, on: true });
          const sr = FULL_SR;
          rec = await renderAt(track, {}, sr);
          NV.store.putRender(track.id + "@" + ENGINE + (sr === 24000 ? "" : "@" + sr), rec);
        }
        const out = { url: URL.createObjectURL(rec.blob), peaks: rec.peaks };
        memo.set(track.id, out); dropStage(track.id); trimMemo(track.id);
        NV.bus.emit("rendering", { id: track.id, on: false });
        return out;
      };
      const p = schedule(run, opts.prefetch ? 2 : 1, opts.keep ? null : () => !wanted(track.id, true)); /* keep: a download, which must finish even if this track is not playing */
      const job = p.job;
      const wrapped = p.catch((e) => { NV.bus.emit("rendering", { id: track.id, on: false }); throw e; }).finally(() => pending.delete(track.id));
      wrapped.job = job;
      pending.set(track.id, wrapped);
      return wrapped;
    },
  };
})();

} catch (e) { console.error('[NAVA] synth', e); (window.__navaFailed = window.__navaFailed || []).push('synth'); }
/* ---- js/player.js ---- */
try {
/* NAVA — AudioController: queue, shuffle/repeat, Web Audio graph (EQ, analyser), crossfade, speed, sleep timer, Media Session. */
(function () {
  const NV = (window.NV = window.NV || {});
  const bus = () => NV.bus;
  NV.track = (id) => (id && (NV.data.T[id] || NV.store.importMeta(id))) || null;

  const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const EQ_PRESETS = {
    Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Warm: [3, 2.5, 2, 1, 0, -0.5, -1, -1.5, -2, -2.5],
    Bass: [7, 6, 4.5, 2, 0, 0, 0, 0, 0, 0],
    Vocal: [-2, -2, -1, 1, 3, 4, 3.5, 1.5, 0, -1],
    Night: [2, 1.5, 1, 0, -0.5, -1, -2, -3, -4.5, -6],
    Classical: [3, 2, 1, 0, -1, -1, 0, 1.5, 2.5, 3],
  };

  function fisherYates(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* 2026-12-17 (PR load): one retry policy for every network read (audio checks, shards.json, Audius API).
     Only transient answers are retried (network error/timeout, 408, 429, 5xx), at most `tries` times, with truncated
     exponential backoff and jitter; a Retry-After of up to 8 s is honoured (Google Cloud retry strategy; MDN Retry-After). */
  NV.backoff = function (n, after) {
    const ra = after != null && after !== "" ? (isFinite(+after) ? +after * 1000 : Date.parse(after) - Date.now()) : NaN;
    if (isFinite(ra) && ra >= 0 && ra <= 8000) return ra + Math.random() * 250;
    return Math.min(4000, 600 * Math.pow(2, n)) * (0.5 + Math.random() * 0.5);
  };
  const TRANSIENT = (st) => st === 408 || st === 429 || st >= 500;
  NV.fetchRetry = async function (url, opts = {}, { tries = 3, timeout = 8000 } = {}) {
    for (let n = 0; ; n++) {
      const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), timeout);
      let res = null, err = null;
      try { res = await fetch(url, Object.assign({}, opts, { signal: ctl && ctl.signal })); } catch (e) { err = e; } finally { clearTimeout(to); }
      if (res && !TRANSIENT(res.status)) return res;
      if (n + 1 >= tries || navigator.onLine === false) { if (res) return res; throw err || new Error("Network error"); }
      if (res && res.status === 429 && NV.busyNote) NV.busyNote();
      await new Promise((r) => setTimeout(r, NV.backoff(n, res && res.headers.get("retry-after"))));
    }
  };
  /* calm one-line note while NAVA waits out a busy server (at most once a minute) */
  NV.busyNote = function () { const now = Date.now(); if (now - (NV._busyAt || 0) < 60000 || !NV.toast) return; NV._busyAt = now; NV.toast("The music server is busy for a moment — trying again for you…"); };

  function mkEl() {
    const el = new Audio();
    el.preload = "auto";
    el.crossOrigin = "anonymous";
    return el;
  }

  const P = {
    EQ_FREQS, EQ_PRESETS, fisherYates,
    els: [mkEl(), mkEl()], plain: null, el: null, spare: null,
    ac: null, graphOK: null, graphNote: "", eq: [], master: null, sleepGain: null, analyser: null, elGains: new Map(),
    cur: null, ctx: { label: "", href: "" }, ctxIds: [], order: [], idx: -1, upNext: [], autoList: [],
    shuffle: false, repeat: "off", state: "idle", token: 0, errors: {}, bad: new Set(), loadedId: null, pendingSeek: 0,
    session: null, xfading: false, sleep: null, preparing: null, objUrl: null, rendering: false,
  };
  P.el = P.els[0]; P.spare = P.els[1];

  /* ---------- mobile unlock: inside the first tap, start the audio engine and prime both players,
     so later play() calls (after a render finishes) are allowed on iOS / Android ---------- */
  const SILENT = "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==";
  const isPrime = (el) => el.getAttribute("src") === SILENT || (el._priming && !el.getAttribute("src"));
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
  P.unlock = function () {
    /* iOS: Web Audio alone counts as "ambient" sound and is muted by the silent switch; a looping silent <audio> keeps it in "playback" mode */
    try { if (!this.keeper) { const k = (this.keeper = new Audio()); k.src = SILENT; k.loop = true; k.setAttribute("playsinline", ""); k.volume = 0.01;
      const p = k.play(); if (p && p.then) p.then(() => { if (!this.live) k.pause(); }, () => {}); } } catch (e) {}
    this.ensureGraph();
    if (this.ac && this.ac.state !== "running") this.ac.resume().catch(() => {});
    if (this._unlocked) return;
    this._unlocked = true;
    this.els.forEach((el) => {
      if (el.getAttribute("src")) return;
      el._priming = true; el.src = SILENT;
      const done = () => { if (el.src === SILENT || el.getAttribute("src") === SILENT) { try { el.pause(); } catch (e) {} el.removeAttribute("src"); try { el.load(); } catch (e) {} } setTimeout(() => (el._priming = false), 600); };
      try { const p = el.play(); p && p.then ? p.then(done, done) : done(); } catch (e) { done(); }
    });
  };
  ["pointerdown", "touchend", "keydown"].forEach((ev) => document.addEventListener(ev, () => P.unlock(), { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && P.ac && P.ac.state !== "running" && P.isPlaying()) P.ac.resume().catch(() => {}); });

  /* ---------- Web Audio graph ---------- */
  P.ensureGraph = function () {
    if (this.graphOK !== null) { if (this.ac && this.ac.state !== "running" && this.ac.state !== "closed") this.ac.resume().catch(() => {}); return this.graphOK; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error("Web Audio is not supported here.");
      const ac = (this.ac = new AC());
      this.eq = EQ_FREQS.map((f, i) => {
        const b = ac.createBiquadFilter();
        b.type = i === 0 ? "lowshelf" : i === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
        b.frequency.value = f; b.Q.value = 1.1; b.gain.value = 0; return b;
      });
      for (let i = 0; i < this.eq.length - 1; i++) this.eq[i].connect(this.eq[i + 1]);
      this.master = ac.createGain(); this.sleepGain = ac.createGain();
      this.analyser = ac.createAnalyser(); this.analyser.fftSize = 2048; this.analyser.smoothingTimeConstant = 0.8;
      /* level: evens out quiet sources (NAVA sketches, old recordings) against your own files; a soft limiter after it stops peaks clipping */
      this.level = ac.createGain(); this.level.gain.value = 1;
      const lim = (this.limiter = ac.createDynamicsCompressor()); lim.threshold.value = -3; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.004; lim.release.value = 0.2;
      this.eq[this.eq.length - 1].connect(this.level); this.level.connect(this.master); this.master.connect(this.sleepGain); this.sleepGain.connect(lim); lim.connect(this.analyser); this.pauseGain = ac.createGain(); this.analyser.connect(this.pauseGain); this.pauseGain.connect(ac.destination);
      this.els.forEach((el) => {
        const src = ac.createMediaElementSource(el); const g = ac.createGain(); g.gain.value = el === this.el ? 1 : 0;
        src.connect(g); g.connect(this.eq[0]); this.elGains.set(el, g); el.volume = 1;
      });
      this.graphOK = true;
      this.applyEQ(NV.store.pref("eqGains"));
      this.applyVolume();
      if (this.cur) this.applyLevel(NV.track(this.cur));
      if (ac.state === "suspended") ac.resume().catch(() => {});
    } catch (e) {
      console.warn("Web Audio unavailable, plain playback", e);
      this.graphOK = false; this.graphNote = "Web Audio graph unavailable (" + (e.message || e) + "). Plain playback: EQ, visualiser and crossfade are off.";
      this.applyVolume();
    }
    return this.graphOK;
  };
  P.applyEQ = function (gains) {
    if (!this.eq.length || !Array.isArray(gains)) return;
    this.eq.forEach((band, i) => { const g = Math.max(-12, Math.min(12, +gains[i] || 0)); try { band.gain.setTargetAtTime(g, this.ac.currentTime, 0.02); } catch (e) { band.gain.value = g; } });
  };
  P.setEQ = function (gains, name) { NV.store.setPref("eqGains", gains); NV.store.setPref("eq", name || "Custom"); this.applyEQ(gains); };
  P.applyVolume = function () {
    const raw = +NV.store.pref("volume"), v = NV.store.pref("muted") ? 0 : Math.max(0, Math.min(1, isFinite(raw) ? raw : 0.8));
    if (this.graphOK && this.master) { this.master.gain.setTargetAtTime(v * v, this.ac.currentTime, 0.015); this.els.forEach((el) => { if (el.volume !== 1) el.volume = 1; }); }
    else { this.els.forEach((el) => (el.volume = v * v)); }
    if (this.plain) this.plain.volume = v * v;
    bus().emit("volume", { v: NV.store.pref("volume"), muted: NV.store.pref("muted") });
  };
  /* sketches render around -26 dBFS and many public-domain recordings are quieter still; lift them toward a typical file */
  const LEVEL = { gen: 2, classic: 1.4 };
  P.applyLevel = function (t) { if (!this.level || !t) return; const g = LEVEL[t.kind] || 1; try { this.level.gain.setTargetAtTime(g, this.ac.currentTime, 0.03); } catch (e) { this.level.gain.value = g; } };
  P.setVolume = function (v) { v = Math.max(0, Math.min(1, v)); NV.store.setPref("volume", v); if (v > 0) NV.store.setPref("muted", false); this.applyVolume(); };
  P.toggleMute = function () { NV.store.setPref("muted", !NV.store.pref("muted")); this.applyVolume(); };

  /* ---------- sources ---------- */
  P.sourceFor = async function (t) {
    if (t.kind === "classic") { const r = this._aud && this._aud.get(t.src); return { url: r && Date.now() - r.at < AUD_TTL ? r.url : t.src }; }
    if (t.kind === "gen") { const r = await NV.synth.get(t); return { url: r.url, peaks: r.peaks }; }
    if (t.kind === "import") {
      const blob = await NV.store.getBlob(t.id);
      if (!blob) throw new Error("The imported file is missing from this device.");
      return { url: URL.createObjectURL(blob), obj: true, peaks: t.peaks };
    }
    throw new Error("Unknown track");
  };
  P.peaks = function (id) {
    const t = NV.track(id); if (!t) return null;
    if (t.kind === "gen") { const c = NV.synth.cached(id); return c && c.peaks; }
    return t.peaks || null;
  };

  /* 2026-12-17 (PR load): an Audius stream address answers with two redirects (api.audius.co -> content node -> storage),
     ~1.9 s before the first byte here. The API can return the content-node address as JSON instead (no_redirect=true,
     Audius API spec), so the NEXT Audius track is resolved while the current one plays and starts one hop sooner.
     The resolved address is used for 4 minutes; after that, or when it fails, the normal address is used. */
  const AUD_TTL = 240000, AUD_RE = /^https:\/\/api\.audius\.co\/v1\/tracks\/[^/?]+\/stream/;
  P.resolveAudius = function (t) {
    if (!t || !AUD_RE.test(t.src || "")) return Promise.resolve(null);
    const m = (this._aud = this._aud || new Map()), hit = m.get(t.src);
    if (hit && Date.now() - hit.at < AUD_TTL) return Promise.resolve(hit.url);
    const fl = (this._audP = this._audP || new Map()); if (fl.has(t.src)) return fl.get(t.src);
    const q = NV.fetchRetry(t.src + "&no_redirect=true", { credentials: "omit" }, { tries: 2, timeout: 5000 })
      .then((r) => (r.ok ? r.json() : null)).then((j) => { const u = j && typeof j.data === "string" && /^https:\/\//.test(j.data) ? j.data : null; if (u) m.set(t.src, { url: u, at: Date.now() }); return u; })
      .catch(() => null).then((u) => { fl.delete(t.src); return u; });
    fl.set(t.src, q); return q;
  };
  /* 2026-12-17 (PR load): warm the NEXT track only (never more): once the current one has data to play, the spare element
     loads the next track's metadata (preload="metadata", MDN) so "next" starts from a warm connection and parsed header.
     Skipped with Data Saver or on 2G (navigator.connection.saveData / effectiveType). load() swaps the elements when the
     next track is the warmed one, so the same audio is never fetched twice. */
  const lowData = () => { const c = navigator.connection; return !!(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""))); };
  P.preloadNext = function (tries = 0) {
    const token = this.token, cur = this.cur;
    clearTimeout(this._preT);
    this._preT = setTimeout(async () => {
      if (token !== this.token || cur !== this.cur || lowData() || this.xfading || this._xf || this.previewing) return;
      const el = this.el;
      if (!el || el.readyState < 3) { if (tries < 5) this.preloadNext(tries + 1); return; }
      const id = this.nextId(true), t = NV.track(id);
      if (!t || id === cur || t.kind !== "classic" || !/^https:/.test(t.src || "") || this.bad.has(id) || (t.cat === "open" && NOCORS.test(t.src))) return;
      if (NV.store.pref("crossfade") > 0) return; /* crossfade loads the spare itself */
      await this.resolveAudius(t);
      if (token !== this.token || cur !== this.cur) return;
      const url = (await this.sourceFor(t)).url, sp = this.usingPlain ? this.els[1] : this.spare;
      if (!sp || sp === this.el || sp.getAttribute("src") === url) return;
      sp.preload = "metadata"; sp.crossOrigin = "anonymous"; sp.src = url;
      this._pre = { id, url, el: sp };
    }, tries ? 3000 : 2500);
  };

  /* ---------- session logging ---------- */
  P.startSession = function (id) {
    setTimeout(() => this.checkAhead(), 2500); this.session = { id, at: Date.now(), secs: 0, last: null }; };
  P.endSession = function (reason) {
    const s = this.session; this.session = null;
    if (s) NV.store._raw.del("queue", "pendingSession");
    if (!s || s.secs < 1.5) return;
    const t = NV.track(s.id); const dur = this.durationOf(s.id) || (t && t.dur) || 0;
    const done = reason === "ended" || (dur && s.secs >= dur * 0.9);
    NV.store.addHistory({ id: s.id, at: s.at, secs: Math.round(s.secs), dur: Math.round(dur), pos: Math.round(s.last || 0), done: !!done, skip: !done && reason === "skip" && s.secs < 30 });
  };
  /* Snapshot of the running session, so listening is not lost when the tab is closed or killed; boot turns a leftover snapshot into a history entry. */
  P.snapshotSession = function () {
    const s = this.session; if (!s || s.secs < 1.5) return;
    const t = NV.track(s.id); const dur = this.durationOf(s.id) || (t && t.dur) || 0;
    NV.store._raw.put("queue", "pendingSession", { id: s.id, at: s.at, secs: Math.round(s.secs), dur: Math.round(dur), pos: Math.round(s.last || 0) });
  };
  P.durationOf = function (id) {
    const t = NV.track(id); if (!t) return 0;
    if (t.dur) return t.dur;
    const d = NV.store.pref("durs"); return d[id] || 0;
  };

  /* ---------- loading ---------- */
  P.load = async function (id, { play = true, at = 0, el, _ac } = {}) {
    const t = NV.track(id);
    if (!t) return;
    /* track change while audio is coming out: 12 ms anti-click dip first (see antiClick) */
    if (!el && !_ac && this.viaGraph() && !this.xfading && this.el && !this.el.paused && !document.hidden) { const o = { play, at, _ac: true }; this.antiClick(() => this.load(id, o), true); return; }
    if (!el && this._xf) this.cutCrossfade();
    if (!el) this.cancelFade(true);
    const token = ++this.token;
    if (!el) this.restoreAt = at || 0;
    let target = el || this.el;
    if (!el) { this.liveStop(); this.liveId = null; this.endSession("skip"); this.cur = id; this._switching = true; try { if (!this.xfading) { this.el.pause(); if (this.plain && this.el !== this.plain) this.plain.pause(); } } catch (e) {} }
    delete this.errors[id];
    if (!el && this._altIdx) delete this._altIdx[id];
    if (!el && this._retry) delete this._retry[id];   /* a fresh start tries the main copy again */
    this.applyLevel(t);
    this.setState(t.kind === "gen" && !NV.synth.cached(id) ? "rendering" : "loading");
    bus().emit("track", id);
    this.updateSession(t);
    this.persist();
    /* generative track not rendered yet: play it live through Web Audio at once, swap to the rendered file when it is ready */
    if (t.kind === "gen" && !el && !NV.synth.cached(id) && NV.synth.liveWindow && /[?&#]live=1/.test(location.href) && this.ensureGraph()) {
      this.previewing = null; this.seekWait = null; this.loadedId = null; this.pendingSeek = 0;
      this.liveId = id; this.liveAt = Math.min(at || 0, Math.max(0, t.dur - 1));
      this.startSession(id);
      if (play) this.liveStart(this.liveAt); else this.setState("paused");
      /* rendering in the background competes with live audio for the CPU, so only do it when a feature needs the file */
      if (NV.store.pref("speed") !== 1 || NV.store.pref("crossfade") > 0) this.liveRender();
      return;
    }
    let src, fullP = null;
    if (!el) { this.previewing = null; this.previewEnded = false; this.seekWait = null; this.previewTo = 0; }
    if (t.kind === "gen" && !el && !NV.synth.cached(id) && NV.synth.preview && (at || 0) < 7) {
      /* preview + full in parallel; play the preview first, swap to the full render when ready */
      fullP = NV.synth.get(t); fullP.catch(() => {});
      let pv = null;
      try { pv = await Promise.race([NV.synth.preview(t), fullP.then(() => null)]); } catch (e) { pv = null; }
      if (token !== this.token) return;
      if (pv && !NV.synth.cached(id)) src = { url: pv.url, preview: true, to: pv.to || 8 };
    }
    if (!src) {
      try { src = await this.sourceFor(t); }
      catch (e) { if (token === this.token) this.fail(id, e.message || "Could not prepare audio."); return; }
    }
    if (token !== this.token && !el) { if (src.obj) URL.revokeObjectURL(src.url); return; }
    if (this.usingPlain && !el) { try { this.plain.pause(); } catch (e) {} this.el = this.els[0]; this.spare = this.els[1]; this.usingPlain = false;
      if (this.graphOK) { this.elGains.get(this.el).gain.value = 1; this.elGains.get(this.spare).gain.value = 0; } }
    if (!el && this.objUrl) { URL.revokeObjectURL(this.objUrl); this.objUrl = null; }
    if (src.obj && !el) this.objUrl = src.url;
    if (!el) target = this.el;
    let reuse = false;
    const pre = this._pre; if (!el) this._pre = null;
    if (!el && pre && pre.id === id && pre.url === src.url && pre.el === this.spare && this.spare !== this.el && this.spare.getAttribute("src") === src.url && !this.spare.error) {
      const a = this.el, b = this.spare; try { a.pause(); } catch (e) {}
      this.el = b; this.spare = a; target = b; reuse = true; b.preload = "auto";
      if (this.graphOK) { const now = this.ac.currentTime; [[b, 1], [a, 0]].forEach(([x, v]) => { const g = this.elGains.get(x).gain; try { g.cancelScheduledValues(0); g.setValueAtTime(v, now); } catch (e) { g.value = v; } }); }
    }
    /* 2026-12-13: hosts that send no CORS header (GitHub Releases copies, Jamendo) play on the plain element at once,
       instead of failing through the Web Audio graph first (that failure made the first tap look dead) */
    if (!el && t.cat === "open" && NOCORS.test(src.url)) { this.startSession(id); this.playPlain(id, src.url, at || 0, play); return; }
    if (!reuse) { target.crossOrigin = "anonymous"; target.src = src.url; }
    target.playbackRate = NV.store.pref("speed"); setPitch(target);
    this.loadedId = id;
    this.pendingSeek = at || 0;
    if (src.peaks) bus().emit("peaks", id);
    if (!el) this.startSession(id);
    if (src.preview) {
      this.previewing = id; this.previewTo = src.to;
      const stage = NV.synth.stageFor && NV.synth.stageFor(id);
      if (stage) stage.then((r) => this.swapFull(id, r, token), () => {});
      fullP.then((r) => this.swapFull(id, r, token), (e) => { if (token === this.token) { this.previewing = null; this.fail(id, e.message || "Could not prepare audio."); } });
    }
    if (play) { this.playEl(target); if (!el) this.watchStart(id, token); }
    else this.setState("paused");
  };
  /* 2026-12-17 (PR load): a stream that neither plays nor errors (a server holding the connection) counts as failed after
     12 s with no data at all; a hung copy is not retried (that would only wait again): its alternates, then the skip, run */
  P.watchStart = function (id, token) {
    clearTimeout(this._wd);
    this._wd = setTimeout(() => {
      const el = this.el;
      if (token !== this.token || this.cur !== id || !el || el.readyState >= 2 || !(this.state === "loading" || this.state === "buffering")) return;
      this.fail(id, "Network error — check your connection (Wikimedia may also be rate-limiting).", -1);
    }, 12000);
  };
  /* ---------- live synthesis (generative tracks before their render is ready) ---------- */
  P.liveStart = function (at) {
    const t = NV.track(this.liveId); const ac = this.ac;
    if (!t || !ac || !this.graphOK) return false;
    if (ac.state !== "running") ac.resume().catch(() => {});
    this.liveStop();
    at = Math.max(0, Math.min(at || 0, t.dur - 0.5));
    const out = ac.createGain(); out.gain.value = 1; out.connect(this.eq[0]);
    const base = ac.currentTime + 0.12;
    const L = (this.live = { id: t.id, from: at, base, out, srcs: [], builtTo: at, O: at - base, timer: null, first: true });
    const build = () => {
      if (this.live !== L) return;
      const horizon = Math.min(t.dur, this.time() + 12);
      let guard = 0;
      while (L.builtTo < horizon - 0.01 && guard++ < 4) {
        const a = L.builtTo, b = Math.min(t.dur, a + 6);
        try { L.lv = L.lv || { ctx: ac, out, O: L.O }; L.lv.first = L.first; const r = NV.synth.liveWindow(t, L.lv, a, b); r.then((x) => { if (this.live === L) L.srcs.push(...x.srcs); else x.srcs.forEach((n) => { try { n.stop(); } catch (e) {} }); }, () => {}); } catch (e) { console.warn("live synth", e); }
        L.first = false; L.builtTo = b;
      }
    };
    build();
    const wall0 = performance.now(), ac0 = ac.currentTime;
    L.timer = setInterval(() => {
      if (this.live !== L) return;
      /* watchdog: if the audio clock is not moving (no output device, or the system holds the engine), fall back to the rendered file */
      if (!L.clockOK) { const w = (performance.now() - wall0) / 1000, a = ac.currentTime - ac0;
        if (a > 0.3) L.clockOK = true; else if (w > 1.5 && ac.state !== "running") ac.resume().catch(() => {}); if (!L.clockOK && w > 3) { L.clockOK = true; this.liveRender(); } }
      build(); this.tick();
      if (this.time() >= t.dur - 0.05) { this.liveStop(); this.liveAt = 0; this.endSession("ended"); this.onEnded(); }
    }, 250);
    this.liveAt = at;
    try { this.keeper && this.keeper.play().catch(() => {}); } catch (e) {}
    this.setState("playing"); bus().emit("time", at);
    return true;
  };
  P.liveRender = function () {
    const id = this.liveId, t = NV.track(id), token = this.token;
    if (!t || this._liveRendering === token) return;
    this._liveRendering = token;
    NV.synth.get(t).then((r) => this.liveSwap(id, r, token), () => {});
  };
  const liveMode = () => /[?&#]live=1/.test(location.href) && !!(NV.synth && NV.synth.liveWindow && P.graphOK) && !(NV.store.pref("crossfade") > 0);
  P.liveStop = function () {
    const L = this.live; if (!L) return;
    this.live = null; clearInterval(L.timer);
    try { this.keeper && this.keeper.pause(); } catch (e) {}
    try { L.out.gain.setTargetAtTime(0, this.ac.currentTime, 0.012); } catch (e) {}
    setTimeout(() => { L.srcs.forEach((n) => { try { n.stop(); } catch (e) {} }); try { L.out.disconnect(); } catch (e) {} }, 90);
  };
  P.liveSwap = function (id, r, token) {
    if (token !== this.token || this.liveId !== id || this.cur !== id) return;
    const el = this.el, playing = !!this.live;
    el.src = r.url; el.playbackRate = NV.store.pref("speed"); setPitch(el);
    this.loadedId = id;
    if (r.peaks) bus().emit("peaks", id);
    if (!playing) { this.pendingSeek = this.liveAt || 0; this.liveId = null; return; }
    this.pendingSeek = this.time() + 0.1;
    const p = el.play();
    const done = () => { if (this.liveId === id && this.cur === id) { this.liveStop(); this.liveId = null; } };
    if (p && p.then) p.then(done, () => { /* keep the live version playing until the end of the track */ this.loadedId = null; });
    else done();
  };

  /* full render arrived while the 8 s preview plays: swap in place, keep position */
  P.swapFull = function (id, r, token) {
    if (token !== this.token || this.previewing !== id || this.cur !== id) return;
    if (r.partial && r.to <= (this.previewTo || 0)) return;
    const el = this.el;
    const sw = this.seekWait;
    const wasPlaying = sw ? sw.play : (!el.paused && !el.ended) || this.previewEnded;
    const at = sw ? sw.s : el.currentTime || 0;
    if (r.partial && at > r.to - 0.4) return; /* still beyond this segment: keep waiting for the next one */
    this.seekWait = null;
    if (r.partial) this.previewTo = r.to; else { this.previewing = null; this.previewTo = 0; }
    this.previewEnded = false;
    el.src = r.url;
    el.playbackRate = NV.store.pref("speed"); setPitch(el);
    this.loadedId = id;
    this.pendingSeek = at;
    if (this.session) this.session.last = at;
    if (r.peaks) bus().emit("peaks", id);
    if (wasPlaying) this.playEl(el);
    else this.setState("paused");
  };
  /* when a gen track starts playing, pre-render the next gen track after 3 s */
  P.prerenderNext = function () {
    const cur = NV.track(this.cur), key = this.token + ":" + this.cur;
    if (!cur || cur.kind !== "gen" || this._preKey === key) return;
    this._preKey = key;
    const token = this.token, curId = this.cur;
    setTimeout(() => {
      const run = () => {
        if (token !== this.token || curId !== this.cur) return;
        const n = NV.track(this.nextId(true));
        if (!n || n.kind !== "gen" || n.id === this.cur || NV.synth.cached(n.id) || liveMode()) return;
        NV.synth.get(cur).catch(() => {}).then(() => { if (token === this.token && !NV.synth.cached(n.id)) NV.synth.get(n, { prefetch: true }).catch(() => {}); });
      };
      if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 2000 }); else run();
    }, 3000);
  };
  function setPitch(el) { el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true; }

  P.playEl = function (el) {
    this.ensureGraph();
    const p = el.play();
    if (p && p.catch) p.catch((e) => {
      if (e && e.name === "AbortError") return;
      if (e && e.name === "NotAllowedError") { this.setState("paused"); if (!this._naToast && NV.toast) { this._naToast = 1; NV.toast("Tap play to start the sound"); } return; }
      this.fail(this.cur, "Playback failed: " + (e.message || e.name));
    });
  };

  /* 2026-12-12: raw browser error text ("Failed to fetch", "The element has no supported sources.") becomes one of NAVA's own
     plain sentences, so every error reads clearly and in the chosen language */
  const KNOWN_ERR = /^(The imported file is missing from this device\.|Unknown track|Could not prepare audio\.|Playback aborted\.|Network error — .*|The audio could not be decoded\.|This source is unavailable or blocked\.|Audio error\.|The browser couldn't play this audio\.|The connection was interrupted\.|Playback was interrupted\. Press play again\.|Tap play to start the sound\.|OfflineAudioContext is not available in this browser\.|Couldn't save .*)$/;
  function niceErr(m) {
    m = String(m || "").replace(/^Playback failed: /, "").trim();
    if (KNOWN_ERR.test(m)) return m;
    if (/fetch|network|NetworkError|Load failed|ERR_|offline|connection/i.test(m)) return navigator.onLine === false ? "The connection was interrupted." : "Network error — check your connection (Wikimedia may also be rate-limiting).";
    if (/interrupted|abort/i.test(m)) return "Playback was interrupted. Press play again.";
    if (/NotAllowed|user didn't interact|gesture/i.test(m)) return "Tap play to start the sound.";
    if (/decode|EncodingError/i.test(m)) return "The audio could not be decoded.";
    if (/supported source|no supported|NotSupported|MEDIA_ERR_SRC|format/i.test(m)) return "This source is unavailable or blocked.";
    return "The browser couldn't play this audio.";
  }
  NV.niceErr = niceErr;
  const NOCORS = /github\.com\/[^/]+\/[^/]+\/releases\/download\/|storage\.jamendo\.com/;
  P.playPlain = function (id, url, at, play) {
    if (!this.plain) { this.plain = new Audio(); this.plain.preload = "auto"; bindEl(this.plain); }
    try { if (this.el !== this.plain) this.el.pause(); } catch (e) {}
    this.el = this.plain; this.usingPlain = true; this.loadedId = id;
    this.plain.src = url; this.plain.playbackRate = NV.store.pref("speed"); setPitch(this.plain); this.applyVolume();
    this.pendingSeek = at || 0;
    this.graphNote = "This recording is playing without the Web Audio graph (the server refused a CORS request), so EQ and the visualiser are paused for it.";
    bus().emit("plain", id);
    if (play === false) { this.setState("paused"); return; }
    this.plain.play().catch(plainRefused); this.watchStart(id, this.token);
  };
  /* 2026-12-17 (Drift review): a plain-element retry whose play() is refused. Only a blocked autoplay means "paused";
     a dead source also fires the element's error event, which tries the next copy or fails the track and skips on.
     Before, this catch set "paused" after fail() had set "error", which cancelled the skip, so Drift stopped on a
     dead stream instead of moving on. */
  function plainRefused(e) { if (e && e.name === "NotAllowedError") P.setState("paused"); }
  /* 2026-12-17 (PR load): what a failed stream's server says. Only hosts that answer scripted requests (NAVA shards on
     github.io, Audius and its storage) are asked; the rest go straight to their alternates. */
  const ASKABLE = /^https:\/\/([a-z0-9-]+\.github\.io|api\.audius\.co|[a-z0-9-]+\.audius\.co|[^/]+\.r2\.cloudflarestorage\.com)\//;
  function askServer(url) {
    const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 5000);
    return fetch(url, { headers: { Range: "bytes=0-1" }, credentials: "omit", cache: "no-store", signal: ctl.signal })
      .then((r) => { clearTimeout(to); try { ctl.abort(); } catch (e) {} return { retry: r.status === 408 || r.status === 429 || r.status >= 500 || r.ok, busy: r.status === 429 || r.status === 503, after: r.headers.get("retry-after") }; },
        () => { clearTimeout(to); return { retry: navigator.onLine !== false, busy: false, after: null }; });
  }
  P.fail = function (id, msg, code) {
    msg = navigator.onLine === false ? "The connection was interrupted." : niceErr(msg);
    const t = NV.track(id);
    clearTimeout(this._wd);
    /* transient failure (network error, busy or rate-limited server): at most 2 more tries of the same copy, backing off
       with jitter, before the alternates and the skip below */
    const url = (this.el && this.el.getAttribute("src")) || (t && t.src) || "";
    if (t && (code === 2 || code === 4) && !this.usingPlain && ASKABLE.test(url) && navigator.onLine !== false) {
      const r = (this._retry = this._retry || {}), n = r[id] || 0;
      if (n < 2) {
        r[id] = n + 1;
        const token = this.token, el = this.el, at = (el && el.currentTime) || this.pendingSeek || 0;
        this.setState("buffering");
        askServer(url).then((a) => {
          if (token !== this.token || this.cur !== id) return;
          if (!a.retry) { r[id] = 9; this.fail(id, msg, code); return; }
          if (a.busy) NV.busyNote();
          setTimeout(() => {
            if (token !== this.token || this.cur !== id || this.el !== el) return;
            /* a resolved Audius address may have expired: retry through the API address */
            const again = this._aud && AUD_RE.test(t.src) && url !== t.src ? (this._aud.delete(t.src), t.src) : url;
            el.src = again; this.pendingSeek = at; this.playEl(el); this.watchStart(id, token);
          }, NV.backoff(n, a.after));
        });
        return;
      }
    }
    /* 2026-12-16: a track mirrored on a NAVA audio shard keeps its other copies in t.alt (Releases copy, the source's
       own stream, Wikimedia Commons): when one does not play, the next one is tried before the track counts as failed */
    if (t && t.alt && t.alt.length && navigator.onLine !== false) {
      const k = (this._altIdx = this._altIdx || {})[id] || 0;
      if (k < t.alt.length) {
        this._altIdx[id] = k + 1;
        const at = (this.el && this.el.currentTime) || this.pendingSeek || 0;
        this._plainTried = id;
        this.playPlain(id, t.alt[k], at, true);
        return;
      }
    }
    // Classic and catalogue (e.g. Audius content nodes that drop CORS): retry once on a plain element outside the graph
    // (no EQ/visualiser), so the first tap plays instead of needing a second one
    if (t && (t.kind === "classic" || t.cat === "open") && t.src && !this.usingPlain && this._plainTried !== id && navigator.onLine !== false) {
      this._plainTried = id;
      if (!this.plain) { this.plain = new Audio(); this.plain.preload = "auto"; bindEl(this.plain); }
      const at = this.el.currentTime || 0;
      try { this.el.pause(); } catch (e) {}
      this.el = this.plain; this.usingPlain = true; this.loadedId = id;
      this.plain.src = t.src; this.plain.playbackRate = NV.store.pref("speed"); setPitch(this.plain); this.applyVolume();
      this.pendingSeek = at;
      this.graphNote = "This recording is playing without the Web Audio graph (the server refused a CORS request), so EQ and the visualiser are paused for it.";
      bus().emit("plain", id);
      this.plain.play().catch(plainRefused); this.watchStart(id, this.token);
      return;
    }
    this.errors[id] = msg;
    this.bad.add(id); /* never offered again by Autoplay/Drift this session */
    this.setState("error");
    bus().emit("trackerror", { id, msg });
    const token = this.token;
    if (this.nextId(true)) setTimeout(() => { if (token === this.token && this.state === "error") this.next(false); }, 1500);
  };

  /* element events (both elements) */
  function bindEl(el) {
    el.addEventListener("loadedmetadata", () => {
      if (el !== P.el) return;
      const id = P.loadedId, t = NV.track(id);
      if (t && !t.dur && isFinite(el.duration)) { const d = NV.store.pref("durs"); if (!d[id]) { d[id] = Math.round(el.duration); NV.store.setPref("durs", d); bus().emit("dur", id); } }
      if (P.pendingSeek) { try { el.currentTime = P.pendingSeek; } catch (e) {} P.pendingSeek = 0; }
    });
    el.addEventListener("playing", () => { if (isPrime(el)) return; if (P.graphOK && P.elGains.has(el) && el.volume !== 1) el.volume = 1; if (el === P.el) { clearTimeout(P._wd); P._switching = false; P.setState("playing"); P.prerenderNext(); P.preloadNext(); } });
    el.addEventListener("waiting", () => { if (isPrime(el)) return; if (el === P.el && !el.paused) P.setState("buffering"); });
    el.addEventListener("pause", () => { if (isPrime(el)) return; if (el === P.el && P.state !== "error" && !P.xfading && !P.seekWait && !(P._switching && (P.state === "loading" || P.state === "rendering"))) P.setState("paused"); });
    el.addEventListener("timeupdate", () => { if (el === P.el) P.tick(); });
    el.addEventListener("ended", () => { if (isPrime(el)) return;
      if (el === P.el && P.previewing && P.previewing === P.cur) { P.previewEnded = true; P.setState("buffering"); return; }
      if (el === P.el && !P.xfading) { P.endSession("ended"); P.onEnded(); } });
    el.addEventListener("error", () => {
      if (isPrime(el)) return;
      if (el !== P.el || !el.getAttribute("src") && !el.src) return;
      const code = el.error ? el.error.code : 0;
      const msg = { 1: "Playback aborted.", 2: "Network error — check your connection (Wikimedia may also be rate-limiting).", 3: "The audio could not be decoded.", 4: "This source is unavailable or blocked." }[code] || "Audio error.";
      P.fail(P.cur, msg, code);
    });
  }
  P.els.forEach(bindEl);

  P.setState = function (s) { if (this.state === s) return; this.state = s; try { if (this.keeper) { if (s === "playing") this.keeper.play().catch(() => {}); else if (s === "paused" || s === "error" || s === "idle") this.keeper.pause(); } } catch (e) {} bus().emit("state", s); this.updatePosState(); };
  P.isPlaying = function () { return this.state === "playing" || this.state === "buffering"; };
  P.time = function () {
    if (this.liveId && this.liveId === this.cur) return this.live ? this.live.from + Math.max(0, this.ac.currentTime - this.live.base) : this.liveAt || 0;
    if (this.seekWait) return this.seekWait.s;
    if (this._fade && this._fade.out) return this._fade.at;
    /* restored or still loading: report the saved position, not 0, so it survives a reload and an early save */
    if (this.cur && this.loadedId !== this.cur && this.restoreAt) return this.restoreAt;
    if (this.pendingSeek && this.loadedId === this.cur && this.el.readyState < 1) return this.pendingSeek;
    return this.el.currentTime || 0; };
  P.duration = function () { if (this.liveId && this.liveId === this.cur) return this.durationOf(this.cur); if (this.previewing && this.previewing === this.cur) return this.durationOf(this.cur); const d = this.el.duration; return isFinite(d) && d > 0 && this.loadedId === this.cur ? d : this.durationOf(this.cur); };

  let lastPersist = 0;
  P.tick = function () {
    const now = this.time();
    if (this.session && this.isPlaying()) {
      if (this.session.last != null) { const d = now - this.session.last; if (d > 0 && d < 2) this.session.secs += d / (this.el.playbackRate || 1); }
      this.session.last = now;
    }
    bus().emit("time", now);
    const dur = this.duration(), rem = dur - now;
    if (dur && rem < 20 && !this.preparing) this.prepareNext();
    const cf = NV.store.pref("crossfade");
    if (cf > 0 && this.graphOK && !this.liveId && !this.xfading && this.repeat !== "one" && dur > cf * 2 && rem <= cf && rem > 0.3 && this.isPlaying()) this.crossfade(cf);
    if (Date.now() - lastPersist > 5000) { lastPersist = Date.now(); this.persist(); this.snapshotSession(); }
  };

  window.addEventListener("pagehide", () => P.snapshotSession());
  document.addEventListener("visibilitychange", () => { if (document.hidden) P.snapshotSession(); });

  /* drop a track whose stream failed its check from everything still to play */
  P.dropBad = function (id) {
    this.bad.add(id);
    const i = this.order.indexOf(id);
    if (i > this.idx) this.order.splice(i, 1);
    this.upNext = this.upNext.filter((x) => x !== id);
    this.autoList = (this.autoList || []).filter((x) => x !== id);
    bus().emit("queue");
  };
  /* check the next open tracks in the background so a dead stream is removed
     before its turn, never in the middle of listening */
  P.checkAhead = function () {
    if (!NV.probeTrack) return;
    const ids = [...this.upNext, ...this.order.slice(this.idx + 1), ...(this.autoList || [])].slice(0, 3);
    ids.forEach((id) => NV.probeTrack(id).then((ok) => { if (!ok) { this.dropBad(id); if (this.preparing === id) this.prepareNext(); } }));
  };
  P.prepareNext = function () {
    this.checkAhead();
    const id = this.nextId(true); this.preparing = id || "none";
    const t = NV.track(id);
    if (t && t.kind === "gen" && !liveMode()) NV.synth.get(t, { prefetch: true }).catch(() => {});
  };

  P.crossfade = async function (cf) {
    const id = this.nextId(true); const t = NV.track(id);
    if (this.usingPlain || !t || (t.kind === "gen" && !NV.synth.cached(id)) || t.kind === "import") return;
    this.xfading = true;
    const old = this.el, nu = this.spare;
    const src = t.kind === "classic" ? t.src : NV.synth.cached(id).url;
    if (nu.getAttribute("src") !== src) nu.src = src; nu.preload = "auto"; this._pre = null; nu.playbackRate = NV.store.pref("speed"); setPitch(nu);
    const g0 = this.elGains.get(old), g1 = this.elGains.get(nu);
    /* 2026-12-17 (PR motion): the incoming track stays silent until it really plays, then both gains move together
       on an equal-power curve (sin/cos: the summed loudness of two different songs stays level, where the old linear
       ramps dipped by ~3 dB halfway). Before, the ramps were scheduled before play() resolved, so a stream that took
       a second to start came in already half-way up while the outgoing song was fading for nothing. The fade is
       never longer than what is left of the outgoing song. */
    g1.gain.cancelScheduledValues(0); g1.gain.setValueAtTime(0, this.ac.currentTime);
    try { await nu.play(); } catch (e) { this.xfading = false; this._xfNext = false; g0.gain.cancelScheduledValues(0); g0.gain.setValueAtTime(1, this.ac.currentTime); return; }
    { const now = this.ac.currentTime, left = (old.duration || 0) - (old.currentTime || 0), len = Math.max(0.3, Math.min(cf, isFinite(left) && left > 0 ? left : cf));
      const n = Math.max(2, Math.ceil(len * 100)), up = new Float32Array(n), down = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * Math.PI / 2; up[i] = Math.sin(x); down[i] = Math.cos(x); }
      down[n - 1] = 0; up[n - 1] = 1;
      try { g1.gain.cancelScheduledValues(0); g1.gain.setValueCurveAtTime(up, now, len); g0.gain.cancelScheduledValues(0); g0.gain.setValueCurveAtTime(down, now, len); }
      catch (e) { g1.gain.setValueAtTime(0, now); g1.gain.linearRampToValueAtTime(1, now + len); g0.gain.setValueAtTime(1, now); g0.gain.linearRampToValueAtTime(0, now + len); }
      cf = len; }
    this.endSession("ended");
    this.advance(true, true);
    this.el = nu; this.spare = old; this.loadedId = this.cur;
    this.startSession(this.cur);
    this.setState("playing");
    const fin = () => { clearTimeout(this._xf && this._xf.timer); old.pause(); try { g0.gain.cancelScheduledValues(0); g0.gain.setValueAtTime(0, this.ac.currentTime); } catch (e) {} /* a curve still running would make later gain writes throw */
      this.xfading = false; this.preparing = null; this._xf = null; };
    this._xf = { fin, g1, timer: setTimeout(fin, cf * 1000 + 100) };
    /* Next pressed while the fade was starting: honour it now */
    if (this._xfNext) { this._xfNext = false; this.next(); }
  };
  /* end a running crossfade at once: the incoming track takes full volume */
  P.cutCrossfade = function () {
    if (!this._xf) return;
    const { fin, g1 } = this._xf;
    try { const now = this.ac.currentTime; g1.gain.cancelScheduledValues(0); g1.gain.setValueAtTime(1, now); } catch (e) {}
    fin();
  };

  /* ---------- queue logic ---------- */
  P.nextId = function (auto) {
    if (auto && this.repeat === "one") return this.cur;
    if (this.upNext.length) return this.upNext[0];
    if (this.idx + 1 < this.order.length) return this.order[this.idx + 1];
    if (this.repeat === "all" && this.order.length) return this.order[0];
    if (NV.store.pref("autoplay")) { this.fillAuto(); return this.autoList[0] || null; }
    return null;
  };
  P.fillAuto = function () {
    if (this.autoList.length || !NV.recommend) return;
    try { this.autoList = NV.recommend.autoplay(this.cur, [...this.order, ...this.upNext], 10); } catch (e) { this.autoList = []; }
    bus().emit("queue");
  };
  /* move pointer to next track; returns id or null. noLoad: used by crossfade */
  P.advance = function (auto, noLoad) {
    this.preparing = null;
    let id = null;
    if (this.upNext.length) { id = this.upNext.shift(); this.fromQ = true; }
    else if (this.idx + 1 < this.order.length) { this.idx++; id = this.order[this.idx]; this.fromQ = false; }
    else if (this.repeat === "all" && this.order.length) {
      if (this.shuffle) { const last = this.order[this.order.length - 1]; this.order = fisherYates(this.order.slice()); if (this.order.length > 1 && this.order[0] === last) { const j = 1 + Math.floor(Math.random() * (this.order.length - 1)); [this.order[0], this.order[j]] = [this.order[j], this.order[0]]; } }
      this.idx = 0; id = this.order[0]; this.fromQ = false;
    } else if (NV.store.pref("autoplay")) {
      this.fillAuto();
      id = this.autoList.shift() || null;
      if (id) { this.order.push(id); this.idx = this.order.length - 1; this.fromQ = false; if (this.ctx.label.indexOf("Autoplay") < 0 && !/^Drift/.test(this.ctx.label)) this.ctx = { label: "Autoplay · " + (this.ctx.label || "NAVA"), href: this.ctx.href }; }
    }
    if (!id) return null;
    this.cur = id; bus().emit("queue");
    if (!noLoad) this.load(id, { play: true });
    else { bus().emit("track", id); this.updateSession(NV.track(id)); this.persist(); }
    return id;
  };
  P.onEnded = function () {
    if (this.sleep && this.sleep.end) { this.cancelSleep(); this.setState("paused"); NV.toast && NV.toast("Sleep timer: stopped at end of track"); return; }
    if (this.repeat === "one" && this.liveId === this.cur) { this.startSession(this.cur); this.liveStart(0); return; }
    if (this.repeat === "one") { this.el.currentTime = 0; this.startSession(this.cur); this.playEl(this.el); return; }
    if (!this.advance(true)) { this.setState("paused"); this.el.currentTime = 0; bus().emit("time", 0); }
  };

  /* ---------- public controls ---------- */
  /* 2026-12-16: NAVA's audio shards (nava-audio-1, -2, ...) list every copied track in shards.json. Read once when the
     browser is idle; a catalogue track that has a shard copy but still points at a host without CORS (GitHub Releases,
     Jamendo, Wikimedia) switches to the copy, so it plays through the Web Audio graph (EQ, visualiser) and without a VPN.
     The old address stays first in t.alt. A failed or slow read changes nothing. */
  const SHARDS = "https://alimotaharyn1386-pixel.github.io/nava-audio-1/shards.json";
  P.loadShards = function () {
    if (this._shardsP) return this._shardsP;
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null, to = setTimeout(() => ctl && ctl.abort(), 6000);
    this._shardsP = NV.fetchRetry(SHARDS, { credentials: "omit", signal: ctl && ctl.signal }, { tries: 3, timeout: 6000 }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      clearTimeout(to);
      const map = (j && j.tracks) || {}; let n = 0;
      (NV.data.tracks || []).forEach((t) => {
        const base = map[t.id]; if (!base || !/^https:\/\/[a-z0-9-]+\.github\.io\//.test(base) || !t.src || t.src.startsWith(base)) return;
        if (t.cat !== "open" || t.kind !== "classic") return;
        t.alt = [t.src].concat((t.alt || []).filter((u) => u !== t.src)); t.src = base + t.id + ".mp3"; t.shard = t.shard || 1; n++;
      });
      return n;
    }).catch(() => { clearTimeout(to); return 0; });
    return this._shardsP;
  };
  P.playList = function (ids, start = 0, ctx = {}, opts = {}) {
    ids = ids.filter((id) => NV.track(id));
    if (!ids.length) return;
    this.ctx = { label: ctx.label || "", href: ctx.href || "" };
    if (!/^Drift/.test(this.ctx.label)) this.drift = null;
    this.ctxIds = ids.slice();
    this.autoList = [];
    const shuffle = opts.shuffle !== undefined ? opts.shuffle : this.shuffle;
    if (opts.shuffle !== undefined) { this.shuffle = opts.shuffle; NV.store.setPref("shuffle", this.shuffle); bus().emit("modes"); }
    if (shuffle) {
      const first = opts.shuffle && opts.random ? ids[Math.floor(Math.random() * ids.length)] : ids[start];
      this.order = [first, ...fisherYates(ids.filter((x, i) => x !== first || ids.indexOf(x) !== i))];
      this.idx = 0;
    } else { this.order = ids.slice(); this.idx = Math.max(0, Math.min(start, ids.length - 1)); }
    bus().emit("queue");
    this.load(this.order[this.idx], { play: true, at: opts.at && this.order[this.idx] === ids[start] ? opts.at : 0 });
  };
  P.play = function () {
    if (!this.cur) { const ids = NV.data.playlists[0].tracks; this.playList(ids, 0, { label: NV.data.playlists[0].title, href: "#/playlist/" + NV.data.playlists[0].id }); return; }
    this.ensureGraph();
    if (this.liveId && this.liveId === this.cur) { if (!this.live) this.liveStart(this.liveAt || 0); return; }
    if (this.state === "error" || this.loadedId !== this.cur || !this.el.src) { this.load(this.cur, { play: true, at: this.restoreAt || 0 }); return; }
    if (this._fade && this._fade.out) { const p = this._fadeP(); this._fade.out = false; this.setState("playing"); this.fadeIn(this.fadeEl(), Math.max(0, Math.min(1, p))); return; }
    const fe = this.fadeEl(), soft = !document.hidden && fe && fe.paused && fe.currentTime > 0;
    if (soft) { if (this.graphRouted()) { try { this._holdGain(); this.pauseGain.gain.setValueAtTime(0, this.ac.currentTime); } catch (e) {} } else fe.volume = 0;
      const fn = () => { this._fadeInL = null; this.fadeIn(fe, 0); }; this._fadeInL = { el: fe, fn }; fe.addEventListener("playing", fn, { once: true });
      setTimeout(() => { if (!this._fade && fe.paused === false && ((this.graphRouted() && this.pauseGain.gain.value < 0.01) || (!this.graphRouted() && fe.volume === 0))) this.fadeIn(fe, 0); }, 800); } /* only when the fade never started */
    if (this.usingPlain && this.plain) { this.plain.play().catch(() => {}); return; }
    this.playEl(this.el);
  };
  P.hardPause = function () { this.cancelFade(true); if (this.live) { this.liveAt = this.time(); this.liveStop(); } this.previewEnded = false; this.seekWait = null; this.el.pause(); if (this.plain) this.plain.pause(); this.setState("paused"); this.persist(); };
  /* ---------- soft pause (2026-12-16): pause fades out over 300 ms, play fades in over 400 ms ----------
     References: AES Convention 144 (fade lengths) puts the shortest artifact-free fades at 50–100 ms in and
     100–200 ms out; shipping players use 175–500 ms (Clementine/Winamp ~250, NaviBeat 500); fades past ~300 ms on
     pause make the button feel slow. The gain follows a dB-linear curve (−48 dB → 0 dB, offset so it ends at exactly
     0 and 1), i.e. loudness changes evenly, not a linear amplitude ramp.
     Progress p (0 = silent, 1 = full) moves linearly in time; gain = curve(p). A toggle during a fade reads p at that
     instant and runs the other way from there, so the gain never jumps.
     With the Web Audio graph: pauseGain (after the analyser) gets a precomputed setValueCurveAtTime; EQ, level and
     the visualiser are untouched. Without it: the element volume follows the same curve on requestAnimationFrame
     (equal-power there, since it steps once per frame; a timer finishes it if frames stop). element.pause() runs only after the fade has reached silence.
     Seek and next/previous use a short anti-click dip (12 ms down, silent while the jump happens, 40 ms up). A hidden page, live synth and the
     sleep timer (its own 10 s fade) pause at once. The position shown stays where pause was pressed. */
  const FADE_OUT = 0.3, FADE_IN = 0.4, RANGE_DB = 48, FLOOR = Math.pow(10, -RANGE_DB / 20);
  const curve = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : (Math.pow(10, (-RANGE_DB * (1 - p)) / 20) - FLOOR) / (1 - FLOOR));
  /* the plain element only changes volume once per frame (~16 ms), where the dB curve's steep top would step audibly;
     it uses the equal-power curve instead (also perceptual, flat at the top, at most ~0.09 per frame over 300 ms) */
  const plainCurve = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.sin((p * Math.PI) / 2));
  NV.fadeCurve = { curve, plainCurve, FADE_OUT, FADE_IN };
  P.fadeEl = function () { return this.usingPlain && this.plain ? this.plain : this.el; };
  P.viaGraph = function () { return !!(this.graphOK && this.pauseGain && !this.usingPlain && this.ac && this.ac.state === "running"); };
  /* the element is wired into the Web Audio graph (whether or not the context is running right now). Its volume must
     then stay 1: the spec says element volume still applies to a MediaElementAudioSourceNode, and nothing in the graph
     path ever sets it back, so a fade written to el.volume while the context was suspended/interrupted left it at 0
     (silent playback that survives track changes). Fades on a routed element go to pauseGain only. */
  P.graphRouted = function () { return !!(this.graphOK && this.pauseGain && !this.usingPlain); };
  /* hold pauseGain where it is now and drop every scheduled change */
  P._holdGain = function () {
    const g = this.pauseGain.gain, now = this.ac.currentTime;
    if (g.cancelAndHoldAtTime) { try { g.cancelAndHoldAtTime(now); return now; } catch (e) {} }
    const v = g.value; g.cancelScheduledValues(0); g.setValueAtTime(v, now); return now;
  };
  /* run pauseGain (graph) or the element volume (plain) from progress p0 to p1 over dur seconds; returns the fade */
  P._ramp = function (f, el, p0, p1, dur) {
    f.p0 = p0; f.p1 = p1; f.dur = Math.max(0.001, dur);
    if (!f.plain) {
      const g = this.pauseGain.gain, t0 = this._holdGain(), n = Math.max(2, Math.ceil(f.dur * 200)), c = new Float32Array(n);
      for (let i = 0; i < n; i++) c[i] = curve(p0 + ((p1 - p0) * i) / (n - 1));
      c[0] = Math.max(0, Math.min(1, g.value)); /* start exactly where the gain is */
      f.t0 = t0; const at = () => this.ac.currentTime;
      try { g.setValueCurveAtTime(c, t0, f.dur); } catch (e) { g.setTargetAtTime(curve(p1), t0, f.dur / 5); }
      f.p = () => { const k = Math.max(0, Math.min(1, (at() - f.t0) / f.dur)); return p0 + (p1 - p0) * k; };
      return f;
    }
    const v1 = this._userVol(), t0 = performance.now();
    f.t0 = t0; f.v1 = v1;
    f.p = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / (f.dur * 1000))); return p0 + (p1 - p0) * k; };
    const step = () => { if (this._fade !== f) return; const p = f.p(); try { el.volume = Math.max(0, Math.min(1, v1 * plainCurve(p))); } catch (e) {}
      if (p === p1) { if (f.done) f.done(); return; } f.raf = requestAnimationFrame(step); };
    step();
    return f;
  };
  P._userVol = function () { const raw = +NV.store.pref("volume"), v = NV.store.pref("muted") ? 0 : Math.max(0, Math.min(1, isFinite(raw) ? raw : 0.8)); return v * v; };
  /* where the soft-pause level is right now, as progress 0..1 */
  P._fadeP = function () { const f = this._fade; return f && f.p ? f.p() : 1; };
  P.cancelFade = function (force) {
    if (force && this._fadeInL) { try { this._fadeInL.el.removeEventListener("playing", this._fadeInL.fn); } catch (e) {} this._fadeInL = null; }
    const f = this._fade || (force ? { plain: true } : null); if (!f) return; this._fade = null;
    clearTimeout(f.timer); if (f.raf) cancelAnimationFrame(f.raf);
    if (this.pauseGain && !(this._acUntil > performance.now())) { try { this._holdGain(); this.pauseGain.gain.setValueAtTime(1, this.ac.currentTime); } catch (e) { this.pauseGain.gain.value = 1; } }
    if (f.plain) this.applyVolume();
  };
  /* short anti-click dip around a seek or a track change (graph only; the plain element has no sample-accurate volume) */
  P.antiClick = function (fn, any) {
    const el = this.fadeEl();
    if (!this.viaGraph() || document.hidden || !el || el.paused || (!any && !this.isPlaying())) { fn(); return; }
    const f = this._fade; if (f) { clearTimeout(f.timer); if (f.raf) cancelAnimationFrame(f.raf); this._fade = null; } /* a soft fade in progress is replaced by the dip */
    /* explicit curves (each carries its own start value), so nothing depends on an earlier automation event */
    const g = this.pauseGain.gain, t0 = this._holdGain(), v = Math.max(0, Math.min(1, g.value)), dn = new Float32Array(13), up = new Float32Array(41);
    for (let i = 0; i < 13; i++) dn[i] = v * (1 - i / 12);
    for (let i = 0; i < 41; i++) up[i] = Math.sin(((i / 40) * Math.PI) / 2);
    /* 2026-12-17 (Drift review): when the second curve is refused (a fast skip landed inside one already scheduled), the
       fallback clears what was scheduled before setting 1; before, its setValueAtTime overlapped the first curve and threw
       an uncaught error on rapid skips */
    try { g.setValueCurveAtTime(dn, t0, 0.012); g.setValueCurveAtTime(up, t0 + 0.024, 0.04); } catch (e) { try { g.cancelScheduledValues(t0); g.setValueAtTime(1, t0); } catch (x) { g.value = 1; } }
    this._acUntil = performance.now() + 100;
    clearTimeout(this._acT); this._acT = setTimeout(fn, 18);
  };
  P.pause = function (o) {
    const el = this.fadeEl();
    if ((o && o.hard) || document.hidden || this.live || this.liveId === this.cur || this.state !== "playing" || !el || el.paused) return this.hardPause();
    if (this.graphRouted() && !this.viaGraph()) return this.hardPause(); /* context not running: nothing is audible, so no fade (and never one on el.volume) */
    if (this._fade && this._fade.out) return;
    const p0 = this._fade ? this._fadeP() : 1, prev = this._fade;
    if (prev) { clearTimeout(prev.timer); if (prev.raf) cancelAnimationFrame(prev.raf); }
    if (this._fadeInL) { try { this._fadeInL.el.removeEventListener("playing", this._fadeInL.fn); } catch (e) {} this._fadeInL = null; }
    const at = el.currentTime, f = (this._fade = { out: true, at, plain: !this.graphRouted() });
    this.previewEnded = false; this.seekWait = null;
    this.setState("paused"); bus().emit("time", at);
    const finish = () => { if (this._fade !== f) return; clearTimeout(f.timer); if (f.raf) cancelAnimationFrame(f.raf);
      try { el.pause(); if (this.plain && this.plain !== el) this.plain.pause(); if (Math.abs(el.currentTime - at) < 1) el.currentTime = at; } catch (e) {}
      this._fade = null; if (this.pauseGain) { try { this._holdGain(); this.pauseGain.gain.setValueAtTime(1, this.ac.currentTime + 0.08); } catch (e) {} } /* back to 1 once the paused element is surely silent */ if (f.plain) this.applyVolume(); this.persist(); };
    f.done = finish; f.level = () => (f.plain ? plainCurve : curve)(f.p());
    this._ramp(f, el, p0, 0, FADE_OUT * p0);
    f.timer = setTimeout(finish, FADE_OUT * p0 * 1000 + (f.plain ? 80 : 20));
  };
  /* fade in after play starts; from the current progress when pause was still fading (no restart) */
  P.fadeIn = function (el, from) {
    if (document.hidden) return;
    const prev = this._fade; if (prev) { clearTimeout(prev.timer); if (prev.raf) cancelAnimationFrame(prev.raf); }
    const f = (this._fade = { out: false, plain: !this.graphRouted() });
    f.level = () => (f.plain ? plainCurve : curve)(f.p());
    f.done = () => { if (this._fade === f) { this._fade = null; if (f.plain) this.applyVolume(); } };
    this._ramp(f, el, from, 1, FADE_IN * (1 - from));
    f.timer = setTimeout(f.done, FADE_IN * (1 - from) * 1000 + 40);
  };
  P.toggle = function () { this.isPlaying() || this.state === "loading" || this.state === "rendering" ? this.pause() : this.play(); };
  P.next = function (user = true) {
    if (this.xfading) { if (!this._xf) { this._xfNext = true; return; } this.cutCrossfade(); }
    if (user) this.endSession("skip");
    const id = this.advance(false);
    if (!id) { this.pause(); NV.toast && NV.toast("End of queue"); }
  };
  P.prev = function () {
    if (this.xfading) { if (!this._xf) return; this.cutCrossfade(); }
    if (this.time() > 3) { this.seek(0); return; }
    const to = this.fromQ ? this.idx : this.idx - 1; /* a queued track goes back to the context track before it */
    if (to < 0 || !this.order[to]) { this.seek(0); return; }
    this.endSession("skip");
    this.idx = to;
    this.fromQ = false;
    this.cur = this.order[this.idx]; bus().emit("queue");
    this.load(this.cur, { play: true });
  };
  P.seek = function (s) {
    const d = this.duration();
    s = Math.max(0, d ? Math.min(s, d - 0.25) : s);
    if (this.liveId && this.liveId === this.cur) { if (this.live) this.liveStart(s); else this.liveAt = s; if (this.session) this.session.last = s; bus().emit("time", s); this.updatePosState(); return; }
    if (this.loadedId !== this.cur) { this.restoreAt = s; bus().emit("time", s); return; }
    /* seeking past the part of a generative track rendered so far: hold there, resume at the exact spot when it is ready */
    if (this.previewing && this.previewing === this.cur && s > (this.previewTo || 8) - 0.4) {
      const play = this.seekWait ? this.seekWait.play : this.isPlaying() || this.previewEnded;
      this.seekWait = { s, play };
      try { this.el.pause(); } catch (e) {}
      this.setState(play ? "buffering" : "paused");
      bus().emit("time", s); return;
    }
    if (this.seekWait) { const play = this.seekWait.play; this.seekWait = null; if (play && this.el.paused) this.playEl(this.el); }
    this.antiClick(() => { try { this.el.currentTime = s; } catch (e) {} });
    if (this.session) this.session.last = s;
    bus().emit("time", s); this.updatePosState();
  };
  P.seekBy = function (d) { this.seek(this.time() + d); };
  P.setShuffle = function (on) {
    this.shuffle = on; NV.store.setPref("shuffle", on);
    if (this.order.length) {
      /* while a queued track plays, the context position is order[idx], not cur */
      const anchor = this.fromQ ? this.order[this.idx] : this.cur;
      if (on) { const rest = this.order.filter((x, i) => i !== this.idx); this.order = [anchor, ...fisherYates(rest)]; this.idx = 0; }
      else {
        const base = (this.ctxIds.length ? this.ctxIds : this.order).slice();
        this.order = base.concat(this.order.filter((id) => !base.includes(id))); /* keep autoplay additions */
        this.idx = Math.max(0, this.order.indexOf(anchor));
      }
    }
    bus().emit("modes"); bus().emit("queue"); this.persist();
  };
  P.cycleRepeat = function () { const m = { off: "all", all: "one", one: "off" }; this.repeat = m[this.repeat]; NV.store.setPref("repeat", this.repeat); bus().emit("modes"); this.preparing = null; };
  P.setSpeed = function (r) { if (this.liveId && r !== 1) this.liveRender(); r = Math.max(0.5, Math.min(2, r)); NV.store.setPref("speed", r); this.els.forEach((el) => { el.playbackRate = r; setPitch(el); }); bus().emit("speed", r); this.updatePosState(); };

  P.playNext = function (ids) { this.upNext.unshift(...ids.filter((id) => NV.track(id))); bus().emit("queue"); this.persist(); if (!this.cur) this.next(false); };
  P.addToQueue = function (ids) { this.upNext.push(...ids.filter((id) => NV.track(id))); bus().emit("queue"); this.persist(); if (!this.cur) this.next(false); };
  P.removeUpNext = function (i) { const r = this.upNext.splice(i, 1); bus().emit("queue"); this.persist(); return r[0]; };
  P.moveUpNext = function (from, to) { if (to < 0 || to >= this.upNext.length) return; const [x] = this.upNext.splice(from, 1); this.upNext.splice(to, 0, x); bus().emit("queue"); this.persist(); };
  P.removeCtx = function (i) { const j = this.idx + 1 + i; if (j < this.order.length) this.order.splice(j, 1); bus().emit("queue"); this.persist(); };
  P.moveCtx = function (from, to) { const a = this.idx + 1 + from, b = this.idx + 1 + to; if (b <= this.idx || b >= this.order.length) return; const [x] = this.order.splice(a, 1); this.order.splice(b, 0, x); bus().emit("queue"); this.persist(); };
  P.clearQueue = function () { this.upNext = []; this.order = this.order.slice(0, this.idx + 1); this.autoList = []; bus().emit("queue"); this.persist(); };
  P.upcoming = function () { return this.order.slice(this.idx + 1); };
  P.jumpUpNext = function (i) { this.endSession("skip"); const [id] = this.upNext.splice(i, 1); this.cur = id; this.fromQ = true; bus().emit("queue"); this.load(id); };
  P.jumpCtx = function (i) { this.endSession("skip"); this.idx = this.idx + 1 + i; this.cur = this.order[this.idx]; this.fromQ = false; bus().emit("queue"); this.load(this.cur); };
  P.jumpAuto = function (i) { this.endSession("skip"); const [id] = this.autoList.splice(i, 1); this.order.push(id); this.idx = this.order.length - 1; this.cur = id; bus().emit("queue"); this.load(id); };

  /* ---------- sleep timer ---------- */
  P.setSleep = function (mins) {
    this.cancelSleep(true);
    if (mins === "end") { this.sleep = { end: true }; bus().emit("sleep", this.sleep); return; }
    if (!mins) { bus().emit("sleep", null); return; }
    const at = Date.now() + mins * 60000;
    this.sleep = { at, t: setTimeout(() => this.sleepFade(), Math.max(0, mins * 60000 - 10000)) };
    bus().emit("sleep", this.sleep);
  };
  P.sleepFade = function () {
    const fade = 10;
    if (this.graphOK && this.sleepGain) {
      const now = this.ac.currentTime; this.sleepGain.gain.cancelScheduledValues(now); this.sleepGain.gain.setValueAtTime(1, now); this.sleepGain.gain.linearRampToValueAtTime(0.0001, now + fade);
    } else { const v0 = this.el.volume; let k = 0; const iv = setInterval(() => { k++; this.el.volume = v0 * Math.max(0, 1 - k / 20); if (k >= 20) clearInterval(iv); }, fade * 50); }
    setTimeout(() => { this.pause({ hard: true }); this.cancelSleep(); NV.toast && NV.toast("Sleep timer: paused. Sleep well."); }, fade * 1000);
  };
  P.cancelSleep = function (silent) {
    if (this.sleep && this.sleep.t) clearTimeout(this.sleep.t);
    this.sleep = null;
    if (this.sleepGain) { this.sleepGain.gain.cancelScheduledValues(this.ac.currentTime); this.sleepGain.gain.setValueAtTime(1, this.ac.currentTime); }
    this.applyVolume();
    if (!silent) bus().emit("sleep", null);
  };

  /* ---------- persistence ---------- */
  P.persist = function () {
    NV.store.saveQueue({ ctx: this.ctx, ctxIds: this.ctxIds, order: this.order, idx: this.idx, upNext: this.upNext, cur: this.cur, t: Math.floor(this.time()), shuffle: this.shuffle });
  };
  P.restore = function () {
    this.shuffle = !!NV.store.pref("shuffle"); this.repeat = NV.store.pref("repeat") || "off";
    const q = NV.store.queueState();
    if (q && q.cur && NV.track(q.cur)) {
      const ok = (a) => (Array.isArray(a) ? a.filter((id) => NV.track(id)) : []);
      this.ctx = q.ctx || { label: "", href: "" }; this.ctxIds = ok(q.ctxIds); this.order = ok(q.order);
      this.idx = Math.max(0, this.order.indexOf(q.cur)); if (this.order[this.idx] !== q.cur) { this.order.unshift(q.cur); this.idx = 0; }
      this.upNext = ok(q.upNext); this.cur = q.cur; this.restoreAt = q.t || 0; this.state = "paused";
      bus().emit("track", this.cur); bus().emit("queue"); bus().emit("time", this.restoreAt);
      this.updateSession(NV.track(this.cur));
    }
  };

  /* ---------- Media Session ---------- */
  P.updateSession = function (t) {
    if (!("mediaSession" in navigator) || !t) return;
    try {
      const a = NV.data.A[t.artistId];
      const art = NV.artFor ? NV.artFor(t) : "";
      navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: a ? a.name : t.artist || "Unknown artist", album: (NV.data.AL[t.albumId] || {}).title || t.album || "", artwork: art ? [{ src: art, sizes: "512x512" }] : [] });
    } catch (e) {}
  };
  P.updatePosState = function () {
    try {
      if (!("mediaSession" in navigator)) return;
      navigator.mediaSession.playbackState = this.isPlaying() ? "playing" : "paused";
      const d = this.duration();
      if (d && navigator.mediaSession.setPositionState) navigator.mediaSession.setPositionState({ duration: d, position: Math.min(d, this.time()), playbackRate: this.el.playbackRate || 1 });
    } catch (e) {}
  };
  if ("mediaSession" in navigator) {
    const h = {
      play: () => P.play(), pause: () => P.pause(), previoustrack: () => P.prev(), nexttrack: () => P.next(),
      seekbackward: (d) => P.seekBy(-(d.seekOffset || 10)), seekforward: (d) => P.seekBy(d.seekOffset || 10), seekto: (d) => P.seek(d.seekTime),
    };
    for (const k in h) { try { navigator.mediaSession.setActionHandler(k, h[k]); } catch (e) {} }
  }

  /* 2026-12-17 (PR load): pointing at (or pressing) an Audius row resolves its stream address ahead of the click, so the
     first play skips the API redirect too; one small JSON read per row, cached 4 minutes */
  ["pointerover", "pointerdown"].forEach((ev) => document.addEventListener(ev, (e) => {
    const row = e.target && e.target.closest && e.target.closest(".trow[data-id]"); if (!row || lowData()) return;
    const t = NV.track(row.getAttribute("data-id")); if (t && AUD_RE.test(t.src || "")) P.resolveAudius(t);
  }, { capture: true, passive: true }));
  NV.player = P;
  /* read shards.json once the first screen is done (idle, after 3 s) */
  setTimeout(() => { const go = () => P.loadShards(); if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 8000 }); else go(); }, 3000);
})();

} catch (e) { console.error('[NAVA] player', e); (window.__navaFailed = window.__navaFailed || []).push('player'); }
/* ---- js/recommend.js ---- */
try {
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

} catch (e) { console.error('[NAVA] recommend', e); (window.__navaFailed = window.__navaFailed || []).push('recommend'); }
/* ---- js/search.js ---- */
try {
/* NAVA — diacritic-insensitive fuzzy search over tracks, artists, albums, playlists and imports. */
(function () {
  const NV = (window.NV = window.NV || {});
  /* same folding as NV.norm (Persian letters, ZWNJ, diacritics, digits), then punctuation to spaces */
  const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0653-\u0655]/g, "")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه").replace(/[\u200c\u200d\u200e\u200f]/g, "")
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

  /* Fingilish: Persian and Latin spellings meet on a shared consonant skeleton, so "tahamtan" finds «تهمتن» and
     «یاراپلک» finds "Yarapelak". Short vowels are not written in Persian, so vowels (and the letters that double as
     vowels: ا و ی ع ء, y w v) are dropped on both sides and letters that sound alike share one symbol. A name written
     in both scripts gets the skeleton of each run. */
  const FA2 = { "ب": "b", "پ": "p", "ت": "t", "ط": "t", "ث": "s", "س": "s", "ص": "s", "ج": "j", "چ": "C", "ح": "h", "ه": "h", "خ": "x", "د": "d", "ذ": "z", "ز": "z", "ض": "z", "ظ": "z", "ر": "r", "ژ": "Z", "ش": "S", "غ": "q", "ق": "q", "ف": "f", "ک": "k", "ك": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n" };
  const FA_RE = /[\u0600-\u06ff]/;
  const skelFa = (s) => [...s].map((c) => FA2[c] || (c === " " ? " " : "")).join("");
  const skelLa = (s) => s.replace(/kh/g, "x").replace(/ch/g, "C").replace(/sh/g, "S").replace(/zh/g, "Z").replace(/gh|q/g, "q").replace(/c/g, "k")
    .replace(/[aeiouywv']/g, "").replace(/[^a-zCSZ ]/g, " ");
  const skel = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "")
    .split(/([\u0600-\u06ff\u200c]+)/).map((run) => (FA_RE.test(run) ? skelFa(run) : skelLa(run))).join(" ")
    .replace(/(.)\1+/g, "$1").replace(/\s+/g, "");
  const skelMemo = new Map();
  const skelC = (s) => { let k = skelMemo.get(s); if (k === undefined) { if (skelMemo.size > 5000) skelMemo.clear(); skelMemo.set(s, (k = skel(s))); } return k; };

  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function subseq(q, s) {
    let i = 0, gaps = 0, last = -1;
    for (let j = 0; j < s.length && i < q.length; j++) if (s[j] === q[i]) { if (last >= 0) gaps += j - last - 1; last = j; i++; }
    return i === q.length ? gaps : -1;
  }
  function matchScore(q, s) {
    if (!s) return 0;
    if (s === q) return 100;
    if (s.startsWith(q)) return 85;
    const words = s.split(" ");
    if (words.some((w) => w.startsWith(q))) return 70;
    if (s.includes(q)) return 55;
    const qw = q.split(" ").filter(Boolean);
    if (qw.length > 1 && qw.every((w) => words.some((x) => x.startsWith(w)))) return 60;
    if (q.length >= 4) {
      // token-level edit distance (whole word and word prefixes); the first word of the field counts extra
      let tot = 0, firstHit = false, ok = true;
      for (let qi = 0; qi < qw.length && ok; qi++) {
        const w = qw[qi], lim = w.length < 3 ? 0 : w.length <= 4 ? 1 : w.length <= 7 ? 2 : 3;
        let best = lim + 1, bestK = -1;
        words.forEach((x, k) => {
          const d = Math.min(lev(w, x, lim), lev(w, x.slice(0, w.length), lim), lev(w, x.slice(0, w.length + 1), lim));
          if (d < best) { best = d; bestK = k; }
        });
        if (best > lim) ok = false; else { tot += best; if (qi === 0 && bestK === 0) firstHit = true; }
      }
      if (ok) return 46 - 3 * tot + (firstHit ? 4 : 0);
    }
    if (q.length >= 3) { const g = subseq(q.replace(/ /g, ""), s.replace(/ /g, "")); if (g >= 0 && g <= q.length * 2) return 18 - Math.min(12, g); }
    return 0;
  }

  function index() {
    const D = NV.data, out = [];
    /* in the Persian interface a name is also found by its Persian form ("بتهوون", "سونات مهتاب") */
    const norm0 = NV.norm;
    const norm = (x) => { const n = norm0(x); if (!NV.t || !x) return n; const f = NV.t(String(x)).replace(/[\u2066-\u2069\ue000\ue001]/g, ""); return f && f !== x ? n + " " + norm0(f) : n; };
    D.tracks.forEach((t) => out.push({ type: "track", id: t.id, title: t.title, sub: NV.artistName(t), n: norm(t.title), n2: norm(NV.artistName(t) + " " + NV.albumTitle(t) + " " + (t.performer || "") + " " + (t.origTitle || "")), pop: 0 }));
    NV.store.imports().forEach((t) => out.push({ type: "track", id: t.id, title: t.title, sub: t.artist || "Imported", n: norm(t.title), n2: norm((t.artist || "") + " " + (t.album || "")), imp: 1 }));
    D.artists.forEach((a) => out.push({ type: "artist", id: a.id, title: a.name, sub: "Artist", n: norm(a.name), n2: norm((a.short || "") + " " + a.genres.map((g) => D.G[g].name).join(" ")) }));
    D.albums.forEach((a) => out.push({ type: "album", id: a.id, title: a.title, sub: (a.artistId ? D.A[a.artistId].name : a.byline) + " · " + a.type, n: norm(a.title), n2: norm(a.artistId ? D.A[a.artistId].name : a.byline) }));
    D.playlists.concat(NV.store.playlists()).forEach((p) => out.push({ type: "playlist", id: p.id, title: p.title, sub: p.user ? "Your playlist" : "Playlist · NAVA", n: norm(p.title), n2: norm(p.desc || "") }));
    return out;
  }

  NV.search = {
    norm, lev, score: matchScore, skel,
    query(q, opts = {}) {
      const nq = norm(q);
      const res = { all: [], track: [], artist: [], album: [], playlist: [] };
      if (!nq) return res;
      /* other-script spelling (Fingilish ↔ Persian): only when the query is in one script and carries 3+ consonants */
      const qFa = FA_RE.test(q), other = qFa ? /[a-z]/i : FA_RE, sq = qFa && /[a-z]/i.test(q) ? "" : skel(q);
      const st = NV.store.stats();
      index().forEach((e) => {
        let s = Math.max(matchScore(nq, e.n), matchScore(nq, e.n2) * 0.7);
        if (!s && sq.length >= 3) {
          if (other.test(e.title) && skelC(e.title).includes(sq)) s = 50;
          else if (e.sub && other.test(e.sub) && skelC(e.sub).includes(sq)) s = 35;
        }
        if (!s) return;
        if (e.type === "artist") s += 6;
        if (e.type === "track" && st[e.id]) s += Math.min(6, st[e.id].plays);
        res.all.push({ ...e, s });
      });
      res.all.sort((a, b) => b.s - a.s || a.title.localeCompare(b.title));
      res.all.forEach((e) => res[e.type].push(e));
      res.top = res.all[0] || null;
      return res;
    },
    suggest(q) { return this.query(q).all.slice(0, 7); },
  };
})();

} catch (e) { console.error('[NAVA] search', e); (window.__navaFailed = window.__navaFailed || []).push('search'); }
/* ---- js/import.js ---- */
try {
/* NAVA — local file import: magic-byte validation, ID3v2 / FLAC metadata, SHA-256 dedupe, decode check, IndexedDB storage. */
(function () {
  const NV = (window.NV = window.NV || {});
  const MAX = 200 * 1024 * 1024;

  function sniff(b) {
    const s = (o, n) => String.fromCharCode(...b.slice(o, o + n));
    if (s(0, 3) === "ID3") return { fmt: "MP3", mime: "audio/mpeg" };
    if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return { fmt: "AAC (ADTS)", mime: "audio/aac" };
    if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return { fmt: "MP3", mime: "audio/mpeg" };
    if (s(0, 4) === "fLaC") return { fmt: "FLAC", mime: "audio/flac" };
    if (s(0, 4) === "OggS") { const head = s(0, Math.min(b.length, 128)); return head.includes("OpusHead") ? { fmt: "Opus", mime: 'audio/ogg; codecs="opus"' } : { fmt: "Ogg Vorbis", mime: "audio/ogg" }; }
    if (s(0, 4) === "RIFF" && s(8, 4) === "WAVE") return { fmt: "WAV", mime: "audio/wav" };
    if (s(4, 4) === "ftyp") return { fmt: "M4A / AAC", mime: "audio/mp4" };
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { fmt: "WebM", mime: "audio/webm" };
    return null;
  }

  /* ---------- ID3v2 ---------- */
  /* ID3 "ISO-8859-1" text is often really UTF-8 or, for Persian files, windows-1256 */
  function decodeLatin(bytes) {
    const clean = (s) => s.replace(/\0+$/, "");
    if (!bytes.some((b) => b >= 0x80)) return clean(new TextDecoder("latin1").decode(bytes));
    try { return clean(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); } catch (e) {}
    try {
      const a = new TextDecoder("windows-1256").decode(bytes), hi = [...a].filter((c) => c.charCodeAt(0) >= 0x80);
      if (hi.length && hi.filter((c) => /[\u0600-\u06FF]/.test(c)).length / hi.length >= 0.6) return clean(a);
    } catch (e) {}
    return clean(new TextDecoder("latin1").decode(bytes));
  }
  function decodeText(bytes, enc) {
    try {
      if (enc === 0) return decodeLatin(bytes);
      if (enc === 1) { const le = bytes[0] === 0xff && bytes[1] === 0xfe; const be = bytes[0] === 0xfe && bytes[1] === 0xff; return new TextDecoder(be ? "utf-16be" : "utf-16le").decode(le || be ? bytes.slice(2) : bytes).replace(/\0+$/, ""); }
      if (enc === 2) return new TextDecoder("utf-16be").decode(bytes).replace(/\0+$/, "");
      return new TextDecoder("utf-8").decode(bytes).replace(/\0+$/, "");
    } catch (e) { return ""; }
  }
  function findNull(b, from, enc) {
    if (enc === 1 || enc === 2) { for (let i = from; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i; return b.length; }
    for (let i = from; i < b.length; i++) if (b[i] === 0) return i; return b.length;
  }
  function parseID3(b) {
    const out = {};
    if (String.fromCharCode(b[0], b[1], b[2]) !== "ID3") return out;
    const ver = b[3], flags = b[5];
    const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
    let p = 10;
    const end = Math.min(b.length, 10 + size);
    if (flags & 0x40) { const ext = ver === 4 ? ((b[10] & 0x7f) << 21) | ((b[11] & 0x7f) << 14) | ((b[12] & 0x7f) << 7) | (b[13] & 0x7f) : ((b[10] << 24) | (b[11] << 16) | (b[12] << 8) | b[13]) + 4; p += ext; }
    const idLen = ver === 2 ? 3 : 4, hdr = ver === 2 ? 6 : 10;
    const MAP = { TIT2: "title", TT2: "title", TPE1: "artist", TP1: "artist", TALB: "album", TAL: "album", TYER: "year", TYE: "year", TDRC: "year" };
    while (p + hdr <= end) {
      const id = String.fromCharCode(...b.slice(p, p + idLen));
      if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
      let fsz;
      if (ver === 2) fsz = (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5];
      else if (ver === 4) fsz = ((b[p + 4] & 0x7f) << 21) | ((b[p + 5] & 0x7f) << 14) | ((b[p + 6] & 0x7f) << 7) | (b[p + 7] & 0x7f);
      else fsz = ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0;
      const ds = p + hdr, de = Math.min(end, ds + fsz);
      if (fsz <= 0 || de > b.length) break;
      const data = b.subarray(ds, de);
      if (MAP[id] && !out[MAP[id]]) out[MAP[id]] = decodeText(data.subarray(1), data[0]).trim().slice(0, 200);
      if ((id === "APIC" || id === "PIC") && !out.picture) {
        const enc = data[0]; let q = 1, mime;
        if (id === "PIC") { const f = String.fromCharCode(data[1], data[2], data[3]).toUpperCase(); mime = f === "PNG" ? "image/png" : "image/jpeg"; q = 4; }
        else { const z = findNull(data, 1, 0); mime = new TextDecoder("latin1").decode(data.subarray(1, z)) || "image/jpeg"; q = z + 1; }
        q += 1; // picture type
        const dz = findNull(data, q, enc); q = dz + (enc === 1 || enc === 2 ? 2 : 1);
        out.picture = { mime: /png/i.test(mime) ? "image/png" : "image/jpeg", data: data.slice(q) };
      }
      p = de;
    }
    if (out.year) out.year = (out.year.match(/\d{4}/) || [""])[0];
    return out;
  }

  /* ---------- FLAC ---------- */
  function parseFLAC(b) {
    const out = {};
    if (String.fromCharCode(b[0], b[1], b[2], b[3]) !== "fLaC") return out;
    let p = 4, last = false;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    while (!last && p + 4 <= b.length) {
      const hd = b[p]; last = !!(hd & 0x80); const type = hd & 0x7f;
      const len = (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3];
      const s = p + 4; if (s + len > b.length) break;
      if (type === 0 && len >= 18) {
        const sr = (b[s + 10] << 12) | (b[s + 11] << 4) | (b[s + 12] >> 4);
        const total = (b[s + 13] & 0x0f) * 2 ** 32 + dv.getUint32(s + 14);
        if (sr) out.dur = total / sr;
      } else if (type === 4) {
        let q = s; const vl = dv.getUint32(q, true); q += 4 + vl; const n = dv.getUint32(q, true); q += 4;
        for (let i = 0; i < n && q + 4 <= s + len; i++) {
          const l = dv.getUint32(q, true); q += 4;
          const str = new TextDecoder("utf-8").decode(b.subarray(q, q + l)); q += l;
          const eq = str.indexOf("="); if (eq < 0) continue;
          const k = str.slice(0, eq).toUpperCase(), v = str.slice(eq + 1).trim().slice(0, 200);
          if (k === "TITLE" && !out.title) out.title = v; if (k === "ARTIST" && !out.artist) out.artist = v; if (k === "ALBUM" && !out.album) out.album = v;
          if (k === "DATE" && !out.year) out.year = (v.match(/\d{4}/) || [""])[0];
        }
      } else if (type === 6 && !out.picture) {
        let q = s + 4; const ml = dv.getUint32(q); q += 4; const mime = new TextDecoder("latin1").decode(b.subarray(q, q + ml)); q += ml;
        const dl = dv.getUint32(q); q += 4 + dl + 16; const pl = dv.getUint32(q); q += 4;
        out.picture = { mime: /png/i.test(mime) ? "image/png" : "image/jpeg", data: b.slice(q, q + pl) };
      }
      p = s + len;
    }
    return out;
  }

  async function sha256(buf) {
    try {
      if (crypto && crypto.subtle) { const d = await crypto.subtle.digest("SHA-256", buf); return { hex: [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join(""), algo: "SHA-256" }; }
    } catch (e) {}
    // Fallback (non-secure context): 2×FNV-1a over sampled bytes — still dedupes identical files.
    const b = new Uint8Array(buf); let h1 = 2166136261, h2 = 0x9747b28c;
    for (let i = 0; i < b.length; i++) { h1 ^= b[i]; h1 = Math.imul(h1, 16777619); h2 ^= b[b.length - 1 - i]; h2 = Math.imul(h2, 16777619); }
    return { hex: (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16) + b.length.toString(16), algo: "FNV-1a (SHA-256 unavailable)" };
  }
  function toDataURL(blob) { return new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(null); r.readAsDataURL(blob); }); }
  function readAll(file, onp) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onprogress = (e) => e.lengthComputable && onp(e.loaded / e.total);
      r.onload = () => res(r.result); r.onerror = () => rej(r.error || new Error("Could not read file"));
      r.readAsArrayBuffer(file);
    });
  }
  function probe(blob, mime) {
    return new Promise((res, rej) => {
      const a = new Audio();
      const base = mime.split(";")[0];
      const can = a.canPlayType(mime) || a.canPlayType(base) || (base === "audio/wav" && a.canPlayType("audio/wave"));
      if (!can) return rej(new Error(`This browser can't play ${base} files.`));
      const url = URL.createObjectURL(blob);
      const done = (fn, v) => { clearTimeout(t); a.removeAttribute("src"); a.load(); URL.revokeObjectURL(url); fn(v); };
      const t = setTimeout(() => done(rej, new Error("Timed out while checking the audio.")), 10000);
      a.preload = "metadata";
      a.onloadedmetadata = () => done(res, isFinite(a.duration) ? a.duration : 0);
      a.onerror = () => done(rej, new Error("The file looks like audio but couldn't be decoded."));
      a.src = url;
    });
  }
  async function peaksFrom(buf) {
    try {
      if (buf.byteLength > 60 * 1024 * 1024) return null;
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!AC) return null;
      const ctx = new AC(1, 1, 44100);
      const ab = await ctx.decodeAudioData(buf.slice(0));
      return NV.peaksOf(ab, 240);
    } catch (e) { return null; }
  }

  const imp = {
    MAX, sniff, parseID3, parseFLAC, sha256,
    jobs: [],
    accept: ".mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm,audio/*",
    async importFiles(files) {
      for (const f of files) {
        const job = { id: Math.random().toString(36).slice(2), name: f.name, size: f.size, p: 0, status: "Queued", state: "run" };
        this.jobs.unshift(job); NV.bus.emit("importjob");
        await this.importOne(f, job).catch((e) => { job.state = "bad"; job.status = e.message || String(e); });
        NV.bus.emit("importjob");
      }
      const ok = this.jobs.filter((j) => j.state === "ok").length;
      if (ok) NV.toast(`Imported ${ok} file${ok > 1 ? "s" : ""}`, { action: { label: "View", fn: () => NV.go("#/library/imports") } });
    },
    async importOne(f, job) {
      const set = (p, s) => { job.p = p; job.status = s; NV.bus.emit("importjob"); };
      if (f.size > MAX) throw new Error("Larger than 200 MB.");
      if (f.size < 64) throw new Error("File is too small to be audio.");
      const head = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
      const kind = sniff(head);
      if (!kind) throw new Error("Not a supported audio file (unrecognised file signature).");
      set(0.05, "Reading " + kind.fmt + "…");
      const buf = await readAll(f, (x) => set(0.05 + x * 0.45, "Reading " + kind.fmt + "… " + Math.round(x * 100) + "%"));
      set(0.55, "Hashing…");
      const hash = await sha256(buf);
      const dup = NV.store.imports().find((t) => t.hash === hash.hex);
      if (dup) throw new Error(`Already imported as “${dup.title}”.`);
      set(0.65, "Reading tags…");
      const bytes = new Uint8Array(buf);
      const tags = kind.fmt === "FLAC" ? parseFLAC(bytes) : head[0] === 0x49 ? parseID3(bytes.subarray(0, Math.min(bytes.length, 12 * 1024 * 1024))) : {};
      set(0.75, "Checking playback…");
      const blob = new Blob([buf], { type: kind.mime.split(";")[0] });
      const dur = await probe(blob, kind.mime);
      set(0.85, "Drawing waveform…");
      const peaks = await peaksFrom(buf);
      let cover = null;
      if (tags.picture && tags.picture.data.length < 1.5 * 1024 * 1024) cover = await toDataURL(new Blob([tags.picture.data], { type: tags.picture.mime }));
      const base = f.name.replace(/\.[^.]+$/, "");
      const meta = {
        id: "imp-" + hash.hex.slice(0, 16), kind: "import", title: (tags.title || base).slice(0, 200), artist: tags.artist || "Unknown artist", album: tags.album || "", year: tags.year || "",
        cover, dur: Math.round(dur || tags.dur || 0), peaks, genre: "imported", moods: [], added: Date.now(), size: f.size, format: kind.fmt, mime: kind.mime, hash: hash.hex, hashAlgo: hash.algo, fileName: f.name.slice(0, 200), licence: "Your file — stays on this device",
      };
      set(0.95, "Saving to this device…");
      await NV.store.putImport(meta, blob);
      job.state = "ok"; set(1, `Imported · ${kind.fmt} · ${NV.fmt(meta.dur)}${tags.title ? " · tags read" : ""}`);
    },
  };
  NV.importer = imp;
})();

} catch (e) { console.error('[NAVA] import', e); (window.__navaFailed = window.__navaFailed || []).push('import'); }
/* ---- js/ui/core.js ---- */
try {
/* NAVA — UI core: DOM builder, icons, artwork, Atmosphere palette, toasts, dialogs, context menu, track lists. */
(function () {
  const NV = (window.NV = window.NV || {});
  const D = () => NV.data;

  /* ---------- motion tokens (2026-12-16): the JS side of the M3 tokens in css/tokens.css ----------
     NV.motion.dur("medium2") → ms for this device (phone = M3 value, desktop with a mouse ×0.8, reduced motion 0). */
  const M3 = { short1: 50, short2: 100, short3: 150, short4: 200, medium1: 250, medium2: 300, medium3: 350, medium4: 400, long1: 450, long2: 500, long3: 550, long4: 600 };
  const deskMQ = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 700px)");
  NV.motion = {
    ms: M3,
    ease: { standard: "cubic-bezier(0.2, 0, 0, 1)", emphDecel: "cubic-bezier(0.05, 0.7, 0.1, 1)", emphAccel: "cubic-bezier(0.3, 0, 0.8, 0.15)" },
    k: () => (document.documentElement.getAttribute("data-motion") === "reduce" ? 0 : deskMQ.matches ? 0.8 : 1),
    dur: (name) => Math.round((M3[name] || 0) * NV.motion.k()),
  };

  /* ---------- DOM builder (text only via textContent; never innerHTML with user data) ---------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (tag === "img") el.decoding = "async"; /* 2026-12-14: decode off the main thread everywhere (an explicit decoding attr still wins) */
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "dataset") Object.assign(el.dataset, v);
      else if (v === true) el.setAttribute(k, "");
      else {
        /* remote covers load in CORS mode so the page can read their colours (Atmosphere) from the same cached copy */
        if (k === "src" && tag === "img" && /^https?:/.test(v)) {
          el.crossOrigin = "anonymous";
          /* 2026-12-13: some cover hosts send no CORS header; load those normally instead of losing the cover (colours then use the default) */
          el.addEventListener("error", function retry(e) { if (!el.crossOrigin) return; e.stopImmediatePropagation(); el.removeEventListener("error", retry, true); el.removeAttribute("crossorigin"); const u = el.src;
            /* 2026-12-16: a cover host that is gone altogether (an Audius content node answering 502) ends on a drawn tile, not a broken image */
            el.src = ""; el.src = u;
            el.addEventListener("error", function lost() { if (el.src !== u) return; el.removeEventListener("error", lost); el.removeAttribute("srcset"); el.src = NV.lostArtFor(el, u); }); }, true);
        }
        el.setAttribute(k, v);
      }
    }
    /* 2026-12-13: small pictures (cards, rows, mini player) load a 400px copy from sm/; large views keep the full file */
    if (tag === "img" && !el.hasAttribute("srcset")) {
      const src = el.getAttribute("src") || "", m = /^([a-z0-9_]+)\.webp$/.exec(src), w = parseInt(el.getAttribute("width"), 10) || 300;
      if (m && w <= 300) { el.setAttribute("srcset", "sm/" + src + " 400w, " + src + " 640w"); el.setAttribute("sizes", w <= 150 ? w + "px" : "(max-width: 699px) 44vw, 200px"); }
    }
    if (!el.hasAttribute("dir") && (tag === "textarea" || (tag === "input" && (!el.type || /^(text|search)$/.test(el.type))))) el.setAttribute("dir", "auto");
    add(el, kids);
    return el;
  }

  /* 2026-12-29 (Ali: remove the plain ring-and-dot cover): an image that never loads gets the same coloured vinyl disc
     drawn for releases and artists without art (svgArt "initial"), its palette seeded by the image address and its
     letter taken from the title shown beside it, so every lost cover differs and none looks empty. */
  NV.lostArtFor = function (img, url) {
    const P = NV.DRAWN || [["#2a1435", "#ff8fb8", "#ffd166"]], p = P[NV.hash(String(url || "")) % P.length];
    const box = img && img.closest ? img.closest(".card, .trow, .qrow, .lib-item, .top-result, .mini, .np, .room, a, li") : null;
    const tEl = box && box.querySelector(".t, .title, .np-title, h3, h2, p");
    const name = ((tEl && tEl.textContent) || (img && img.alt) || "").replace(/[^\p{L}\p{N}]/gu, "");
    return svgArt({ k: "initial", t: name ? Array.from(name)[0] : "\u266a", c1: p[0], c2: p[1], c3: p[2] }, String(url || ""));
  };  function add(el, kids) {
    for (const c of kids) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) add(el, c);
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }
  NV.h = h;

  /* Right-to-left text (Persian, Arabic, Hebrew) in titles, playlist names, tags and the player bar: the element holding it gets dir="auto",
     so it aligns and orders correctly, while English text is left alone. Covers text set later through textContent as well. */
  const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
  /* Not in the Persian interface: there the whole page is right-to-left already, and dir="auto" would turn a Persian
     sentence that opens with an English name into a left-to-right line. NV.setLang clears these marks on switching. */
  const dirFix = (t) => { const el = t.parentElement; if (el && !el.hasAttribute("dir") && !document.documentElement.classList.contains("lang-fa") && RTL.test(t.nodeValue) && !/^(script|style|title|svg|text)$/i.test(el.tagName)) { el.setAttribute("dir", "auto"); el.setAttribute("data-nv-ad", ""); } };
  const dirScan = (n) => { if (n.nodeType === 3) return dirFix(n); if (n.nodeType !== 1) return; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) dirFix(t); };
  NV.autoDir = dirScan;
  new MutationObserver((ms) => { for (const m of ms) { if (m.type === "characterData") dirFix(m.target); else m.addedNodes.forEach(dirScan); } })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  /* Cover skeleton: every .art box shimmers (CSS) until its <img> loads or fails, then gets .x-loaded.
     load/error don't bubble, so one capturing listener covers every cover rendered from now on. */
  const coverDone = (e) => { const t = e.target; if (t && t.tagName === "IMG" && t.parentNode && t.parentNode.classList && t.parentNode.classList.contains("art")) t.parentNode.classList.add("x-loaded"); };
  document.addEventListener("load", coverDone, true);
  /* keyboard in use (Tab, arrows) -> :root.nv-kbd, cleared by the next pointer press; css/home.css keeps every card's
     play button focusable while it is set (2026-12-17, PR 4a) */
  document.addEventListener("keydown", (e) => { if (e.key === "Tab" || e.key.startsWith("Arrow")) document.documentElement.classList.add("nv-kbd"); }, true);
  document.addEventListener("pointerdown", () => document.documentElement.classList.remove("nv-kbd"), { capture: true, passive: true });
  document.addEventListener("error", coverDone, true);

  /* ---------- icons (static markup only) ---------- */
  const IC = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    drift: '<path d="M2 12c2.5-4 5-4 7.5 0s5 4 7.5 0 3.5-3 5-2"/><path d="M2 17c2.5-3 5-3 7.5 0s5 3 7.5 0" opacity=".55"/><path d="M2 7c2.5-3 5-3 7.5 0s5 3 7.5 0" opacity=".55"/>',
    library: '<path d="M4 4v16M9 4v16"/><path d="m14 4.5 5.5 15"/>',
    play: '<path d="M7 4.5v15a.8.8 0 0 0 1.2.7l12.2-7.5a.8.8 0 0 0 0-1.4L8.2 3.8A.8.8 0 0 0 7 4.5z"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    next: '<path d="M5 5.5v13a.7.7 0 0 0 1.1.6l9.7-6.5a.7.7 0 0 0 0-1.2L6.1 4.9A.7.7 0 0 0 5 5.5z"/><rect x="17" y="4.5" width="2.2" height="15" rx="1"/>',
    prev: '<path d="M19 5.5v13a.7.7 0 0 1-1.1.6l-9.7-6.5a.7.7 0 0 1 0-1.2l9.7-6.5a.7.7 0 0 1 1.1.6z"/><rect x="4.8" y="4.5" width="2.2" height="15" rx="1"/>',
    shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="M4 4l5 5"/>',
    repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    heart: '<path d="M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20z"/>',
    queue: '<path d="M3 6h13M3 12h13M3 18h8"/><path d="M17 15v6l5-3z"/>',
    vol: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="m17 9 5 6M22 9l-5 6"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 6-6 6 6 6"/>',
    right: '<path d="m9 6 6 6-6 6"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    gear: '<path d="M10.75 4.50L10.90 2.06L13.10 2.06L13.25 4.50A7.60 7.60 0 0 1 16.42 5.82L18.25 4.20L19.80 5.75L18.18 7.58A7.60 7.60 0 0 1 19.50 10.75L21.94 10.90L21.94 13.10L19.50 13.25A7.60 7.60 0 0 1 18.18 16.42L19.80 18.25L18.25 19.80L16.42 18.18A7.60 7.60 0 0 1 13.25 19.50L13.10 21.94L10.90 21.94L10.75 19.50A7.60 7.60 0 0 1 7.58 18.18L5.75 19.80L4.20 18.25L5.82 16.42A7.60 7.60 0 0 1 4.50 13.25L2.06 13.10L2.06 10.90L4.50 10.75A7.60 7.60 0 0 1 5.82 7.58L4.20 5.75L5.75 4.20L7.58 5.82A7.60 7.60 0 0 1 10.75 4.50Z"/><circle cx="12" cy="12" r="3.2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    drag: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    sort: '<path d="M7 4v16M4 17l3 3 3-3M13 6h8M13 12h6M13 18h4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    /* expand = Lucide maximize-2 (ISC): opens the full-screen Listening Room, as Apple Music's Full Screen Player button;
       pip = Lucide picture-in-picture-2 (ISC): pop-out player, so one icon never means two things */
    expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
    pip: '<path d="M21 9V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h4"/><rect width="10" height="7" x="12" y="13" rx="2"/>',
    room: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
    note: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
    speed: '<path d="M12 13l4-4"/><path d="M3.5 17a9 9 0 1 1 17 0"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
    share: '<path d="M12 15V3M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    /* ambience feature entry (top bar, room, settings, palette): NAVA three-waves, drawn to Lucide rules (24px, 1.75 stroke, round caps); rain stays amb-rain */
    ambience: '<path d="M4.5 6.5c1.25-1.3 2.5-1.3 3.75 0s2.5 1.3 3.75 0 2.5-1.3 3.75 0 2.5 1.3 3.75 0"/><path d="M2 12c1.25-1.3 2.5-1.3 3.75 0s2.5 1.3 3.75 0 2.5-1.3 3.75 0 2.5 1.3 3.75 0 2.5-1.3 3.75 0"/><path d="M4.5 17.5c1.25-1.3 2.5-1.3 3.75 0s2.5 1.3 3.75 0 2.5-1.3 3.75 0 2.5 1.3 3.75 0"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    /* ambience sounds: Lucide 1.93.0 (ISC; moon derived from Feather, MIT): cloud-rain, flame, moon; ocean = Lucide 1.94.0 shell (ISC) so it no longer looks like the three-waves Ambience icon */
    "amb-rain": '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
    "amb-fire": '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
    "amb-ocean": '<path d="M14 11a2 2 0 1 1-4 0 4 4 0 0 1 8 0 6 6 0 0 1-12 0 8 8 0 0 1 16 0 10 10 0 1 1-20 0 11.93 11.93 0 0 1 2.42-7.22 2 2 0 1 1 3.16 2.44"/>',
    "amb-night": '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
    command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
    bolt: '<path d="M13.2 2.5 4.8 13.6h6.4l-1.2 7.9 8.4-11.1H12z"/>',
    qsearch: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
    qmenu: '<path d="M4 6.5h16"/><path d="M4 12h10.5"/><path d="M4 17.5h16"/><circle class="f" cx="18.5" cy="12" r="1.6"/>',
    apps: '<circle class="f" cx="5" cy="5" r="1.9"/><circle class="f" cx="12" cy="5" r="1.9"/><circle class="f" cx="19" cy="5" r="1.9"/><circle class="f" cx="5" cy="12" r="1.9"/><circle class="f" cx="12" cy="12" r="1.9"/><circle class="f" cx="19" cy="12" r="1.9"/><circle class="f" cx="5" cy="19" r="1.9"/><circle class="f" cx="12" cy="19" r="1.9"/><circle class="f" cx="19" cy="19" r="1.9"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  };
  /* Section icons: each part of the app gets a drawing of its own (a house with a note for Home, a lens with a sound
     wave for Search, records on a shelf for the Library…), two-tone: a soft filled body (.d) under the line work. */
  Object.assign(IC, {
    home: '<path class="d" d="M5 10.6 12 4.6l7 6V20H5z"/><path d="M3 11.2 12 3.5l9 7.7"/><path d="M5 9.6V20h14V9.6"/><path d="M13.6 17.4v-5.8l3-1v1.7"/><circle class="f" cx="12" cy="17.5" r="1.7"/>',
    search: '<circle class="d" cx="10.5" cy="10.5" r="7"/><circle cx="10.5" cy="10.5" r="7"/><path d="m20.5 20.5-4.8-4.8"/><path d="M7.6 9.6v1.8M10.5 7.6v5.8M13.4 9.6v1.8"/>',
    drift: '<circle class="d" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><path d="M3.4 13.2c2.2-2.6 4.3-2.6 6.4 0s4.3 2.6 6.4 0c1.4-1.6 2.8-2.1 4.4-1.4"/><path class="f" d="M15.6 5.6l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z"/>',
    library: '<rect class="d" x="3" y="4" width="4" height="16" rx="1"/><rect x="3" y="4" width="4" height="16" rx="1"/><rect x="8.6" y="6.5" width="3.4" height="13.5" rx="1"/><circle class="d" cx="17" cy="14.6" r="5.4"/><circle cx="17" cy="14.6" r="5.4"/><circle class="f" cx="17" cy="14.6" r="1.4"/>',
    stats: '<rect class="d" x="3" y="12" width="4" height="8" rx="1.2"/><rect class="d" x="10" y="7" width="4" height="13" rx="1.2"/><rect class="d" x="17" y="10" width="4" height="10" rx="1.2"/><rect x="3" y="12" width="4" height="8" rx="1.2"/><rect x="10" y="7" width="4" height="13" rx="1.2"/><rect x="17" y="10" width="4" height="10" rx="1.2"/><path class="f" d="M5 3.6l.6 1.5 1.5.6-1.5.6L5 7.8l-.6-1.5-1.5-.6 1.5-.6z"/>',
    clock: '<circle class="d" cx="12.5" cy="12" r="8"/><path d="M4.7 9.6A8 8 0 1 1 5.1 15.6"/><path d="M3.2 5.8v4.3h4.3"/><path d="M12.5 7.8v4.4l2.9 1.9"/>',
    upload: '<path class="d" d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2h9A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2h9A1.5 1.5 0 0 1 21 9.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M12 17.2v-6.4M9.4 13.4 12 10.8l2.6 2.6"/>',
    gear: '<path class="d" d="M10.75 4.50L10.90 2.06L13.10 2.06L13.25 4.50A7.60 7.60 0 0 1 16.42 5.82L18.25 4.20L19.80 5.75L18.18 7.58A7.60 7.60 0 0 1 19.50 10.75L21.94 10.90L21.94 13.10L19.50 13.25A7.60 7.60 0 0 1 18.18 16.42L19.80 18.25L18.25 19.80L16.42 18.18A7.60 7.60 0 0 1 13.25 19.50L13.10 21.94L10.90 21.94L10.75 19.50A7.60 7.60 0 0 1 7.58 18.18L5.75 19.80L4.20 18.25L5.82 16.42A7.60 7.60 0 0 1 4.50 13.25L2.06 13.10L2.06 10.90L4.50 10.75A7.60 7.60 0 0 1 5.82 7.58L4.20 5.75L5.75 4.20L7.58 5.82A7.60 7.60 0 0 1 10.75 4.50Z"/><path d="M10.75 4.50L10.90 2.06L13.10 2.06L13.25 4.50A7.60 7.60 0 0 1 16.42 5.82L18.25 4.20L19.80 5.75L18.18 7.58A7.60 7.60 0 0 1 19.50 10.75L21.94 10.90L21.94 13.10L19.50 13.25A7.60 7.60 0 0 1 18.18 16.42L19.80 18.25L18.25 19.80L16.42 18.18A7.60 7.60 0 0 1 13.25 19.50L13.10 21.94L10.90 21.94L10.75 19.50A7.60 7.60 0 0 1 7.58 18.18L5.75 19.80L4.20 18.25L5.82 16.42A7.60 7.60 0 0 1 4.50 13.25L2.06 13.10L2.06 10.90L4.50 10.75A7.60 7.60 0 0 1 5.82 7.58L4.20 5.75L5.75 4.20L7.58 5.82A7.60 7.60 0 0 1 10.75 4.50Z"/><circle cx="12" cy="12" r="3.2"/>',
    info: '<path class="d" d="M5 3.5h10.5L19 7v13.5H5z"/><path d="M5 3.5h10.5L19 7v13.5H5z"/><path d="M15.5 3.5V7H19"/><path d="M12 11v5.5M12 8.2h.01"/>',
    heart: '<path class="d" d="M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20z"/><path d="M12 20s-7.5-4.6-9.2-9.4C1.6 7.2 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.2 4.4 6.6C19.5 15.4 12 20 12 20z"/>',
    sparkle: '<path d="M4 20 14.5 9.5"/><path d="m12.8 7.8 3.4 3.4"/><path class="f" d="M18 2.8l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/><path class="f" d="M8.6 3.8l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z"/><path class="f" d="M19.6 12.6l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z"/>',
    about: '<circle class="d" cx="12" cy="12" r="9.2"/><circle cx="12" cy="12" r="9.2"/><path d="M10.4 10.8h1.9v5.6M10.2 16.4h4"/><circle class="f" cx="12.1" cy="7.6" r="1.3"/>',
    disc: '<circle class="d" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5" opacity=".6"/>',
    note: '<circle class="d" cx="6.5" cy="18" r="3"/><circle class="d" cx="17.5" cy="16" r="3"/><path d="M9.5 18V5.5l11-2.2V16"/><circle cx="6.5" cy="18" r="3"/><circle cx="17.5" cy="16" r="3"/><path d="M9.5 9l11-2.2"/>',
  });
  const FILLED = { play: 1, pause: 1, next: 1, prev: 1 };
  function icon(name, cls) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    s.setAttribute("class", "i" + (FILLED[name] ? " fill" : "") + (cls ? " " + cls : "")); s.setAttribute("data-icon", name);
    s.innerHTML = IC[name] || IC.note; // static, trusted markup
    return s;
  }
  NV.icon = icon;
  /* Play/pause glyph pair: both icons stay in the button and cross-fade/morph via CSS (.is-playing), so every
     play button in the app switches the same way. NV.ppSet(btn, on) upgrades a button's single play icon in place. */
  NV.ppIcon = () => h("span", { class: "ppi", "aria-hidden": "true" }, icon("play", "ppi-play"), icon("pause", "ppi-pause"));
  NV.ppSet = function (btn, on) {
    if (!btn) return;
    if (!btn.querySelector(":scope > .ppi")) {
      const old = btn.querySelector(":scope > svg.i");
      const pi = NV.ppIcon();
      if (old) old.replaceWith(pi); else btn.prepend(pi);
    }
    btn.classList.toggle("is-playing", !!on);
  };
  NV.iconBtn = (name, label, onclick, extra = {}) => h("button", Object.assign({ class: "icon-btn" + (extra.cls ? " " + extra.cls : ""), type: "button", "aria-label": label, title: label, onclick }, extra.attrs || {}), icon(name));

  /* ---------- formatting ---------- */
  NV.fmt = (s) => { if (!isFinite(s) || s < 0) return "–:––"; s = Math.floor(s); const m = Math.floor(s / 60); return m + ":" + String(s % 60).padStart(2, "0"); };
  NV.fmtLong = (s) => { s = Math.round(s); const hh = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return hh ? `${hh} hr ${m} min` : `${m} min ${s % 60} sec`; };
  /* search key: accents off, lower case; Persian: Arabic ي/ك as ی/ک, ة as ه, no ZWNJ or diacritics (so آ matches ا),
     Persian and Arabic-Indic digits as 0–9 */
  NV.norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0653-\u0655]/g, "")
    .replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/ة/g, "ه").replace(/[\u200c\u200d\u200e\u200f]/g, "")
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).toLowerCase();

  /* ---------- artwork ---------- */
  const escX = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
  const svgCache = new Map();
  function svgArt(s, seedStr) {
    /* Persian interface: the cover's word is written in Persian, upright, right-aligned */
    const fa = document.documentElement.classList.contains("lang-fa") && NV.t;
    const key = JSON.stringify(s) + (seedStr || "") + (fa ? "|fa" : "");
    if (svgCache.has(key)) return svgCache.get(key);
    const tw = fa && s.t ? NV.t(s.t).replace(/[\u2066-\u2069\ue000\ue001]/g, "") : s.t || "";
    const isFa = /[\u0600-\u06ff]/.test(tw);
    const FF = isFa ? "Vazirmatn,Tahoma,'Segoe UI',sans-serif" : "Georgia,serif", FS = isFa ? "normal" : "italic";
    const c1 = s.c1, c2 = s.c2, t = escX(tw);
    const r = NV.hash(key);
    let body = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="#0b0a0e"/></linearGradient><radialGradient id="h" cx=".7" cy=".25" r=".6"><stop offset="0" stop-color="${c2}" stop-opacity=".35"/><stop offset="1" stop-color="${c2}" stop-opacity="0"/></radialGradient></defs><rect width="400" height="400" fill="url(#g)"/><rect width="400" height="400" fill="url(#h)"/>`;
    /* richer generated covers: soft blurred colour fields, film grain and a motif drawn with light */
    const fx = (id) => `<filter id="b${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="46"/></filter><filter id="n${id}"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter>`;
    const wrapS = (b) => { const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${b}</svg>`); svgCache.set(key, url); return url; };
    if (s.k === "grad" || s.k === "aurora") {
      const x1 = 60 + (r % 120), y1 = 40 + ((r >> 3) % 120), x2 = 230 + ((r >> 5) % 120), y2 = 220 + ((r >> 7) % 120);
      let w = "";
      for (let i = 0; i < 7; i++) { const yy = 150 + i * 22 + ((r >> i) % 14); w += `<path d="M-10 ${yy} C 110 ${yy - 60 - i * 4}, 250 ${yy + 70}, 410 ${yy - 20}" fill="none" stroke="#fff" stroke-opacity="${0.05 + i * 0.022}" stroke-width="${1 + (i % 3) * 0.6}"/>`; }
      const big = t ? `<text x="${isFa ? 356 : 40}" y="${isFa ? 300 : 352}"${isFa ? ' text-anchor="end"' : ""} font-family="${isFa ? FF : "'Fraunces',Georgia,serif"}" font-weight="700" font-size="150" fill="#fff" fill-opacity=".92" style="paint-order:stroke" stroke="#000" stroke-opacity=".12" stroke-width="6">${t}</text>` : "";
      return wrapS(`<defs>${fx("a")}<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="#09080c"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><g filter="url(#ba)"><circle cx="${x1}" cy="${y1}" r="150" fill="${c2}" opacity=".9"/><circle cx="${x2}" cy="${y2}" r="130" fill="${c1}" opacity=".9"/><circle cx="${x2 - 40}" cy="${y1 + 60}" r="90" fill="#ffffff" opacity=".16"/></g>${w}<rect width="400" height="400" filter="url(#na)" opacity=".9"/><rect x=".5" y=".5" width="399" height="399" fill="none" stroke="#fff" stroke-opacity=".08"/>${big}`);
    }
    if (s.k === "sleeve") {
      /* an album or single with no cover: a dark sleeve card with a large cream initial, and the vinyl record
         sliding out of it to the right. Same palettes and OKLCH disc tones as the artist covers, different layout. */
      const c3 = s.c3 || c2;
      const mixc = (a, b, k) => "#" + [0, 2, 4].map(i => Math.round(parseInt(a.slice(1 + i, 3 + i), 16) + (parseInt(b.slice(1 + i, 3 + i), 16) - parseInt(a.slice(1 + i, 3 + i), 16)) * k).toString(16).padStart(2, "0")).join("");
      const linl = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const huec = h => { const [r, g, b] = [1, 3, 5].map(i => linl(parseInt(h.slice(i, i + 2), 16))); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180 / Math.PI; };
      const lchc = (Lv, Cv, Hv) => { const rgbOf = C => { const a = C * Math.cos(Hv * Math.PI / 180), b = C * Math.sin(Hv * Math.PI / 180); const l = Math.pow(Lv + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(Lv - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(Lv - 0.0894841775 * a - 1.291485548 * b, 3); return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; }; const ok = c => c.every(v => v >= -1e-4 && v <= 1.0001); let c = Cv; if (!ok(rgbOf(c))) { let lo = 0, hi = Cv; for (let i = 0; i < 24; i++) { const md = (lo + hi) / 2; if (ok(rgbOf(md))) lo = md; else hi = md; } c = lo; } return "#" + rgbOf(c).map(v => { v = Math.max(0, Math.min(1, v)); v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, "0"); }).join(""); };
      const L = isFa ? t : t.toUpperCase();
      const ax = 40 + (r % 320), ay = 50 + ((r >> 4) % 300), bx = 360 - ((r >> 2) % 320), by = 360 - ((r >> 6) % 300);
      const cx = 276, cy = 202, R = 132;
      let grooves = "";
      for (let i = 0; i < 8; i++) grooves += `<circle cx="${cx}" cy="${cy}" r="${(R * 0.46 + i * (R * 0.5 / 7)).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="${i % 3 === 0 ? ".48" : ".28"}" stroke-width="${i % 3 === 0 ? "1.3" : "1"}"/>`;
      let stars = "";
      for (let i = 0; i < 4; i++) {
        const an = ((r >> (i * 2 + 2)) % 360) * Math.PI / 180, rr = 150 + ((r >> (i + 1)) % 24);
        const sx = (200 + Math.cos(an) * rr).toFixed(1), sy = (200 + Math.sin(an) * rr).toFixed(1), st = (3.2 + ((r >> i) % 3) * 1.2) * 2;
        stars += `<path d="M${sx} ${(+sy - st).toFixed(1)} Q${sx} ${sy} ${(+sx + st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy + st).toFixed(1)} Q${sx} ${sy} ${(+sx - st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy - st).toFixed(1)}Z" fill="#fff" fill-opacity="${(0.6 + ((r >> i) % 3) * 0.12).toFixed(2)}"/>`;
      }
      return wrapS(`<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset=".52" stop-color="${c3}"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="disc" cx=".38" cy=".32" r=".9"><stop offset="0" stop-color="${lchc(.64, .105, huec(c3))}"/><stop offset=".55" stop-color="${lchc(.61, .10, huec(mixc(c2, c3, .45)))}"/><stop offset="1" stop-color="${lchc(.56, .095, huec(c2))}"/></radialGradient><linearGradient id="pn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${mixc(c1, "#0d0b12", .55)}"/></linearGradient><linearGradient id="cr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf8"/><stop offset="1" stop-color="${mixc("#fffaf0", c3, .28)}"/></linearGradient><radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></radialGradient><filter id="bI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="36"/></filter><filter id="sI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter><filter id="dI" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#000" flood-opacity=".45"/></filter><filter id="nI"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter></defs><rect width="400" height="400" fill="url(#bg)"/><g filter="url(#bI)"><circle cx="${ax}" cy="${ay}" r="150" fill="#fff" opacity=".42"/><circle cx="${bx}" cy="${by}" r="150" fill="${c1}" opacity=".7"/><circle cx="${200 + ((r % 80) - 40)}" cy="${100 + ((r >> 3) % 60)}" r="95" fill="${c3}" opacity=".55"/></g><circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#disc)"/>${grooves}<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="2.5"/><g filter="url(#sI)" opacity=".85"><path d="M${(cx - R * .88).toFixed(1)} ${(cy - R * .44).toFixed(1)} A${(R * .95).toFixed(1)} ${(R * .95).toFixed(1)} 0 0 1 ${(cx + R * .28).toFixed(1)} ${(cy - R * .9).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="7" stroke-linecap="round"/></g><circle cx="${cx}" cy="${cy}" r="54" fill="#fffaf0" stroke="${c1}" stroke-opacity=".92" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="45" fill="none" stroke="${c2}" stroke-opacity=".35" stroke-width="1"/><circle cx="${cx}" cy="${cy}" r="8" fill="${c1}" fill-opacity=".85"/><circle cx="${cx}" cy="${cy}" r="14" fill="none" stroke="${c2}" stroke-opacity=".6" stroke-width="1.4"/><g transform="translate(0 14) rotate(-4 111 160)"><g filter="url(#dI)"><path d="M22 84 Q110 62 200 86 L200 236 Q110 258 22 236 Z" fill="#fffaf0" stroke="${c1}" stroke-opacity=".9" stroke-width="3"/><path d="M32 92 Q112 74 192 94 L192 228 Q112 246 32 228 Z" fill="none" stroke="${c2}" stroke-opacity=".45" stroke-width="1.3" stroke-dasharray="2 8"/></g><text x="108" y="160" text-anchor="middle" dominant-baseline="central" font-family="${isFa ? FF : "Georgia,'Times New Roman',serif"}" font-style="${FS}" font-weight="${isFa ? 800 : 700}" font-size="${isFa ? 100 : 124}" fill="${c1}">${L}</text></g>${stars}<rect width="400" height="400" fill="url(#vg)"/><rect width="400" height="400" filter="url(#nI)" opacity=".8"/>`);
    }
    if (s.k === "initial") {
      /* an artist with no picture: a vinyl disc with fine grooves over a bright two-colour sky, a warm paper label
         with the first letter of the name, a glossy rim light and a few stars. Deterministic per artist. */
      const c3 = s.c3 || c2;
      const mixc = (a, b, k) => "#" + [0, 2, 4].map(i => Math.round(parseInt(a.slice(1 + i, 3 + i), 16) + (parseInt(b.slice(1 + i, 3 + i), 16) - parseInt(a.slice(1 + i, 3 + i), 16)) * k).toString(16).padStart(2, "0")).join("");
      /* equal perceived lightness for every palette: colours are built in OKLCH (lightness, chroma, hue), so the violet does not look lighter than the rest */
      const linl = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      const huec = h => { const [r, g, b] = [1, 3, 5].map(i => linl(parseInt(h.slice(i, i + 2), 16))); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return Math.atan2(0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * 180 / Math.PI; };
      const lchc = (Lv, Cv, Hv) => { const rgbOf = C => { const a = C * Math.cos(Hv * Math.PI / 180), b = C * Math.sin(Hv * Math.PI / 180); const l = Math.pow(Lv + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(Lv - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(Lv - 0.0894841775 * a - 1.291485548 * b, 3); return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; }; const ok = c => c.every(v => v >= -1e-4 && v <= 1.0001); let c = Cv; if (!ok(rgbOf(c))) { let lo = 0, hi = Cv; for (let i = 0; i < 24; i++) { const md = (lo + hi) / 2; if (ok(rgbOf(md))) lo = md; else hi = md; } c = lo; } return "#" + rgbOf(c).map(v => { v = Math.max(0, Math.min(1, v)); v = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, "0"); }).join(""); };
      const L = isFa ? t : t.toUpperCase();
      const rot = r % 360, ax = 60 + (r % 280), ay = 70 + ((r >> 4) % 260), bx = 340 - ((r >> 2) % 280), by = 330 - ((r >> 6) % 250);
      let grooves = "";
      for (let i = 0; i < 8; i++) grooves += `<circle cx="200" cy="200" r="${(82 + i * 9.5).toFixed(1)}" fill="none" stroke="#fff" stroke-opacity="${i % 3 === 0 ? ".48" : ".28"}" stroke-width="${i % 3 === 0 ? "1.3" : "1"}"/>`;
      let stars = "";
      const nSt = 4 + (r % 2);
      for (let i = 0; i < nSt; i++) {
        const an = ((r >> (i * 2 + 1)) % 360) * Math.PI / 180, rr = 168 + ((r >> (i + 2)) % 24);
        const sx = (200 + Math.cos(an) * rr).toFixed(1), sy = (200 + Math.sin(an) * rr).toFixed(1), st = (3.5 + ((r >> i) % 3) * 1.4) * 2;
        stars += `<path d="M${sx} ${(+sy - st).toFixed(1)} Q${sx} ${sy} ${(+sx + st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy + st).toFixed(1)} Q${sx} ${sy} ${(+sx - st).toFixed(1)} ${sy} Q${sx} ${sy} ${sx} ${(+sy - st).toFixed(1)}Z" fill="#fff" fill-opacity="${(0.6 + ((r >> i) % 3) * 0.13).toFixed(2)}"/>`;
      }
      return wrapS(`<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset=".52" stop-color="${c3}"/><stop offset="1" stop-color="${c1}"/></linearGradient><radialGradient id="disc" cx=".38" cy=".32" r=".9"><stop offset="0" stop-color="${lchc(.64, .105, huec(c3))}"/><stop offset=".55" stop-color="${lchc(.61, .10, huec(mixc(c2, c3, .45)))}"/><stop offset="1" stop-color="${lchc(.56, .095, huec(c2))}"/></radialGradient><radialGradient id="vg" cx=".5" cy=".5" r=".72"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient><filter id="bI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="36"/></filter><filter id="sI" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter><filter id="dI" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity=".32"/></filter><filter id="nI"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .07 0"/></filter></defs><rect width="400" height="400" fill="url(#bg)"/><g filter="url(#bI)"><circle cx="${ax}" cy="${ay}" r="150" fill="#fff" opacity=".42"/><circle cx="${bx}" cy="${by}" r="150" fill="${c1}" opacity=".7"/><circle cx="${200 + ((r % 80) - 40)}" cy="${120 + ((r >> 3) % 60)}" r="95" fill="${c3}" opacity=".55"/></g><circle cx="200" cy="200" r="158" fill="url(#disc)"/>${grooves}<circle cx="200" cy="200" r="158" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.5"/><g filter="url(#sI)" opacity=".8"><path d="M62 132 A150 150 0 0 1 236 54" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="8" stroke-linecap="round"/></g><circle cx="200" cy="200" r="174" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.8" stroke-dasharray="2 10" transform="rotate(${rot} 200 200)"/><circle cx="200" cy="200" r="72" fill="#fffaf0" stroke="${c1}" stroke-opacity=".92" stroke-width="3"/><circle cx="200" cy="200" r="63" fill="none" stroke="${c2}" stroke-opacity=".3" stroke-width="1"/><text x="200" y="200" text-anchor="middle" dominant-baseline="central" font-family="${isFa ? FF : "Georgia,'Times New Roman',serif"}" font-style="${FS}" font-weight="${isFa ? 800 : 700}" font-size="${isFa ? 86 : 112}" fill="${c1}" filter="url(#dI)">${L}</text>${stars}<circle cx="200" cy="200" r="200" fill="url(#vg)"/><rect width="400" height="400" filter="url(#nI)" opacity=".8"/>`);
    }
    if (s.k === "cover") {
      /* a cover drawn in place of source art the owner took off (data/cover-overrides.json): warm paper, amber ink,
         the title set large and the artist below, a ring motif seeded by the id. Same picture every visit. */
      const PAPER = [["#f3e9d8", "#a35a00"], ["#efe2cc", "#8a4b00"], ["#f6eee2", "#b8650a"], ["#ece0d0", "#7a4300"]][r % 4];
      const words = String(s.t || "").replace(/\s*[([{].*$/, "").trim().split(/\s+/).filter(Boolean);
      const lines = []; let cur = "";
      for (const w of words) { if ((cur + " " + w).trim().length > 14 && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim(); }
      if (cur) lines.push(cur);
      if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].replace(/\s*\S*$/, "") + "\u2026"; }
      const longest = Math.max(1, ...lines.map((l) => l.length)), fs = Math.max(28, Math.min(54, Math.floor(480 / longest)));
      const tf = /[\u0600-\u06ff]/.test(s.t || ""), af = /[\u0600-\u06ff]/.test(s.a || "");
      const x = tf ? 356 : 44, anc = tf ? ' text-anchor="end"' : "", y0 = 300 - (lines.length - 1) * fs * 1.08;
      const tt = lines.map((l, i) => `<text x="${x}" y="${Math.round(y0 + i * fs * 1.08)}"${anc} font-family="${tf ? FF : "'Fraunces',Georgia,serif"}" font-weight="700" font-size="${fs}" fill="#1b1208">${escX(l)}</text>`).join("");
      const at = s.a ? `<text x="${af ? 356 : 44}" y="352"${af ? ' text-anchor="end"' : ""} font-family="${af ? "Vazirmatn,Tahoma,sans-serif" : "Georgia,serif"}" font-style="${af ? "normal" : "italic"}" font-size="22" fill="${PAPER[1]}">${escX(String(s.a).slice(0, 34))}</text>` : "";
      /* 2026-12-20 (Ali: the ring-and-dot sleeve looked empty): a typographic sleeve in the release's own palette
         (DRAWN in js/data.js, seeded by the id): dark ground, three bold bands, the title large, the artist below */
      const C1 = s.c1 || "#2a1435", C2 = s.c2 || "#ff8fb8", C3 = s.c3 || "#ffd166", tilt = (r % 2 ? 1 : -1) * (8 + (r % 9));
      const bands = [0, 1, 2].map((i) => `<rect x="-60" y="${40 + i * 34 + ((r >> (i + 3)) % 10)}" width="520" height="${18 + ((r >> i) % 3) * 6}" fill="${i === 1 ? C3 : C2}" opacity="${i === 2 ? ".55" : ".9"}" transform="rotate(${tilt} 200 100)"/>`).join("");
      const tt2 = lines.map((l, i) => `<text x="${x}" y="${Math.round(y0 + 20 + i * fs * 1.08)}"${anc} font-family="${tf ? FF : "'Fraunces',Georgia,serif"}" font-weight="700" font-size="${fs}" fill="#fbf4ea">${escX(l)}</text>`).join("");
      const at2 = s.a ? `<text x="${af ? 356 : 44}" y="368"${af ? ' text-anchor="end"' : ""} font-family="${af ? "Vazirmatn,Tahoma,sans-serif" : "system-ui,sans-serif"}" font-weight="600" font-size="20" letter-spacing=".5" fill="${C3}">${escX(String(s.a).slice(0, 30))}</text>` : "";
      return wrapS(`<defs>${fx("c")}<linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C1}"/><stop offset="1" stop-color="#0d0b10"/></linearGradient></defs><rect width="400" height="400" fill="url(#cg)"/>${bands}${tt2}${at2}<rect width="400" height="400" filter="url(#nc)" opacity=".35"/>`);
    }
    if (s.k === "rings" && !t) {
      /* an imported file: a vinyl record with a coloured label and a sheen */
      let grooves = "";
      for (let i = 0; i < 16; i++) grooves += `<circle cx="200" cy="200" r="${78 + i * 7}" fill="none" stroke="#fff" stroke-opacity="${0.03 + (i % 4) * 0.012}"/>`;
      return wrapS(`<defs>${fx("v")}<radialGradient id="lab" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></radialGradient><linearGradient id="sh" x1="0" y1="0" x2="1" y2="1"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".14"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><rect width="400" height="400" fill="${c1}"/><g filter="url(#bv)"><circle cx="90" cy="70" r="140" fill="${c2}" opacity=".45"/><circle cx="340" cy="360" r="140" fill="#000" opacity=".5"/></g><circle cx="200" cy="200" r="190" fill="#0c0b0f"/>${grooves}<circle cx="200" cy="200" r="190" fill="url(#sh)"/><circle cx="200" cy="200" r="64" fill="url(#lab)"/><circle cx="200" cy="200" r="64" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="2"/><circle cx="200" cy="200" r="7" fill="#0c0b0f"/><rect width="400" height="400" filter="url(#nv)"/>`);
    }
    if (s.k === "liked") {
      body = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a1228"/><stop offset="1" stop-color="#140a10"/></linearGradient><radialGradient id="h" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="#f472b6" stop-opacity=".4"/><stop offset="1" stop-color="#f472b6" stop-opacity="0"/></radialGradient><linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ccf"/><stop offset="1" stop-color="#d63384"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><rect width="400" height="400" fill="url(#h)"/><path d="M200 312C200 312 96 250 96 174C96 134 125 106 160 106C181 106 195 117 200 129C205 117 219 106 240 106C275 106 304 134 304 174C304 250 200 312 200 312Z" fill="url(#k)"/><path d="M146 150C152 138 162 132 174 131" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="9" stroke-linecap="round"/><g fill="#ffd1e8" opacity=".55"><circle cx="92" cy="96" r="3"/><circle cx="318" cy="84" r="2.5"/><circle cx="334" cy="300" r="3"/><circle cx="70" cy="290" r="2"/></g><g fill="none" stroke="#ffb3d6" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"><path d="M318 140v-34l22-6v30"/><circle cx="312" cy="142" r="7" fill="#ffb3d6" fill-opacity=".5" stroke="none"/><circle cx="334" cy="132" r="7" fill="#ffb3d6" fill-opacity=".5" stroke="none"/><path d="M78 212v-26"/><circle cx="72" cy="214" r="6" fill="#ffb3d6" fill-opacity=".45" stroke="none"/></g><defs>${fx("l")}</defs><rect width="400" height="400" filter="url(#nl)"/>`;
      const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${body}</svg>`);
      svgCache.set(key, url); return url;
    }
    for (let i = 0; i < 26; i++) { const x = (r * (i + 3) * 7919) % 400, y = (r * (i + 11) * 104729) % 260; body += `<circle cx="${x}" cy="${y}" r="${(i % 3) * 0.6 + 0.6}" fill="${c2}" opacity="${0.25 + (i % 4) * 0.1}"/>`; }
    if (s.k === "moon") { const ph = 30 + (r % 70); body += `<circle cx="250" cy="150" r="92" fill="${c2}"/><circle cx="${250 - ph}" cy="${140 - (r % 20)}" r="92" fill="${c1}"/><circle cx="250" cy="150" r="130" fill="none" stroke="${c2}" stroke-opacity=".2"/>`; }
    if (s.k === "mono") body += `<rect x="24" y="24" width="352" height="352" fill="none" stroke="${c2}" stroke-opacity=".5"/><text x="200" y="230" text-anchor="middle" font-family="${FF}" font-size="${isFa ? (t.length > 5 ? 64 : 84) : t.length > 3 ? 72 : 120}" font-weight="${isFa ? 700 : 400}" font-style="${FS}" fill="${c2}">${t}</text>`;
    if (s.k === "staff") { for (let i = 0; i < 5; i++) body += `<line x1="30" x2="370" y1="${150 + i * 18}" y2="${150 + i * 18}" stroke="${c2}" stroke-opacity=".55" stroke-width="1.5"/>`; for (let i = 0; i < 7; i++) body += `<ellipse cx="${70 + i * 45}" cy="${150 + ((r >> i) % 9) * 9}" rx="10" ry="7" fill="${c2}" transform="rotate(-20 ${70 + i * 45} ${150 + ((r >> i) % 9) * 9})"/>`; }
    if (s.k === "rings") for (let i = 0; i < 9; i++) body += `<circle cx="200" cy="190" r="${20 + i * 18}" fill="none" stroke="${c2}" stroke-opacity="${0.9 - i * 0.09}" stroke-width="${i % 3 ? 1 : 2.5}"/>`;
    if (s.k === "sun") { body += `<circle cx="200" cy="260" r="120" fill="${c2}"/>`; for (let i = 0; i < 6; i++) body += `<rect x="0" y="${270 + i * 16}" width="400" height="${4 + i}" fill="${c1}"/>`; }
    if (s.k === "grad") body += `<circle cx="${100 + (r % 200)}" cy="${120 + (r % 120)}" r="160" fill="${c2}" opacity=".55"/><text x="${isFa ? 368 : 32}" y="360"${isFa ? ' text-anchor="end"' : ""} font-family="${FF}" font-size="140" fill="#fff" opacity=".9">${t}</text>`;
    if (s.k !== "mono" && s.k !== "grad" && t) body += `<text x="${isFa ? 372 : 28}" y="372"${isFa ? ' text-anchor="end"' : ""} font-family="${FF}" font-size="${isFa ? 34 : 30}" font-weight="${isFa ? 700 : 400}" font-style="${FS}" fill="${c2}" opacity=".95">${t}</text>`;
    const url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${body}</svg>`);
    svgCache.set(key, url);
    return url;
  }
  NV.svgArt = svgArt;
  /* painted artwork for playlists that have no cover of their own (8 pieces, one per artwork choice) */
  function playlistArt(i) { return NV.asset("art_a" + ((Math.abs(i | 0) % 8) + 1) + ".webp"); }
  NV.playlistArt = playlistArt;
  /* a playlist without its own cover wears the covers of its first tracks: a 2x2 grid of four different covers, or the first cover when there are fewer */
  /* 2026-12-17 (PR 4a): a cover scaled down off the main thread (createImageBitmap with resize), so drawing it on a
     canvas costs almost nothing; falls back to the decoded <img>. */
  const smallBitmap = (im, w) => (window.createImageBitmap ? createImageBitmap(im, { resizeWidth: w, resizeHeight: w, resizeQuality: "medium" }).catch(() => im) : Promise.resolve(im));
  NV.smallBitmap = smallBitmap;
  const mosaicCache = new Map(), mosaicBusy = new Set();
  function mosaicFor(x) {
    const urls = [];
    for (const id of (x.tracks || [])) {
      const t = NV.track(id); if (!t) continue;
      const u = artUrl(t, "track"); if (u && !urls.includes(u)) urls.push(u);
      if (urls.length === 4) break;
    }
    if (!urls.length) return null;
    if (urls.length < 4) return urls[0];
    const key = urls.join("|");
    if (mosaicCache.has(key)) return mosaicCache.get(key);
    const tag = "#mosaic-" + NV.hash(key).toString(36);
    if (!mosaicBusy.has(key)) {
      mosaicBusy.add(key);
      /* 2026-12-17 (PR 4a): the four covers are scaled down off the main thread (createImageBitmap), drawn in idle time and
         encoded with the asynchronous canvas.toBlob, so a mix cover never costs a long task (it used to be a
         synchronous decode + toDataURL of ~150 ms at 4x CPU during Home's first load). */
      const ric = window.requestIdleCallback || ((f) => setTimeout(f, 30));
      const put = (out) => { mosaicCache.set(key, out); document.querySelectorAll("img").forEach((img) => { if (img.getAttribute("src") === urls[0] + tag) img.src = out; }); };
      Promise.all(urls.map((u) => new Promise((ok) => { const im = new Image(); im.decoding = "async"; if (/^https?:/.test(u)) im.crossOrigin = "anonymous"; im.onerror = () => ok(null);
        im.onload = () => smallBitmap(im, 240).then(ok); im.src = u; }))).then((ims) => ric(() => {
        try {
          const cv = document.createElement("canvas"); cv.width = cv.height = 480; const g = cv.getContext("2d");
          g.fillStyle = "#111"; g.fillRect(0, 0, 480, 480);
          ims.forEach((im, i) => { if (im) g.drawImage(im, (i % 2) * 240, Math.floor(i / 2) * 240, 240, 240); });
          if (cv.toBlob) cv.toBlob((bl) => put(bl ? URL.createObjectURL(bl) : urls[0]), "image/webp", 0.85);
          else { let out = cv.toDataURL("image/webp", 0.85); if (!/^data:image\/webp/.test(out)) out = cv.toDataURL("image/jpeg", 0.85); put(out); }
        } catch (e) { put(urls[0]); }
      }, { timeout: 2000 }));
    }
    return urls[0] + tag;
  }
  const PALETTES = [["#3a1c0a", "#f2a541"], ["#13241f", "#7fc4c0"], ["#24161c", "#e8a0b0"], ["#1a1f3a", "#9fb4ff"], ["#2a2a1a", "#d9d27a"], ["#2c1a2e", "#c49af2"], ["#1d2a24", "#8fd19e"], ["#30201a", "#ef7a6a"]];
  NV.PALETTES = PALETTES;

  function artUrl(x, type) {
    if (!x) return "";
    if (type === "artist") return x.img || (x.art ? svgArt(x.art) : NV.asset(NV.hash(x.id || x.name || "a") % 2 ? "art_import2.webp" : "art_import1.webp"));
    if (type === "playlist") {
      if (x.cover) return x.cover;
      if (x.art) return svgArt(x.art);
      if (x.smart) return NV.asset("art_smart.webp");
      if (x.paletteSet) return playlistArt(x.palette || 0);
      const mos = mosaicFor(x); if (mos) return mos;
      return playlistArt(x.palette != null ? x.palette : NV.hash(x.id || x.title || "p"));
    }
    if (type === "album") return x.cover || svgArt(x.art);
    // track
    if (x.kind === "import") return x.cover || NV.asset(NV.hash(x.id) % 2 ? "art_import2.webp" : "art_import1.webp");
    const al = D().AL[x.albumId];
    return al ? artUrl(al, "album") : "";
  }
  function initials(n) { return String(n || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 3); }
  NV.artUrl = artUrl;
  NV.artFor = (t) => artUrl(t, "track");
  /* "Made for you" mixes: painted covers for the daily, discover and night mixes; a genre mix wears a cover from that genre */
  NV.mixArt = function (m) {
    const own = { daily: "mix_daily.webp", discover: "mix_discover.webp", night: "mix_night.webp" }[m.id];
    if (own) return NV.asset(own);
    if (m.id.startsWith("g-")) {
      const g = m.id.slice(2), al = D().albums.find((a) => a.cover && (a.genre === g || (g === "classical" && a.kind === "classic" && a.cat !== "open")));
      if (al) return al.cover;
    }
    return playlistArt(NV.hash(m.id));
  };
  NV.artEl = function (x, type, opts = {}) {
    const url = artUrl(x, type);
    const img = h("img", { src: url, alt: opts.alt || "", loading: opts.eager ? "eager" : "lazy", decoding: "async", width: opts.size || 300, height: opts.size || 300, draggable: "false" });
    img.addEventListener("error", () => {
      if (x.cat === "open" || (x.albumId && D().AL[x.albumId] && D().AL[x.albumId].cat === "open")) {
        // a VPN-only item keeps its card (empty frame + VPN label) so people in Iran still see it exists
        const vpn = x.vpn || (x.albumId && D().AL[x.albumId] && D().AL[x.albumId].vpn);
        if (vpn) { img.style.visibility = "hidden"; return; }
        const c = img.closest(".card"); if (c) { c.hidden = true; return; } }
      const fb = svgArt({ k: "rings", t: "", c1: "#2d2932", c2: "#8f877d" }); if (img.src !== fb) img.src = fb; }, { once: true });
    return h("div", { class: "art" + (opts.round ? " round" : "") + (opts.cls ? " " + opts.cls : "") }, img);
  };

  /* ---------- Atmosphere: palette from artwork ---------- */
  const palCache = new Map();
  NV.palette = function (url, spec) {
    if (spec && spec.c1) return Promise.resolve([hexRgb(spec.c2), hexRgb(spec.c1)]);
    if (!url) return Promise.resolve(null);
    if (palCache.has(url)) return palCache.get(url);
    const p = new Promise((res) => {
      const img = new Image();
      img.decoding = "async";
      if (/^https?:/.test(url)) img.crossOrigin = "anonymous";
      img.onload = () => smallBitmap(img, 32).then((bm) => { /* scaled down off the main thread first (PR 4a) */
        try {
          const c = document.createElement("canvas"); c.width = c.height = 32;
          const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bm, 0, 0, 32, 32);
          const d = x.getImageData(0, 0, 32, 32).data;
          /* 2026-12-29 (Ali: the player colour sometimes jumped to an unrelated green): the accent is the cover's dominant
             hue, not its single most saturated pixel. Pixels vote into 24 hue buckets, weighted by saturation and by how
             close they are to mid lightness; the winning bucket's pixels are averaged. One stray green pixel on a purple
             cover can no longer win. Grey covers (no bucket with real weight) use their average colour, slightly lifted. */
          const B = 24, w = new Float64Array(B), acc = Array.from({ length: B }, () => [0, 0, 0]);
          let avg = [0, 0, 0], n = 0;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (d[i + 3] < 128) continue;
            avg[0] += r; avg[1] += g; avg[2] += b; n++;
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, c = mx - mn;
            if (c < 18 || l < 22 || l > 240) continue;
            const s = c / (255 - Math.abs(mx + mn - 255) || 1), k = s * s * (1 - Math.abs(l - 140) / 160);
            let hh = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; hh = (hh * 60 + 360) % 360;
            const bi = Math.floor(hh / (360 / B)) % B; w[bi] += k; acc[bi][0] += r * k; acc[bi][1] += g * k; acc[bi][2] += b * k;
          }
          if (!n) { res(null); return; }
          avg = avg.map((v) => Math.round(v / n));
          let bi = 0; for (let i = 1; i < B; i++) if (w[i] + 0.5 * (w[(i + 1) % B] + w[(i + B - 1) % B]) > w[bi] + 0.5 * (w[(bi + 1) % B] + w[(bi + B - 1) % B])) bi = i;
          const tot = w.reduce((a, b) => a + b, 0);
          const best = w[bi] > 0.6 && w[bi] >= tot * 0.12 ? acc[bi].map((v) => Math.round(v / w[bi])) : avg.map((v) => Math.min(255, Math.round(v * 1.15 + 12)));
          res([best.join(", "), avg.join(", ")]);
        } catch (e) { res(null); }
      });
      img.onerror = () => res(null);
      img.src = url;
    });
    palCache.set(url, p);
    return p;
  };
  function hexRgb(hx) { const n = parseInt(hx.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(", "); }
  /* 2026-12-29: only the newest request for an element may paint it (a slow cover from the previous track used to land
     after the new one and recolour the player), and a cover whose colours cannot be read gets a steady colour from the
     drawn palettes, seeded by its address, instead of keeping the previous track's colour. */
  const tintSeq = new WeakMap();
  NV.tint = function (el, url, spec) {
    if (!el) return;
    const seq = (tintSeq.get(el) || 0) + 1; tintSeq.set(el, seq);
    NV.palette(url, spec).then((p) => {
      if (tintSeq.get(el) !== seq) return;
      if (!p) { if (!url) return; const P = NV.DRAWN || [["#2a1435", "#ff8fb8", "#ffd166"]], c = P[NV.hash(String(url)) % P.length]; p = [hexRgb(c[1]), hexRgb(c[0])]; }
      el.style.setProperty("--tint", p[0]); el.style.setProperty("--tint-2", p[1]);
    });
  };

  /* ---------- toasts ---------- */
  NV.toast = function (msg, opts = {}) {
    const host = document.getElementById("toasts");
    if (!host) return;
    /* one toast per key (default: its text): a repeat replaces the old one instead of stacking */
    const key = opts.key || msg;
    for (const old of [...host.children]) if (old._key === key) old.remove();
    const t = h("div", { class: "toast" + (opts.err ? " err" : ""), role: opts.err ? "alert" : "status" }, h("span", { text: msg }));
    t._key = key;
    if (opts.undo) t.appendChild(h("button", { type: "button", text: "Undo", onclick: () => { opts.undo(); t.remove(); } }));
    if (opts.action) t.appendChild(h("button", { type: "button", text: opts.action.label, onclick: () => { opts.action.fn(); t.remove(); } }));
    host.appendChild(t);
    while (host.children.length > 2) host.firstChild.remove();
    setTimeout(() => t.remove(), opts.ms || (opts.undo ? 6000 : 3800));
  };

  /* ---------- dialogs (focus-trapped) ---------- */
  /* Remove an overlay (.scrim) after a short exit animation; at once under reduced motion. */
  NV.dismiss = function (el) {
    if (!el || !el.parentNode || el.classList.contains("closing")) return;
    const still = document.documentElement.getAttribute("data-motion") === "reduce";
    if (still) { el.remove(); return; }
    el.classList.add("closing");
    const done = () => { clearTimeout(t); el.remove(); };
    const t = setTimeout(done, NV.motion.dur("medium1") + 80); /* exit is medium1; fallback if animationend is missed */
    el.addEventListener("animationend", (e) => { if (e.target === el) done(); });
  };
  NV.dialog = function ({ title, body, actions = [], onClose, label }) {
    const prev = document.activeElement;
    const box = h("div", { class: "dialog", role: "dialog", "aria-modal": "true", "aria-label": label || title });
    const scrim = h("div", { class: "scrim" }, box);
    if (title) box.appendChild(h("h2", { text: title }));
    if (body) box.appendChild(body);
    let closed = false;
    const close = (val) => { if (closed) return; closed = true; NV.dismiss(scrim); document.removeEventListener("keydown", key, true); if (prev && prev.focus) prev.focus(); onClose && onClose(val); };
    if (actions.length) box.appendChild(h("div", { class: "row-end" }, actions.map((a) => { const b = h("button", { type: "button", class: "btn" + (a.primary ? " btn-primary" : "") + (a.danger ? " btn-danger" : ""), text: a.label, onclick: (e) => { if (a.hold && e.detail > 0 && !b._held) return; if (a.onClick && a.onClick() === false) return; close(a.value); } }); if (a.hold) holdToConfirm(b); return b; })));
    function key(e) {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); }
      if (e.key === "Tab") {
        const f = [...box.querySelectorAll("button,a[href],input,select,textarea,[tabindex]:not([tabindex='-1'])")].filter((x) => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    }
    document.addEventListener("keydown", key, true);
    scrim.addEventListener("mousedown", (e) => { if (e.target === scrim) close(); });
    document.body.appendChild(scrim);
    const first = box.querySelector("input,textarea,select") || box.querySelector(".btn-primary") || box.querySelector("button");
    if (first) setTimeout(() => first.focus(), 20);
    return close;
  };
  /* 2027-01-01 (Ali, issue 14): a destructive button that asks to be held: with a finger or mouse it must be held
     for HOLD_MS while a fill runs across it (transform only); letting go early cancels. Keyboard and screen-reader
     activation (Enter / Space, click detail 0) confirm at once, so the dialog stays fully accessible. */
  const HOLD_MS = 900;
  function holdToConfirm(b) {
    b.classList.add("nv-hold"); b.style.setProperty("--nv-hold-ms", HOLD_MS + "ms"); b.appendChild(h("span", { class: "nv-hold-fill", "aria-hidden": "true" }));
    let timer = null;
    const stop = () => { clearTimeout(timer); timer = null; b.classList.remove("nv-holding"); };
    b.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; b._held = false; b.classList.add("nv-holding"); timer = setTimeout(() => { timer = null; b._held = true; b.classList.remove("nv-holding"); b.click(); }, HOLD_MS); });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, () => { if (timer) stop(); }));
    b.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  NV.confirm = (title, text, ok = "Confirm", danger = true, opts = {}) => new Promise((res) => {
    const body = opts.hold ? h("div", {}, h("p", { class: "muted", text }), h("p", { class: "note", text: "Press and hold the button to confirm." })) : h("p", { class: "muted", text });
    NV.dialog({ title, body, actions: [{ label: "Cancel", value: false }, { label: ok, primary: !danger, danger, value: true, hold: !!opts.hold }], onClose: (v) => res(!!v) });
  });

  /* ---------- context menu ---------- */
  let menuEl = null, menuPrev = null, menuAnchor = null, shutBy = null, shutAt = 0;
  NV.closeMenu = function (quiet) { if (menuEl) { if (menuAnchor) { menuAnchor.setAttribute("aria-expanded", "false"); menuAnchor = null; } menuEl.remove(); menuEl = null; document.removeEventListener("keydown", menuKey, true); if (menuPrev && menuPrev.focus) menuPrev.focus({ preventScroll: true }); } };
  /* a menu is pinned to the button that opened it: when the page (or the Listening Room) scrolls, it closes
     instead of floating over the content as a fixed sheet */
  document.addEventListener("scroll", (e) => { if (menuEl && !(e.target instanceof Node && menuEl.contains(e.target))) NV.closeMenu(true); }, { capture: true, passive: true });
  function menuKey(e) {
    if (!menuEl) return;
    const items = [...menuEl.querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); NV.closeMenu(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === "Tab") { NV.closeMenu(); }
  }
  NV.menu = function (items, x, y, anchor) {
    const keepPrev = menuEl ? menuPrev : document.activeElement;
    NV.closeMenu(); menuPrev = keepPrev;
    menuEl = h("div", { class: "menu", role: "menu" });
    items.forEach((it) => {
      if (it === "-") return menuEl.appendChild(h("hr"));
      menuEl.appendChild(h("button", { type: "button", role: "menuitem", disabled: it.disabled, title: it.title, onclick: (e) => { e.stopPropagation(); if (it.sub) { NV.menu(it.sub(), x, y); return; } NV.closeMenu(); it.fn && it.fn(); } },
        it.icon ? icon(it.icon) : null, h("span", { text: it.label }), it.sub ? h("span", { class: "sub-ind", "aria-hidden": "true" }, icon("right")) : null));
    });
    document.body.appendChild(menuEl);
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
    /* opened from a button: drop below it, or flip above it when there is no room, so the menu never covers
       the button (a second tap on it then closes the menu); when neither side fits, the menu scrolls inside */
    if (anchor) {
      const below = innerHeight - anchor.bottom - 12, above = anchor.top - 12;
      if (r.height <= below || below >= above) { menuEl.style.maxHeight = Math.max(160, below) + "px"; menuEl.style.top = anchor.bottom + 4 + "px"; }
      else { const hgt = Math.min(r.height, above); menuEl.style.maxHeight = above + "px"; menuEl.style.top = anchor.top - 4 - hgt + "px"; }
    } else menuEl.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    document.addEventListener("keydown", menuKey, true);
    const f = menuEl.querySelector("button:not([disabled])"); if (f) f.focus();
  };
  /* a second tap on the button that opened a menu closes it (instead of closing and opening it again) */
  const outside = (e) => { if (!menuEl || menuEl.contains(e.target)) return;
    if (menuAnchor && menuAnchor.contains(e.target)) { shutBy = menuAnchor; shutAt = Date.now(); }
    NV.closeMenu(); };
  document.addEventListener(window.PointerEvent ? "pointerdown" : "mousedown", outside, true);
  window.addEventListener("resize", () => { if (!menuEl) return; if (Math.abs(innerWidth - (NV._menuW || innerWidth)) > 2) NV.closeMenu(); });
  NV.menuAt = (btn, items) => {
    if (shutBy === btn && Date.now() - shutAt < 700) { shutBy = null; return; }
    if (menuEl && menuAnchor === btn) { NV.closeMenu(); return; }
    const r = btn.getBoundingClientRect(); NV.menu(items, r.left, r.bottom + 4, r); menuAnchor = btn; NV._menuW = innerWidth;
    btn.setAttribute("aria-expanded", "true");
  };

  /* playlist picker submenu */
  NV.addToPlaylistItems = function (ids) {
    const pls = NV.store.playlists();
    return [
      { label: "New playlist…", icon: "plus", fn: () => NV.ui.newPlaylist(ids) },
      pls.length ? "-" : null,
      ...pls.map((p) => ({ label: p.title, icon: "list", fn: () => NV.ui.addToPlaylist(p.id, ids) })),
    ].filter(Boolean);
  };
  /* download the song itself (not just its artwork): classics from Wikimedia, NAVA sketches as the WAV rendered on
     this device, imports as the original file */
  NV.downloadTrack = async function (id) {
    { const t0 = NV.track(id); if (t0 && t0.source === "Audius") { NV.toast("This artist streams on Audius only; downloads aren't offered", { key: "dl" }); return; } }
    const t = NV.track(id); if (!t) return;
    const safe = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
    const base = safe((NV.artistName(t) ? NV.artistName(t) + " - " : "") + t.title) || "NAVA";
    NV.toast("Preparing download…", { key: "dl" });
    try {
      const src = t.kind === "gen" ? await NV.synth.get(t, { keep: true }) : await NV.player.sourceFor(t);
      /* a sketch render or an import is already a local object URL: save it through the link itself. fetch() of a
         blob: URL is refused by the page's CSP (connect-src has no blob:), which made these downloads always fail. */
      const local = /^blob:/.test(src.url);
      let blob = null;
      if (!local) { const res = await fetch(src.url); if (!res.ok) throw new Error("HTTP " + res.status); blob = await res.blob(); }
      let ext = t.kind === "gen" ? "wav" : t.kind === "import" ? ((t.fileName || "").match(/\.([a-z0-9]{2,5})$/i) || [])[1] : ((src.url.split("?")[0].match(/\.([a-z0-9]{2,5})$/i) || [])[1]);
      if (!ext) ext = ((blob && blob.type.split("/")[1]) || "audio").replace("mpeg", "mp3").replace("x-wav", "wav");
      const u = local ? src.url : URL.createObjectURL(blob), a = h("a", { href: u, download: base + "." + ext.toLowerCase() });
      document.body.appendChild(a); a.click(); a.remove();
      if (!local || src.obj) setTimeout(() => URL.revokeObjectURL(u), 60000); /* a sketch's URL belongs to the render cache */
      NV.toast("Download started", { key: "dl" });
    } catch (e) {
      if (t.kind === "classic" && t.src) { window.open(t.src, "_blank", "noopener"); NV.toast("Opened the audio file in a new tab", { key: "dl" }); }
      else NV.toast("Couldn't download this track", { key: "dl", err: true });
    }
  };
  NV.trackMenu = function (id, ctx = {}) {
    const t = NV.track(id); if (!t) return [];
    const liked = NV.store.has("likes", id);
    const items = [
      { label: "Play next", icon: "next", fn: () => { NV.player.playNext([id]); NV.toast("Playing next: " + t.title); } },
      { label: "Add to queue", icon: "queue", fn: () => { NV.player.addToQueue([id]); NV.toast("Added to queue"); } },
      { label: "Add to playlist", icon: "plus", sub: () => NV.addToPlaylistItems([id]) },
      { label: liked ? "Remove from Liked Songs" : "Save to Liked Songs", icon: "heart", fn: () => NV.ui.like(id) },
      t.source === "Audius" ? null : { label: "Download song", icon: "download", fn: () => NV.downloadTrack(id) },
      "-",
    ];
    if (t.artistId) items.push({ label: "Go to artist", icon: "user", fn: () => NV.go("#/artist/" + t.artistId) });
    if (t.albumId) items.push({ label: "Go to album", icon: "disc", fn: () => NV.go("#/album/" + t.albumId) });
    (NV.trackMenuExtras || []).forEach((f) => { const x = f(id); if (x) items.push(x); });
    items.push({ label: "Credits & licence", icon: "info", fn: () => NV.ui.credits(id) });
    if (t.cat === "open") items.push({ label: "Open on " + t.source, icon: "link", fn: () => window.open(t.page, "_blank", "noopener") });
    else if (t.kind === "classic") items.push({ label: "Open on Wikimedia Commons", icon: "link", fn: () => window.open(t.page, "_blank", "noopener") });
    if (t.kind === "import") items.push({ label: "Edit details…", icon: "edit", fn: () => NV.ui.editImport && NV.ui.editImport(id) });
    if (ctx.remove) items.push("-", { label: ctx.removeLabel || "Remove from this playlist", icon: "trash", fn: ctx.remove });
    return items.filter(Boolean);
  };

  /* ---------- track names ---------- */
  NV.artistName = (t) => { const a = t && D().A[t.artistId]; return a ? a.name : (t && t.artist) || "Unknown artist"; };
  NV.albumTitle = (t) => { const a = t && D().AL[t.albumId]; return a ? a.title : (t && t.album) || ""; };
  /* 2026-12-13: tracks that stream from hosts filtered in Iran (copyrighted Audius tracks we may not copy) */
  /* the visible "VPN" is hidden from screen readers; they hear the full sentence (aria-label is not allowed on a plain span) */
  NV.vpnBadge = (inline) => h("span", { class: "vpn-badge" + (inline ? " inline" : ""), title: "Needs a VPN in Iran" }, h("span", { "aria-hidden": "true", text: "VPN" }), h("span", { class: "nv-vh", text: "Needs a VPN in Iran" }));
  /* One helper for every renderer: a 12 px globe-with-slash icon in compact places (rows, bars, tiles), the "VPN"
     pill only on big cards and headers (opts.pill). Returns null when the track plays without a VPN. */
  NV.needsVpn = (t) => !!(t && (t.vpn || (t.albumId && D().AL[t.albumId] && D().AL[t.albumId].vpn)));
  NV.trackFlags = function (t, opts = {}) {
    if (!NV.needsVpn(t)) return null;
    if (opts.pill) return NV.vpnBadge(opts.inline);
    const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("width", "12"); s.setAttribute("height", "12"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    [["circle", { cx: 8, cy: 8, r: 6.2 }], ["path", { d: "M1.8 8h12.4M8 1.8c-2.2 2.4-2.2 10 0 12.4M8 1.8c2.2 2.4 2.2 10 0 12.4" }], ["path", { d: "M2.5 2.5l11 11", "stroke-width": 2 }]]
      .forEach(([tag, a]) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); s.appendChild(e); });
    return h("span", { class: "vpn-ico", role: "img", title: "Needs a VPN in Iran", "aria-label": "Needs a VPN in Iran" }, s);
  };
  /* a track the source keeps all rights to (Audius "All rights reserved" / Audius terms) is always marked, even with
     licence badges off: it streams from the artist's own Audius page through the official API and is never copied */
  NV.isRestricted = (t) => !!(t && t.cat === "open" && (t.licenceKind ? t.licenceKind === "restricted" : !NV.isOpenLic(t.licence)));
  NV.licenceBadge = function (t, opts = {}) {
    if (NV.isRestricted(t)) { const why = /Open Music License/.test(t.licence || "") ? "The artist keeps all rights. Streams from their Audius page under the Audius Open Music License; NAVA does not copy it." : "All rights reserved by the artist. Streams from their Audius page through Audius' official API; NAVA does not copy it.";
      return h("span", { class: "badge rr", title: why }, h("span", { "aria-hidden": "true", text: opts.long ? "© All rights reserved" : "©" }), h("span", { class: "nv-vh", text: opts.long ? why : "All rights reserved" })); }
    if (!NV.store.pref("licenceBadges")) return null;
    if (t.cat === "open") return h("span", { class: "badge cc", title: t.licence, text: /^CC/.test(t.licence) ? t.licence : t.source });
    if (t.kind === "classic") return h("span", { class: "badge cc", title: t.licence, text: /CC/.test(t.licence) ? t.licence.replace("CC ", "CC ") : "PD" });
    if (t.kind === "gen") return h("span", { class: "badge gen", title: "NAVA generative sketch — original audio rendered on your device", text: "Sketch" });
    if (t.kind === "import") return h("span", { class: "badge", title: "Imported file — stays on this device", text: "Local" });
    return null;
  };

  /* ---------- provenance (2026-12-16): licence, attribution and how the file was copied, for every open track ----------
     ND tracks are copied byte for byte; the others say they were transcoded to 64 kbps MP3; NC tracks are marked. */
  const SRC_PAGE = { "Wikimedia Commons": "Source page on Wikimedia Commons", "Internet Archive": "Source page on Internet Archive", Incompetech: "Source page on Incompetech",
    ccMixter: "Source page on ccMixter", Jamendo: "Source page on Jamendo", Audius: "Source page on Audius" };
  NV.provenance = function (t) {
    if (!t || t.kind === "gen" || t.kind === "import") return [];
    const a = (href, text) => h("a", { href, target: "_blank", rel: "noopener", text, style: { textDecoration: "underline" } });
    const rows = [];
    rows.push(h("p", null, h("strong", { text: "Licence: " }), h("span", { translate: "no", text: t.licence || "—" }), t.licenceUrl ? [" · ", a(t.licenceUrl, "Licence text")] : null));
    if (t.nc || /-NC\b/.test(t.licence || "")) rows.push(h("p", { class: "nv-nc" }, h("strong", { text: "Non-commercial: " }), "Personal, non-commercial listening only."));
    if (t.attribution) rows.push(h("p", null, h("strong", { text: "Attribution: " }), h("bdi", { translate: "no", text: t.attribution })));
    const copied = t.shard || t.rel || (t.alt && t.alt.length && /github\.io\//.test(t.src || ""));
    /* the shard manifest says how each file was made; Jamendo copies (tools/mirror_audio.py) are byte for byte when ND, else 64 kbps */
    const nd = t.nd || /-ND\b/.test(t.licence || "");
    if (copied) rows.push(h("p", null, h("strong", { text: "Audio file: " }), t.modified ? "Copy transcoded to 64 kbps MP3." : nd ? "Byte-identical copy of the original (no derivatives allowed)." : t.source === "Jamendo" ? "Copy transcoded to 64 kbps MP3." : "Copy of the original file."));
    (t.credits || []).forEach((c) => rows.push(h("p", { dir: "auto", translate: "no", text: c })));
    const src = t.kind === "classic" && t.cat !== "open" ? "Wikimedia Commons" : t.source;
    if (t.page) rows.push(h("p", null, a(t.page, SRC_PAGE[src] || "Source page")));
    return rows;
  };

  /* ---------- track list ---------- */
  NV.trackList = function (ids, opts = {}) {
    const showAlb = opts.album !== false;
    const wrap = h("div", { class: "tracks", role: "list", "aria-label": opts.label || "Tracks" });
    if (opts.header !== false && !opts.handles) wrap.appendChild(h("div", { class: "thead" + (showAlb ? "" : " noalb"), "aria-hidden": "true" }, opts.handles ? h("span") : null, h("span", { text: "#", style: { textAlign: "center" } }), h("span", { text: "Title" }), showAlb ? h("span", { class: "alb", text: "Album" }) : null, h("span", { style: { textAlign: "right" } }, icon("clock")), h("span")));
    const play = (i) => { const t = NV.track(ids[i]); if (NV.player.errors[ids[i]]) delete NV.player.errors[ids[i]]; opts.onPlay ? opts.onPlay(i) : NV.player.playList(ids, i, opts.ctx || {}); };
    const rows = ids.map((id, i) => {
      const t = NV.track(id); if (!t) return null;
      const likeBtn = NV.iconBtn("heart", "Like " + t.title, (e) => { e.stopPropagation(); NV.ui.like(id); }, { cls: "sm like" + (NV.store.has("likes", id) ? " liked" : ""), attrs: { "aria-pressed": String(NV.store.has("likes", id)), "data-like": id } });
      const moreBtn = NV.iconBtn("more", "More options for " + t.title, (e) => { e.stopPropagation(); NV.menuAt(e.currentTarget, NV.trackMenu(id, opts.menuCtx ? opts.menuCtx(i) : {})); }, { cls: "sm" });
      const by = h("span", { class: "s" }, NV.trackFlags(t), NV.licenceBadge(t), opts.showArtist === false ? null : (t.artistId ? h("a", { href: "#/artist/" + t.artistId, text: NV.artistName(t), onclick: (e) => e.stopPropagation() }) : h("span", { text: NV.artistName(t) })));
      const row = h("div", { class: "trow" + (showAlb ? "" : " noalb") + (opts.handles ? " with-handle" : ""), role: "listitem", tabindex: "0", "data-id": id, "data-i": i, "aria-label": `${t.title} by ${NV.artistName(t)}`,
        ondblclick: (e) => { if (e.target.closest("button,a,input,[role=button]")) return; play(i); },
        onkeydown: (e) => {
          if (e.target !== row) return;
          if (e.key === "Enter") { e.preventDefault(); play(i); }
          if (e.key === "ArrowDown") { e.preventDefault(); const n = row.nextElementSibling; n && n.focus(); }
          if (e.key === "ArrowUp") { e.preventDefault(); const p = row.previousElementSibling; p && p.classList.contains("trow") && p.focus(); }
          if (opts.onMove && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); opts.onMove(i, e.key === "ArrowUp" ? i - 1 : i + 1, true); }
        },
        oncontextmenu: (e) => { e.preventDefault(); NV.menu(NV.trackMenu(id, opts.menuCtx ? opts.menuCtx(i) : {}), e.clientX, e.clientY); },
        onclick: (e) => { if (matchMedia("(max-width: 699px)").matches && !e.target.closest("button,a")) play(i); },
      },
        opts.handles ? h("span", { class: "handle", title: "Drag to reorder (or Alt+↑/↓)", "aria-hidden": "true" }, icon("drag")) : null,
        h("div", { class: "n" }, h("span", { class: "num", text: String(i + 1 + (opts.start || 0)) }), h("button", { class: "pb icon-btn sm", type: "button", "aria-label": "Play " + t.title, "data-play-track": id, onclick: (e) => { e.stopPropagation(); if (NV.player.cur === id && NV.player.isPlaying()) NV.player.pause(); else if (NV.player.cur === id) NV.player.play(); else play(i); } }, icon("play"))),
        h("div", { class: "main-c" }, opts.art === false ? null : NV.coverPlay(NV.artEl(t, "track", { size: 40 }), id, () => play(i)), h("div", { class: "tt" }, h("span", { class: "t", text: t.title }), by)),
        showAlb ? h("div", { class: "alb" }, t.albumId ? h("a", { href: "#/album/" + t.albumId, text: NV.albumTitle(t), onclick: (e) => e.stopPropagation() }) : h("span", { text: t.album || "Imported" })) : null,
        h("div", { class: "d", "data-dur": id, text: NV.fmt(NV.player.durationOf(id) || NaN) }),
        h("div", { class: "acts" }, opts.handles ? [NV.iconBtn("up", "Move up", (e) => { e.stopPropagation(); opts.onMove(i, i - 1, true); }, { cls: "sm" })] : null, likeBtn, moreBtn));
      if (opts.handles) {
        row.draggable = true;
        row.addEventListener("dragstart", (e) => { row.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); });
        row.addEventListener("dragend", () => row.classList.remove("dragging"));
        row.addEventListener("dragover", (e) => { e.preventDefault(); const r = row.getBoundingClientRect(); const after = e.clientY > r.top + r.height / 2; row.classList.toggle("drop-after", after); row.classList.toggle("drop-before", !after); });
        row.addEventListener("dragleave", () => row.classList.remove("drop-after", "drop-before"));
        row.addEventListener("drop", (e) => { e.preventDefault(); const from = +e.dataTransfer.getData("text/plain"); const after = row.classList.contains("drop-after"); row.classList.remove("drop-after", "drop-before"); let to = i + (after ? 1 : 0); if (from < to) to--; if (from !== to) opts.onMove(from, to); });
      }
      return row;
    }).filter(Boolean);
    // chunked rendering for long lists
    const first = rows.slice(0, 80); first.forEach((r) => wrap.appendChild(r));
    let k = 80; const more = () => { if (k >= rows.length) return; rows.slice(k, k + 80).forEach((r) => wrap.appendChild(r)); k += 80; setTimeout(more, 16); };
    if (rows.length > 80) setTimeout(more, 16);
    setTimeout(() => NV.ui && NV.ui.markPlaying && NV.ui.markPlaying(), 0);
    return wrap;
  };


  /* 2026-12-12: a track's cover is a play control everywhere. Tapping it plays that song (or keeps it
     playing when it is already the current one) and brings up the player: the full Listening Room on
     phones, the Now playing panel on wider screens. opts.open === false only plays (queue rows). */
  NV.openPlayer = function () {
    const ui = NV.ui; if (!ui || !NV.player.cur) return;
    if (document.documentElement.classList.contains("room-open")) return;
    if (matchMedia("(max-width: 699px)").matches) ui.openRoom();
    else { const app = document.getElementById("app"); const pn = document.getElementById("panel");
      const onNow = app.classList.contains("panel-open") && pn && pn.querySelector('.seg button[aria-pressed="true"]') && /now|پخش/i.test(pn.querySelector('.seg button[aria-pressed="true"]').textContent);
      if (!onNow) ui.togglePanel("now"); }
  };
  NV.coverPlay = function (art, id, playFn, opts = {}) {
    if (!art) return art;
    art.classList.add("cover-play");
    art.setAttribute("role", "button"); art.setAttribute("tabindex", "0");
    const t = NV.track(id); art.setAttribute("aria-label", "Play " + (t ? t.title : ""));
    const go = (e) => {
      e.preventDefault(); e.stopPropagation();
      const P = NV.player;
      if (P.cur === id) { if (!P.isPlaying() && P.state !== "loading" && P.state !== "rendering") P.play(); }
      else { if (P.errors && P.errors[id]) delete P.errors[id]; playFn(); }
      if (opts.open !== false) setTimeout(NV.openPlayer, 0);
    };
    art.addEventListener("click", go);
    art.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") go(e); });
    return art;
  };

  /* card */
  NV.card = function ({ href, title, sub, art, round, onPlay, why, track, vpn, badge }) {
    return h("div", { class: "card" + (track && onPlay ? " trk" : "") },
      h("div", { class: "art-wrap" }, (() => { const a = h("div", { class: "art" + (round ? " round" : "") }, h("img", { src: art, alt: "", loading: "lazy", decoding: "async", width: 300, height: 300, onerror: /^https?:/.test(art || "") ? (e) => { if (vpn) { e.currentTarget.style.visibility = "hidden"; return; } const c = e.currentTarget.closest(".card"); if (c) c.hidden = true; } : null })); return track && onPlay ? NV.coverPlay(a, track, onPlay, { open: false }) : a; })(),
        vpn ? NV.vpnBadge() : null,
        onPlay ? h("button", { class: "play-fab hover-play", type: "button", "aria-label": "Play " + title, "data-play-track": track || null, "data-play-ctx": track ? null : href, onclick: (e) => { e.preventDefault(); onPlay(); } }, icon("play")) : null),
      badge || null,
      h("a", { class: "t cover-link", href, text: title }),
      sub ? h("p", { class: "s", text: sub }) : null,
      why ? h("button", { class: "why-btn", type: "button", onclick: why }, h("span", { text: "Why this?" })) : null);
  };
})();

/* 2026-12-16 (prompt 02 #2): desktop card hover shadow tinted from the card's own cover. The colour is read once,
   on the first hover of a card, from the cover already on screen (same-origin covers only, so no extra download;
   others keep the accent shadow); NV.palette caches per image. Nothing animates but the existing opacity fade. */
(function () {
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  document.addEventListener("pointerover", (e) => {
    if (!fine.matches || !NV.palette) return;
    const card = e.target.closest && e.target.closest(".card");
    if (!card || card.dataset.tint) return;
    card.dataset.tint = "1";
    const img = card.querySelector(".art img"), src = img && (img.currentSrc || img.src);
    if (!src || new URL(src, location.href).origin !== location.origin) return;
    NV.palette(src).then((p) => { if (p) card.style.setProperty("--card-tint", p[0]); });
  }, { passive: true });
})();

/* 2026-12-12: a shelf only shows the sideways-drag cursor when it really has more to scroll */
(function () {
  /* 2026-12-17 (PR motion): layout reads are batched. NV.measure(job) queues a job that only READS layout and
     returns a function that WRITES; once per frame every read runs first, then every write, so N shelves cost at most one
     layout instead of N (read, write, read, write... forced a fresh layout for each). A shelf is measured when its
     ResizeObserver reports it (after the browser's own layout), never in the page swap, and a shelf that is still
     off screen inside a content-visibility section is not forced to lay out early. */
  const jobs = new Set(); let raf = 0;
  const flush = () => { raf = 0; const run = [...jobs]; jobs.clear(); const w = run.map((j) => { try { return j(); } catch (e) { return null; } }); w.forEach((f) => { if (typeof f === "function") try { f(); } catch (e) {} }); };
  /* jobs run just after the next frame has been drawn (rAF, then a task), when the browser's own layout is fresh,
     so the reads cost nothing; a read inside rAF right after a row was filled forced a layout of its own */
  NV.measure = (job) => { jobs.add(job); if (!raf) raf = requestAnimationFrame(() => setTimeout(flush, 0)); };
  const job = (el) => el._nvMarkJob || (el._nvMarkJob = () => { if (!el.isConnected) return null; const on = el.scrollWidth - el.clientWidth > 4; return () => el.classList.toggle("can-scroll", on); });
  const ro = typeof ResizeObserver === "function" ? new ResizeObserver((es) => es.forEach((e) => NV.measure(job(e.target)))) : null;
  NV.markScroll = (el) => el && NV.measure(job(el));
  NV.watchScroll = function (el) { if (!el) return; if (ro) ro.observe(el); else NV.markScroll(el); el.addEventListener("error", () => NV.markScroll(el), true); }; /* only a failed cover (its card hides) can change the width; jobs are de-duplicated per frame */
})();

} catch (e) { console.error('[NAVA] ui/core', e); (window.__navaFailed = window.__navaFailed || []).push('ui/core'); }
/* ---- js/ui/chrome.js ---- */
try {
/* NAVA — persistent chrome: player bar, mini player, seek bar, sidebar library, queue panel, shared actions & dialogs. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});
  const $ = (id) => document.getElementById(id);
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  /* ---------- shared actions ---------- */
  ui.like = function (id) {
    const t = NV.track(id); if (!t) return;
    const from = document.activeElement;
    const on = NV.store.toggle("likes", id);
    if (on) ui.burst(from && from.matches && from.matches("button") && from.querySelector("svg") ? from : document.querySelector(`[data-like="${CSS.escape(id)}"]`));
    NV.toast(on ? "Saved to Liked Songs" : "Removed from Liked Songs", { undo: () => NV.store.toggle("likes", id, !on) });
  };
  /* 2027-01-01 (Ali, issue 12): liking a song gives a small celebration on the heart that was pressed: the heart pops
     and a dotted ring spreads and fades (transform/opacity only, two animations, nothing under reduced motion). */
  ui.burst = function (el) {
    if (!el || document.documentElement.getAttribute("data-motion") === "reduce") return;
    el.classList.remove("nv-burst"); void el.offsetWidth; el.classList.add("nv-burst");
    const ring = h("span", { class: "nv-ring", "aria-hidden": "true" }); el.appendChild(ring);
    setTimeout(() => { ring.remove(); el.classList.remove("nv-burst"); }, 700);
  };
  ui.follow = function (aid) { const on = NV.store.toggle("follows", aid); NV.toast(on ? "Following " + NV.data.A[aid].name : "Unfollowed " + NV.data.A[aid].name); };
  ui.saveAlbum = function (alid) { const on = NV.store.toggle("savedAlbums", alid); NV.toast(on ? "Saved to Library" : "Removed from Library", { undo: () => NV.store.toggle("savedAlbums", alid, !on) }); };
  ui.newPlaylist = function (ids = []) {
    const input = h("input", { class: "input", id: "np-name", maxlength: 100, value: (NV.t ? NV.t("My playlist #" + (NV.store.playlists().length + 1)) : "My playlist #" + (NV.store.playlists().length + 1)) });
    const create = () => {
      const title = input.value.trim(); if (!title) { input.focus(); return false; }
      const p = NV.store.savePlaylist({ id: "pl-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), user: true, title, desc: "", tracks: ids.slice(), palette: Math.floor(Math.random() * NV.PALETTES.length), cover: null, visibility: "private", created: Date.now() });
      NV.toast(ids.length ? `Added to ${title}` : `Created ${title}`);
      if (!ids.length) NV.go("#/playlist/" + p.id);
    };
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); const b = input.closest(".dialog").querySelector(".btn-primary"); b && b.click(); } });
    NV.dialog({ title: "New playlist", body: h("label", { class: "f", for: "np-name" }, "Name", input), actions: [{ label: "Cancel" }, { label: "Create", primary: true, onClick: create }] });
  };
  ui.addToPlaylist = function (pid, ids) {
    const p = NV.store.playlist(pid); if (!p) return;
    const fresh = ids.filter((id) => !p.tracks.includes(id));
    if (!fresh.length) { NV.toast("Already in " + p.title); return; }
    const before = p.tracks.slice();
    p.tracks.push(...fresh); NV.store.savePlaylist(p);
    NV.toast(`Added ${fresh.length > 1 ? fresh.length + " tracks" : "to"} ${p.title}`, { undo: () => { p.tracks = before; NV.store.savePlaylist(p); } });
  };
  ui.credits = function (id) {
    const t = NV.track(id); if (!t) return;
    const al = NV.data.AL[t.albumId];
    const rows = [["Title", t.title], ["Artist", NV.artistName(t)], ["Album", NV.albumTitle(t) || "—"]];
    if (t.performer) rows.push(["Performer", t.performer]);
    rows.push(["Licence", t.licence || (t.kind === "import" ? "Your file — stays on this device, not synced" : "—")]);
    if (t.kind === "gen") rows.push(["Audio", "NAVA generative sketch — original audio rendered on your device"]);
    if (al && al.credits) rows.push(["Credits", al.credits.join("; ")]);
    if (al && al.label) rows.push(["Label", al.label + " (fictional)"]);
    rows.push(["Genre", (NV.data.G[t.genre] || {}).name || t.genre || "—"], ["Moods", (t.moods || []).join(", ") || "—"]);
    const body = h("div", { class: "credits" }, rows.filter((r) => r[0] !== "Licence" || t.kind === "gen" || t.kind === "import").map(([k, v]) => h("p", null, h("strong", { text: k + ": " }), v)), NV.provenance(t));
    NV.dialog({ title: "Credits", body, actions: [{ label: "Close", primary: true }] });
  };
  ui.why = function (id, opts = {}, title) {
    const reasons = NV.recommend.why(id, opts);
    const max = Math.max(0.1, ...reasons.map((r) => Math.abs(r.w)));
    const body = h("div", { class: "why" },
      h("p", { class: "muted", text: `Drift scored “${NV.track(id).title}” from these signals on this device:` }),
      h("ul", { style: { listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "10px" } }, reasons.map((r) => h("li", { style: { display: "grid", gap: "4px" } },
        h("span", { style: { display: "flex", justifyContent: "space-between", gap: "12px" } }, h("span", { text: r.label }), h("span", { class: "mono faint", text: (r.w > 0 ? "+" : "") + r.w.toFixed(2) })),
        h("span", { class: "w", style: { width: Math.round((Math.abs(r.w) / max) * 100) + "%", background: r.w < 0 ? "var(--danger)" : "var(--accent)" } })))),
      h("p", { class: "note", text: "Signals: likes, plays & completion, early skips, follows, genre and mood affinity, recency and your Familiar↔Discover setting. Nothing leaves your device." }));
    NV.dialog({ title: title || "Why this?", body, actions: [{ label: "Got it", primary: true }] });
  };
  ui.whyText = function (title, text) { NV.dialog({ title: "Why “" + title + "”?", body: h("p", { class: "muted", text }), actions: [{ label: "Got it", primary: true }] }); };
  ui.shortcuts = function () {
    const K = [["Space", "Play / pause"], ["← / →", "Seek 5 seconds"], ["Shift + ← / →", "Previous / next track"], ["↑ / ↓", "Volume"], ["M", "Mute"], ["L", "Like current track"], ["S", "Shuffle"], ["R", "Repeat mode"], ["Q", "Queue panel"], ["[ / ]", "Set loop A / B"], ["\\", "Clear A–B loop"], ["/", "Search"], ["?", "This dialog"], ["Alt + ↑ / ↓", "Move a track in your playlist"]];
    NV.dialog({ title: "Keyboard shortcuts", body: h("div", { class: "kbd" }, K.map(([k, v]) => [h("span", null, h("kbd", { text: k })), h("span", { text: v })])), actions: [{ label: "Close", primary: true }] });
  };

  /* ---------- playing state on rows ---------- */
  /* thin progress line under the track that is playing: its row in any list, and its Continue-listening card */
  ui.rowProgress = function (t, d) {
    const cur = P().cur; if (!cur) return;
    const f = d ? Math.min(1, Math.max(0, t / d)) : 0, w = f * 100 + "%";
    document.querySelectorAll(`.trow.playing[data-id="${CSS.escape(cur)}"] > .rprog`).forEach((b) => (b.style.transform = `scaleX(${f})`));
    document.querySelectorAll(`.cont[data-id="${CSS.escape(cur)}"]`).forEach((c) => {
      let b = c.querySelector(".prog"); if (!b) { b = h("i", { class: "prog", "aria-hidden": "true" }); c.appendChild(b); }
      b.style.width = w;
    });
  };
  ui.markPlaying = function () {
    const cur = P().cur, playing = P().isPlaying();
    document.querySelectorAll(".trow.playing,.qrow.cur").forEach((r) => { if (r.dataset.id !== cur) { r.classList.remove("playing", "cur"); const n = r.querySelector(".num"); if (n) n.textContent = String(+r.dataset.i + 1); const b = r.querySelector(":scope > .rprog"); if (b) b.remove(); } });
    if (!cur) return;
    const T = P().time ? P().time() : 0; requestAnimationFrame(() => ui.rowProgress(T, P().duration()));
    document.querySelectorAll(`.trow[data-id="${CSS.escape(cur)}"]`).forEach((r) => {
      r.classList.add("playing");
      if (!r.querySelector(":scope > .rprog")) r.appendChild(h("i", { class: "rprog", "aria-hidden": "true" }));
      const n = r.querySelector(".num");
      if (n) { n.textContent = ""; n.appendChild(h("span", { class: "eqg" + (playing ? "" : " paused"), "aria-label": playing ? "Now playing" : "Paused" }, h("i"), h("i"), h("i"))); }
    });
    document.querySelectorAll(".trow.err").forEach((r) => r.classList.remove("err"));
    Object.keys(P().errors).forEach((id) => document.querySelectorAll(`.trow[data-id="${CSS.escape(id)}"]`).forEach((r) => r.classList.add("err")));
  };

  /* ---------- seek bar (bar + room) ---------- */
  /* bumped on a theme change so every waveform re-reads its colours on the next frame */
  let colEpoch = 0;
  NV.bus.on("pref", ({ k }) => { if (k === "theme") { colEpoch++; setTimeout(() => document.querySelectorAll(".seek.wave").forEach((s) => s.update && s.update(P().time())), 50); } });
  ui.seekbar = function () {
    const fill = h("div", { class: "fill" }), rail = h("div", { class: "rail" }, fill), knob = h("div", { class: "knob" }), tip = h("div", { class: "tip", "aria-hidden": "true" });
    const cv = h("canvas", { "aria-hidden": "true" });
    const el = h("div", { class: "seek", role: "slider", tabindex: "0", "aria-label": "Seek", "aria-valuemin": "0", "aria-valuemax": "0", "aria-valuenow": "0", "aria-valuetext": "0:00" }, cv, rail, knob, tip);
    let drag = false, frac = 0, peaks = null;
    const dur = () => P().duration() || 0;
    const fracAt = (x) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); };
    function paint(f) {
      fill.style.width = f * 100 + "%"; knob.style.left = f * 100 + "%";
      if (peaks) drawWave(f);
    }
    function drawWave(f) {
      const dpr = Math.min(2, devicePixelRatio || 1);
      if (!el._w) { const r = el.getBoundingClientRect(); el._w = r.width; el._h = r.height; }
      if (!el._w) return;
      const Wp = Math.round(el._w * dpr), Hp = Math.round(el._h * dpr);
      if (cv.width !== Wp || cv.height !== Hp) { cv.width = Wp; cv.height = Hp; }
      const nB = Math.max(20, Math.floor(el._w / 3)), key = Wp + "x" + Hp + ":" + Math.floor(f * nB) + ":" + colEpoch + ":" + (peaks && peaks.length);
      if (el._key === key && peaks === el._pk) return; /* only redraw when a bar changes colour: keeps playback light */
      el._key = key; el._pk = peaks;
      const x = cv.getContext("2d"); if (!x) return;
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, el._w, el._h);
      const now = performance.now();
      if (!el._col || now - el._colAt > 250 || el._colEpoch !== colEpoch) { el._colEpoch = colEpoch; const room = el.closest(".room"); el._col = room ? ["#f3eee6", "rgba(255,255,255,.22)"] : [css("--text"), css("--surface-3")]; el._colAt = now; }
      const [on, off] = el._col, W = el._w, H = el._h;
      const n = Math.max(20, Math.floor(W / 3)), bw = W / n;
      for (let i = 0; i < n; i++) {
        const v = peaks[Math.floor((i / n) * peaks.length)] || 0, hh = Math.max(2, v * (H - 4));
        x.fillStyle = i / n <= f ? on : off;
        x.fillRect(i * bw, (H - hh) / 2, Math.max(1, bw - 1), hh);
      }
    }
    el.update = (t) => {
      const d = dur(); if (drag) return;
      frac = d ? Math.min(1, t / d) : 0; paint(frac);
      el.setAttribute("aria-valuemax", String(Math.round(d))); el.setAttribute("aria-valuenow", String(Math.round(t)));
      el.setAttribute("aria-valuetext", `${NV.fmt(t)} of ${NV.fmt(d)}`);
    };
    el.setPeaks = (p) => { peaks = p && p.length ? p : null; el.classList.toggle("wave", !!peaks); if (!peaks) { const c = cv.getContext("2d"); if (c) c.clearRect(0, 0, cv.width, cv.height); } paint(frac); };
    el.addEventListener("pointerdown", (e) => { if (!dur()) return; drag = true; el.classList.add("drag"); el.setPointerCapture(e.pointerId); frac = fracAt(e.clientX); paint(frac); el.dispatchEvent(new CustomEvent("scrub", { detail: frac * dur() })); });
    el.addEventListener("pointermove", (e) => {
      const f = fracAt(e.clientX); tip.style.left = f * 100 + "%"; tip.textContent = NV.fmt(f * dur());
      if (drag) { frac = f; paint(f); el.dispatchEvent(new CustomEvent("scrub", { detail: f * dur() })); }
    });
    const end = () => { if (!drag) return; drag = false; el.classList.remove("drag"); P().seek(frac * dur()); };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    el.addEventListener("keydown", (e) => {
      const m = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 };
      if (e.key in m && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); P().seekBy(m[e.key]); }
      if (e.key === "Home") { e.preventDefault(); P().seek(0); }
      if (e.key === "End") { e.preventDefault(); P().seek(dur() - 1); }
    });
    const ro = new ResizeObserver(() => { if (!el.isConnected) { ro.disconnect(); return; } el._w = 0; paint(frac); }); ro.observe(el);
    (NV.seekExtras || []).forEach((f) => f(el));
    return el;
  };

  function rangeSlider(label, min, max, step, val, onInput, fmt) {
    const r = h("input", { type: "range", min, max, step, value: val, "aria-label": label });
    const sync = () => { const p = ((r.value - min) / (max - min)) * 100; r.style.setProperty("--p", p + "%"); r.setAttribute("aria-valuetext", fmt ? fmt(+r.value) : r.value); };
    r.addEventListener("input", () => { sync(); onInput(+r.value); }); sync();
    r.set = (v) => { r.value = v; sync(); };
    return r;
  }
  ui.rangeSlider = rangeSlider;

  /* ---------- player bar ---------- */
  function buildBar() {
    const bar = $("bar");
    const art = h("button", { class: "art", type: "button", "aria-label": "Open Listening Room", style: { width: "56px", height: "56px" }, onclick: () => ui.openRoom() });
    const title = h("a", { class: "t", href: "#/home", text: "Nothing playing" });
    const sub = h("div", { class: "s" });
    const like = NV.iconBtn("heart", "Like", () => P().cur && ui.like(P().cur), { attrs: { "aria-pressed": "false" } });
    const shuffle = NV.iconBtn("shuffle", "Shuffle", () => P().setShuffle(!P().shuffle), { attrs: { "aria-pressed": "false" } });
    const prev = NV.iconBtn("prev", "Previous", () => P().prev());
    const pp = h("button", { class: "pp", type: "button", "aria-label": "Play", onclick: () => P().toggle() }, icon("play"));
    const next = NV.iconBtn("next", "Next", () => P().next());
    const repeat = NV.iconBtn("repeat", "Repeat: off", () => P().cycleRepeat(), { attrs: { "aria-pressed": "false" } });
    const seek = ui.seekbar();
    const tCur = h("span", { class: "tm", text: "0:00" }), tDur = h("span", { class: "tm", text: "0:00" });
    seek.addEventListener("scrub", (e) => (tCur.textContent = NV.fmt(e.detail)));
    const sleepInd = h("span", { class: "sleep-ind" });
    const room = NV.iconBtn("expand", "Open Listening Room (full-screen player)", () => ui.openRoom(), { cls: "hide-t nv-room-btn" });
    const queue = NV.iconBtn("queue", "Queue", () => ui.togglePanel("queue"), { attrs: { "aria-pressed": "false" } });
    const ambB = NV.iconBtn("ambience", "Ambience", () => NV.ambient && NV.ambient.open(), { cls: "hide-t", attrs: { "aria-pressed": "false" } });
    NV.bus.on("ambient", (on) => ambB.setAttribute("aria-pressed", String(!!on)));
    const moreB = NV.iconBtn("sliders", "Sound: speed, sleep timer, EQ", (e) => NV.menuAt(e.currentTarget, soundMenu()), { cls: "hide-t" });
    const muteB = NV.iconBtn("vol", "Mute", () => P().toggleMute());
    const eqOff = h("span", { class: "eq-off", hidden: true, title: "EQ and visualiser are off for this recording: its host doesn't allow audio processing." }, icon("sliders"), h("span", { text: "EQ off" }));
    const syncEq = () => { eqOff.hidden = !P().usingPlain; };
    NV.bus.on("plain", syncEq); NV.bus.on("track", () => setTimeout(syncEq, 0)); NV.bus.on("state", syncEq);
    const vol = rangeSlider("Volume", 0, 1, 0.01, NV.store.pref("volume"), (v) => P().setVolume(v), (v) => Math.round(v * 100) + "%");
    NV.clear(bar);
    bar.append(
      h("div", { class: "now" }, art, h("div", { class: "tt" }, title, sub)),
      h("div", { class: "center" }, h("div", { class: "ctrls" }, h("span", { class: "ctrl-pad", "aria-hidden": "true" }), shuffle, prev, pp, next, repeat, like), h("div", { class: "progress" }, tCur, seek, tDur)),
      h("div", { class: "right" }, h("span", { id: "bar-ext", class: "x-bar-ext" }), sleepInd, eqOff, room, ambB, moreB, queue, h("div", { class: "vol" }, muteB, vol)));

    /* mini player (mobile) */
    const mini = $("mini");
    const mArt = h("div", { class: "art" }), mT = h("span", { class: "t" }), mS = h("span", { class: "s" });
    const mPP = NV.iconBtn("play", "Play", (e) => { e.stopPropagation(); P().toggle(); });
    const mLike = NV.iconBtn("heart", "Like", (e) => { e.stopPropagation(); P().cur && ui.like(P().cur); });
    const mNext = NV.iconBtn("next", "Next", (e) => { e.stopPropagation(); P().next(); }, { cls: "x-mnext" });
    const mProg = h("i");
    NV.clear(mini);
    /* the title area is the one control that opens the Room; the bar itself is not a button, so no control sits inside
       another (axe nested-interactive). A tap anywhere else on the bar that is not a button still opens it. */
    mini.append(mArt, h("button", { class: "tt", type: "button", "aria-label": "Open Listening Room" }, mT, mS), mLike, mPP, mNext, h("div", { class: "mprog", "aria-hidden": "true" }, mProg));
    mini.removeAttribute("role"); mini.removeAttribute("tabindex");
    mini.addEventListener("click", (e) => { if (mini._swiped && Date.now() - mini._swiped < 500) return; if (e.target.closest("button:not(.tt)")) return; ui.openRoom(); });
    let sx = null;
    mini.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
    mini.addEventListener("touchend", (e) => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) { mini._swiped = Date.now(); dx < 0 ? P().next() : P().prev(); } });

    const setPP = (btn, playing, busy) => { NV.ppSet(btn, playing); btn.setAttribute("aria-label", playing ? "Pause" : "Play"); btn.classList.toggle("busy", !!busy); btn.setAttribute("aria-busy", busy ? "true" : "false"); };
    function onTrack() {
      const t = NV.track(P().cur);
      /* 2026-12-20 (Ali): no empty "Nothing playing" bar; the desktop bar appears with the first track */
      document.documentElement.classList.toggle("nv-notrack", !t);
      if (!t) return;
      NV.clear(art); art.appendChild(h("img", { src: NV.artFor(t), alt: "", width: 56, height: 56 }));
      title.textContent = t.title; title.href = t.albumId ? "#/album/" + t.albumId : "#/library";
      NV.clear(sub); const fl = NV.trackFlags(t); if (fl) sub.append(fl); sub.append(t.artistId ? h("a", { href: "#/artist/" + t.artistId, text: NV.artistName(t) }) : NV.artistName(t));
      NV.clear(mArt); mArt.appendChild(h("img", { src: NV.artFor(t), alt: "", width: 44, height: 44 }));
      mT.textContent = t.title; NV.clear(mS); { const mf = NV.trackFlags(t); if (mf) mS.append(mf); } mS.append(NV.artistName(t));
      /* mini player entrance runs only the first time it leaves the empty state (300 ms fixed; not on tab switches) */
      const wasEmpty = mini.classList.contains("empty");
      mini.classList.remove("empty"); document.documentElement.classList.add("has-mini");
      if (wasEmpty) { mini.classList.remove("nv-mini-enter"); void mini.offsetWidth; mini.classList.add("nv-mini-enter"); setTimeout(() => mini.classList.remove("nv-mini-enter"), 320); }
      tDur.textContent = NV.fmt(P().duration());
      ui.wavePeaks = P().peaks(t.id) || null; ui.waveId = t.id; ui.waveLock = null; /* waveform is decided when a track starts: shown from the first second, or not at all for this play */
      seek.setPeaks(ui.wavePeaks);
      onLike(); onState(); ui.markPlaying();
      NV.tint(mini, NV.artFor(t), (NV.data.AL[t.albumId] || {}).art);
      NV.setSiteTitle();
    }
    function onState() {
      const s = P().state, playing = P().isPlaying(), busy = s === "loading" || s === "rendering" || s === "buffering";
      setPP(pp, playing || busy, busy); setPP(mPP, playing || busy, busy);
      const msg = { rendering: "Rendering sketch on your device…", loading: "Loading…", buffering: "Buffering…", error: "Unavailable — " + (P().errors[P().cur] || "") }[s];
      sub.title = msg || "";
      if (msg) { let st = sub.querySelector(".state"); if (!st) { st = h("span", { class: "state" }); sub.prepend(st); } st.textContent = msg + " "; }
      else { const st = sub.querySelector(".state"); if (st) st.remove(); }
      ui.markPlaying();
    }
    function onLike() { const on = !!P().cur && NV.store.has("likes", P().cur); [like, mLike].forEach((b) => { b.classList.toggle("liked", on); b.setAttribute("aria-pressed", String(on)); b.setAttribute("aria-label", on ? "Remove from Liked Songs" : "Save to Liked Songs"); NV.clear(b); b.appendChild(NV.icon("heart", on ? "fill" : "")); }); }
    function onModes() {
      shuffle.setAttribute("aria-pressed", String(P().shuffle)); shuffle.setAttribute("aria-label", P().shuffle ? "Shuffle on" : "Shuffle off");
      const r = P().repeat; repeat.setAttribute("aria-pressed", String(r !== "off")); repeat.setAttribute("aria-label", "Repeat: " + r); repeat.title = "Repeat: " + r;
      NV.clear(repeat); repeat.appendChild(icon("repeat")); if (r === "one") repeat.appendChild(h("span", { text: "1", style: { position: "absolute", fontSize: "9px", fontWeight: 800, top: "9px", right: "8px" } }));
    }
    function onVol({ v, muted }) { vol.set(muted ? 0 : v); NV.clear(muteB); muteB.appendChild(icon(muted || v === 0 ? "mute" : "vol")); muteB.setAttribute("aria-label", muted ? "Unmute" : "Mute"); }
    NV.bus.on("track", onTrack); NV.bus.on("state", onState); NV.bus.on("modes", onModes); NV.bus.on("volume", onVol);
    NV.bus.on("lib", onLike);
    NV.bus.on("peaks", (id) => { if (id !== P().cur || ui.waveLock === id) return; ui.wavePeaks = P().peaks(id) || null; ui.waveId = id; seek.setPeaks(ui.wavePeaks); if (NV.bus) NV.bus.emit("wave", id); });
    NV.bus.on("dur", () => { tDur.textContent = NV.fmt(P().duration()); document.querySelectorAll("[data-dur]").forEach((d) => (d.textContent = NV.fmt(P().durationOf(d.dataset.dur) || NaN))); });
    NV.bus.on("time", (t) => { seek.update(t); tCur.textContent = NV.fmt(t); const d = P().duration(); tDur.textContent = NV.fmt(d); mProg.style.width = (d ? (t / d) * 100 : 0) + "%"; ui.rowProgress(t, d); if (t > 0.75 && P().cur) ui.waveLock = P().cur; });
    NV.bus.on("trackerror", ({ id, msg }) => { const t = NV.track(id); NV.toast(`Couldn't play “${t ? t.title : id}”: ${msg}`, { err: true, key: "trackerror", action: { label: "Retry", fn: () => { delete P().errors[id]; P().load(id); } } }); ui.markPlaying(); });
    /* no toast: a small "EQ off" marker in the bar (and a note in the Room's EQ tab) says the host of this recording
       does not allow audio processing (no CORS header), so EQ and visualiser are off for it */
    NV.bus.on("sleep", (s) => { sleepInd.textContent = s ? (s.end ? "Sleep: end of track" : "Sleep " + new Date(s.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })) : ""; });
    NV.bus.on("panel", (open) => queue.setAttribute("aria-pressed", String(open)));
    onModes(); onVol({ v: NV.store.pref("volume"), muted: NV.store.pref("muted") });
    if (P().cur) onTrack(); else document.documentElement.classList.add("nv-notrack");
  }
  ui.buildBar = buildBar;

  function soundMenu() {
    const sp = NV.store.pref("speed");
    return [
      { label: `Speed: ${sp}×`, icon: "speed", sub: () => [0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => ({ label: (r === sp ? "✓ " : "") + r + "×", fn: () => { P().setSpeed(r); NV.toast("Speed " + r + "×"); } })) },
      { label: P().sleep ? "Sleep timer: on" : "Sleep timer", icon: "moon", sub: () => [[15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], ["end", "End of track"], [0, "Turn off"]].map(([m, l]) => ({ label: l, fn: () => { P().setSleep(m); NV.toast(m ? "Sleep timer: " + l : "Sleep timer off"); } })) },
      { label: "Equaliser: " + NV.store.pref("eq"), icon: "sliders", sub: () => Object.keys(P().EQ_PRESETS).map((n) => ({ label: (n === NV.store.pref("eq") ? "✓ " : "") + n, fn: () => { P().setEQ(P().EQ_PRESETS[n], n); NV.toast("EQ: " + n + (P().graphOK === false ? " (inactive: Web Audio unavailable)" : "")); } })).concat(["-", { label: "Custom EQ & crossfade…", fn: () => NV.go("#/settings") }]) },
      ...(NV.barMenuExtras || []).flatMap((f) => f() || []),
      "-",
      { label: "Listening Room", icon: "room", fn: () => ui.openRoom() },
      { label: "Keyboard shortcuts", icon: "info", fn: () => ui.shortcuts() },
    ];
  }

  /* ---------- sidebar library ---------- */
  /* the same four filters as the Library tabs; none pressed = everything (2026-12-15) */
  const FILTERS = [["songs", "Songs"], ["albums", "Albums"], ["artists", "Artists"], ["playlists", "Playlists"]];
  const OLD_F = { imports: "songs", smart: "playlists" };
  /* a small kind label on every library card: what the card is (my playlist, smart playlist, liked songs, album, artist, import) */
  ui.libBadge = function (b, short) {
    if (!b) return null;
    const label = short && b.short ? b.short : b.label;
    return h("span", { class: "lib-badge tone-" + (b.tone || "neutral") }, icon(b.icon || "note"), h("span", { text: label }));
  };
  ui.libItems = function (filter, q) {
    const items = [];
    const likes = NV.store.list("likes").length;
    if (filter === "all" || filter === "playlists" || filter === "songs") items.push({ kind: "liked", href: "#/liked", title: "Liked Songs", sub: `${likes} song${likes === 1 ? "" : "s"} · added with the heart`, badge: { label: "Liked", short: "Liked", icon: "heart", tone: "rose" }, art: NV.svgArt({ k: "liked" }), at: Infinity });
    if (filter === "all" || filter === "playlists") NV.store.playlists().forEach((p) => items.push({ kind: "playlist", href: "#/playlist/" + p.id, title: p.title, sub: `${p.tracks.length} track${p.tracks.length === 1 ? "" : "s"} · this device only`, badge: { label: "My playlist", short: "My playlist", icon: "list", tone: "amber" }, art: NV.artUrl(p, "playlist"), at: p.updated || 0 }));
    if (filter === "all" || filter === "albums") NV.store.list("savedAlbums").forEach((s) => { const a = NV.data.AL[s.id]; if (a) items.push({ kind: "album", href: "#/album/" + a.id, title: a.title, sub: (a.type + " · " + (a.artistId ? NV.data.A[a.artistId].name : a.byline)), badge: { label: a.type, short: a.type, icon: "disc", tone: "neutral" }, art: NV.artUrl(a, "album"), at: s.at }); });
    if (filter === "all" || filter === "artists") NV.store.list("follows").forEach((s) => { const a = NV.data.A[s.id]; if (a) { const kind = a.kind === "classic" ? "Composer" : "Artist"; items.push({ kind: "artist", href: "#/artist/" + a.id, title: a.name, sub: a.kind === "classic" ? "" : a.cat === "open" ? (a.source || "Artist") : "NAVA artist", badge: { label: kind, short: kind, icon: a.kind === "classic" ? "note" : "user", tone: "neutral" }, art: NV.artUrl(a, "artist"), round: true, at: s.at }); } });
    if ((filter === "all" || filter === "songs" || filter === "imports") && NV.store.imports().length) items.push({ kind: "import", href: "#/library/imports", title: "Imported music", sub: `${NV.store.imports().length} files · this device`, badge: { label: "Imported", short: "Imported", icon: "upload", tone: "neutral" }, art: NV.svgArt({ k: "rings", t: "", c1: "#1d2a24", c2: "#8fd19e" }), at: Date.now() });
    const nq = NV.norm(q);
    return items.filter((i) => !nq || NV.norm(i.title + " " + i.sub + " " + (i.badge ? i.badge.label : "")).includes(nq)).sort((a, b) => b.at - a.at);
  };
  function buildSide() {
    const pills = $("lib-pills"), list = $("lib-list"), q = $("lib-q"), viewB = $("lib-view");
    let filter = NV.store.pref("libFilter") || "all";
    if (OLD_F[filter]) filter = OLD_F[filter];
    if (!FILTERS.some(([k]) => k === filter)) filter = "all";
    FILTERS.forEach(([k, l]) => pills.appendChild(h("button", { class: "pill", type: "button", "aria-pressed": String(k === filter), "data-f": k, text: l, onclick: () => { filter = filter === k ? "all" : k; NV.store.setPref("libFilter", filter); pills.querySelectorAll(".pill").forEach((p) => p.setAttribute("aria-pressed", String(p.dataset.f === filter))); render(); } })));
    function render() {
      NV.clear(list);
      const grid = NV.store.pref("libView") === "grid";
      list.classList.toggle("grid", grid);
      NV.clear(viewB); viewB.appendChild(icon(grid ? "list" : "grid")); viewB.setAttribute("aria-label", grid ? "Switch to list view" : "Switch to grid view");
      const items = ui.libItems(filter, q.value);
      if (!items.length && q.value) list.appendChild(h("p", { class: "note", style: { padding: "12px 8px" }, text: "Nothing in your library matches." }));
      items.forEach((i) => list.appendChild(h("a", { class: "lib-item", href: i.href, title: i.title, "aria-current": location.hash === i.href ? "page" : null },
        h("div", { class: "art" + (i.round ? " round" : "") }, h("img", { src: i.art, alt: "", width: 44, height: 44, loading: "lazy" })),
        h("div", { class: "meta", style: { minWidth: 0 } }, ui.libBadge(i.badge), h("div", { class: "t", text: i.title }), i.sub ? h("div", { class: "s", text: i.sub }) : null))));
    }
    q.addEventListener("input", NV.debounce(render, 150));
    viewB.addEventListener("click", () => { NV.store.setPref("libView", NV.store.pref("libView") === "grid" ? "list" : "grid"); render(); });
    $("lib-new").addEventListener("click", () => ui.newPlaylist());
    $("side-toggle").addEventListener("click", () => {
      if (matchMedia("(min-width: 1100px)").matches) { NV.go("#/library"); return; }
      const open = $("app").classList.toggle("side-open"); $("side-toggle").setAttribute("aria-label", open ? "Collapse library" : "Expand library");
    });
    $("side").addEventListener("click", (e) => { if (e.target.closest("a") && $("app").classList.contains("side-open")) $("app").classList.remove("side-open"); });
    ["lib", "playlists", "imports", "restored", "route"].forEach((ev) => NV.bus.on(ev, render));
    render();
  }
  ui.buildSide = buildSide;
  NV.clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
})();

} catch (e) { console.error('[NAVA] ui/chrome', e); (window.__navaFailed = window.__navaFailed || []).push('ui/chrome'); }
/* ---- js/ui/room.js ---- */
try {
/* NAVA — Queue / Now Playing panel, Listening Room (visualiser + synced lyrics). */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const P = () => NV.player;
  const ui = (NV.ui = NV.ui || {});
  const $ = (id) => document.getElementById(id);
  const reduced = () => NV.store.pref("reducedMotion") === "reduce" || (NV.store.pref("reducedMotion") === "system" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const stillMotion = () => document.documentElement.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  ui.reduced = reduced;

  /* ---------- queue rows ---------- */
  /* 2027-01-01 (Ali, issue 13): on touch, a queue row follows the finger sideways and, past a third of its width,
     slides out and leaves the queue; short of that it springs back. Vertical scrolling is untouched (touch-action:
     pan-y); the Remove button stays for mouse, keyboard and screen readers. Reduced motion: no slide, same result. */
  function swipeOut(row, onRemove) {
    let sx = null, sy = null, dx = 0, on = false;
    row.addEventListener("touchstart", (e) => { if (e.touches.length !== 1) return; sx = e.touches[0].clientX; sy = e.touches[0].clientY; dx = 0; on = false; }, { passive: true });
    row.addEventListener("touchmove", (e) => {
      if (sx == null) return;
      const x = e.touches[0].clientX - sx, y = e.touches[0].clientY - sy;
      if (!on && Math.abs(x) > 12 && Math.abs(x) > Math.abs(y) * 1.5) on = true;
      if (!on) { if (Math.abs(y) > 12) sx = null; return; }
      dx = x; row.style.transform = `translate3d(${dx}px,0,0)`; row.style.opacity = String(Math.max(0.3, 1 - Math.abs(dx) / row.offsetWidth));
    }, { passive: true });
    const end = () => {
      if (sx == null) return; sx = null; if (!on) return;
      const w = row.offsetWidth, still = document.documentElement.getAttribute("data-motion") === "reduce";
      if (Math.abs(dx) > w / 3) {
        if (still || !row.animate) { onRemove(); return; }
        const a = row.animate([{ transform: `translate3d(${dx}px,0,0)`, opacity: row.style.opacity }, { transform: `translate3d(${Math.sign(dx) * w}px,0,0)`, opacity: 0 }], { duration: NV.motion.dur("short4"), easing: NV.motion.ease.standard, fill: "forwards" });
        a.onfinish = () => onRemove();
      } else {
        if (!still && row.animate) row.animate([{ transform: `translate3d(${dx}px,0,0)` }, { transform: "translate3d(0,0,0)" }], { duration: NV.motion.dur("short4"), easing: NV.motion.ease.standard });
        row.style.transform = ""; row.style.opacity = "";
      }
    };
    row.addEventListener("touchend", end, { passive: true });
    row.addEventListener("touchcancel", end, { passive: true });
  }
  function qrow(id, { cur, onPlay, ops = [], draggable, i, onDrop, onRemove } = {}) {
    const t = NV.track(id); if (!t) return null;
    const row = h("div", { class: "qrow" + (cur ? " cur" : ""), "data-id": id, role: "listitem" },
      onPlay ? NV.coverPlay(NV.artEl(t, "track", { size: 40 }), id, onPlay, { open: false }) : NV.artEl(t, "track", { size: 40 }),
      h("button", { type: "button", style: { textAlign: "start", minWidth: 0, minHeight: "40px" }, "aria-label": `Play ${t.title} by ${NV.artistName(t)}`, onclick: onPlay, ondblclick: onPlay },
        h("span", { class: "t", text: t.title }), h("span", { class: "s" }, NV.trackFlags(t), NV.artistName(t))),
      h("div", { class: "ops" }, ops));
    row.addEventListener("contextmenu", (e) => { e.preventDefault(); NV.menu(NV.trackMenu(id), e.clientX, e.clientY); });
    if (onRemove) { row.classList.add("swipe"); swipeOut(row, onRemove); }
    if (draggable) {
      row.draggable = true;
      row.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", String(i)); row.style.opacity = 0.4; });
      row.addEventListener("dragend", () => (row.style.opacity = ""));
      row.addEventListener("dragover", (e) => { e.preventDefault(); row.style.boxShadow = "inset 0 2px 0 var(--accent)"; });
      row.addEventListener("dragleave", () => (row.style.boxShadow = ""));
      row.addEventListener("drop", (e) => { e.preventDefault(); row.style.boxShadow = ""; onDrop(+e.dataTransfer.getData("text/plain"), i); });
    }
    return row;
  }
  const opB = (n, label, fn) => NV.iconBtn(n, label, (e) => { e.stopPropagation(); fn(); }, { cls: "sm" });

  function queueView(limit = 60, dark) {
    const p = P(), frag = h("div", { role: "list", "aria-label": "Queue" });
    if (!p.cur) { frag.appendChild(h("div", { class: "empty" }, h("p", { text: "Your queue is empty." }), h("p", { class: "note", text: "Play something, or use “Add to queue” from any track's ⋯ menu." }))); return frag; }
    if (!dark) { /* the Listening Room already shows the current track above its tabs */
      frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Now playing" })));
      frag.appendChild(qrow(p.cur, { cur: true, onPlay: () => p.toggle() }));
    }
    if (p.upNext.length) {
      frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Next in queue" }), h("button", { class: "btn btn-sm", type: "button", text: "Clear", onclick: () => { const old = p.upNext.slice(); p.upNext = []; NV.bus.emit("queue"); p.persist(); NV.toast("Queue cleared", { undo: () => { p.upNext = old; NV.bus.emit("queue"); } }); } })));
      p.upNext.forEach((id, i) => frag.appendChild(qrow(id, { i, draggable: true, onDrop: (a, b) => p.moveUpNext(a, b), onPlay: () => p.jumpUpNext(i), onRemove: () => p.removeUpNext(i),
        ops: [opB("up", "Move up", () => p.moveUpNext(i, i - 1)), opB("down", "Move down", () => p.moveUpNext(i, i + 1)), opB("close", "Remove from queue", () => p.removeUpNext(i))] })));
    }
    const up = p.upcoming();
    if (up.length) {
      frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Next from: " + (p.ctx.label || "your selection") }), p.ctx.href ? h("a", { class: "btn btn-sm", href: p.ctx.href, text: "Open" }) : null));
      up.slice(0, limit).forEach((id, i) => frag.appendChild(qrow(id, { i, draggable: true, onDrop: (a, b) => p.moveCtx(a, b), onPlay: () => p.jumpCtx(i), onRemove: () => p.removeCtx(i),
        ops: [opB("up", "Move up", () => p.moveCtx(i, i - 1)), opB("down", "Move down", () => p.moveCtx(i, i + 1)), opB("close", "Remove", () => p.removeCtx(i))] })));
      if (up.length > limit) frag.appendChild(h("p", { class: "note", text: `+ ${up.length - limit} more` }));
    }
    const auto = NV.store.pref("autoplay");
    const sw = h("button", { class: "switch", type: "button", role: "switch", "aria-checked": String(auto), "aria-label": "Autoplay recommendations", onclick: () => { NV.store.setPref("autoplay", !auto); p.autoList = []; NV.bus.emit("queue"); } });
    frag.appendChild(h("div", { class: "qsec" }, h("h3", { text: "Autoplay" }), sw));
    if (auto) {
      if (!p.autoList.length && up.length < 3 && p.repeat === "off") p.fillAuto();
      if (p.autoList.length && (up.length < 3 || p.repeat !== "off")) p.autoList.slice(0, 8).forEach((id, i) => frag.appendChild(qrow(id, { onPlay: () => p.jumpAuto(i), ops: [opB("info", "Why this?", () => ui.why(id, { like: p.cur }))] })));
      else frag.appendChild(h("p", { class: "note", text: up.length >= 3 ? "When your queue ends, Drift keeps playing similar tracks." : "Recommendations appear as the queue ends." }));
    } else frag.appendChild(h("p", { class: "note", text: "Off — playback stops when the queue ends." }));
    if (up.length || p.upNext.length) frag.appendChild(h("div", { style: { marginTop: "16px" } }, h("button", { class: "btn btn-sm", type: "button", text: "Clear queue", onclick: () => { p.clearQueue(); NV.toast("Cleared upcoming tracks"); } })));
    return frag;
  }
  ui.queueView = queueView;

  function nowView() {
    const t = NV.track(P().cur);
    if (!t) return h("div", { class: "empty" }, h("p", { text: "Nothing playing yet." }));
    const a = NV.data.A[t.artistId];
    return h("div", { class: "np-card" },
      NV.artEl(t, "track", { size: 300, alt: NV.albumTitle(t) + " artwork" }),
      h("div", null, h("h3", { class: "serif", style: { fontSize: "22px" }, text: t.title }), h("p", { class: "muted", text: NV.artistName(t) })),
      h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } }, NV.licenceBadge(t, { long: true }), (t.moods || []).map((m) => h("span", { class: "tag", text: m }))),
      a ? h("div", { class: "box", style: { background: "var(--surface-2)", display: "grid", gap: "8px" } },
        h("p", { class: "eyebrow", text: "About the artist" }), h("p", { class: "note", text: a.bio }),
        h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, h("a", { class: "btn btn-sm", href: "#/artist/" + a.id, text: "Artist page" }),
          h("button", { class: "btn btn-sm", type: "button", "aria-pressed": String(NV.store.has("follows", a.id)), text: NV.store.has("follows", a.id) ? "Following" : "Follow", onclick: () => ui.follow(a.id) }))) : null,
      h("button", { class: "btn btn-sm", type: "button", text: "Credits & licence", onclick: () => ui.credits(t.id) }),
      t.page ? h("a", { class: "btn btn-sm", href: t.page, target: "_blank", rel: "noopener", text: "Source on Wikimedia Commons" }) : null);
  }

  /* ---------- side panel ---------- */
  let panelTab = "queue";
  let panelInd = null; /* last indicator rect {x,y,w,h} relative to the seg, for the slide between tabs */
  function renderPanel(switching) {
    const panel = $("panel"); if (!$("app").classList.contains("panel-open")) return;
    NV.clear(panel);
    const ind = h("span", { class: "nv-seg-ind", "aria-hidden": "true" });
    const seg = h("div", { class: "seg nv-slideseg", role: "group", "aria-label": "Panel view" }, [["queue", "Queue"], ["now", "Now playing"]].map(([k, l]) => h("button", { type: "button", "aria-pressed": String(panelTab === k), text: l, onclick: () => { if (panelTab === k) return; panelTab = k; renderPanel(true); } })), ind);
    const body = h("div", { class: "panel-body" }, h("div", { class: "nv-panel-page" }, panelTab === "queue" ? queueView() : nowView()));
    panel.append(h("div", { class: "panel-head" }, seg, NV.iconBtn("close", "Close panel", () => ui.togglePanel())), body);
    requestAnimationFrame(() => {
      if (!seg.isConnected) return;
      const btn = seg.querySelector('button[aria-pressed="true"]'); if (!btn) return;
      const sr = seg.getBoundingClientRect(), br = btn.getBoundingClientRect();
      const nx = br.left - sr.left, ny = br.top - sr.top;
      ind.style.width = br.width + "px"; ind.style.height = br.height + "px";
      const prev = switching ? panelInd : null;
      if (prev && Math.abs(prev.x - nx) > 0.5) {
        /* start where the pill was, then let the transition carry it to the new option */
        ind.style.transition = "none"; ind.style.transform = `translate3d(${prev.x}px, ${ny}px, 0)`;
        void ind.offsetWidth;
        ind.style.transition = ""; ind.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
        const page = body.firstElementChild;
        if (page) page.classList.add(nx > prev.x ? "nv-page-next" : "nv-page-prev");
      } else ind.style.transform = `translate3d(${nx}px, ${ny}px, 0)`;
      panelInd = { x: nx, y: ny, w: br.width, h: br.height };
    });
  }
  ui.togglePanel = function (tab) {
    const app = $("app");
    const open = tab && (!app.classList.contains("panel-open") || panelTab !== tab) ? true : !app.classList.contains("panel-open") && !!tab;
    if (tab) panelTab = tab;
    app.classList.toggle("panel-open", open);
    NV.store.setPref("panel", open);
    NV.bus.emit("panel", open);
    renderPanel();
    if (open) { const f = $("panel").querySelector("button"); f && f.focus(); }
  };
  /* the Room's tab re-renders only when its content depends on the event, and never over lyrics being typed */
  const typing = () => { const ta = els.tab && els.tab.querySelector("#lrc-in"); return !!(ta && (ta.value || document.activeElement === ta)); };
  const roomNeeds = { queue: ["next"], modes: ["next"], lib: ["artist", "next"], imports: ["lyrics", "credits", "next"] };
  ["queue", "track", "modes", "lib", "imports"].forEach((ev) => NV.bus.on(ev, () => {
    renderPanel();
    if (roomOpen && ev !== "track" && (roomNeeds[ev] || []).includes(roomTab) && !typing()) renderRoomTab();
  }));

  /* ---------- Listening Room ---------- */
  let roomOpen = false, roomTab = "next", raf = 0, prevFocus = null, els = {}, closeT = 0;
  ui.openRoom = function () {
    if (!P().cur) { NV.toast("Play something first"); return; }
    const room = $("room"); prevFocus = document.activeElement; roomOpen = true;
    clearTimeout(closeT); room.classList.remove("closing");
    buildRoom(); room.classList.add("open"); document.documentElement.classList.add("room-open");
    els.close.focus(); loop();
    history.pushState({ room: 1 }, "", location.hash);
  };
  ui.closeRoom = function (fromPop) {
    if (!roomOpen) return;
    roomOpen = false; cancelAnimationFrame(raf); document.documentElement.classList.remove("room-open");
    /* play the 180 ms exit on .room-in, then hide; reduced motion hides at once (the fixed 180 ms is not --dur-k) */
    const room = $("room"), inner = room.querySelector(".room-in");
    const fin = () => { clearTimeout(closeT); room.removeEventListener("animationend", onEnd); if (!roomOpen) room.classList.remove("open", "closing"); };
    const onEnd = (e) => { if (e.target === room || e.target === inner) fin(); };
    clearTimeout(closeT);
    if (stillMotion() || !inner) fin(); else { room.classList.add("closing"); room.addEventListener("animationend", onEnd); closeT = setTimeout(fin, 180 + 80); }
    if (prevFocus && prevFocus.focus) prevFocus.focus();
    if (!fromPop && history.state && history.state.room) history.back();
  };
  window.addEventListener("popstate", () => { if (roomOpen) ui.closeRoom(true); });

  function buildRoom() {
    const room = $("room"); NV.clear(room);
    const t = NV.track(P().cur); if (!t) return;
    const artUrl = NV.artFor(t);
    /* ambient wash: the artwork blurred ONCE into a 96 px canvas and stretched (smooth scaling keeps it soft). A CSS
       blur(70px) on a full-screen layer is re-rasterised on every frame of the open/close animation. Browsers without
       canvas filters keep the CSS version. */
    const amb = h("div", { class: "amb" });
    { const c = document.createElement("canvas"), x = c.getContext && c.getContext("2d");
      if (x && "filter" in x) {
        c.width = c.height = 96; amb.classList.add("amb-c"); amb.appendChild(c);
        const img = new Image(); img.decoding = "async";
        img.onload = () => { try { const paper = document.documentElement.getAttribute("data-theme") === "paper";
          x.filter = paper ? "blur(7px) saturate(1.5) brightness(1.25)" : "blur(7px) saturate(1.4) brightness(0.55)"; x.drawImage(img, -24, -24, 144, 144); } catch (e) {} };
        img.src = artUrl;
      } else amb.style.backgroundImage = `url("${artUrl}")`; }
    els.close = NV.iconBtn("down", "Close Listening Room", () => ui.closeRoom());
    const cv = h("canvas", { "aria-hidden": "true" });
    const art = h("div", { class: "art" + (reduced() ? " square" : "") }, h("img", { src: artUrl, alt: (NV.albumTitle(t) || t.title) + " artwork", width: 400, height: 400 }));
    const seek = ui.seekbar(); els.seek = seek;
    const tCur = h("span", { class: "tm", text: "0:00" }), tDur = h("span", { class: "tm", text: NV.fmt(P().duration()) });
    els.tCur = tCur; els.tDur = tDur;
    seek.addEventListener("scrub", (e) => (tCur.textContent = NV.fmt(e.detail)));
    seek.setPeaks(ui.waveId === t.id ? ui.wavePeaks : null);
    const ppOn = () => { const s = P().state; return P().isPlaying() || s === "loading" || s === "rendering"; };
    const pp = h("button", { class: "pp", type: "button", "aria-label": ppOn() ? "Pause" : "Play", onclick: () => P().toggle() }, NV.ppIcon());
    if (ppOn()) pp.classList.add("is-playing");
    if (["loading", "rendering", "buffering"].includes(P().state)) pp.classList.add("busy");
    els.pp = pp;
    const liked = NV.store.has("likes", t.id);
    const al = NV.data.AL[t.albumId];
    const prov = h("p", { class: "prov" }, NV.licenceBadge(t, { long: true }) || null,
      t.kind === "classic" ? [h("span", { text: (t.performer || "") + " · " + t.licence }), h("a", { href: t.page, target: "_blank", rel: "noopener", text: t.source || "Commons" })] : null,
      t.kind === "gen" ? h("span", { text: "NAVA generative sketch — original audio rendered on your device" }) : null,
      t.kind === "import" ? h("span", { text: "Imported file · stays on this device" }) : null);
    const left = h("div", { class: "room-left" },
      h("div", { class: "stage" }, cv, art),
      h("div", { class: "meta" },
        h("h1", { text: t.title }),
        h("p", { class: "by" }, NV.trackFlags(t), t.artistId ? h("a", { href: "#/artist/" + t.artistId, text: NV.artistName(t), onclick: () => ui.closeRoom(true) }) : NV.artistName(t), al ? [" · ", h("a", { href: "#/album/" + al.id, text: al.title, onclick: () => ui.closeRoom(true) })] : null),
        prov,
        h("div", { class: "progress" }, tCur, seek, tDur),
        h("div", { class: "ctrls", style: { justifyContent: "center", marginTop: "6px" } },
          (els.shuffle = NV.iconBtn("shuffle", P().shuffle ? "Shuffle on" : "Shuffle off", () => P().setShuffle(!P().shuffle), { attrs: { "aria-pressed": String(P().shuffle) } })),
          NV.iconBtn("prev", "Previous", () => P().prev()), pp, NV.iconBtn("next", "Next", () => P().next()),
          (els.repeat = NV.iconBtn("repeat", "Repeat: " + P().repeat, () => P().cycleRepeat(), { attrs: { "aria-pressed": String(P().repeat !== "off") } }))),
        h("div", { class: "ctrls", style: { justifyContent: "center" } },
          (els.like = h("button", { class: "icon-btn" + (liked ? " liked" : ""), type: "button", "aria-pressed": String(liked), "aria-label": liked ? "Remove from Liked Songs" : "Save to Liked Songs", onclick: () => ui.like(t.id) }, icon("heart", liked ? "fill" : ""))),
          t.source === "Audius" ? null : NV.iconBtn("download", "Download song", () => NV.downloadTrack(t.id)),
          NV.iconBtn("plus", "Add to playlist", (e) => NV.menuAt(e.currentTarget, NV.addToPlaylistItems([t.id]))),
          NV.iconBtn("moon", "Sleep timer", (e) => NV.menuAt(e.currentTarget, [[15, "15 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], ["end", "End of track"], [0, "Off"]].map(([m, l]) => ({ label: l, fn: () => { P().setSleep(m); NV.toast(m ? "Sleep timer: " + l : "Sleep timer off"); } })))),
          NV.iconBtn("ambience", "Ambience", () => NV.ambient && NV.ambient.open(), { attrs: { "aria-pressed": String(!!(NV.ambient && NV.ambient.active())) } }),
          NV.iconBtn("more", "More", (e) => NV.menuAt(e.currentTarget, NV.trackMenu(t.id)))),
        (NV.roomControls || []).length ? h("div", { class: "ctrls x-room-ext", style: { justifyContent: "center" } }, NV.roomControls.map((f) => f(t))) : null));
    /* tabs follow the ARIA tabs pattern: one tab stop, arrow keys move between tabs, switching re-renders only the panel */
    const selectTab = (k, focus) => {
      roomTab = k;
      tabs.querySelectorAll("[role=tab]").forEach((b) => { const on = b.dataset.k === k; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; if (on) { els.tab.setAttribute("aria-labelledby", b.id); if (focus) b.focus(); } });
      renderRoomTab();
    };
    const tabs = h("div", { class: "seg", role: "tablist", "aria-label": "Listening Room", onkeydown: (e) => {
      const ks = [...tabs.querySelectorAll("[role=tab]")].map((b) => b.dataset.k), i = ks.indexOf(roomTab);
      const j = e.key === "ArrowRight" ? (i + 1) % ks.length : e.key === "ArrowLeft" ? (i - 1 + ks.length) % ks.length : e.key === "Home" ? 0 : e.key === "End" ? ks.length - 1 : -1;
      if (j >= 0) { e.preventDefault(); selectTab(ks[j], true); }
    } }, [["next", "Up next"], ["lyrics", lyricsLabel(NV.track(P().cur))], ["eq", "EQ"], ["artist", "Artist"], ["credits", "Credits"]].map(([k, l]) =>
      h("button", { type: "button", role: "tab", id: "room-tab-" + k, "data-k": k, "aria-controls": "room-tabpanel", "aria-selected": String(roomTab === k), tabindex: roomTab === k ? "0" : "-1", text: l, onclick: () => selectTab(k) })));
    els.tab = h("div", { class: "room-tab", role: "tabpanel", id: "room-tabpanel", "aria-labelledby": "room-tab-" + roomTab, tabindex: "0" });
    const right = h("div", { class: "room-right" }, tabs, els.tab);
    room.append(amb, h("div", { class: "room-in" },
      h("div", { class: "room-top" }, els.close, (() => { const l = P().ctx.label; /* "Playing from" kicker over the full context name; the name ellipsises only when it truly does not fit (full text in its title) */
        return l ? h("p", { class: "ctx ctx2" }, h("span", { class: "ctx-k", text: "Playing from" }), h("span", { class: "ctx-n", title: l, dir: "auto", text: l })) : h("p", { class: "ctx", text: "Listening Room" }); })(), NV.iconBtn("queue", "Open queue", () => { ui.closeRoom(); ui.togglePanel("queue"); })),
      left, right));
    els.cv = cv; els.stage = cv.parentNode; vizKey = "";
    NV.tint(room, artUrl, (al || {}).art);
    renderRoomTab();
    seek.update(P().time());
  }
  /* swipe down to close (mobile): bound once on the Room itself, never per build */
  (function () {
    let sy = null;
    const room = $("room"); if (!room) return;
    room.addEventListener("touchstart", (e) => { sy = e.target.closest && e.target.closest(".room-top,.stage") ? e.touches[0].clientY : null; }, { passive: true });
    room.addEventListener("touchend", (e) => { if (roomOpen && sy != null && e.changedTouches[0].clientY - sy > 110) ui.closeRoom(); sy = null; });
  })();
  /* shuffle, repeat and like change in place, so focus stays on the button */
  NV.bus.on("modes", () => {
    if (!roomOpen || !els.shuffle) return;
    els.shuffle.setAttribute("aria-pressed", String(P().shuffle)); els.shuffle.setAttribute("aria-label", P().shuffle ? "Shuffle on" : "Shuffle off"); els.shuffle.title = els.shuffle.getAttribute("aria-label");
    const r = P().repeat; els.repeat.setAttribute("aria-pressed", String(r !== "off")); els.repeat.setAttribute("aria-label", "Repeat: " + r); els.repeat.title = "Repeat: " + r;
    NV.clear(els.repeat); els.repeat.appendChild(icon("repeat")); if (r === "one") els.repeat.appendChild(h("span", { text: "1", style: { position: "absolute", fontSize: "9px", fontWeight: 800, top: "9px", right: "8px" } }));
  });
  NV.bus.on("lib", () => {
    if (!roomOpen || !els.like) return;
    const on = NV.store.has("likes", P().cur);
    els.like.classList.toggle("liked", on); els.like.setAttribute("aria-pressed", String(on)); els.like.setAttribute("aria-label", on ? "Remove from Liked Songs" : "Save to Liked Songs");
    NV.clear(els.like); els.like.appendChild(icon("heart", on ? "fill" : ""));
  });

  function parseLRC(txt) {
    const out = [];
    String(txt || "").split(/\r?\n/).forEach((line) => {
      const tags = [...line.matchAll(/\[(\d{1,2}):(\d{2}(?:\.\d{1,3})?)\]/g)];
      const text = line.replace(/\[[^\]]*\]/g, "").trim();
      tags.forEach((m) => out.push({ t: +m[1] * 60 + parseFloat(m[2]), text }));
    });
    return out.sort((a, b) => a.t - b.t);
  }
  ui.parseLRC = parseLRC;
  function lyricsFor(t) { const user = NV.store.pref("lyrics")[t.id]; return user || t.lrc || null; }
  /* only NAVA's own sketches carry real notes (their chords and melody); everything else without lyrics gets "About" */
  const lyricsLabel = (t) => (!t || lyricsFor(t) ? "Lyrics" : hasNotes(t) ? "Notes" : NV.isFa && NV.isFa() ? "About this track" : "About"); /* FA tab reads «درباره‌ی آهنگ» */
  const hasNotes = (t) => t.kind === "gen" && !!(NV.synth && NV.synth.score);
  const energyWord = (e) => (typeof e !== "number" ? null : e < 0.34 ? "Low" : e < 0.67 ? "Medium" : "High");
  /* About this track: only fields the source or catalogue really has (empty ones are left out); never invented text */
  function aboutTrack(box, t) {
    const D = NV.data, link = (href, text, ext) => h("a", ext ? { href, target: "_blank", rel: "noopener", text } : { href, text }),
      rows = [], row = (label, ...v) => { v = v.filter((x) => x != null && x !== ""); if (v.length) rows.push(h("div", { class: "about-row" }, h("dt", { text: label }), h("dd", null, ...v))); };
    const moods = (t.moods && t.moods.length ? t.moods : t.tagMood ? [t.tagMood] : []);
    row(moods.length > 1 ? "Moods" : "Mood", ...moods.flatMap((m, i) => (i ? [h("span", { text: NV.isFa && NV.isFa() ? "، " : ", " }), h("span", { text: m })] : [h("span", { text: m })])));
    const ew = energyWord(t.energy);
    if (ew) row("Energy level", h("span", { text: ew }));
    const tx = t.g && D.TX && D.TX[t.g], sub = tx && t.sub ? (tx.sub.find(([id]) => id === t.sub) || [])[1] : null;
    row("Genre", tx ? h("span", { text: tx.name }) : t.genre ? h("span", { text: t.genre }) : null, sub ? h("span", { text: " · " }) : null, sub ? h("span", { text: sub }) : null);
    if (t.year) row("Year", h("span", { text: String(t.year) }));
    if (t.dur) row("Duration", h("span", { text: NV.fmt(t.dur) }));
    if (t.kind === "classic" && t.performer && t.performer !== NV.artistName(t)) row("Performer", h("span", { translate: "no", text: t.performer }));
    if (t.licence) row("Licence", t.licenceUrl ? link(t.licenceUrl, t.licence, true) : h("span", { text: t.licence }));
    if (t.artistId) row("Artist", link("#/artist/" + t.artistId, NV.artistName(t)));
    if (t.page) row("Source", link(t.page, "Open on " + (t.kind === "classic" && t.cat !== "open" ? "Wikimedia Commons" : t.source || "source"), true));
    const ta = h("textarea", { class: "textarea", id: "lrc-in", "aria-label": "Lyrics", placeholder: "[00:12.00] First line…\nor plain lyrics", maxlength: 20000 });
    const paste = h("details", { class: "about-paste" }, h("summary", { class: "btn btn-sm" }, NV.icon("note"), h("span", { text: "Paste your own lyrics" })),
      h("div", { class: "about-paste-body" }, h("p", { class: "note", text: "Paste time-synced LRC or plain lyrics. They're stored on this device only." }), ta,
        h("div", null, h("button", { class: "btn btn-sm", type: "button", text: "Save lyrics", onclick: () => { const v = ta.value.trim(); if (!v) return; const L = NV.store.pref("lyrics"); L[t.id] = v.slice(0, 20000); NV.store.setPref("lyrics", L); NV.toast("Lyrics saved on this device"); renderRoomTab(); } }))));
    box.append(h("section", { class: "about-track", "aria-labelledby": "about-h" },
      h("h2", { class: "serif about-h", id: "about-h", text: "About this track" }),
      t.text ? h("p", { class: "about-desc", dir: "auto", translate: "no", text: t.text }) : null,
      rows.length ? h("dl", { class: "about-list" }, ...rows) : null,
      paste));
  }

  /* a lyric or notes line is a keyboard-reachable control that seeks to its time */
  /* one tab stop for the whole list (the current line); arrow keys move between lines, Enter or Space seeks */
  const seekLine = (t) => ({ role: "button", tabindex: "-1", title: "Jump to " + NV.fmt(t), onclick: () => P().seek(t), onkeydown: (e) => {
    const p = e.currentTarget;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); P().seek(t); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { const n = e.key === "ArrowDown" ? p.nextElementSibling : p.previousElementSibling; if (n) { e.preventDefault(); p.tabIndex = -1; n.tabIndex = 0; n.focus(); } }
  } });
  function renderRoomTab() {
    if (!roomOpen || !els.tab) return;
    const t = NV.track(P().cur); if (!t) return;
    const box = NV.clear(els.tab);
    els.lines = null;
    const lt = document.getElementById("room-tab-lyrics"), ll = lyricsLabel(t); if (lt && lt.dataset.l !== ll) { lt.dataset.l = ll; lt.textContent = ll; }
    if (roomTab === "lyrics") {
      const raw = lyricsFor(t);
      if (raw) {
        const lrc = parseLRC(raw);
        if (lrc.length) {
          els.lines = lrc;
          box.appendChild(h("div", { class: "lyrics", "aria-live": "off" }, lrc.map((l, i) => h("p", { "data-i": i, text: l.text || "♪", ...seekLine(l.t) }))));
        } else box.appendChild(h("div", { class: "lyrics plain" }, raw.split(/\n/).map((l) => h("p", { text: l || " " }))));
        if (NV.store.pref("lyrics")[t.id]) box.appendChild(h("button", { class: "btn btn-sm", type: "button", text: "Remove my lyrics", onclick: () => { const L = NV.store.pref("lyrics"); delete L[t.id]; NV.store.setPref("lyrics", L); renderRoomTab(); } }));
      } else if (t.kind === "gen" && NV.synth && NV.synth.score) {
        /* instrumental sketch: its chords and melody notes, in time with the music */
        const sc = NV.synth.score(t);
        els.lines = sc.bars.map((b) => ({ t: b.t }));
        box.append(h("p", { class: "note notes-head", text: "Instrumental · " + sc.key + " · " + sc.bpm + " BPM" }),
          h("div", { class: "lyrics notes", "aria-live": "off" }, sc.bars.map((b, i) => h("p", { "data-i": i, ...seekLine(b.t) },
            h("span", { class: "nt-ch", text: b.chord }), b.notes.length ? h("span", { class: "nt-mel", text: b.notes.join("  ") }) : null))));
      } else aboutTrack(box, t);
    } else if (roomTab === "eq" && ui.eqControls) {
      const { eqSeg, eqBox } = ui.eqControls();
      const note = P().graphOK === false ? P().graphNote : "";
      box.append(h("div", { class: "room-eq" },
        P().usingPlain ? h("p", { class: "eq-off", title: "EQ and visualiser are off for this recording: its host doesn't allow audio processing." }, NV.icon("sliders"), h("span", { text: "EQ off" })) : null,
        h("p", { class: "note", text: "Equaliser · 10 bands, ±12 dB · applies to everything you play" }),
        note ? h("p", { class: "note", text: note }) : null,
        h("div", { class: "room-eq-presets" }, eqSeg), eqBox));
    } else if (roomTab === "artist") {
      const a = NV.data.A[t.artistId];
      if (!a) box.appendChild(h("p", { class: "note", text: "Imported track — no artist profile." }));
      else box.append(h("div", { style: { display: "grid", gap: "14px" } },
        a.img ? h("img", { src: a.img, alt: a.name, width: 600, height: 400, style: { borderRadius: "12px", width: "100%", maxHeight: "260px", objectFit: "cover", objectPosition: "50% 22%" } }) : null,
        h("h2", { class: "serif", style: { fontSize: "28px" }, text: a.name }), h("p", { class: "note", text: a.bio }),
        h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, h("a", { class: "btn btn-sm", href: "#/artist/" + a.id, text: "Go to artist", onclick: () => ui.closeRoom(true) }),
          h("button", { class: "btn btn-sm", type: "button", text: NV.store.has("follows", a.id) ? "Following" : "Follow", "aria-pressed": String(NV.store.has("follows", a.id)), onclick: () => { ui.follow(a.id); renderRoomTab(); } }))));
    } else if (roomTab === "next") {
      /* a tidy mix of what comes next: the queue, similar tracks, more by this artist, and mixes */
      const p = P(), head = (title, btn, nav) => h("div", { class: "qsec rnx-h" }, h("h3", { text: title }), (btn || nav) ? h("div", { class: "rnx-acts" }, nav || null, btn || null) : null);
      /* A sideways row in the panel: arrows on desktop, mouse drag, native swipe on touch. Same
         rules as the shelves on the home and search pages, so left/right works here too. */
      const rnxRow = (title, cards, btn) => {
        const row = h("div", { class: "rnx-row" }, cards);
        NV.watchScroll(row);
        const go = (d) => { const r = document.documentElement.dataset.motion === "reduce"; const rtl = getComputedStyle(row).direction === "rtl"; row.scrollBy({ left: (rtl ? -d : d) * Math.max(120, row.clientWidth * 0.8), behavior: r ? "auto" : "smooth" }); };
        const prev = h("button", { class: "icon-btn sm sh-nav", type: "button", "aria-label": "Scroll " + title + " left", onclick: () => go(-1) }, NV.icon("left"));
        const next = h("button", { class: "icon-btn sm sh-nav", type: "button", "aria-label": "Scroll " + title + " right", onclick: () => go(1) }, NV.icon("right"));
        const nav = h("div", { class: "sh-navs rnx-navs" }, prev, next);
        let raf = 0;
        const upd = () => { raf = 0; const max = row.scrollWidth - row.clientWidth - 2; nav.hidden = max <= 0; const sl = Math.abs(row.scrollLeft); prev.disabled = sl <= 2; next.disabled = sl >= max; };
        const q = () => { if (!raf) raf = requestAnimationFrame(upd); };
        row.addEventListener("scroll", q, { passive: true });
        if (window.ResizeObserver) new ResizeObserver(q).observe(row); else window.addEventListener("resize", q);
        requestAnimationFrame(upd);
        let sx = 0, sl = 0, down = false, moved = false;
        row.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || e.button !== 0) return; down = true; moved = false; sx = e.clientX; sl = row.scrollLeft; });
        row.addEventListener("pointermove", (e) => {
          if (!down) return;
          if (!(e.buttons & 1)) { end(); return; }
          const dx = e.clientX - sx;
          if (!moved && Math.abs(dx) > 6 && row.classList.contains("can-scroll")) { moved = true; row.classList.add("dragging"); try { row.setPointerCapture(e.pointerId); } catch (_) {} const ae = document.activeElement; if (ae && row.contains(ae)) ae.blur(); const sel = window.getSelection && window.getSelection(); if (sel && sel.rangeCount) sel.removeAllRanges(); }
          if (moved) row.scrollLeft = sl - dx;
        });
        function end() { if (!down) return; down = false; if (moved) { const x = row.scrollLeft; row.classList.remove("dragging"); row.scrollLeft = x; setTimeout(() => { moved = false; }, 0); } }
        window.addEventListener("pointerup", end); window.addEventListener("blur", end);
        row.addEventListener("pointerup", end); row.addEventListener("pointercancel", end); row.addEventListener("lostpointercapture", end);
        row.addEventListener("click", (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
        row.addEventListener("dragstart", (e) => e.preventDefault());
        return { head: head(title, btn, nav), row };
      };
      const upIds = p.upNext.slice(), up = p.upcoming();
      /* When the chosen list ends (a single, the last song of an album, a search pick), autoplay is what
         actually plays next. Show those tracks here too, so Next up never looks empty on any device. */
      const autoOn = NV.store.pref("autoplay") && p.repeat === "off";
      if (autoOn && !(p.autoList || []).length && upIds.length + up.length < 5) {
        try { p.autoList = NV.recommend.autoplay(p.cur, [...p.order, ...p.upNext], 10) || []; } catch (e) { p.autoList = []; }
      }
      const autoIds = autoOn ? (p.autoList || []).slice(0, Math.max(0, 5 - upIds.length - up.length)) : [];
      const nextIds = [...new Set(upIds.concat(up, autoIds))].filter((id) => NV.track(id)).slice(0, 5);
      if (nextIds.length) {
        box.append(head("Next up", h("button", { class: "btn btn-sm", type: "button", text: "Full queue", onclick: () => { ui.closeRoom(); ui.togglePanel("queue"); } })),
          h("div", { role: "list", "aria-label": "Next up" }, nextIds.map((id, i) => {
            const nUp = upIds.length, nCtx = up.length;
            const onPlay = i < nUp ? () => p.jumpUpNext(i) : i < nUp + nCtx ? () => p.jumpCtx(i - nUp) : () => p.jumpAuto(i - nUp);
            return qrow(id, { onPlay });
          })));
      } else if (p.cur) {
        const note = p.repeat === "one" ? "Repeat is on, so this track plays again." : p.repeat === "all" ? "This was the last track; Repeat will start the list again." : NV.store.pref("autoplay") ? "No more tracks to suggest right now." : "Autoplay is off, so playback stops at the end.";
        box.append(head("Next up"), h("p", { class: "note", text: note }));
      }
      const used = new Set([t.id].concat(nextIds));
      const like = NV.recommend.autoplay(t.id, [...used], 5).filter((id) => !used.has(id)).slice(0, 4); like.forEach((id) => used.add(id));
      if (like.length) box.append(head("More like this"), h("div", { role: "list", "aria-label": "More like this" }, like.map((id) => qrow(id, { onPlay: () => p.playNext([id]) || p.next(), ops: [opB("plus", "Add to queue", () => { p.addToQueue([id]); NV.toast("Added to queue"); })] }))));
      const mini = (art, title, sub, onPlay, href) => h(href ? "a" : "button", Object.assign({ class: "rnx-card" }, href ? { href, onclick: () => ui.closeRoom(true) } : { type: "button", onclick: onPlay }),
        h("img", { src: art, alt: "", width: 120, height: 120, loading: "lazy", decoding: "async", draggable: "false" }), h("span", { class: "t", text: title }), sub ? h("span", { class: "s", text: sub }) : null);
      const byArtist = t.artistId ? NV.data.tracks.filter((x) => x.artistId === t.artistId && !used.has(x.id)).slice(0, 6) : [];
      if (byArtist.length) { const r = rnxRow("More by " + NV.artistName(t), byArtist.map((x) => mini(NV.artFor(x), x.title, null, () => { p.playNext([x.id]); p.next(); })), h("a", { class: "lnk", href: "#/artist/" + t.artistId, text: "Show all", onclick: () => ui.closeRoom(true) })); box.append(r.head, r.row); }
      const mixes = NV.recommend.madeForYou().slice(0, 4);
      if (mixes.length) { const r = rnxRow("Mixes for you", mixes.map((m) => mini(NV.mixArt(m), m.title, m.sub, () => p.playList(m.ids, 0, { label: m.title, href: "#/drift?mix=" + m.id })))); box.append(r.head, r.row); }
    } else {
      const al = NV.data.AL[t.albumId];
      box.append(h("div", { class: "credits", style: { gap: "10px", fontSize: "15px" } },
        h("p", null, h("strong", { text: "Title  " }), t.title), h("p", null, h("strong", { text: "Artist  " }), NV.artistName(t)),
        t.origTitle ? h("p", null, h("strong", { text: "Source title  " }), h("bdi", { text: t.origTitle })) : null,
        t.performer ? h("p", null, h("strong", { text: "Performer  " }), t.performer) : null,
        t.kind === "import" || t.kind === "gen" ? h("p", null, h("strong", { text: "Licence  " }), t.licence || "Your file") : NV.provenance(t),
        al && al.credits ? al.credits.map((c) => h("p", { text: c })) : null,
        t.kind === "gen" ? h("p", { text: "Audio: original sketch rendered deterministically in your browser by NAVA's synth engine." }) : null,
        null));
    }
  }

  /* visualiser + lyric sync loop */
  let lastActive = -1, freq = null;
  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      if (!roomOpen) return;
      if (!document.hidden) { draw(); syncLyrics(); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function syncLyrics() {
    if (!els.lines) return;
    const t = P().time(); let a = -1;
    for (let i = 0; i < els.lines.length; i++) if (els.lines[i].t <= t + 0.15) a = i; else break;
    if (a === lastActive && els.tab.querySelector("p.on")) return;
    lastActive = a;
    const inList = document.activeElement && document.activeElement.closest && document.activeElement.closest(".lyrics");
    els.tab.querySelectorAll(".lyrics p").forEach((p, i) => { p.classList.toggle("on", i === a); p.classList.toggle("past", i < a); if (!inList && p.getAttribute("role") === "button") p.tabIndex = i === Math.max(0, a) ? 0 : -1; });
    const on = els.tab.querySelector(".lyrics p.on");
    if (on) els.tab.scrollTo({ top: on.offsetTop - els.tab.clientHeight / 2 + on.clientHeight / 2, behavior: reduced() ? "auto" : "smooth" });
  }
  let lastDraw = 0, vizKey = "", tintAt = 0, tintC = "242, 165, 65";
  function draw() {
    const cv = els.cv; if (!cv) return;
    const now = performance.now();
    const rm = reduced();
    if (rm && now - lastDraw < 500) return; // calm, low-rate fallback
    const an = P().analyser, live = an && P().graphOK && !P().usingPlain && P().isPlaying();
    /* size and tint are read at most every 250 ms (no per-frame layout / style recalc) */
    if (now - tintAt > 250 || !cv._w) {
      tintAt = now;
      tintC = getComputedStyle($("room")).getPropertyValue("--tint").trim() || "242, 165, 65";
      cv._w = cv.clientWidth; cv._h = cv.clientHeight;
    }
    const r = { width: cv._w, height: cv._h }, dpr = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    /* when nothing is moving (paused / no analyser), draw the idle frame once instead of every frame */
    const key = `${r.width}x${r.height}|${tintC}|${rm}`;
    if (!live && vizKey === key) return;
    vizKey = live ? "" : key;
    lastDraw = now;
    const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const x = cv.getContext("2d"); if (!x) return; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, r.width, r.height);
    const N = 96;
    if (an) { if (!freq || freq.length !== an.frequencyBinCount) freq = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(freq); }
    const tint = tintC;
    const cx = r.width / 2, cy = r.height / 2, R = r.width * (rm ? 0.4 : 0.37);
    let energy = 0;
    for (let i = 0; i < N; i++) {
      const bin = Math.floor(Math.pow(i / N, 1.7) * (freq ? freq.length * 0.7 : 1));
      const v = live && freq ? freq[bin] / 255 : 0.04;
      energy += v;
      const ang = (i / N) * Math.PI * 2 - Math.PI / 2;
      const len = rm ? 4 + v * 10 : 3 + v * r.width * 0.11;
      x.strokeStyle = `rgba(${tint}, ${0.35 + v * 0.65})`; x.lineWidth = Math.max(2, (Math.PI * 2 * R) / N - 2); x.lineCap = "round";
      x.beginPath(); x.moveTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R); x.lineTo(cx + Math.cos(ang) * (R + len), cy + Math.sin(ang) * (R + len)); x.stroke();
    }
    if (!rm) {
      const e = energy / N; x.beginPath(); x.arc(cx, cy, R - 6, 0, Math.PI * 2); x.strokeStyle = document.documentElement.getAttribute("data-theme") === "paper" ? `rgba(40,28,16,${0.1 + e * 0.3})` : `rgba(255,255,255,${0.08 + e * 0.3})`; x.lineWidth = 1; x.stroke();
      // bars along the bottom
      const bars = 48, bw = r.width / bars;
      for (let i = 0; i < bars; i++) { const bin = Math.floor(Math.pow(i / bars, 1.6) * (freq ? freq.length * 0.6 : 1)); const v = live && freq ? freq[bin] / 255 : 0; const hh = v * r.height * 0.12; x.fillStyle = `rgba(255,255,255,${0.12 + v * 0.3})`; x.fillRect(i * bw + 1, r.height - hh, bw - 2, hh); }
    }
  }

  /* a new track rebuilds the Room; focus returns to the same control (Next, Play, a tab…) */
  NV.bus.on("track", () => {
    if (!roomOpen) return;
    const a = document.activeElement, room = $("room");
    const key = a && room.contains(a) ? (a.id ? "#" + CSS.escape(a.id) : a.getAttribute("aria-label") ? `[aria-label="${CSS.escape(a.getAttribute("aria-label"))}"]` : null) : null;
    /* keep the reader where they were: same tab (roomTab) and the same scroll position, not back to the top */
    const sc = room.querySelector(".room-in"), keepY = sc ? sc.scrollTop : 0;
    lastActive = -1; buildRoom();
    const sc2 = room.querySelector(".room-in"); if (sc2 && keepY) sc2.scrollTop = keepY;
    if (key) { const n = room.querySelector(key) || room.querySelector(".pp"); if (n) n.focus({ preventScroll: true }); }
  });
  NV.bus.on("state", () => { if (roomOpen && els.pp) { const s = P().state, on = P().isPlaying() || s === "loading" || s === "rendering"; NV.ppSet(els.pp, on); els.pp.setAttribute("aria-label", on ? "Pause" : "Play"); els.pp.classList.toggle("busy", s === "loading" || s === "rendering" || s === "buffering"); } });
  NV.bus.on("time", (t) => { if (roomOpen && els.seek) { els.seek.update(t); els.tCur.textContent = NV.fmt(t); els.tDur.textContent = NV.fmt(P().duration()); } });
  NV.bus.on("wave", (id) => { if (roomOpen && els.seek && id === P().cur) els.seek.setPeaks(ui.wavePeaks); });
  document.addEventListener("keydown", (e) => {
    if (!roomOpen) return;
    if (e.key === "Escape" && !document.querySelector(".scrim:not(.closing),.menu")) { e.preventDefault(); ui.closeRoom(); }
    if (e.key === "Tab" && !document.querySelector(".scrim:not(.closing),.menu")) {
      const f = [...$("room").querySelectorAll("button,a[href],textarea,[tabindex='0']")].filter((n) => n.offsetParent !== null);
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
})();

} catch (e) { console.error('[NAVA] ui/room', e); (window.__navaFailed = window.__navaFailed || []).push('ui/room'); }
/* ---- js/ui/views.js ---- */
try {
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

} catch (e) { console.error('[NAVA] ui/views', e); (window.__navaFailed = window.__navaFailed || []).push('ui/views'); }
/* ---- js/ui/views2.js ---- */
try {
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

} catch (e) { console.error('[NAVA] ui/views2', e); (window.__navaFailed = window.__navaFailed || []).push('ui/views2'); }
/* ---- js/ui/settings.js ---- */
try {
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

} catch (e) { console.error('[NAVA] ui/settings', e); (window.__navaFailed = window.__navaFailed || []).push('ui/settings'); }
/* ---- js/ui/avatar.js ---- */
try {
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

} catch (e) { console.error('[NAVA] ui/avatar', e); (window.__navaFailed = window.__navaFailed || []).push('ui/avatar'); }
/* ---- js/smart.js ---- */
try {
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

} catch (e) { console.error('[NAVA] smart', e); (window.__navaFailed = window.__navaFailed || []).push('smart'); }
/* ---- js/ambient.js ---- */
try {
/* NAVA — Ambient soundscape mixer. Four sounds, one slider each. The slider sets INTENSITY, not just volume: low is a
   drizzle / a calm crackle / gentle lapping / one cricket, high is a downpour / a roaring bonfire / surf / a full chorus.
   Each sound is 2–3 real field recordings (Wikimedia Commons, credited in About › Licences) of that sound at different
   strengths, played as seamless loops and crossfaded equal-power by the slider, with loudness rising on a dB-linear
   curve at the same time. Recordings are fetched from this site only when a sound is first turned up (none with
   Save-Data on); until they arrive, or if they can't be fetched, the old in-browser synthesis plays instead.
   Own AudioContext so it sits under the music (see out()). Starts only from a user action; levels persist. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n, c) => NV.icon(n, c);
  const LAYERS = [["rain", "Rain"], ["fire", "Fire"], ["ocean", "Ocean waves"], ["night", "Night"]];
  const ICONS = { rain: "amb-rain", fire: "amb-fire", ocean: "amb-ocean", night: "amb-night" };
  const PRESETS = {
    Cozy: { rain: 0.35, fire: 0.65, ocean: 0, night: 0.2 },
    Storm: { rain: 0.9, fire: 0, ocean: 0.4, night: 0 },
    Seaside: { rain: 0, fire: 0, ocean: 0.8, night: 0.3 },
    Off: { rain: 0, fire: 0, ocean: 0, night: 0 },
  };
  const DEF = { rain: 0, fire: 0, ocean: 0, night: 0, master: 0.6 };

  /* ---------- field recordings ----------
     audio/ambience/<f>.mp3: mono 48 kHz MP3 96 kbps, a loop of `loop` seconds with PAD s of the loop's own tail/head on
     each side, so loopStart/loopEnd sit inside continuous material whatever delay the decoder adds. Each file is
     normalised to −23 LUFS (EBU R128) or lower when its true peak would pass −1.5 dBTP; `trim` (dB) then places the
     layers at −29 / −26 / −23 LUFS from light to strong, so stronger also means louder, as outdoors.
     Built by tools/ambience/mkloops.py from the sources listed in REC_CREDITS. */
  const BASE = "audio/ambience/", PAD = 1;
  /* +6 dB brings a strong layer to the loudness the synthesis had at the top of the slider (offline render, both at
     slider 0.95, master 1, before TRIM: synthesis rain −16.8 / fire −17.2 LUFS, recordings −17.2 / −18.5 LUFS) */
  const CAL_DB = 6;
  const REC = {
    rain: [{ f: "rain-light", loop: 24, trim: -1.1 }, { f: "rain-steady", loop: 24, trim: -0.1 }, { f: "rain-heavy", loop: 24, trim: 0.5 }],
    fire: [{ f: "fire-low", loop: 24, trim: 12.1 }, { f: "fire-high", loop: 22, trim: 3.2 }],
    ocean: [{ f: "ocean-low", loop: 30, trim: -1.9 }, { f: "ocean-high", loop: 36, trim: 0.5 }],
    night: [{ f: "night-low", loop: 30, trim: -5.4 }, { f: "night-high", loop: 30, trim: 0.4 }],
  };
  /* recordings → about page; every loop is an adaptation (cut, looped, level-adjusted, re-encoded) under the same licence */
  const REC_CREDITS = [
    { f: "rain-light", title: "Sound of light rainfall", by: "Mijesty", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Sound_of_light_rainfall.ogg" },
    { f: "rain-steady", title: "Garden rainfall", by: "Lionel Allorge", lic: "Free Art License (FAL)", licUrl: "https://artlibre.org/licence/lal/en/", page: "https://commons.wikimedia.org/wiki/File:Garden_rainfall.ogg" },
    { f: "rain-heavy", title: "Het kletteren van regen op straat", by: "Beeld en Geluid", lic: "CC BY-SA 3.0", licUrl: "https://creativecommons.org/licenses/by-sa/3.0/", page: "https://commons.wikimedia.org/wiki/File:Het_kletteren_van_regen_op_straat_-_SoundCloud_-_Beeld_en_Geluid.ogg" },
    { f: "fire-low", title: "Campfire sound ambience", by: "Glaneur de sons", lic: "CC BY 3.0", licUrl: "https://creativecommons.org/licenses/by/3.0/", page: "https://commons.wikimedia.org/wiki/File:Campfire_sound_ambience.ogg" },
    { f: "fire-high", title: "Dry grass burning in open fireplace", by: "ezwa (via PDSounds)", lic: "Public domain", licUrl: "https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg", page: "https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg" },
    { f: "ocean-low", title: "Atmo – Ufer Wellen", by: "Burkhard Mücke", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Atmo_%E2%80%93_Ufer_Wellen.mp3" },
    { f: "ocean-high", title: "Branding aan het strand", by: "Beeld en Geluid", lic: "CC BY-SA 3.0", licUrl: "https://creativecommons.org/licenses/by-sa/3.0/", page: "https://commons.wikimedia.org/wiki/File:Branding_aan_het_strand_-_SoundCloud_-_Beeld_en_Geluid.ogg" },
    { f: "night-low", title: "Audio Hörbild Grillenzirpen – nachts um 3 im Föhrenwald Mödling", by: "DrTrumpet", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Audio_H%C3%B6rbild_Grillenzirpen_-_nachts_um_3_im_F%C3%B6hrenwald_M%C3%B6dling.ogg" },
    { f: "night-high", title: "Crickets choir", by: "Serg Childed", lic: "CC BY-SA 4.0", licUrl: "https://creativecommons.org/licenses/by-sa/4.0/", page: "https://commons.wikimedia.org/wiki/File:Crickets_choir.ogg" },
  ];

  /* slider → gain: dB-linear over RANGE_DB (loudness moves evenly along the slider), linear to silence in the bottom
     10 % so the first step up doesn't jump in */
  const RANGE_DB = 24;
  function curve(v) { v = Math.max(0, Math.min(1, +v || 0)); if (v <= 0) return 0; const g = Math.pow(10, (-RANGE_DB * (1 - v)) / 20); return v < 0.1 ? g * (v / 0.1) : g; }
  /* slider → layer weights: position v*(n−1) between neighbouring recordings, equal-power (cos/sin) so the blend of
     two unrelated recordings keeps a constant power through the crossfade */
  function weights(v, n) {
    const p = Math.max(0, Math.min(1, +v || 0)) * (n - 1), i = Math.min(n - 2, Math.floor(p)), f = p - i, w = new Array(n).fill(0);
    w[i] = Math.cos((f * Math.PI) / 2); w[i + 1] = Math.sin((f * Math.PI) / 2); return w;
  }
  const dB = (d) => Math.pow(10, d / 20);
  const CEIL_DB = -1.5;

  /* ---------- synthesis (fallback while recordings load, offline, Save-Data) ---------- */
  function noise(ac, kind, secs) {
    const n = Math.floor(ac.sampleRate * secs), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (kind === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else d[i] = w;
    }
    const f = Math.min(2000, n >> 3); for (let i = 0; i < f; i++) { const g = i / f; d[i] = d[i] * g + d[n - f + i] * (1 - g); }
    return buf;
  }
  function loop(ac, buf, dest, nodes) { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random() * 0.5; s.connect(dest); nodes.push(s); return s; }
  const filt = (ac, type, f, q, nodes) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; nodes.push(b); return b; };
  const gain = (ac, v, nodes) => { const g = ac.createGain(); g.gain.value = v; nodes.push(g); return g; };

  /* ---------- graph (works on AudioContext and OfflineAudioContext) ----------
     per sound: S (synth) and R (recordings) → L (slider gain) → master → fade (start/stop) → limiter → out */
  function buildGraph(ac, dest, levels) {
    const nodes = [], sources = [];
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.15; nodes.push(lim);
    /* ceiling: the compressor adds make-up gain, so with all four sounds at max its output measured −0.6 dBTP. EBU R 128
       sets the maximum true peak at −1 dBTP; a fixed −1.5 dB after the limiter keeps the all-max mix below it
       (measured −2.3 dBTP, ffmpeg ebur128 true-peak meter) with margin for the loops' variation */
    const ceil = gain(ac, dB(CEIL_DB), nodes); lim.connect(ceil); ceil.connect(dest);
    const fade = gain(ac, 1, nodes); fade.connect(lim);
    const master = gain(ac, levels.master != null ? levels.master : DEF.master, nodes); master.connect(fade);
    const L = {}, S = {}, R = {};
    LAYERS.forEach(([k]) => { L[k] = gain(ac, curve(levels[k] || 0), nodes); L[k].connect(master); S[k] = gain(ac, 1, nodes); S[k].connect(L[k]); R[k] = gain(ac, 0, nodes); R[k].connect(L[k]); });
    const white = noise(ac, "white", 3), pink = noise(ac, "pink", 4), brown = noise(ac, "brown", 4);
    const click = noise(ac, "white", 0.04); const cd = click.getChannelData(0); for (let i = 0; i < cd.length; i++) cd[i] *= Math.exp(-i / (ac.sampleRate * 0.004));

    // Rain: filtered noise bed + random drop transients (bed brightness/level and drop rate follow intensity)
    const rHp = filt(ac, "highpass", 450, 0.5, nodes), rLp = filt(ac, "lowpass", 6500, 0.4, nodes), rBed = gain(ac, 0.32, nodes);
    sources.push(loop(ac, white, rHp, nodes)); rHp.connect(rLp); rLp.connect(rBed); rBed.connect(S.rain);
    const rDrops = gain(ac, 1, nodes); rDrops.connect(S.rain);
    // Fire: brown-noise roar + crackle impulses
    const fLp = filt(ac, "lowpass", 700, 0.7, nodes), fBed = gain(ac, 0.9, nodes);
    sources.push(loop(ac, brown, fLp, nodes)); fLp.connect(fBed); fBed.connect(S.fire);
    const fHp = filt(ac, "highpass", 1400, 0.6, nodes); fHp.connect(S.fire);
    // Ocean: noise through a slowly modulated lowpass with a gain swell
    const oLp = filt(ac, "lowpass", 650, 0.8, nodes), oSwell = gain(ac, 0.45, nodes);
    sources.push(loop(ac, pink, oLp, nodes)); oLp.connect(oSwell); oSwell.connect(S.ocean);
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.085; nodes.push(lfo);
    const lfoF = gain(ac, 480, nodes), lfoG = gain(ac, 0.4, nodes);
    lfo.connect(lfoF); lfoF.connect(oLp.frequency); lfo.connect(lfoG); lfoG.connect(oSwell.gain); sources.push(lfo);
    const lfo2 = ac.createOscillator(); lfo2.frequency.value = 0.031; nodes.push(lfo2); const lfo2F = gain(ac, 220, nodes); lfo2.connect(lfo2F); lfo2F.connect(oLp.frequency); sources.push(lfo2);
    // Night: low pink-noise air + occasional soft chirps
    const nLp = filt(ac, "lowpass", 1100, 0.5, nodes), nBed = gain(ac, 0.5, nodes);
    sources.push(loop(ac, pink, nLp, nodes)); nLp.connect(nBed); nBed.connect(S.night);
    const nChirps = gain(ac, 1, nodes); nChirps.connect(S.night);

    const ev = {
      rain(t) {
        const s = ac.createBufferSource(); s.buffer = click; s.playbackRate.value = 0.6 + Math.random() * 0.8;
        const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800 + Math.random() * 4200; bp.Q.value = 6 + Math.random() * 6;
        const g = ac.createGain(); const pk = 0.15 + Math.random() * 0.5;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        s.connect(bp); bp.connect(g); g.connect(rDrops); s.start(t); s.stop(t + 0.08);
      },
      fire(t) {
        const s = ac.createBufferSource(); s.buffer = click; s.playbackRate.value = 0.4 + Math.random() * 1.4;
        const g = ac.createGain(); g.gain.value = 0.25 + Math.random() * 0.9;
        s.connect(g); g.connect(fHp); s.start(t); s.stop(t + 0.06);
      },
      night(t) {
        const n = 2 + Math.floor(Math.random() * 3), f0 = 3200 + Math.random() * 1600;
        for (let i = 0; i < n; i++) {
          const t0 = t + i * (0.09 + Math.random() * 0.05);
          const o = ac.createOscillator(); o.type = "sine";
          o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * 1.18, t0 + 0.05);
          const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.035, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.07);
          o.connect(g); g.connect(nChirps); o.start(t0); o.stop(t0 + 0.09);
        }
      },
    };
    /* synth character follows intensity too (fallback only): lighter = thinner, darker bed; stronger = brighter, fuller */
    const syn = (k, v, t) => {
      if (k === "rain") { rBed.gain.setTargetAtTime(0.1 + 0.22 * v, t, 0.2); rLp.frequency.setTargetAtTime(3200 + 4300 * v, t, 0.2); }
      else if (k === "fire") { fBed.gain.setTargetAtTime(0.35 + 0.7 * v, t, 0.2); fLp.frequency.setTargetAtTime(420 + 520 * v, t, 0.2); }
      else if (k === "ocean") { oLp.frequency.setTargetAtTime(380 + 520 * v, t, 0.3); lfoG.gain.setTargetAtTime(0.15 + 0.35 * v, t, 0.3); }
      else if (k === "night") nBed.gain.setTargetAtTime(0.2 + 0.45 * v, t, 0.2);
    };
    LAYERS.forEach(([k]) => syn(k, Math.max(0, Math.min(1, +levels[k] || 0)), 0));
    sources.forEach((s) => s.start(0));
    return { ac, master, fade, lim, layers: L, synth: S, rec: R, recLayers: {}, ev, syn, nodes };
  }

  /* recordings for one sound: looping sources → per-layer gain (weight × trim) → R[k] */
  function attachRec(gr, k, bufs, level, t) {
    const lay = REC[k].map((l, i) => {
      const s = gr.ac.createBufferSource(); s.buffer = bufs[i]; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + l.loop;
      const g = gr.ac.createGain(); g.gain.value = 0; s.connect(g); g.connect(gr.rec[k]); gr.nodes.push(s, g);
      s.start(t, PAD + Math.random() * l.loop); /* random phase so sounds that share length don't line up */
      return { s, g, trim: dB(l.trim + CAL_DB) };
    });
    gr.recLayers[k] = lay;
    const w = weights(level, lay.length); lay.forEach((x, i) => x.g.gain.setValueAtTime(w[i] * x.trim, t));
    /* hand over from synth to recordings: 1 s equal-power crossfade */
    const n = 64, up = new Float32Array(n), down = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = i / (n - 1); up[i] = Math.sin((p * Math.PI) / 2); down[i] = Math.cos((p * Math.PI) / 2); }
    try { gr.rec[k].gain.setValueCurveAtTime(up, t, 1); gr.synth[k].gain.setValueCurveAtTime(down, t, 1); }
    catch (e) { gr.rec[k].gain.setValueAtTime(1, t); gr.synth[k].gain.setValueAtTime(0, t); }
    return lay;
  }

  /* ---------- live engine ---------- */
  let g = null, timer = null, running = false;
  let lv = Object.assign({}, DEF), loaded = false;
  const load = () => { if (!loaded && NV._booted) { lv = Object.assign({}, DEF, NV.store.pref("ambient") || {}); loaded = true; } };
  const persist = NV.debounce(() => NV.store.setPref("ambient", Object.assign({}, lv)), 300);
  const anyOn = () => LAYERS.some(([k]) => lv[k] > 0.005) && lv.master > 0.005;
  const RATES = { rain: 28, fire: 7, night: 0.35 };
  const recState = {}; /* k → "loading" | "on" | "failed" */
  const saveData = () => !!(navigator.connection && navigator.connection.saveData);

  function ensure() {
    if (g) return g;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error("Web Audio is not available in this browser.");
    const ac = new AC({ latencyHint: "playback" });
    g = buildGraph(ac, ac.destination, lv);
    return g;
  }
  function decode(ac, buf) { return new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }); }
  /* fetch a sound's recordings the first time it is turned up; a failure keeps the synthesis and is retried on the next Start */
  function fetchRec(k) {
    if (!g || recState[k] || saveData() || !window.fetch) return;
    recState[k] = "loading"; const gr = g;
    Promise.all(REC[k].map((l) => fetch(BASE + l.f + ".mp3").then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); }).then((b) => decode(gr.ac, b))))
      .then((bufs) => { if (g !== gr) return; attachRec(gr, k, bufs, lv[k], gr.ac.currentTime + 0.05); recState[k] = "on"; NV.bus.emit("ambient-levels"); })
      .catch((e) => { recState[k] = "failed"; console.warn("[NAVA] ambience recordings for " + k + " unavailable, using synthesis:", e && e.message); NV.bus.emit("ambient-levels"); });
  }
  function tick() {
    if (!g || g.ac.state !== "running") return;
    const now = g.ac.currentTime, dt = 0.12;
    for (const k in RATES) {
      const level = lv[k]; if (level < 0.01 || recState[k] === "on") continue;
      const exp = RATES[k] * dt * (k === "night" ? 0.3 + 1.2 * level : 0.2 + 1.6 * level);
      let n = Math.floor(exp) + (Math.random() < exp % 1 ? 1 : 0);
      while (n-- > 0) g.ev[k](now + 0.05 + Math.random() * dt);
    }
  }
  /* the soundscape sits under the music: on its own it plays at a calm level; while a track plays it steps back
     about 6 dB more and follows the music volume, so a new track is never buried */
  const TRIM = 0.5, DUCK = 0.5;
  function out() {
    const P = NV.player, playing = !!(P && (P.state === "playing" || P.state === "buffering"));
    if (!playing) return lv.master * TRIM;
    const raw = +NV.store.pref("volume"), v = NV.store.pref("muted") ? 0 : Math.max(0, Math.min(1, isFinite(raw) ? raw : 0.8));
    return lv.master * TRIM * DUCK * Math.max(0.15, Math.min(1.5, (v * v) / 0.64));
  }
  function apply(slow) {
    if (!g) return;
    const t = g.ac.currentTime;
    LAYERS.forEach(([k]) => {
      const v = lv[k];
      g.layers[k].gain.setTargetAtTime(curve(v), t, 0.12);
      g.syn(k, v, t);
      const lay = g.recLayers[k];
      if (lay) { const w = weights(v, lay.length); lay.forEach((x, i) => x.g.gain.setTargetAtTime(w[i] * x.trim, t, 0.12)); }
      if (running && v > 0.005) fetchRec(k);
    });
    g.master.gain.setTargetAtTime(out(), t, slow ? 0.35 : 0.12);
  }
  /* Start/Stop fades: same perceptual curve and lengths as the player's soft pause (fade in 400 ms, out 300 ms) */
  function fadeTo(p1) {
    const fc = NV.fadeCurve || { curve: (p) => p, FADE_OUT: 0.3, FADE_IN: 0.4 };
    const gn = g.fade.gain, t0 = g.ac.currentTime, dur = p1 ? fc.FADE_IN : fc.FADE_OUT;
    let v0 = gn.value; if (gn.cancelAndHoldAtTime) { try { gn.cancelAndHoldAtTime(t0); } catch (e) { gn.cancelScheduledValues(0); gn.setValueAtTime(v0, t0); } } else { gn.cancelScheduledValues(0); gn.setValueAtTime(v0, t0); }
    v0 = Math.max(0, Math.min(1, v0));
    /* progress where the gain is now, so a toggle mid-fade reverses from that point */
    let p0 = 0; for (let i = 0; i <= 100; i++) if (fc.curve(i / 100) <= v0 + 1e-6) p0 = i / 100;
    const span = Math.abs(p1 - p0) * dur; if (span < 0.005) { gn.setValueAtTime(p1, t0); return 0; }
    const n = Math.max(2, Math.ceil(span * 200)), c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = fc.curve(p0 + ((p1 - p0) * i) / (n - 1));
    c[0] = v0;
    try { gn.setValueCurveAtTime(c, t0, span); } catch (e) { gn.setTargetAtTime(p1, t0, span / 5); }
    return span;
  }
  NV.bus.on("state", () => apply(true)); NV.bus.on("volume", () => apply(false));
  async function start() {
    load();
    try { ensure(); } catch (e) { NV.toast(e.message, { err: true }); return false; }
    LAYERS.forEach(([k]) => { if (recState[k] === "failed") delete recState[k]; });
    running = true;
    if (g.ac.state !== "running") { g.fade.gain.setValueAtTime(0, g.ac.currentTime); await g.ac.resume().catch(() => {}); }
    apply(); fadeTo(1);
    if (!timer) timer = setInterval(tick, 120);
    NV.bus.emit("ambient", true);
    return true;
  }
  function stop() {
    running = false;
    if (timer) { clearInterval(timer); timer = null; }
    if (g) { const span = fadeTo(0); setTimeout(() => { if (!running && g) g.ac.suspend().catch(() => {}); }, span * 1000 + 80); }
    NV.bus.emit("ambient", false);
  }
  function set(k, v) {
    load(); lv[k] = Math.max(0, Math.min(1, +v || 0)); persist();
    if (anyOn()) { if (!running) start(); else apply(); } else if (running) stop();
  }
  function preset(name) {
    load(); Object.assign(lv, PRESETS[name]); persist();
    if (anyOn()) { if (!running) start(); else apply(); } else if (running) stop();
    NV.bus.emit("ambient-levels");
  }
  const matchingPreset = () => Object.keys(PRESETS).find((p) => LAYERS.every(([k]) => Math.abs((PRESETS[p][k] || 0) - lv[k]) < 0.01)) || null;

  /* ---------- panel ---------- */
  function open() {
    load();
    const sliders = {}, rows = {};
    const status = h("p", { class: "note", role: "status", "aria-live": "polite" });
    const toggle = h("button", { class: "btn btn-sm", type: "button" });
    const seg = h("div", { class: "seg", role: "group", "aria-label": "Presets" }, Object.keys(PRESETS).map((p) => { const ck = icon("check"); ck.setAttribute("hidden", ""); return h("button", { type: "button", "data-p": p, "aria-pressed": "false", onclick: () => preset(p) }, ck, h("span", { text: p })); }));
    const row = (k, label) => {
      const isM = k === "master";
      const r = NV.ui.rangeSlider(isM ? label + " volume" : label + " intensity", 0, 1, 0.01, lv[k], (v) => { set(k, v); sync(false); }, (v) => Math.round(v * 100) + "%");
      sliders[k] = r;
      const el = h("div", { class: "x-amb-row" + (isM ? " master" : "") }, h("span", { class: "x-amb-l" }, icon(isM ? "vol" : ICONS[k]), h("span", { text: label })), r);
      rows[k] = el; return el;
    };
    function sync(all) {
      if (all !== false) Object.keys(sliders).forEach((k) => sliders[k].set(lv[k]));
      Object.keys(rows).forEach((k) => rows[k].classList.toggle("on", lv[k] > 0.005));
      const mp = matchingPreset();
      seg.querySelectorAll("button").forEach((b) => { const on = b.dataset.p === mp; b.setAttribute("aria-pressed", String(on)); b.querySelector("svg").toggleAttribute("hidden", !on); });
      const synthOnly = LAYERS.some(([k]) => lv[k] > 0.005 && (recState[k] === "failed" || saveData()));
      status.textContent = running ? (synthOnly ? "Playing — generated on this device (recordings unavailable)." : "Playing — mixed under the music.") : anyOn() ? "Paused. Press Start, pick a preset or move a slider." : "Silent. Pick a preset or raise a layer.";
      NV.clear(toggle); toggle.append(icon(running ? "pause" : "play"), running ? "Stop" : "Start");
      toggle.disabled = !anyOn() && !running;
    }
    toggle.addEventListener("click", async () => { if (running) stop(); else { if (!anyOn()) return; await start(); } sync(); });
    const offA = NV.bus.on("ambient", () => sync()), offB = NV.bus.on("ambient-levels", () => sync());
    const body = h("div", { class: "x-amb" },
      h("p", { class: "muted", text: "Rain, fire, waves and night air from real field recordings. Each slider sets how strong it is." }),
      seg, h("div", { class: "x-amb-rows" }, LAYERS.map(([k, l]) => row(k, l)), row("master", "Ambience master")),
      h("div", { class: "x-line" }, toggle, status));
    sync();
    NV.dialog({ title: "Ambience", label: "Ambience mixer", body, actions: [{ label: "Done", primary: true }], onClose: () => { offA(); offB(); } });
  }

  NV.ambient = { LAYERS, PRESETS, REC, REC_CREDITS, BASE, PAD, curve, weights, buildGraph, attachRec, open, start, stop, set, preset,
    levels: () => { load(); return Object.assign({}, lv); }, active: () => running, outLevel: () => out(), recState: () => Object.assign({}, recState), graph: () => g };
  NV.bus.on("restored", () => { lv = Object.assign({}, DEF, NV.store.pref("ambient") || {}); apply(); });

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Ambience graph (offline)", fn: async () => {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) throw new Error("OfflineAudioContext missing");
    const rate = 22050, ctx = new OAC(1, rate, rate);
    const gr = buildGraph(ctx, ctx.destination, { rain: 0.8, fire: 0.8, ocean: 0.8, night: 0.8, master: 0.8 });
    if (Object.keys(gr.layers).length !== 4) throw new Error("expected 4 layers");
    for (let i = 0; i < 8; i++) { gr.ev.rain(0.1 + i * 0.1); gr.ev.fire(0.12 + i * 0.1); }
    gr.ev.night(0.5);
    const b = await ctx.startRendering(); const d = b.getChannelData(0);
    let sum = 0, bad = 0; for (let i = 0; i < d.length; i++) { if (!isFinite(d[i])) bad++; sum += d[i] * d[i]; }
    const rms = Math.sqrt(sum / d.length);
    if (bad || rms < 0.002) throw new Error("render silent or invalid (rms " + rms.toFixed(4) + ")");
    const w = weights(0.5, 3); if (Math.abs(w[1] - 1) > 1e-9 || Math.abs(weights(0.25, 3)[0] ** 2 + weights(0.25, 3)[1] ** 2 - 1) > 1e-9) throw new Error("intensity weights not equal-power");
    return `4 layers, ${gr.nodes.length} nodes, rms ${rms.toFixed(3)}`;
  } });
})();

} catch (e) { console.error('[NAVA] ambient', e); (window.__navaFailed = window.__navaFailed || []).push('ambient'); }
/* ---- js/ui/stats.js ---- */
try {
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

} catch (e) { console.error('[NAVA] ui/stats', e); (window.__navaFailed = window.__navaFailed || []).push('ui/stats'); }
/* ---- js/ui/palette.js ---- */
try {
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

} catch (e) { console.error('[NAVA] ui/palette', e); (window.__navaFailed = window.__navaFailed || []).push('ui/palette'); }
/* ---- js/share.js ---- */
try {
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

} catch (e) { console.error('[NAVA] share', e); (window.__navaFailed = window.__navaFailed || []).push('share'); }
/* ---- js/loop.js ---- */
try {
/* NAVA — A–B loop: set A, set B, clear. Loops the segment, shows markers on every seek bar, [ ] \ keys,
   Listening Room controls and palette actions. Cleared on track change. Hooks the player without editing it. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const MIN_LEN = 0.5;
  let A = null, B = null, trackId = null, timer = 0;
  const seeks = new Set();

  /* ---------- pure logic (tested) ---------- */
  function normalise(a, b, dur) {
    if (a == null) return { a: null, b: null };
    a = Math.max(0, dur ? Math.min(a, dur - MIN_LEN) : a);
    if (b == null) return { a, b: null };
    if (dur) b = Math.min(b, dur);
    if (b - a < MIN_LEN) return { a, b: null, err: "B must be after A" };
    return { a, b };
  }
  const shouldJump = (t, a, b) => a != null && b != null && t >= b - 0.02;
  const active = () => A != null && B != null;

  /* ---------- state ---------- */
  function emit() { NV.bus.emit("abloop", { a: A, b: B }); paintAll(); watch(); }
  function setA(at) {
    if (!P().cur) { NV.toast("Play something first"); return; }
    trackId = P().cur;
    const r = normalise(at != null ? at : P().time(), B, P().duration());
    A = r.a; B = r.b; emit();
    NV.toast("Loop A set at " + NV.fmt(A) + (B == null ? " — now set B" : ""), { ms: 1400 });
  }
  function setB(at) {
    if (!P().cur) { NV.toast("Play something first"); return; }
    if (A == null || trackId !== P().cur) { A = 0; trackId = P().cur; }
    const r = normalise(A, at != null ? at : P().time(), P().duration());
    if (r.err) { NV.toast("Loop: " + r.err + " (A is " + NV.fmt(A) + ")", { err: true }); return; }
    B = r.b; emit();
    NV.toast(`Looping ${NV.fmt(A)} – ${NV.fmt(B)}`, { ms: 1600 });
    if (P().time() > B || P().time() < A) P().seek(A);
  }
  function clear(silent) {
    const had = A != null || B != null;
    A = B = null; trackId = null; emit();
    if (had && !silent) NV.toast("Loop cleared", { ms: 1000 });
  }

  /* precise check while a loop is active (timeupdate alone fires only ~4×/s) */
  function watch() {
    clearInterval(timer); timer = 0;
    if (!active()) return;
    timer = setInterval(() => {
      if (!active() || P().cur !== trackId) return;
      if (P().isPlaying() && shouldJump(P().time(), A, B)) P().seek(A);
    }, 50);
  }
  NV.bus.on("time", (t) => { if (active() && P().cur === trackId && shouldJump(t, A, B) && P().isPlaying()) P().seek(A); });
  NV.bus.on("track", (id) => { if ((A != null || B != null) && id !== trackId) clear(true); });

  /* never crossfade or advance out of a loop whose B sits near the end */
  const P0 = NV.player;
  const xf = P0.crossfade, ended = P0.onEnded;
  P0.crossfade = function (cf) { if (active() && P0.cur === trackId) return; return xf.call(this, cf); };
  P0.onEnded = function () {
    if (active() && P0.cur === trackId) { P0.seek(A); P0.playEl ? P0.playEl(P0.el) : P0.play(); return; }
    return ended.apply(this, arguments);
  };

  /* ---------- markers on seek bars ---------- */
  function paint(el) {
    const d = P().duration(), on = A != null && d > 0 && P().cur === trackId;
    el.classList.toggle("x-ab-on", on);
    const pos = (s) => Math.max(0, Math.min(100, (s / d) * 100)) + "%";
    el._abA.hidden = !on; el._abB.hidden = !(on && B != null); el._abR.hidden = !(on && B != null);
    if (!on) return;
    el._abA.style.left = pos(A); el._abA.title = "Loop A " + NV.fmt(A);
    if (B != null) { el._abB.style.left = pos(B); el._abB.title = "Loop B " + NV.fmt(B); el._abR.style.left = pos(A); el._abR.style.width = `calc(${pos(B)} - ${pos(A)})`; }
  }
  function paintAll() { seeks.forEach((el) => { if (!el.isConnected && el._abSeen) { seeks.delete(el); return; } el._abSeen = el.isConnected; paint(el); }); }
  (NV.seekExtras = NV.seekExtras || []).push((el) => {
    el._abR = h("span", { class: "x-ab-range", "aria-hidden": "true", hidden: true });
    el._abA = h("span", { class: "x-ab-mk", "aria-hidden": "true", hidden: true }, h("b", { text: "A" }));
    el._abB = h("span", { class: "x-ab-mk", "aria-hidden": "true", hidden: true }, h("b", { text: "B" }));
    el.append(el._abR, el._abA, el._abB);
    seeks.add(el); paint(el);
  });
  NV.bus.on("dur", paintAll); NV.bus.on("track", () => setTimeout(paintAll, 0));

  /* ---------- keyboard: [ ] \ ---------- */
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    if (e.metaKey || e.ctrlKey || e.altKey || (t.closest && t.closest("input,textarea,select,[contenteditable='true']"))) return;
    if (document.querySelector(".scrim:not(.closing),.menu")) return;
    if (e.key === "[") { e.preventDefault(); setA(); }
    else if (e.key === "]") { e.preventDefault(); setB(); }
    else if (e.key === "\\") { e.preventDefault(); clear(); }
  });

  /* ---------- Listening Room controls ---------- */
  (NV.roomControls = NV.roomControls || []).push(() => {
    const mk = (txt, label, fn, pressed) => h("button", { class: "btn btn-sm x-ab-btn", type: "button", "aria-label": label, title: label, "aria-pressed": pressed == null ? null : String(pressed), onclick: fn }, txt);
    const box = h("div", { class: "x-ab", role: "group", "aria-label": "A–B loop" });
    const draw = () => {
      NV.clear(box);
      box.append(icon("repeat"),
        mk("A", A != null ? "Loop start A: " + NV.fmt(A) + " (press to move)" : "Set loop start A ([)", () => setA(), A != null),
        mk("B", B != null ? "Loop end B: " + NV.fmt(B) + " (press to move)" : "Set loop end B (])", () => setB(), B != null),
        mk("Clear", "Clear loop (\\)", () => clear()),
        h("span", { class: "x-ab-st", text: active() ? `${NV.fmt(A)}–${NV.fmt(B)}` : A != null ? `A ${NV.fmt(A)}` : "" }));
      box.lastChild.previousSibling.disabled = A == null;
    };
    draw();
    const off = NV.bus.on("abloop", () => { if (!box.isConnected) { off(); return; } draw(); });
    return box;
  });

  /* ---------- palette ---------- */
  (NV.cmdkExtras = NV.cmdkExtras || []).push(() => [
    { id: "loop-a", label: "Set loop point A", icon: "repeat", kw: "a-b ab loop repeat section start [", run: () => setA() },
    { id: "loop-b", label: "Set loop point B", icon: "repeat", kw: "a-b ab loop repeat section end ]", run: () => setB() },
    { id: "loop-clear", label: "Clear A–B loop", icon: "close", kw: "a-b ab loop clear remove \\", run: () => clear() },
  ]);

  NV.abloop = { setA, setB, clear, state: () => ({ a: A, b: B, active: active() }), normalise, shouldJump };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "A–B loop logic & markers", fn: async () => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    let r = normalise(10, 20, 100); ok(r.a === 10 && r.b === 20, "basic segment");
    r = normalise(10, 10.2, 100); ok(r.b === null && r.err, "too-short segment rejected");
    r = normalise(10, 140, 100); ok(r.b === 100, "B clamped to duration");
    r = normalise(120, null, 100); ok(r.a === 99.5, "A clamped before end");
    ok(shouldJump(20, 10, 20) && !shouldJump(15, 10, 20) && !shouldJump(25, 10, null), "jump decision");
    ok(NV.cmdk.match("set loop a").some((x) => x.id === "act-loop-a") && NV.cmdk.match("clear loop").some((x) => x.id === "act-loop-clear"), "palette actions");
    const sb = NV.ui.seekbar(); ok(sb.querySelectorAll(".x-ab-mk").length === 2 && sb.querySelector(".x-ab-range"), "markers on seek bar");
    seeks.delete(sb);
    return "segment rules, clamping, jump check, markers, palette";
  } });
})();

} catch (e) { console.error('[NAVA] loop', e); (window.__navaFailed = window.__navaFailed || []).push('loop'); }
/* ---- js/focus.js ---- */
try {
/* NAVA — Focus timer (Pomodoro). Work/break minutes and rounds; work plays the queue (or starts Drift · Focus),
   breaks fade the music low or pause it; a Web Audio chime and a live-region announcement mark each phase.
   Countdown ring in the player bar; full view at #/focus in the "Deep Focus" world. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const V = (NV.views = NV.views || {});
  const DEF = { work: 25, brk: 5, rounds: 4, mode: "fade" };
  const NS = "http://www.w3.org/2000/svg";
  let S = { phase: "idle", round: 0, endAt: 0, total: 0, left: 0, paused: false };
  let iv = 0, chimeAc = null, ducked = false;

  const cfg = () => Object.assign({}, DEF, NV.store.pref("focus") || {});
  const setCfg = (k, v) => NV.store.setPref("focus", Object.assign(cfg(), { [k]: v }));
  const clampInt = (v, lo, hi, d) => { v = Math.round(+v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
  const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const reduced = () => (NV.ui.reduced ? NV.ui.reduced() : matchMedia("(prefers-reduced-motion: reduce)").matches);
  const remaining = () => (S.paused ? S.left : Math.max(0, S.endAt - Date.now()));
  const PHASE = { work: "Focus", break: "Break", done: "Done", idle: "Ready" };

  /* ---------- pure phase logic (tested) ---------- */
  function nextPhase(phase, round, rounds) {
    if (phase === "work") return round >= rounds ? { phase: "done", round } : { phase: "break", round };
    if (phase === "break") return { phase: "work", round: round + 1 };
    return { phase, round };
  }

  /* ---------- live region ---------- */
  const live = h("div", { class: "sr", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  document.body.appendChild(live);
  function announce(msg) { live.textContent = ""; setTimeout(() => (live.textContent = msg), 60); }

  /* ---------- chime ---------- */
  const NOTES = { work: [523.25, 783.99], break: [783.99, 523.25], done: [523.25, 659.25, 783.99] };
  function buildChime(ac, dest, t0, kind) {
    (NOTES[kind] || NOTES.work).forEach((f, i) => {
      const t = t0 + i * 0.22;
      [1, 2.01].forEach((m, j) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.value = f * m;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(j ? 0.05 : 0.22, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 1.5);
      });
    });
  }
  function chime(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      chimeAc = chimeAc || new AC(); if (chimeAc.state === "suspended") chimeAc.resume().catch(() => {});
      buildChime(chimeAc, chimeAc.destination, chimeAc.currentTime + 0.05, kind);
    } catch (e) {}
  }

  /* ---------- music ---------- */
  function startDrift() {
    const discover = NV.store.pref("discover");
    const ids = NV.recommend.mix({ mood: "Focus", discover, n: 20, round: Date.now() % 997 }).map((r) => r.id);
    if (!ids.length) return;
    P().drift = { mood: "Focus", discover };
    if (!NV.store.pref("autoplay")) NV.store.setPref("autoplay", true);
    P().playList(ids, 0, { label: "Drift · Focus", href: "#/drift?mood=Focus" }, { shuffle: false });
  }
  function duck(on) {
    const p = P(), v = NV.store.pref("muted") ? 0 : NV.store.pref("volume"), full = v * v;
    if (on === ducked) return; ducked = on;
    const target = on ? full * 0.12 : full;
    if (p.graphOK && p.master) { const now = p.ac.currentTime; p.master.gain.cancelScheduledValues(now); p.master.gain.setTargetAtTime(target, now, reduced() ? 0.05 : on ? 1.2 : 0.6); }
    else { p.els.forEach((el) => (el.volume = target)); if (p.plain) p.plain.volume = target; }
  }
  function beginWork() {
    duck(false);
    if (!P().cur) startDrift(); else if (!P().isPlaying()) P().play();
  }
  function beginBreak() { if (cfg().mode === "pause") P().pause(); else duck(true); }

  /* ---------- engine ---------- */
  function setPhase(phase, round) {
    const c = cfg(), mins = phase === "work" ? c.work : c.brk;
    S = { phase, round, total: mins * 60000, endAt: Date.now() + mins * 60000, left: 0, paused: false };
  }
  function start() {
    const c = cfg();
    setPhase("work", 1); beginWork(); chime("work");
    announce(`Focus started: ${c.work} minutes, round 1 of ${c.rounds}.`);
    run(); emit();
  }
  function advance() {
    const c = cfg(), n = nextPhase(S.phase, S.round, c.rounds);
    if (n.phase === "done") return finish();
    setPhase(n.phase, n.round);
    if (n.phase === "break") { beginBreak(); chime("break"); announce(`Break: ${c.brk} minutes. Music ${c.mode === "pause" ? "paused" : "turned down"}.`); }
    else { beginWork(); chime("work"); announce(`Back to focus: round ${n.round} of ${c.rounds}, ${c.work} minutes.`); }
    emit();
  }
  function finish() {
    const r = S.round; clearInterval(iv); iv = 0; duck(false);
    S = { phase: "done", round: r, endAt: 0, total: 0, left: 0, paused: false };
    chime("done"); announce(`Focus session complete: ${r} round${r === 1 ? "" : "s"}. Nice work.`); NV.toast("Focus session complete");
    emit();
  }
  function stop() {
    if (S.phase === "idle") return;
    clearInterval(iv); iv = 0; duck(false);
    S = { phase: "idle", round: 0, endAt: 0, total: 0, left: 0, paused: false };
    announce("Focus timer stopped."); emit();
  }
  function pause() { if (S.paused || !iv) return; S.left = remaining(); S.paused = true; announce(`Focus timer paused with ${mmss(S.left)} left.`); emit(); }
  function resume() { if (!S.paused) return; S.endAt = Date.now() + S.left; S.paused = false; announce("Focus timer resumed."); emit(); }
  function run() { clearInterval(iv); let last = -1; iv = setInterval(() => { if (S.paused) return; const r = remaining(); if (r <= 0) { advance(); return; } const s = Math.ceil(r / 1000); if (s !== last) { last = s; emit(); } }, 250); }
  const running = () => S.phase === "work" || S.phase === "break";
  function emit() { NV.bus.emit("focus", S); drawBar(); }

  /* ---------- ring ---------- */
  function ring(size, stroke) {
    const svg = document.createElementNS(NS, "svg"), r = (size - stroke) / 2, C = 2 * Math.PI * r;
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`); svg.setAttribute("width", size); svg.setAttribute("height", size); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("class", "x-fring");
    const mk = (cls) => { const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", size / 2); c.setAttribute("cy", size / 2); c.setAttribute("r", r); c.setAttribute("class", cls); c.setAttribute("stroke-width", stroke); svg.appendChild(c); return c; };
    mk("x-fring-bg"); const fg = mk("x-fring-fg");
    fg.setAttribute("stroke-dasharray", C.toFixed(2)); fg.setAttribute("transform", `rotate(-90 ${size / 2} ${size / 2})`);
    svg.set = (frac) => fg.setAttribute("stroke-dashoffset", (C * (1 - Math.max(0, Math.min(1, frac)))).toFixed(2));
    svg.set(0); return svg;
  }
  const frac = () => (S.total ? remaining() / S.total : 0);

  /* ---------- player bar countdown ---------- */
  let barBtn = null;
  function drawBar() {
    const slot = document.getElementById("bar-ext"); if (!slot) return;
    if (!running()) { if (barBtn) { barBtn.remove(); barBtn = null; } return; }
    if (!barBtn || !slot.contains(barBtn)) {
      const rg = ring(30, 3), tx = h("span", { class: "x-fbar-t" });
      barBtn = h("a", { class: "x-fbar", href: "#/focus" }, rg, tx); barBtn.rg = rg; barBtn.tx = tx;
      NV.clear(slot); slot.appendChild(barBtn);
    }
    barBtn.dataset.phase = S.phase; barBtn.rg.set(frac()); barBtn.tx.textContent = mmss(remaining());
    const l = `${PHASE[S.phase]}${S.paused ? " (paused)" : ""}: ${mmss(remaining())} left, round ${S.round} of ${cfg().rounds}. Open focus view`;
    barBtn.setAttribute("aria-label", l); barBtn.title = l;
  }

  /* ---------- #/focus view ---------- */
  V.focus = function () {
    const v = NV.ui.view("Focus");
    const big = ring(300, 10), ph = h("p", { class: "x-focus-ph" }), tm = h("p", { class: "x-focus-tm" }), rd = h("p", { class: "x-focus-rd" });
    const btns = h("div", { class: "x-focus-btns" }), np = h("p", { class: "note x-focus-np" });
    const c = cfg();
    const num = (id, label, k, lo, hi) => { const i = h("input", { class: "input", id, type: "number", min: lo, max: hi, step: 1, value: c[k], inputmode: "numeric" });
      i.addEventListener("change", () => { const val = clampInt(i.value, lo, hi, DEF[k]); i.value = val; setCfg(k, val); paint(); }); return h("label", { class: "f", for: id }, label, i); };
    const mode = h("select", { class: "input", id: "fx-mode" }, [["fade", "Fade music low"], ["pause", "Pause music"]].map(([k, l]) => h("option", { value: k, text: l, selected: c.mode === k })));
    mode.addEventListener("change", () => setCfg("mode", mode.value));
    const b = (label, ic, fn, primary) => h("button", { class: "btn" + (primary ? " btn-primary" : ""), type: "button", onclick: fn }, ic ? icon(ic) : null, label);
    function paint() {
      const cc = cfg(), on = running();
      big.set(on ? frac() : S.phase === "done" ? 0 : 1);
      ph.textContent = PHASE[S.phase] + (S.paused ? " · paused" : "");
      tm.textContent = on ? mmss(remaining()) : S.phase === "done" ? "✓" : mmss(cc.work * 60000);
      rd.textContent = on ? `Round ${S.round} of ${cc.rounds}` : S.phase === "done" ? `${S.round} round${S.round === 1 ? "" : "s"} complete` : `${cc.rounds} × ${cc.work} min focus, ${cc.brk} min breaks`;
      NV.clear(btns);
      if (!on) btns.append(b(S.phase === "done" ? "Start again" : "Start focus", "play", start, true));
      else btns.append(S.paused ? b("Resume", "play", resume, true) : b("Pause timer", "pause", pause, true), b(S.phase === "work" ? "Skip to break" : "Skip break", "next", advance), b("Stop", "close", stop));
      const t = NV.track(P().cur);
      np.textContent = t ? `Music: ${t.title} — ${NV.artistName(t)}${P().ctx.label ? " · " + P().ctx.label : ""}` : "Nothing queued — starting will play Drift · Focus.";
    }
    v.append(h("section", { class: "x-focus", "aria-label": "Focus timer" },
      h("div", { class: "x-focus-dial" }, big, h("div", { class: "x-focus-in" }, ph, tm, rd)),
      h("div", { class: "x-focus-side" },
        h("p", { class: "eyebrow nv-eyebrow" }, NV.logo ? NV.logo.svg(22) : null, "Deep Focus"), h("h1", { class: "display", text: "Focus timer" }),
        h("p", { class: "lede", text: "Work in rounds with music, then take a real break. A soft chime marks every change." }),
        btns, np,
        h("div", { class: "x-focus-cfg" }, num("fx-work", "Work (min)", "work", 1, 180), num("fx-brk", "Break (min)", "brk", 1, 60), num("fx-rounds", "Rounds", "rounds", 1, 12),
          h("label", { class: "f", for: "fx-mode" }, "At break", mode)))));
    paint();
    const offs = [NV.bus.on("focus", () => { if (!v.isConnected) { offs.forEach((f) => f()); return; } paint(); }), NV.bus.on("track", () => v.isConnected && paint())];
    return v;
  };

  /* ---------- entry points ---------- */
  (NV.cmdkExtras = NV.cmdkExtras || []).push(() => running()
    ? [{ id: "focus-open", label: "Open focus view", icon: "clock", kw: "focus pomodoro timer", run: () => NV.go("#/focus") }, { id: "focus-stop", label: "Stop focus timer", icon: "close", kw: "focus pomodoro stop end", run: stop }]
    : [{ id: "focus", label: "Start focus (Pomodoro)", icon: "clock", kw: "focus pomodoro timer work study concentrate deep", run: () => { NV.go("#/focus"); start(); } }]);
  (NV.barMenuExtras = NV.barMenuExtras || []).push(() => [{ label: running() ? "Focus timer: on" : "Focus timer", icon: "clock", fn: () => NV.go("#/focus") }]);
  NV.bus.on("route", () => drawBar());
  NV.bus.on("pref", ({ k }) => { if ((k === "volume" || k === "muted") && ducked) setTimeout(() => { if (ducked) { ducked = false; duck(true); } }, 0); });

  NV.focus = { start, stop, pause, resume, skip: advance, state: () => Object.assign({ remaining: remaining() }, S), nextPhase };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Focus timer phases & chime", fn: async () => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    let st = { phase: "work", round: 1 }; const seq = [];
    for (let i = 0; i < 10 && st.phase !== "done"; i++) { seq.push(st.phase[0]); st = nextPhase(st.phase, st.round, 3); }
    ok(seq.join("") === "wbwbw" && st.round === 3, "3 rounds → work/break ×2 + work (got " + seq.join("") + ")");
    ok(mmss(25 * 60000) === "25:00" && mmss(61000) === "1:01" && mmss(-5) === "0:00", "countdown format");
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; ok(OAC, "OfflineAudioContext missing");
    const o = new OAC(1, 22050, 22050); buildChime(o, o.destination, 0, "done"); const buf = await o.startRendering();
    ok(buf.getChannelData(0).some((x) => Math.abs(x) > 0.05), "chime silent");
    const view = V.focus(); ok(view.querySelector(".x-fring-fg") && view.querySelector("#fx-work"), "focus view ring + settings");
    ok(NV.cmdk.match("start focus").some((x) => x.id === "act-focus" || x.id === "act-focus-open"), "palette action");
    ok(live.getAttribute("aria-live") === "polite", "live region");
    return "phase order, countdown, Web Audio chime, view, palette";
  } });
})();

} catch (e) { console.error('[NAVA] focus', e); (window.__navaFailed = window.__navaFailed || []).push('focus'); }
/* ---- js/pip.js ---- */
try {
/* NAVA — Floating mini-player via the Document Picture-in-Picture API. A 320×360 window with artwork, title, artist,
   play/pause, previous/next and a progress bar, styled by copies of this page's stylesheets and synced through NV.bus.
   Where the API is missing the entry points are simply not shown. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a), icon = (n) => NV.icon(n);
  const P = () => NV.player;
  const supported = () => "documentPictureInPicture" in window && !!window.documentPictureInPicture;
  let win = null, offs = [];

  function copyStyles(doc) {
    [...document.styleSheets].forEach((ss) => {
      try {
        const st = doc.createElement("style");
        st.textContent = [...ss.cssRules].map((r) => r.cssText).join("\n");
        doc.head.appendChild(st);
      } catch (e) {
        if (ss.href) { const l = doc.createElement("link"); l.rel = "stylesheet"; l.href = ss.href; doc.head.appendChild(l); }
      }
    });
    const de = document.documentElement;
    ["data-theme", "data-motion"].forEach((a) => { if (de.hasAttribute(a)) doc.documentElement.setAttribute(a, de.getAttribute(a)); });
    doc.documentElement.style.cssText = de.style.cssText;
    doc.body.dataset.section = document.body.dataset.section || "home";
  }

  function build(doc) {
    const img = h("img", { alt: "", width: 150, height: 150 });
    const art = h("div", { class: "art x-pip-art" }, img);
    const title = h("p", { class: "x-pip-t" }), artist = h("p", { class: "x-pip-s" });
    const fill = h("i"), tCur = h("span", { class: "tm", text: "0:00" }), tDur = h("span", { class: "tm", text: "0:00" });
    const bar = h("div", { class: "x-pip-prog", role: "slider", tabindex: "0", "aria-label": "Seek", "aria-valuemin": "0", "aria-valuemax": "0", "aria-valuenow": "0" }, fill);
    const pp = h("button", { class: "pp", type: "button", "aria-label": "Play", onclick: () => P().toggle() }, icon("play"));
    const brand = NV.logo ? h("span", { class: "nv-pip-brand", "aria-hidden": "true" }, NV.logo.svg(20), NV.logo.word(10)) : null;
    const root = h("div", { class: "x-pip", role: "region", "aria-label": "NAVA mini-player" },
      brand, art, h("div", { class: "x-pip-tt" }, title, artist),
      h("div", { class: "x-pip-row" }, tCur, bar, tDur),
      h("div", { class: "ctrls x-pip-ctrls" }, NV.iconBtn("prev", "Previous", () => P().prev()), pp, NV.iconBtn("next", "Next", () => P().next())));
    bar.addEventListener("click", (e) => { const r = bar.getBoundingClientRect(), d = P().duration(); if (d && r.width) P().seek(((e.clientX - r.left) / r.width) * d); });
    bar.addEventListener("keydown", (e) => { const m = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5 }; if (e.key in m) { e.preventDefault(); P().seekBy(m[e.key]); } });
    doc.addEventListener("keydown", (e) => { if (e.key === " " && !(e.target.closest && e.target.closest("button,[role='slider']"))) { e.preventDefault(); P().toggle(); } });

    function onTrack() {
      const t = NV.track(P().cur);
      if (!t) { title.textContent = "Nothing playing"; artist.textContent = "Pick something in NAVA"; img.removeAttribute("src"); return; }
      img.src = NV.artFor(t); img.alt = (NV.albumTitle(t) || t.title) + " artwork";
      title.textContent = t.title; artist.textContent = NV.artistName(t);
      NV.tint(root, NV.artFor(t), (NV.data.AL[t.albumId] || {}).art);
      doc.title = `${t.title} · ${NV.artistName(t)} — NAVA`;
      onTime(P().time());
    }
    function onState() {
      const s = P().state, on = P().isPlaying() || s === "loading" || s === "rendering";
      NV.ppSet(pp, on); pp.setAttribute("aria-label", on ? "Pause" : "Play");
      pp.classList.toggle("busy", s === "loading" || s === "rendering" || s === "buffering");
      doc.documentElement.classList.toggle("nv-playing", P().isPlaying()); // logo bars breathe only while audio plays
    }
    function onTime(t) {
      const d = P().duration() || 0;
      fill.style.width = (d ? Math.min(1, t / d) * 100 : 0) + "%";
      tCur.textContent = NV.fmt(t); tDur.textContent = NV.fmt(d);
      bar.setAttribute("aria-valuemax", String(Math.round(d))); bar.setAttribute("aria-valuenow", String(Math.round(t))); bar.setAttribute("aria-valuetext", `${NV.fmt(t)} of ${NV.fmt(d)}`);
    }
    offs = [NV.bus.on("track", onTrack), NV.bus.on("state", onState), NV.bus.on("time", onTime), NV.bus.on("dur", () => onTime(P().time())),
      NV.bus.on("route", () => { doc.body.dataset.section = document.body.dataset.section || "home"; }),
      NV.bus.on("pref", ({ k }) => { if (k === "theme" || k === "accent" || k === "reducedMotion") setTimeout(() => { const de = document.documentElement; doc.documentElement.toggleAttribute("data-theme", de.hasAttribute("data-theme")); if (de.hasAttribute("data-theme")) doc.documentElement.setAttribute("data-theme", de.getAttribute("data-theme")); doc.documentElement.style.cssText = de.style.cssText; }, 0); })];
    onTrack(); onState();
    return root;
  }

  function cleanup() { offs.forEach((f) => f()); offs = []; win = null; NV.bus.emit("pip", false); }
  async function open() {
    if (!supported()) return;
    if (win && !win.closed) { win.focus(); return; }
    try {
      const w = await window.documentPictureInPicture.requestWindow({ width: 320, height: 360 });
      win = w;
      copyStyles(w.document);
      w.document.body.classList.add("x-pip-body");
      w.document.body.appendChild(build(w.document));
      w.addEventListener("pagehide", cleanup, { once: true });
      NV.bus.emit("pip", true);
    } catch (e) { win = null; NV.toast("Couldn't pop out the player. This browser blocked the window.", { err: true }); }
  }
  function close() { if (win && !win.closed) win.close(); }
  window.addEventListener("pagehide", close);

  /* ---------- entry points (only where the API exists) ---------- */
  (NV.barMenuExtras = NV.barMenuExtras || []).push(() => supported() ? [{ label: win ? "Close pop-out player" : "Pop out player", icon: "pip", fn: () => (win ? close() : open()) }] : []);
  (NV.cmdkExtras = NV.cmdkExtras || []).push(() => supported() ? [{ id: "pip", label: win ? "Close pop-out player" : "Pop out player", icon: "pip", kw: "picture in picture pip mini player float window pop out", run: () => (win ? close() : open()) }] : []);

  NV.pip = { supported, open, close, isOpen: () => !!win };

  /* ---------- self-test ---------- */
  (NV.extraTests = NV.extraTests || []).push({ name: "Pop-out player (Document PiP)", fn: async () => {
    const ok = (c, m) => { if (!c) throw new Error(m); };
    const inPal = NV.cmdk.match("pop out player").some((x) => x.id === "act-pip");
    const inBar = NV.barMenuExtras.some((f) => (f() || []).some((x) => /pop.out/i.test(x.label)));
    if (!supported()) { ok(!inPal && !inBar, "button shown without API support"); return "Document Picture-in-Picture not supported here — button hidden, as intended"; }
    ok(inPal && inBar, "palette + bar menu entries");
    if (win) return "supported and open right now";
    const doc = document.implementation.createHTMLDocument("pip-test"); copyStyles(doc);
    ok(doc.head.querySelectorAll("style,link").length >= 2, "stylesheets copied");
    const root = build(doc); doc.body.appendChild(root);
    ok(root.querySelectorAll("button").length === 3 && root.querySelector("[role='slider']"), "controls + progress");
    offs.forEach((f) => f()); offs = [];
    return "supported: entries shown, styles copied, controls built (open it from the ⋯ menu)";
  } });
})();

} catch (e) { console.error('[NAVA] pip', e); (window.__navaFailed = window.__navaFailed || []).push('pip'); }
/* ---- js/playsync.js ---- */
try {
/* NAVA — every Play button on the page mirrors the player: ▶ morphs into ❚❚ while its music plays (or is
   loading), and tapping it again pauses / resumes instead of restarting from the top.

   One mechanism for all of them, tied to the player's real state:
   - track buttons ([data-play-track], track-row .pb): own playback when that track is the current one;
   - collection buttons (.play-fab, .x-play-sync, cards, hero, Drift…): own playback when the current queue was
     started by a button with the same key (data-play-src, else its original aria-label), or when the player's
     context href equals the button's data-play-ctx (so an album's Play button also lights up when a row of
     that album was started).
   Buttons rendered later (view changes, panels, Listening Room) are painted by a coalesced MutationObserver. */
(function () {
  const NV = (window.NV = window.NV || {});
  const P = () => NV.player;
  const SEL = "button.play-fab, button.pb, button.x-play-sync, button[data-play-track], button[data-play-src], button[data-play-ctx]";
  let pending = null; /* { key, at } — the collection button just pressed, consumed by the next playList */

  const keyOf = (b) => {
    /* keyed on the English label even when the page shows Persian (NV.origAttr returns the untranslated value) */
    if (!b.dataset.pkey) b.dataset.pkey = b.dataset.playSrc || (NV.origAttr ? NV.origAttr(b, "aria-label") : b.getAttribute("aria-label")) || (NV.origText ? NV.origText(b) : b.textContent).trim();
    return b.dataset.pkey;
  };
  const trackOf = (b) => b.dataset.playTrack || (b.classList.contains("pb") && b.closest("[data-id]") ? b.closest("[data-id]").dataset.id : "");
  function ownsPlayback(b) {
    const p = P(); if (!p || !p.cur) return false;
    const tid = trackOf(b);
    if (tid) return tid === p.cur;
    if (p.src && p.src === keyOf(b)) return true;
    const c = b.dataset.playCtx;
    return !!c && !!p.ctx && p.ctx.href === c;
  }
  const busyState = () => { const s = P() && P().state; return s === "loading" || s === "rendering"; };
  function paint(b) {
    const p = P(); if (!p) return;
    const on = ownsPlayback(b) && (p.isPlaying() || busyState());
    if (b._on === on && b.querySelector(":scope > .ppi")) return;
    b._on = on;
    const lab = keyOf(b);
    if (b.hasAttribute("aria-label")) b.setAttribute("aria-label", on ? lab.replace(/^Play\b/, "Pause") : lab);
    if (NV.ppSet) NV.ppSet(b, on);
  }
  /* coalesced into one microtask: new views are painted before their first frame (no ▶ flash), and it keeps
     working while a View Transition holds rendering (rAF can be deferred then) */
  let queued = false;
  function sync() { queued = false; document.querySelectorAll(SEL).forEach(paint); }
  const schedule = () => { if (!queued) { queued = true; queueMicrotask(sync); } };
  NV.playSync = sync;

  /* capture phase: runs before the button's own handler */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest(SEL);
    if (!b || b.disabled) return;
    if (ownsPlayback(b)) { e.preventDefault(); e.stopImmediatePropagation(); P().toggle(); return; }
    pending = trackOf(b) ? null : { key: keyOf(b), at: Date.now() };
  }, true);

  /* remember which button (if any) started the current queue; a refill of the same context keeps it */
  function wrap() {
    const p = P();
    if (!p || !p.playList || p.playList._nvSync) return;
    const orig = p.playList;
    p.playList = function () {
      const prev = this.ctx, prevIds = this.ctxIds;
      const r = orig.apply(this, arguments);
      if (this.ctxIds !== prevIds) {
        const fresh = pending && Date.now() - pending.at < 2000;
        const same = prev && this.ctx && prev.label === this.ctx.label && prev.href === this.ctx.href;
        this.src = fresh ? pending.key : same ? this.src : null;
      }
      pending = null;
      schedule();
      return r;
    };
    p.playList._nvSync = true;
  }

  const hook = () => {
    if (!NV.bus || !NV.bus.on || !P()) return setTimeout(hook, 50);
    wrap();
    ["state", "track", "queue"].forEach((ev) => NV.bus.on(ev, schedule));
    const mo = new MutationObserver(schedule);
    ["main", "panel", "room"].forEach((id) => { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, subtree: true }); });
    schedule();
  };
  hook();
})();

} catch (e) { console.error('[NAVA] playsync', e); (window.__navaFailed = window.__navaFailed || []).push('playsync'); }
/* ---- js/live.js ---- */
try {
/* NAVA — live open catalogue (2026-12-13). The site talks to the sources directly from the browser:
   Audius (official API) for Persian rap and Persian music, Openverse (Jamendo, Creative Commons) for the other shelves.
   On every visit it reads the newest tracks; "Show all" pages keep loading more as you scroll, with no fixed cap;
   search also asks the sources. Each track is checked before it shows: Persian, the uploader's own work, a cover that loads.
   data/catalog.js (rebuilt weekly by a GitHub Action) is the fallback when a source is slow or unreachable. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a);
  const APP = "NAVA";
  const D = () => NV.data;

  /* ---------- the same rules as tools/fetch_catalog.py ---------- */
  const BAD = /remix|ریمیکس|cover|کاور|bootleg|leak|mashup|type ?beat|\(feat|ft\.|full album|unreleased|official (audio|video)|tataloo|tatalu|\byas\b|hichkas|sorena|pishro|shayea|zedbazi|sepehr khalse|justina|roody|ho3ein|bahram|shajarian|googoosh|\bebi\b|dariush|moein|hayedeh|chavoshi|homayoun|sirvan|mohsen yeganeh|ehaam|xaniar|tohi|eminem|drake|kendrick|travis scott|kanye|tupac|2pac/i;
  const FA = /[پچژگ]|[\u0600-\u06FF].*[یک]/;
  const IR = /farsi|persian|iran|tehran|shiraz|isfahan|esfahan|mashhad|tabriz|karaj|ahvaz|kurdish|ایران|فارسی/i;
  const AGG = /newest|oldest|best of|top ?\d|hits|collection|archive|playlist|music ?(world|land|box)|songs?$|موزیک|آهنگ|بهترین/i;
  const RIP = /\b(320|128|256)\b|kbps|mp3|اجرای|اجراي|آهنگ زیبا|ورژن|نسخه|ft\b|feat|فیت|\(.*-.*\)/i;
  const norm = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, "");
  const clean = (s, n) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, n || 400);
  function persian(t, u) {
    const who = [u.name, u.handle, u.bio, u.location].join(" ");
    return FA.test(t.title || "") || FA.test(who) || IR.test(who) || (IR.test(t.title || "") && FA.test(String(t.tags || "")));
  }
  function ownWork(t, u) {
    if (AGG.test(u.name || "") || AGG.test(u.handle || "")) return false;
    if (/remix|ریمیکس|هوش مصنوعی|\bai music\b|\bsuno\b|\budio\b/i.test((u.name || "") + " " + (u.bio || ""))) return false;
    if (["Podcasts", "Audiobooks", "Spoken Word", "Comedy"].includes(t.genre)) return false;
    const title = t.title || "";
    if (RIP.test(title) || (title.match(/-/g) || []).length >= 3) return false;
    const m = /^\s*([^\-–—]{2,40})\s[-–—]\s/.exec(title);
    if (m) { const a = norm(m[1]), me = [norm(u.name), norm(u.handle)].filter(Boolean); if (a && !me.some((x) => a.includes(x) || x.includes(a))) return false; }
    return true;
  }
  const isRap = (g) => /hip-?hop|rap|trap|drill/i.test(g || "");

  function fromAudius(t, cat) {
    if (!t || !t.is_streamable || t.is_stream_gated || t.is_unlisted) return null;
    const art = t.artwork || {}, cover = art["480x480"];
    if (!cover) return null;
    if ((t.duration || 0) < 60 || (t.duration || 0) > 900) return null;
    if (t.remix_of && (t.remix_of.tracks || []).length) return null;
    if (BAD.test(t.title || "") || BAD.test(t.orig_filename || "")) return null;
    const u = t.user || {};
    if (!persian(t, u) || !ownWork(t, u)) return null;
    const rap = isRap(t.genre);
    if (cat === "persian-rap" && !rap) return null;
    if (cat === "persian" && rap) return null;
    const pic = (u.profile_picture || {})["480x480"] || cover;
    const ab = t.album_backlink && t.album_backlink.playlist_id ? t.album_backlink : null;
    return { id: "au-" + t.id, title: clean(t.title, 120), cat: cat || (rap ? "persian-rap" : "persian"), source: "Audius",
      artist: { id: "au-" + u.id, name: clean(u.name, 80), img: pic, bio: clean(u.bio, 500), page: "https://audius.co/" + u.handle, verified: !!u.is_verified },
      cover, mirrors: art.mirrors || [], src: `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=${APP}`, page: "https://audius.co" + t.permalink,
      licence: t.license || "Audius terms", licenceUrl: "https://audius.co/legal/terms-of-use", genre: t.genre, mood: t.mood, text: clean(t.description, 600),
      dur: t.duration, year: String(t.release_date || t.created_at || "").slice(0, 4) || null,
      album: ab ? { id: "au-al-" + ab.playlist_id, title: clean(ab.playlist_name, 120), page: "https://audius.co" + (ab.permalink || "") } : null };
  }
  const OK_LIC = ["by", "by-sa", "by-nc", "by-nc-sa", "by-nd", "by-nc-nd", "cc0", "pdm"];
  function ccLabel(c, v) { c = (c || "").toLowerCase(); if (c === "cc0") return "CC0"; if (c === "pdm") return "Public domain"; return ("CC " + c.toUpperCase() + (v ? " " + v : "")).trim(); }
  function fromOpenverse(r, cat, genre) {
    if (!r || !OK_LIC.includes(r.license) || !r.url || !r.thumbnail) return null;
    if (BAD.test(r.title || "") || BAD.test(r.creator || "")) return null;
    const dur = (r.duration || 0) / 1000; if (dur && (dur < 60 || dur > 900)) return null;
    const m = /trackid=(\d+)/.exec(r.url); if (!m) return null;
    const as = r.audio_set || {}, am = /\/album\/(\d+)/.exec(as.foreign_landing_url || ""), ar = /\/artist\/(\d+)/.exec(r.creator_url || "");
    const cover = am ? `https://usercontent.jamendo.com/?type=album&id=${am[1]}&width=500` : r.thumbnail, cr = clean(r.creator, 80) || "Unknown artist";
    return { id: "jm-" + m[1], title: clean(r.title, 120), cat, source: "Jamendo", via: "Openverse",
      artist: { id: "jm-" + (ar ? ar[1] : norm(cr).slice(0, 40)), name: cr, img: cover, bio: "", page: r.creator_url || r.foreign_landing_url, verified: false },
      cover, src: r.url, page: r.foreign_landing_url, licence: ccLabel(r.license, r.license_version), licenceUrl: r.license_url,
      genre: (r.genres && r.genres[0]) || genre, mood: null, text: "", dur: Math.round(dur) || null, year: null,
      album: am ? { id: "jm-al-" + am[1], title: clean(as.title, 120), page: as.foreign_landing_url } : null };
  }

  /* ---------- sources, paged without a fixed end ---------- */
  const AUDIUS_Q = {
    "persian-rap": ["rap farsi", "persian rap", "رپ فارسی", "رپ", "farsi rap", "iranian rap", "persian hip hop", "persian trap", "tehran rap", "رپفا", "هیپ هاپ", "persian drill", "farsi trap"],
    persian: ["persian", "farsi", "iranian", "موسیقی ایرانی", "persian pop", "persian music", "ایرانی", "سنتی", "tar setar", "santoor", "persian instrumental", "iranian music", "آهنگ جدید", "پاپ", "persian electronic", "persian indie", "tehran"],
  };
  const OV_Q = { hiphop: ["hip hop", "rap", "boom bap"], funk: ["funk", "soul", "groove"], lofi: ["lofi", "chillhop", "lo-fi beats"], electronic: ["electronic", "synthwave", "house"] };
  const state = {};
  const st = (s) => (state[s] = state[s] || { qi: 0, page: 0, done: false, busy: null });
  /* 2026-12-14: background refreshes give up after 4 s (a slow or filtered API must not hold bandwidth on a weak line);
     a search the user typed waits up to 8 s */
  async function getJSON(url, ms) {
    /* 2026-12-17 (PR load): transient answers (429, 5xx, timeout) get one more try after a jittered backoff (NV.fetchRetry) */
    const r = await NV.fetchRetry(url, { credentials: "omit" }, { tries: 2, timeout: ms || 4000 });
    if (!r.ok) throw new Error(r.status); return await r.json();
  }
  const imgOk = new Map();
  function checkImage(url) {
    if (imgOk.has(url)) return imgOk.get(url);
    const p = new Promise((res) => { const im = new Image(); const to = setTimeout(() => res(false), 8000); im.onload = () => { clearTimeout(to); res(true); }; im.onerror = () => { clearTimeout(to); res(false); }; im.src = url; });
    imgOk.set(url, p); return p;
  }
  /* audio check before a track is shown or played: a 2-byte ranged request
     must come back as audio with CORS (the player needs it). Results are
     cached per session; failures are remembered for a day on this device. */
  const audOk = new Map();
  const BADKEY = "nv-bad-audio";
  let bad = {}; try { bad = JSON.parse(localStorage.getItem(BADKEY) || "{}"); } catch (e) {}
  const DAY = 864e5, now0 = Date.now();
  Object.keys(bad).forEach((k) => { if (now0 - bad[k] > DAY) delete bad[k]; });
  function markBad(src) { bad[src] = Date.now(); try { localStorage.setItem(BADKEY, JSON.stringify(bad)); } catch (e) {} }
  /* at most 4 checks at once, so they never compete with the song that is playing */
  let running = 0; const waiting = [];
  const slot = () => new Promise((ok) => { if (running < 4) { running++; ok(); } else waiting.push(ok); });
  const free = () => { const n = waiting.shift(); if (n) n(); else running--; };
  /* some sources (Jamendo) stream fine in the player but do not answer page scripts (no CORS header):
     check those the way the player plays them, reading only the file header */
  function viaAudio(src) {
    return new Promise((ok) => {
      const a = new Audio(); let done = false;
      const end = (v) => { if (done) return; done = true; clearTimeout(t); a.removeAttribute("src"); try { a.load(); } catch (e) {} ok(v); };
      const t = setTimeout(() => end(false), 9000);
      a.preload = "metadata"; a.muted = true;
      a.onloadedmetadata = () => end(a.duration > 0 || a.duration === Infinity);
      a.onerror = () => end(false);
      a.src = src;
    });
  }
  function probe(src) {
    if (!src || !/^https?:/.test(src)) return Promise.resolve(true);
    if (bad[src]) return Promise.resolve(false);
    if (audOk.has(src)) return audOk.get(src);
    const ctl = new AbortController(); let to;
    /* 2026-12-14: hosts that send no CORS header (Jamendo storage, GitHub Releases) are checked with the audio element
       straight away; a scripted fetch with a Range header only produced a refused preflight and a console error per track */
    let host = ""; try { host = new URL(src).hostname; } catch (e) {}
    if (/(^|\.)jamendo\.com$|^github\.com$|githubusercontent\.com$/.test(host)) {
      const q = slot().then(() => viaAudio(src)).then((ok) => { free(); if (!ok) markBad(src); return ok; });
      audOk.set(src, q); return q;
    }
    const p = slot().then(() => { to = setTimeout(() => ctl.abort(), 9000); return fetch(src, { headers: { Range: "bytes=0-1" }, mode: "cors", signal: ctl.signal, cache: "no-store" })
      .then((r) => { const ct = (r.headers.get("content-type") || "").toLowerCase(); try { ctl.abort(); } catch (e) {} return (r.ok || r.status === 206) && (/^audio\//.test(ct) || ct === "application/octet-stream" || ct === "binary/octet-stream"); })
      .catch(() => null); })
      .then((ok) => (ok === null ? viaAudio(src) : ok))
      .then((ok) => { clearTimeout(to); free(); if (!ok) markBad(src); return ok; });
    audOk.set(src, p); return p;
  }
  NV.probe = probe;
  NV.probeTrack = (id) => { const t = D().T[id]; return t && t.cat === "open" ? probe(t.src) : Promise.resolve(true); };
  async function withCover(x) {
    if (!(await probe(x.src))) return null;
    if (await checkImage(x.cover)) return x;
    const path = "/" + x.cover.split("/").slice(3).join("/");
    for (const m of x.mirrors || []) { const u = m.replace(/\/$/, "") + path; if (await checkImage(u)) { x.cover = u; if (x.artist.img === x.cover) x.artist.img = u; return x; } }
    return null;
  }
  /* one more page for a shelf; resolves to the number of new tracks added */
  function more(shelf, ms) { /* ms: request timeout (background 4 s; a "Show all" page the user scrolls passes 8 s) */
    const s = st(shelf);
    if (s.done) return Promise.resolve(0);
    if (s.busy) return s.busy;
    s.busy = (async () => {
      let added = 0, tries = 0;
      while (!added && !s.done && tries++ < 4) {
        let raw = [];
        try {
          if (AUDIUS_Q[shelf]) {
            if (audiusDown()) { s.done = true; break; }
            const qs = AUDIUS_Q[shelf]; if (s.qi >= qs.length) { s.done = true; break; }
            const d = await getJSON("https://api.audius.co/v1/tracks/search?" + new URLSearchParams({ query: qs[s.qi], app_name: APP, limit: 50, offset: s.page * 50 }), ms);
            const list = (d && d.data) || []; if (list.length < 50) { s.qi++; s.page = 0; } else s.page++;
            raw = list.map((t) => fromAudius(t, shelf));
          } else if (OV_Q[shelf]) {
            const qs = OV_Q[shelf]; if (s.qi >= qs.length) { s.done = true; break; }
            const d = await getJSON("https://api.openverse.org/v1/audio/?" + new URLSearchParams({ q: qs[s.qi], source: "jamendo", page_size: 20, page: s.page + 1 }), ms);
            const list = (d && d.results) || []; if (!list.length || s.page + 1 >= (d.page_count || 1)) { s.qi++; s.page = 0; } else s.page++;
            raw = list.map((r) => fromOpenverse(r, shelf, shelf));
          } else { s.done = true; break; }
        } catch (e) { if (AUDIUS_Q[shelf]) { markAudiusDown(); s.done = true; } s.fail = (s.fail || 0) + 1; if (s.fail > 2) s.done = true; break; }
        const fresh = raw.filter((x) => x && !D().T[x.id]);
        const ok = (await Promise.all(fresh.map(withCover))).filter(Boolean);
        ok.forEach((x) => { x.vpn = true; if (D().addOpen(x)) added++; });
      }
      s.busy = null;
      if (added) NV.bus && NV.bus.emit("live", { shelf, added });
      return added;
    })();
    return s.busy;
  }
  /* live search through the sources: returns album ids for matching tracks */
  async function search(q) {
    const out = [];
    const jobs = [
      audiusDown() ? Promise.resolve([]) : getJSON("https://api.audius.co/v1/tracks/search?" + new URLSearchParams({ query: q, app_name: APP, limit: 50 }), 8000).then((d) => ((d && d.data) || []).map((t) => fromAudius(t, null))).catch(() => { markAudiusDown(); return []; }),
      getJSON("https://api.openverse.org/v1/audio/?" + new URLSearchParams({ q, source: "jamendo", page_size: 20 }), 8000).then((d) => ((d && d.results) || []).map((r) => fromOpenverse(r, "search", "Electronic"))).catch(() => []),
    ];
    const lists = await Promise.all(jobs);
    const xs = lists.flat().filter(Boolean);
    const ok = (await Promise.all(xs.map((x) => (D().T[x.id] ? x : withCover(x))))).filter(Boolean);
    ok.forEach((x) => { x.vpn = true; D().addOpen(x); const t = D().T[x.id]; if (t && !out.includes(t.albumId)) out.push(t.albumId); });
    return out;
  }
  /* ---------- a shared link or reload that names an Audius album or artist (2026-12-14) ----------
     Audius is no longer read at boot, so #/album/au-al-… and #/artist/au-… are fetched when opened: first try 4 s,
     one retry 8 s. Tracks pass the same rules as the shelves (Persian, the uploader's own work, streamable). */
  const resolving = {};
  async function resolveOne(kind, id) {
    const m = kind === "album" ? /^au-al-(\d+)$/.exec(id) : /^au-([A-Za-z0-9]+)$/.exec(id);
    if (!m) return false;
    const url = kind === "album" ? `https://api.audius.co/v1/playlists/${m[1]}/tracks?app_name=${APP}` : `https://api.audius.co/v1/users/${m[1]}/tracks?` + new URLSearchParams({ app_name: APP, limit: 50 });
    let d = null;
    for (const ms of [4000, 8000]) { try { d = await getJSON(url, ms); break; } catch (e) { d = null; } }
    if (!d) return false;
    const xs = ((d && d.data) || []).map((t) => fromAudius(t, null)).filter(Boolean);
    if (kind === "album") xs.forEach((x) => { if (!x.album || x.album.id !== id) x.album = { id, title: (x.album && x.album.title) || x.title, page: x.album && x.album.page }; });
    for (const x of xs) { if (D().T[x.id]) continue; if (!(await checkImage(x.cover))) { const path = "/" + x.cover.split("/").slice(3).join("/"); for (const mm of x.mirrors || []) { const u = mm.replace(/\/$/, "") + path; if (await checkImage(u)) { if (x.artist.img === x.cover) x.artist.img = u; x.cover = u; break; } } } x.vpn = true; D().addOpen(x); }
    return kind === "album" ? !!D().AL[id] : !!D().A[id];
  }
  function resolve(kind, id) { const k = kind + ":" + id; return (resolving[k] = resolving[k] || resolveOne(kind, id).catch(() => false)); }
  /* the view shown while it loads; re-renders the page when the data arrives, or shows Not found */
  function pending(kind, id) {
    if (!/^au-/.test(id)) return V.notfound();
    const v = NV.ui.view("");
    const msg = h("p", { class: "note", role: "status", style: { textAlign: "center", padding: "48px 0" }, text: NV.t ? NV.t("Loading…") : "Loading…" });
    v.append(msg);
    const key = location.hash;
    resolve(kind, id).then((ok) => {
      if (location.hash !== key) return;
      if (ok) NV.rerender(); else { const nf = V.notfound(); if (v.isConnected) v.replaceWith(nf); }
    });
    return v;
  }
  NV.live = { more, search, state, resolve, pending };

  /* ---------- "Show all" page for a shelf: keeps loading as you scroll ---------- */
  const V = (NV.views = NV.views || {});
  V.open = function (params) {
    const sid = params[0], shelf = (D().openShelves || []).find((s) => s.id === sid);
    if (!shelf) return V.notfound ? V.notfound() : h("div");
    const v = NV.ui.view(shelf.title);
    const grid = h("div", { class: "cardgrid" });
    const note = h("p", { class: "note", style: { textAlign: "center", padding: "20px 0" }, role: "status" });
    const shown = new Set();
    const fill = () => { D().albums.filter((a) => a.shelf === sid && !shown.has(a.id)).sort((a, b) => (a.vpn ? 1 : 0) - (b.vpn ? 1 : 0)).forEach((a) => { shown.add(a.id); grid.append(NV.ui.albumCard(a)); }); };
    v.append(h("h1", { class: "title", style: { margin: "4px 0 4px" }, text: shelf.title }),
      h("p", { class: "sec-sub", style: { marginBottom: "16px" }, text: AUDIUS_Q[sid] ? "Independent artists on Audius · updated live" : OV_Q[sid] ? "Creative Commons music via Openverse · updated live" : "Open-licence music from Internet Archive, Incompetech and ccMixter, played from NAVA's own copies" }), grid, note);
    fill();
    const sentinel = h("div", { style: { height: "1px" } }); v.append(sentinel);
    let loading = false;
    const load = async () => {
      if (loading || st(sid).done) return; loading = true; note.textContent = NV.t ? NV.t("Loading more…") : "Loading more…";
      await more(sid, 8000); fill(); loading = false;
      note.textContent = st(sid).done ? (NV.t ? NV.t("That's everything the sources have for now.") : "That's everything the sources have for now.") : "";
      if (!st(sid).done && sentinel.isConnected && sentinel.getBoundingClientRect().top < innerHeight + 600) load();
    };
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) load(); }, { rootMargin: "600px" }).observe(sentinel);
    setTimeout(load, 50);
    return v;
  };

  /* ---------- after load, only when needed: the weekly snapshot is old or a shelf is thin ----------
     Audius is skipped in Persian (it answers 403 from Iran) and for a day after it failed, so a visit does not
     wait on requests that cannot succeed. Runs when the browser is idle and refreshes the view in place. */
  const AU_KEY = "nava.audiusDown";
  function audiusDown() { try { return Date.now() - (+localStorage.getItem(AU_KEY) || 0) < 864e5; } catch (e) { return false; } }
  function markAudiusDown() { try { localStorage.setItem(AU_KEY, String(Date.now())); } catch (e) {} }
  function boot() {
    const m = /\d{4}-\d{2}-\d{2}/.exec(D().catalogUpdated || ""), age = m ? Date.now() - Date.parse(m[0]) : Infinity;
    const thin = (id) => D().albums.filter((a) => a.shelf === id).length < 12;
    const conn = navigator.connection || {};
    if (conn.saveData) return;
    const shelves = (D().openShelves || []).map((s) => s.id).filter((s) => (age > 8 * 864e5 || thin(s)) && !(AUDIUS_Q[s] && (NV.isFa() || audiusDown())));
    if (!shelves.length) return;
    let changed = false;
    Promise.all(shelves.map((s) => more(s).then((n) => { if (n) changed = true; }))).then(() => {
      const r = NV.route && NV.route();
      if (changed && r && ["home", "open", "search", "artist", "genre"].includes(r.name) && !document.querySelector("input:focus")) NV.rerender();
    });
  }
  const later = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(boot, { timeout: 8000 }) : boot()), 3000);
  if (document.readyState === "complete") later(); else window.addEventListener("load", later);
})();

} catch (e) { console.error('[NAVA] live', e); (window.__navaFailed = window.__navaFailed || []).push('live'); }
/* ---- js/app.js ---- */
try {
/* NAVA — router, boot, theme, keyboard shortcuts, drag-and-drop import. */
(function () {
  const NV = (window.NV = window.NV || {});
  const h = (...a) => NV.h(...a);
  const $ = (id) => document.getElementById(id);
  const P = () => NV.player;
  const V = (NV.views = NV.views || {});

  /* ---------- theme ---------- */
  const mqLight = matchMedia("(prefers-color-scheme: light)");
  const mqStill = matchMedia("(prefers-reduced-motion: reduce)");
  mqStill.addEventListener && mqStill.addEventListener("change", () => NV.applyTheme());
  NV.applyTheme = function () {
    const t = NV.store.pref("theme");
    const paper = t === "paper" || (t === "system" && mqLight.matches);
    const de = document.documentElement;
    const was = de.getAttribute("data-theme") === "paper";
    const setTheme = () => { de.toggleAttribute("data-theme", paper); if (paper) de.setAttribute("data-theme", "paper"); };
    /* 2026-12-17 (PR motion): dark <-> light spreads out as a circle from the control you pressed (the Theme buttons
       in Settings, the command palette), View Transitions API: the old screen is a snapshot, the new theme is revealed
       through a growing clip-path circle on ::view-transition-new(root), driven by the Web Animations API once
       transition.ready resolves (developer.chrome.com/docs/web-platform/view-transitions/same-document, "Animating
       with JavaScript"). A change that comes from the device itself ("System" following light/dark) has no control
       to grow from and keeps the plain cross-fade (css/refine.css). Reduced motion (the setting or the device's),
       a hidden tab or a browser without the API: instant switch (WCAG 2.3.3, MDN prefers-reduced-motion). */
    const stillNow = de.getAttribute("data-motion") === "reduce";
    if (NV._themeReady && was !== paper && document.startViewTransition && !stillNow && !document.hidden) {
      if (NV._vt) { try { NV._vt.skipTransition(); } catch (e) {} }
      const o = themeOrigin();
      de.classList.add("nv-theming"); if (o) de.classList.add("nv-reveal");
      let anim = null;
      const done = () => { de.classList.remove("nv-theming", "nv-reveal"); if (anim) { try { anim.cancel(); } catch (e) {} anim = null; } };
      try {
        const vt = document.startViewTransition(setTheme);
        [vt.ready, vt.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {})); /* skipped by a page switch: not an error */
        if (o) vt.ready.then(() => {
          const r = Math.hypot(Math.max(o.x, innerWidth - o.x), Math.max(o.y, innerHeight - o.y)); /* to the farthest corner */
          anim = de.animate({ clipPath: [`circle(0px at ${o.x}px ${o.y}px)`, `circle(${Math.ceil(r)}px at ${o.x}px ${o.y}px)`] },
            { duration: NV.motion.dur("long2"), easing: NV.motion.ease.standard, fill: "both", pseudoElement: "::view-transition-new(root)" });
        }).catch(() => {});
        vt.finished.then(done, done);
      } catch (e) { done(); setTheme(); }
    } else setTheme();
    NV._themeReady = true;
    document.documentElement.style.setProperty("--tint-strength", String(0.55 * NV.store.pref("accent")));
    const rm = NV.store.pref("reducedMotion");
    /* one switch for all motion: "reduce" (or the phone's own Reduce Motion under "system") stills everything,
       "allow" keeps the animations even when the phone asks for less */
    const still = rm === "reduce" || (rm !== "allow" && mqStill.matches);
    document.documentElement.setAttribute("data-motion", still ? "reduce" : "allow");
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = paper ? "#f6f1e7" : "#0e0d12";
  };
  /* "System" (the default since 2026-12-17) follows the device live: switching the phone or computer to light or dark
     re-themes NAVA at once. A theme you picked yourself (Nocturne or Paper) ignores the device; applyTheme reads it. */
  mqLight.addEventListener && mqLight.addEventListener("change", () => { if (NV.store) NV.applyTheme(); });
  document.addEventListener("pointerdown", (e) => { NV._lastTap = { x: e.clientX, y: e.clientY, t: performance.now(), el: e.target }; }, { capture: true, passive: true });
  /* where the theme reveal starts: the control just pressed (pointer position), or the focused control when it was
     changed from the keyboard; null when nothing was pressed (the device switched light/dark) */
  function themeOrigin() {
    const tap = NV._lastTap, ae = document.activeElement;
    if (tap && performance.now() - tap.t < 1500) return { x: tap.x, y: tap.y };
    if (ae && ae !== document.body && ae.matches && ae.matches("button, [role=radio], [role=option], input")) {
      const r = ae.getBoundingClientRect(); if (r.width) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return null;
  }
  document.addEventListener("keydown", () => { NV._lastTap = null; }, { capture: true, passive: true });
  /* 2026-12-16 (PR2d): pictures are not drag sources (a drag swapped the NAVA cursor for the system one); rows that
     are really draggable (queue reorder) keep working because their own element carries draggable="true". */
  document.addEventListener("dragstart", (e) => { const t = e.target; if (t && t.tagName === "IMG" && !t.closest('[draggable="true"]')) e.preventDefault(); }, true);

  /* ---------- router ---------- */
  const scrollMem = new Map();
  let current = null, bannerHidden = false;
  function parse() {
    const raw = (location.hash || "#/home").slice(1);
    const [path, qs] = raw.split("?");
    const parts = path.split("/").filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch (e) { return p; } });
    return { name: parts[0] || "home", params: parts.slice(1), query: new URLSearchParams(qs || ""), key: raw };
  }
  NV.route = parse;
  /* in-app history depth: every new hash entry is stamped with its depth, so "Go back" on the first screen goes Home
     instead of leaving NAVA (audit 2026-12-13) */
  const depth = () => (history.state && typeof history.state.nvDepth === "number" ? history.state.nvDepth : 0);
  let lastDepth = 0;
  try { if (!history.state || typeof history.state.nvDepth !== "number") history.replaceState(Object.assign({}, history.state, { nvDepth: 0 }), ""); lastDepth = depth(); } catch (e) {}
  window.addEventListener("hashchange", () => {
    try { if (history.state && typeof history.state.nvDepth === "number") lastDepth = history.state.nvDepth; else { lastDepth += 1; history.replaceState(Object.assign({}, history.state, { nvDepth: lastDepth }), ""); } } catch (e) {}
  }, true);
  NV.back = () => { if (depth() > 0) history.back(); else if (parse().name !== "home") NV.go("#/home"); };
  NV.go = (hash) => { if (location.hash === hash) NV.rerender(); else location.hash = hash; };
  /* per-section signature entrance (2026-12-14, DECISIONS 23:01): only the first 8 items, transform/opacity,
     never on in-place re-renders, a hidden page, reduced motion or under the cover transition. On a phone at most
     two things move at once: the page swap and one group (the first content block moves as a whole). */
  /* pages that belong to a tab: the genre pages (and Classics) are part of Search */
  /* the Stats tab appears after 5 plays (a play = finished or 30 s+), so a new listener does not open an empty page;
     #/stats itself still opens from a link */
  const PLAYS_FOR_STATS = 5;
  NV.statsReady = () => NV.store.history().filter((e) => e.done || (e.secs || 0) >= 30).length >= PLAYS_FOR_STATS;
  const syncStatsTab = () => document.documentElement.classList.toggle("nv-nostats", !NV.statsReady());
  NV.bus.on("history", syncStatsTab);
  const TAB_OF = { genres: "search", genre: "search", classics: "search", artists: "search", albums: "search" };
  NV.tabOf = (n) => TAB_OF[n] || n;
  const ENTER = { home: ".card, .cont, .trow", search: ".tile, .top-result, .trow, .card", drift: ".nv-drow, .card, .trow", library: ".lib-item, .trow, .card",
    liked: ".trow", stats: ".x-chart, .x-top > li, .card", history: ".trow, .card", settings: ".set-list", classics: ".card, .trow", genres: ".nv-genre", genre: ".card, .trow", artists: ".card", albums: ".card" };
  /* 2026-12-19: page and tab swaps use View Transitions only outside WebKit. In WebKit (Safari and every iPhone
     browser) the fixed tab bar's snapshot jumped up and slid across during a swap, so icons moved; there the swap runs
     the same path as Firefox: the page enters on its own and only the tab pill slides, live. Theme change keeps its own. */
  const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/(Chrome|Chromium|Edg)\//.test(navigator.userAgent);
  const ROUTE_VT = !WEBKIT && document.startViewTransition ? (cb) => document.startViewTransition(cb) : null;
  function enter(view, name) {
    const de = document.documentElement;
    if (document.hidden || de.getAttribute("data-motion") === "reduce" || NV._coverVT || !ENTER[name]) return;
    view.classList.add("nv-enter");
    const items = [...view.querySelectorAll(ENTER[name])].slice(0, 8);
    if (!items.length) return;
    const phone = matchMedia("(max-width: 699px)").matches, tabSwap = /^(fwd|back)$/.test(de.dataset.nav || "");
    /* Final navigation motion (2026-12-18): at most two layers move on a route change (the page and the tab pill).
       No card stagger runs under a page swap (.nv-vt), including nested pages on a larger screen. */
    if (de.classList.contains("nv-vt") || (ROUTE_VT && (phone || tabSwap))) return;
    if (phone) { const g = items[0].closest(".shelf, .cardgrid, .tiles, section, ol, ul, [role=list]") || items[0]; g.classList.add("nv-in"); g.style.setProperty("--i", 0); }
    else items.forEach((e, i) => { e.classList.add("nv-in"); e.style.setProperty("--i", i); });
    setTimeout(() => view.querySelectorAll(".nv-in").forEach((e) => e.classList.remove("nv-in")), 8 * NV.motion.dur("short1") + NV.motion.dur("medium4") + 200); /* last stagger + longest entrance */
  }
  function render(keepScroll) {
    const sc = $("scroller");
    if (current && !keepScroll) scrollMem.set(current, sc.scrollTop);
    const r = parse();
    const sx = (r.name === "album" && NV.data.AL[r.params[0]]) || (r.name === "artist" && NV.data.A[r.params[0]]);
    document.body.dataset.section = sx && sx.kind === "classic" && sx.cat !== "open" ? "classics" : ["genres", "genre", "artists", "albums"].includes(r.name) ? "search" : r.name;
    const fn = V[r.name] || V.notfound;
    let view;
    try { view = fn(r.params, r.query); }
    catch (e) { console.error(e); view = h("div", { class: "view" }, h("div", { class: "empty" }, h("h1", { class: "title", text: "Something went wrong" }), h("p", { text: String(e.message || e) }), h("a", { class: "btn", href: "#/home", text: "Go home" }))); }
    const prevTop = sc.scrollTop;
    let fk = null; const ae = document.activeElement; /* in-place re-render: remember what had focus */
    if (keepScroll && ae && ae !== document.body && sc.contains(ae) && ae.matches("button,a,input,select,textarea,[tabindex]")) fk = { tag: ae.tagName, label: ((NV.origAttr ? NV.origAttr(ae, "aria-label") : ae.getAttribute("aria-label")) || (NV.origText ? NV.origText(ae) : ae.textContent) || "").trim(), idx: [...sc.querySelectorAll(ae.tagName)].indexOf(ae) };
    NV.clear(sc);
    if (!NV.store.persistent && !bannerHidden) {
      sc.appendChild(h("div", { style: { padding: "0 clamp(16px,3vw,36px)" } }, h("div", { class: "banner", role: "note" },
        NV.icon("info"), h("span", { text: "Preview mode: changes won't be saved after reload — works fully when hosted (e.g., GitHub Pages)." }),
        h("button", { class: "icon-btn sm x", type: "button", "aria-label": "Dismiss", onclick: (e) => { bannerHidden = true; e.currentTarget.closest("div[style]").remove(); } }, NV.icon("close")))));
    }
    const same = current === r.key;
    sc.appendChild(view);
    if (!keepScroll && !same) enter(view, r.name);
    current = r.key;
    /* 2026-12-17 (PR motion): no layout read here. Assigning scrollTop (or reading it back) forces a synchronous
       layout of the whole new page inside the swap; a fresh page at the top needs neither. */
    const top = keepScroll || same ? prevTop : scrollMem.get(r.key) || 0;
    /* sections below the fold skip rendering until near (css/motion.css); a page that comes back mid-way renders in
       full so the remembered position lands on the same content */
    if (top) view.classList.add("nv-whole");
    if (top || prevTop) sc.scrollTop = top;
    if (view.topbar) view.topbar.classList.toggle("solid", top > 40);
    if (fk) { const c = [...sc.querySelectorAll(fk.tag)], same = c.filter((e) => ((NV.origAttr ? NV.origAttr(e, "aria-label") : e.getAttribute("aria-label")) || (NV.origText ? NV.origText(e) : e.textContent) || "").trim() === fk.label); const m = same.length === 1 ? same[0] : c[fk.idx] || same[0]; if (m) m.focus({ preventScroll: true }); }
    sc.onscroll = () => { if (view.topbar) view.topbar.classList.toggle("solid", sc.scrollTop > 40); };
    { const tab = NV.tabOf(r.name); document.querySelectorAll("[data-route]").forEach((a) => a.setAttribute("aria-current", a.dataset.route === tab ? "page" : "false")); }
    document.querySelectorAll("[data-route][aria-current='false']").forEach((a) => a.removeAttribute("aria-current"));
    const h1 = view.querySelector("h1");
    NV.setSiteTitle();
    if (!keepScroll && !same && NV._booted && h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
    NV.bus.emit("route", r);
  }
  NV.rerender = () => render(true);
  /* direction of a route change, for the swap animation: tabs slide toward the tab you picked (mirrored in Persian),
     opening a page (album, artist, settings…) rises in, going back to a tab settles down */
  const TABS = ["home", "search", "drift", "library", "stats"];
  let lastRoute = parse().name;
  const navDir = (from, to) => {
    const a = TABS.indexOf(from), b = TABS.indexOf(to);
    if (a >= 0 && b >= 0) return a === b ? "same" : b > a ? "fwd" : "back";
    if (b < 0 && from !== to) return "in";
    if (b >= 0 && a < 0) return "out";
    return "same";
  };
  window.addEventListener("hashchange", () => { NV.closeMenu();
    removeTabGhost();
    const de = document.documentElement;
    const to = parse().name, dir = navDir(lastRoute, to); lastRoute = to;
    de.dataset.nav = dir;
    /* Reduced motion: the setting (data-motion=reduce) and the device media query both cut at once. */
    const still = de.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    /* cover → album (prompt 02): the tapped cover flies to the album header (400 ms, transform only, driven below);
       the rest of the page cross-fades. Needs View Transitions; elsewhere the page enters without it. */
    const cs = NV._coverSrc; NV._coverSrc = null;
    let cover = null;
    if (cs && !still && ROUTE_VT && !document.hidden && to === "album" && location.hash === cs.hash && performance.now() - cs.t < 1000 && cs.img.isConnected) {
      const o = cs.img.getBoundingClientRect(); if (o.width > 20 && o.bottom > 0 && o.top < innerHeight) { cover = { o, img: cs.img }; cs.img.style.viewTransitionName = "nv-cover"; de.dataset.nav = "cover"; NV._coverVT = true; }
    }
    const go = () => { render(false);
      if (cover) { const ni = $("scroller").querySelector(".phead .art img"); if (ni) { cover.n = ni; ni.style.viewTransitionName = "nv-cover"; if (!ni.complete && cover.img.currentSrc) { cover.full = ni.src; ni.src = cover.img.currentSrc; } cover.r = ni.getBoundingClientRect(); } }
      /* browsers without View Transitions: only the new page enters (nv-swap), no old snapshot to slide out;
         nv-vt turns off content-visibility for the duration so the incoming page is never empty */
      if (!ROUTE_VT && dir !== "same" && !still) { const v = $("scroller").querySelector(".view"); de.classList.add("nv-vt"); if (v) v.classList.add("nv-swap"); setTimeout(() => { if (!NV._vt) de.classList.remove("nv-vt"); }, 360); } };
    const endCover = () => { NV._coverVT = false; if (cover && cover.n) { cover.n.style.viewTransitionName = ""; if (cover.full) cover.n.src = cover.full; } };
    if (!ROUTE_VT || still || NV._vt) { if (NV._vt) { try { NV._vt.skipTransition(); } catch (e) {} } if (still || !ROUTE_VT) { go(); endCover(); return; } }
    try { de.classList.add("nv-vt"); /* looping decorations pause while pages swap; content-visibility off */
      const t = ROUTE_VT(go); NV._vt = t;
      const done = () => { if (NV._vt === t) { NV._vt = null; de.classList.remove("nv-vt"); removeTabGhost(); } endCover(); };
      [t.ready, t.finished, t.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {}));
      if (cover) t.ready.then(() => { const { o, r } = cover; if (!r || !r.width) return;
        document.documentElement.animate({ transform: [`translate(${o.left}px, ${o.top}px) scale(${o.width / r.width}, ${o.height / r.height})`, `translate(${r.left}px, ${r.top}px)`] },
          { duration: 400, easing: NV.motion.ease.emphDecel, fill: "both", pseudoElement: "::view-transition-group(nv-cover)" }); }).catch(() => {});
      t.finished.then(done, done);
    } catch (e) { NV._vt = null; de.classList.remove("nv-vt"); removeTabGhost(); go(); endCover(); } });
  /* remember which cover was tapped, for the cover → album transition */
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("a[href^='#/album/']"); if (!a) return;
    const box = a.closest(".card, .lib-item, .top-result") || a, img = box.querySelector(".art img, img");
    if (img) NV._coverSrc = { img, hash: a.getAttribute("href"), t: performance.now() };
  }, true);

  /* ---------- second tap on the tab you are on (2026-12-14, prompt 02) ----------
     First tap: stays. A second tap within 400 ms goes to the previous tab (Library → Settings, tap Settings twice →
     Library); with no previous tab it scrolls to the top. Works for the tab bar, the sidebar and the Settings gear.
     It navigates forward with a normal hash change, so the browser's Back still walks the real history. */
  const TABSET = ["home", "search", "drift", "library", "stats", "settings"];
  let curTab = TABSET.includes(parse().name) ? parse().name : null, prevTab = null, lastTap = { k: null, t: 0 };
  NV.bus.on("route", (r) => { if (TABSET.includes(r.name) && r.name !== curTab) { if (curTab) prevTab = curTab; curTab = r.name; } });
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest("a[data-route], a[href='#/settings']");
    if (!a) return;
    const k = a.dataset.route || "settings", r = parse();
    if (r.key !== "/" + k) { lastTap = { k: null, t: 0 }; return; }
    e.preventDefault();
    const now = performance.now();
    if (lastTap.k !== k || now - lastTap.t > 400) { lastTap = { k, t: now }; return; }
    lastTap = { k: null, t: 0 };
    const ic = a.querySelector("svg, i"); if (ic) { ic.classList.remove("nv-tabspin"); void ic.offsetWidth; ic.classList.add("nv-tabspin"); setTimeout(() => ic.classList.remove("nv-tabspin"), NV.motion.dur("short4") + 20); }
    if (prevTab && prevTab !== k) { location.hash = "#/" + prevTab; return; }
    const sc = $("scroller"), still = document.documentElement.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    try { sc.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" }); } catch (x) { sc.scrollTop = 0; }
  }, true);

  /* ---------- keyboard shortcuts ---------- */
  document.addEventListener("keydown", (e) => {
    const t = e.target;
    const typing = t.closest && (t.closest("input,textarea,select,[contenteditable='true']"));
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector(".scrim:not(.closing),.menu")) return;
    const k = e.key;
    const onControl = t.closest && t.closest("button,a,[role='slider'],.trow,.qrow");
    if (k === " " && !onControl) { e.preventDefault(); P().toggle(); return; }
    if ((k === "ArrowLeft" || k === "ArrowRight") && !(t.closest && t.closest("[role='slider'],input"))) {
      e.preventDefault();
      if (e.shiftKey) k === "ArrowLeft" ? P().prev() : P().next(); else P().seekBy(k === "ArrowLeft" ? -5 : 5);
      return;
    }
    if ((k === "ArrowUp" || k === "ArrowDown") && !(t.closest && t.closest(".trow,.menu,[role='slider'],.room-tab,.lyrics"))) {
      e.preventDefault(); P().setVolume(NV.store.pref("volume") + (k === "ArrowUp" ? 0.05 : -0.05)); NV.toast("Volume " + Math.round(NV.store.pref("volume") * 100) + "%", { ms: 900 }); return;
    }
    const lk = k.toLowerCase();
    if (lk === "m") { P().toggleMute(); NV.toast(NV.store.pref("muted") ? "Muted" : "Unmuted", { ms: 900 }); }
    else if (lk === "l") { if (P().cur) NV.ui.like(P().cur); }
    else if (lk === "s" && !e.shiftKey) { P().setShuffle(!P().shuffle); NV.toast(P().shuffle ? "Shuffle on" : "Shuffle off", { ms: 1000 }); }
    else if (lk === "r") { P().cycleRepeat(); NV.toast("Repeat: " + P().repeat, { ms: 1000 }); }
    else if (lk === "q") NV.ui.togglePanel("queue");
    else if (k === "/") { e.preventDefault(); if (NV.ui.closeRoom) NV.ui.closeRoom(); if (parse().name !== "search") location.hash = "#/search"; setTimeout(() => { const i = $("search-q"); i && i.focus(); }, 60); }
    else if (k === "?") NV.ui.shortcuts();
  });

  /* ---------- drag & drop import ---------- */
  let dragDepth = 0;
  const hasFiles = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
  window.addEventListener("dragenter", (e) => { if (!hasFiles(e)) return; dragDepth++; $("dropzone").classList.add("on"); });
  window.addEventListener("dragleave", (e) => { if (!hasFiles(e)) return; dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $("dropzone").classList.remove("on"); });
  window.addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener("drop", (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; $("dropzone").classList.remove("on");
    const files = [...e.dataTransfer.files];
    if (files.length && NV.importer) { if (parse().name !== "import") location.hash = "#/import"; setTimeout(() => NV.importer.importFiles(files), 50); }
  });

  /* ---------- back to top: appears after scrolling down a page, glides back up ---------- */
  function backToTop() {
    const sc = $("scroller"), main = $("main"); if (!sc || !main) return;
    const reduce = () => document.documentElement.dataset.motion === "reduce";
    const b = h("button", { class: "to-top", type: "button", "aria-label": "Back to top", title: "Back to top", tabindex: "-1",
      onclick: () => { sc.scrollTo({ top: 0, behavior: reduce() ? "auto" : "smooth" }); const h1 = sc.querySelector("h1"); if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); } } }, NV.icon("up"));
    main.appendChild(b);
    let on = false;
    const upd = () => { const v = sc.scrollTop > 600; return () => { if (v !== on) { on = v; b.classList.toggle("on", v); b.tabIndex = v ? 0 : -1; } }; };
    sc.addEventListener("scroll", () => NV.measure(upd), { passive: true }); /* batched read/write (PR motion) */
    NV.bus.on("route", () => NV.measure(upd));
  }

  /* ---------- tab indicator (2026-12-18): one layer per tab row, moved with translate only ----------
     Phone tab bar: the pill sits behind the active icon and slides horizontally. Desktop sidebar: the same layer
     wraps the active nav item and slides vertically. Width and height are fixed per row and only written when the
     layout size changes (never animated); transform carries the motion (css/motion.css, fixed 280 ms spring).
     dataset.route switches the --tab-* colour at once with no background transition. */
  let tabInd = null, tabIndSeen = false;
  function buildTabIndicators() {
    if (tabInd) return;
    const mk = (host, kind) => {
      if (!host) return null;
      let el = host.querySelector(":scope > .nv-tab-ind");
      if (!el) { el = h("span", { class: "nv-tab-ind nv-tab-ind-" + kind, "aria-hidden": "true" }); host.prepend(el); }
      return el;
    };
    const bar = $("tabbar"), side = document.querySelector(".navlist");
    tabInd = { bar: { el: mk(bar, "bar"), host: bar, size: "" }, side: { el: mk(side, "side"), host: side, size: "" } };
  }
  function placeTabInd(entry, target, animate) {
    if (!entry || !entry.el || !entry.host) return;
    const el = entry.el;
    /* 2026-12-30 (Ali: on a computer, Library -> another tab showed the pill on the previous tab first): a hidden pill
       (a route with no item in this row, such as Library in the sidebar) leaves the view transition, so the next swap
       has no stale "old" box to start from; it rejoins once that swap has finished. */
    if (!target) { el.style.opacity = "0"; el.style.viewTransitionName = "none"; entry.box = null; return; }
    if (el.style.viewTransitionName === "none") { const vt = NV._vt, back = () => { if (entry.box) el.style.viewTransitionName = ""; };
      if (vt && vt.finished) vt.finished.then(back, back); else back(); }
    const hr = entry.host.getBoundingClientRect(), tr = target.getBoundingClientRect();
    if (!tr.width || !tr.height) { el.style.opacity = "0"; entry.box = null; return; }
    const size = Math.round(tr.width) + "x" + Math.round(tr.height);
    const x = tr.left - hr.left - entry.host.clientLeft, y = tr.top - hr.top - entry.host.clientTop;
    const reduce = document.documentElement.getAttribute("data-motion") === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const snap = !animate || size !== entry.size || reduce;
    if (snap) el.style.transition = "none";
    if (size !== entry.size) { el.style.width = tr.width + "px"; el.style.height = tr.height + "px"; entry.size = size; }
    el.style.transform = "translate3d(" + x + "px, " + y + "px, 0)";
    el.style.opacity = "1";
    entry.box = { left: tr.left, top: tr.top };
    if (snap) { void el.offsetWidth; el.style.transition = ""; }
  }
  /* With View Transitions the live tab row is a still snapshot, so the pill itself is a named snapshot (nv-tab-ind)
     and its group is carried from the old box to the new one with the same pre-sampled spring (Web Animations,
     transform only). The live indicator snaps to the destination first so the new snapshot is clean. */
  function tabMoveMs() {
    const rawMs = getComputedStyle(document.documentElement).getPropertyValue("--nv-tab-ms").trim();
    return /ms$/.test(rawMs) ? parseFloat(rawMs) : /s$/.test(rawMs) ? parseFloat(rawMs) * 1000 : 280;
  }
  function tabSpringVals() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--nv-tab-spring").trim();
    const m = /^linear\((.*)\)$/.exec(raw);
    if (!m) return null;
    const vals = m[1].split(",").map((v) => parseFloat(v));
    return vals.length > 2 && vals.every((v) => Number.isFinite(v)) ? vals : null;
  }
  /* Measure the icon/label block the pill travels over. bar: the pill is as wide as the padded icon box, the glyph is
     its content width. side: the pill is as tall as the row, the icon and label sit in the middle 20px. */
  function tabCoverSize(kind, target) {
    try {
      const box = target && target.getBoundingClientRect();
      if (!box || !box.width || !box.height) return { margin: 0, size: 0 };
      if (kind === "bar") {
        const gw = parseFloat(getComputedStyle(target).width);
        const size = Number.isFinite(gw) && gw > 0 ? gw : 20;
        return { margin: Math.max(0, (box.width - size) / 2), size };
      }
      const svg = target.querySelector(":scope > svg");
      const gh = svg ? parseFloat(getComputedStyle(svg).height) : 20;
      const size = Number.isFinite(gh) && gh > 0 ? gh : 20;
      return { margin: Math.max(0, (box.height - size) / 2), size };
    } catch (e) { return { margin: 0, size: 0 }; }
  }
  /* Convert cover progress to time with the same --nv-tab-spring the pill uses. The old colour fades out while the
     pill uncovers the old block (out0..out1) and the new colour fades in while the pill crosses the new block
     (in0..in1): colour only changes where the pill is, never on a tab the pill has not reached yet. */
  function tabCoverTiming(kind, target, oldBox, newBox) {
    const dx = newBox.left - oldBox.left, dy = newBox.top - oldBox.top, d = Math.hypot(dx, dy);
    if (d < 0.5) return { out0: 0.2, out1: 0.4, in0: 0.6, in1: 0.8 };
    const { margin, size } = tabCoverSize(kind, target);
    const clamp = (p) => Math.min(1, Math.max(0, p));
    const a = clamp(margin / d), b = clamp((margin + size) / d);
    const vals = tabSpringVals();
    const at = (p) => {
      if (p <= 0) return 0;
      if (!vals) return clamp(p);
      for (let i = 1; i < vals.length; i++) {
        if (vals[i] >= p) {
          const u = vals[i - 1], v = vals[i];
          const f = v === u ? 1 : clamp((p - u) / (v - u));
          return clamp((i - 1 + f) / (vals.length - 1));
        }
      }
      return 1;
    };
    return { out0: at(a), out1: at(b), in0: at(1 - b), in1: at(1 - a) };
  }
  function animateTabPill(oldBox, newBox) {
    const vt = NV._vt; if (!vt || !vt.ready) return;
    const dx = newBox.left - oldBox.left, dy = newBox.top - oldBox.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    const de = document.documentElement, cs = getComputedStyle(de);
    const raw = cs.getPropertyValue("--nv-tab-spring").trim();
    const ms = tabMoveMs();
    const m = /^linear\((.*)\)$/.exec(raw);
    let frames = null;
    if (m) {
      const vals = m[1].split(",").map((v) => parseFloat(v));
      if (vals.length > 2 && vals.every((v) => Number.isFinite(v))) frames = vals.map((v, i) => ({
        offset: i / (vals.length - 1), easing: "linear",
        transform: "translate(" + (oldBox.left + dx * v).toFixed(2) + "px, " + (oldBox.top + dy * v).toFixed(2) + "px)"
      }));
    }
    if (!frames) frames = [{ transform: "translate(" + oldBox.left + "px, " + oldBox.top + "px)" }, { transform: "translate(" + newBox.left + "px, " + newBox.top + "px)" }];
    try { vt.ready.then(() => { if (NV._vt !== vt) return; const a = de.animate(frames, { duration: ms, fill: "both", pseudoElement: "::view-transition-group(nv-tab-ind)" }); if (a && a.finished) a.finished.catch(() => {}); }).catch(() => {}); } catch (e) {}
  }
  function syncTabIndicators(animate) {
    if (!tabInd) return;
    const de = document.documentElement, vtActive = !!NV._vt, vtSwap = vtActive && /^(fwd|back)$/.test(de.dataset.nav || "");
    const moves = [];
    const upd = (entry, target, route, kind) => {
      const prevRoute = entry.el ? entry.el.dataset.route : "";
      if (entry.el) entry.el.dataset.route = target ? route : "";
      const old = entry.box;
      placeTabInd(entry, target, animate && !vtActive);
      if (vtSwap && old && entry.box && (Math.abs(old.left - entry.box.left) > 0.5 || Math.abs(old.top - entry.box.top) > 0.5)) moves.push({ old, now: entry.box, kind, prevRoute, route, target });
    };
    const barActive = tabInd.bar.host && tabInd.bar.host.querySelector('a[aria-current="page"]');
    const barIcon = barActive && barActive.querySelector(":scope > svg");
    upd(tabInd.bar, barIcon, barActive ? barActive.dataset.route : "", "bar");
    const sideActive = tabInd.side.host && tabInd.side.host.querySelector('.nav-item[aria-current="page"]');
    upd(tabInd.side, sideActive, sideActive ? sideActive.dataset.route : "", "side");
    if (vtSwap && moves.length) { const m = moves[0]; makeTabGhost(m.kind, m.prevRoute, m.route); animateTabGhost(m.prevRoute, m.route, tabCoverTiming(m.kind, m.target, m.old, m.now)); animateTabPill(m.old, m.now); }
  }
  /* During a View Transition the tab row is a still picture. The pill is lifted into its own snapshot and slides
     underneath a second, static snapshot of the icons and labels (nv-tab-ghost). The icons never move. The old icon
     drops its active colour as soon as the pill uncovers it, and the new icon takes its active colour only once the
     pill fully covers it; between those two moments every icon stays idle. */
  function dropTabGhostDom() {
    document.querySelectorAll(".nv-tab-ghost").forEach((n) => n.remove());
  }
  function removeTabGhost() {
    const de = document.documentElement;
    de.classList.remove("nv-tab-ghost-on", "nv-tab-move");
    de.dataset.tabGhostOld = ""; de.dataset.tabGhostNew = "";
    de.style.removeProperty("--nv-ghost-idle-label");
    de.style.removeProperty("--nv-ghost-idle-icon");
    dropTabGhostDom();
  }
  function cloneTabHost(host, r) {
    const ghost = host.cloneNode(true);
    ghost.removeAttribute("id");
    ghost.removeAttribute("aria-label");
    ghost.querySelectorAll(".nv-tab-ind").forEach((n) => n.remove());
    ghost.setAttribute("aria-hidden", "true");
    ghost.classList.add("nv-tab-ghost");
    ghost.style.setProperty("left", r.left + "px", "important");
    ghost.style.setProperty("top", r.top + "px", "important");
    ghost.style.setProperty("right", "auto", "important");
    ghost.style.setProperty("bottom", "auto", "important");
    ghost.style.setProperty("width", r.width + "px", "important");
    ghost.style.setProperty("height", r.height + "px", "important");
    return ghost;
  }
  function makeTabGhost(kind, prevRoute, route) {
    removeTabGhost();
    const de = document.documentElement;
    const host = kind === "bar" ? $("tabbar") : document.querySelector(".navlist");
    if (!host) return;
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const active = host.querySelector('a[aria-current="page"]');
    const anchors = [...host.querySelectorAll("a[data-route]")];
    const idle = anchors.find((a) => a.getAttribute("aria-current") !== "page" && a.getBoundingClientRect().width > 0) || anchors.find((a) => a.getAttribute("aria-current") !== "page");
    if (idle) {
      de.style.setProperty("--nv-ghost-idle-label", getComputedStyle(idle).color);
      const is = idle.querySelector(":scope > svg");
      if (is) de.style.setProperty("--nv-ghost-idle-icon", getComputedStyle(is).color);
    }
    const ghost = cloneTabHost(host, r);
    ghost.querySelectorAll("a[aria-current]").forEach((a) => { a.removeAttribute("aria-current"); if (active && a.dataset.route === active.dataset.route) a.setAttribute("data-ghost-active", ""); });
    document.body.appendChild(ghost);
    const layer = (cls, rte) => {
      if (!rte) return false;
      const g = cloneTabHost(host, r);
      let found = false;
      g.querySelectorAll("a[data-route]").forEach((a) => {
        a.removeAttribute("aria-current");
        if (a.dataset.route === rte) { a.setAttribute("aria-current", "page"); a.setAttribute("data-ghost-target", ""); found = true; }
        else a.style.setProperty("visibility", "hidden", "important");
      });
      if (!found) return false;
      g.classList.add(cls);
      document.body.appendChild(g);
      return true;
    };
    const hasOld = prevRoute && prevRoute !== route && layer("nv-tab-ghost-old", prevRoute);
    const hasNew = route && layer("nv-tab-ghost-new", route);
    de.classList.add("nv-tab-ghost-on");
    de.dataset.tabGhostOld = hasOld ? "1" : "";
    de.dataset.tabGhostNew = hasNew ? "1" : "";
  }
  function animateTabGhost(prevRoute, route, timing) {
    const vt = NV._vt; if (!vt || !vt.ready) return;
    const de = document.documentElement;
    const oldOn = de.dataset.tabGhostOld === "1", newOn = de.dataset.tabGhostNew === "1";
    if (!oldOn && !newOn) return;
    const run = (frames, opts) => { try { const a = de.animate(frames, opts); if (a && a.finished) a.finished.catch(() => {}); return a; } catch (e) { return null; } };
    const ms = tabMoveMs();
    const frac = (v, fallback) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : fallback));
    const tOut0 = Math.round(ms * frac(timing && timing.out0, 0.2));
    const tOut1 = Math.max(tOut0 + 1, Math.round(ms * frac(timing && timing.out1, 0.4)));
    const tIn0 = Math.round(ms * frac(timing && timing.in0, 0.6));
    const tIn1 = Math.max(tIn0 + 1, Math.round(ms * frac(timing && timing.in1, 0.8)));
    try { vt.ready.then(() => { if (NV._vt !== vt) return;
      /* Colour follows the pill: old fades out while the pill uncovers it, new fades in while the pill crosses it.
         No tab changes colour before the pill reaches it, and no idle icon is left alone on the pill. */
      if (oldOn) run([{ opacity: 1 }, { opacity: 0 }], { duration: tOut1 - tOut0, delay: tOut0, easing: "linear", fill: "both", pseudoElement: "::view-transition-new(nv-tab-ghost-old)" });
      if (newOn) run([{ opacity: 0 }, { opacity: 1 }], { duration: tIn1 - tIn0, delay: tIn0, easing: "linear", fill: "both", pseudoElement: "::view-transition-new(nv-tab-ghost-new)" });
      /* The live ghost nodes are only needed for capture; drop them after the pill finishes and just before the View
         Transition ends, so they can never paint as ordinary DOM for a frame when the pseudo tree goes away. */
      setTimeout(() => { if (NV._vt === vt) dropTabGhostDom(); }, ms + 12);
    }).catch(() => {}); } catch (e) {}
  }
  function initTabIndicators() {
    buildTabIndicators();
    NV.bus.on("route", () => { syncTabIndicators(tabIndSeen); tabIndSeen = true; });
    NV.bus.on("lang", () => syncTabIndicators(false));
    window.addEventListener("resize", () => syncTabIndicators(false));
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => syncTabIndicators(false));
      if (tabInd.bar.host) ro.observe(tabInd.bar.host);
      if (tabInd.side.host) ro.observe(tabInd.side.host);
    }
  }

  /* ---------- boot ---------- */
  const bootStep = (s) => { try { window.NVBoot && window.NVBoot.step(s); } catch (e) {} };
  bootStep("scripts"); // app.js is the last script: everything before it has executed
  async function boot() {
    document.querySelectorAll("i[data-icon]").forEach((i) => i.replaceWith(NV.icon(i.dataset.icon)));
    try { await Promise.all([NV.store.init(), NV.isFa() && NV.loadFa ? NV.loadFa() : null]); } catch (e) { console.warn(e); }
    bootStep("store");
    try { /* a session that was still running when the tab last closed */
      const pend = NV.store._raw.mem.queue.get("pendingSession");
      if (pend) {
        if (NV.track(pend.id) && pend.secs >= 1.5) NV.store.addHistory({ id: pend.id, at: pend.at, secs: pend.secs, dur: pend.dur, pos: pend.pos, done: !!(pend.dur && pend.secs >= pend.dur * 0.9), skip: false });
        NV.store._raw.del("queue", "pendingSession");
      }
    } catch (e) { console.warn(e); }
    NV.applyTheme();
    P().restore();
    NV.ui.buildBar();
    NV.ui.buildSide();
    syncStatsTab();
    initTabIndicators();
    /* a link or a refresh opens the page it names (2026-12-14: #/settings, #/library, #/stats… used to fall back to Home);
       only an unknown or empty route opens Home */
    { const n = parse().name; if (!location.hash || !V[n] || n === "notfound") history.replaceState(null, "", "#/home"); else try { history.replaceState({ nvDepth: 0 }, ""); } catch (e) {} }
    try { render(false); } finally { bootStep("view"); } // first view is in the DOM: fade the splash out
    NV._booted = true;
    backToTop();
    if (NV.store.pref("panel") && matchMedia("(min-width: 1100px)").matches) NV.ui.togglePanel("queue");
    const resume = () => { if (P().ac && P().ac.state === "suspended") P().ac.resume().catch(() => {}); };
    document.addEventListener("pointerdown", resume, { passive: true });
    document.addEventListener("keydown", resume);
    NV.bus.on("restored", () => { NV.applyTheme(); render(true); });
    NV.bus.on("pref", ({ k }) => { if (k === "theme" || k === "accent" || k === "reducedMotion") NV.applyTheme(); if (k === "licenceBadges") render(true); });
    NV.bus.on("imports", () => NV.store.keepData()); NV.bus.on("playlists", () => NV.store.keepData()); NV.bus.on("lib", (e) => { if (e && e.on) NV.store.keepData(); });
    NV.bus.on("playlists", () => { const r = parse(); if (r.name === "library") render(true); });
    /* offline: the page calms to a muted version of the section colour, the logo gets a grey dot and a slim pill
       says what still plays; everything eases back when the connection returns */
    let netPill = null;
    const setNet = (first) => {
      const off = navigator.onLine === false;
      document.documentElement.setAttribute("data-net", off ? "off" : "on");
      if (off && !netPill) { netPill = h("div", { class: "nv-netpill", role: "status", title: NV.t("Offline · sketches and imports still play") }, h("i", { "aria-hidden": "true" }), h("span", { text: "Offline" })); document.body.appendChild(netPill); }
      if (netPill) netPill.classList.toggle("on", off);
      if (!first) NV.toast(off ? "You're offline. Sketches and your own files still play." : "Back online");
    };
    setNet(true);
    window.addEventListener("online", () => setNet(false));
    window.addEventListener("offline", () => setNet(false));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) NV.bus.emit("time", P().time()); });
    /* 2026-12-14: screen readers hear the new song when the track changes (polite, after skips settle) */
    { const live = h("div", { class: "nv-vh", id: "nv-now", role: "status", "aria-live": "polite", "aria-atomic": "true" }); document.body.appendChild(live);
      let tm = 0; NV.bus.on("track", (id) => { if (!NV._booted) return; clearTimeout(tm); tm = setTimeout(() => { const t = NV.track(id); if (!t) return;
        live.textContent = (NV.t ? NV.t("Now playing") : "Now playing") + ": \u2068" + t.title + "\u2069 \u2014 \u2068" + NV.artistName(t) + "\u2069"; }, 450); }); }
    /* Service worker (sw.js): app shell only, never audio. Registered after load, when the browser is idle, so it never
       competes with the first view. The page is network-first and every other shell file carries a ?v= build hash, so a
       new worker takes over without reloading or interrupting playback. Only on https or localhost. */
    if ("serviceWorker" in navigator && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
      const reg = () => navigator.serviceWorker.register("sw.js", { scope: "./" }).catch((e) => console.warn("sw", e && e.message));
      const later = () => (window.requestIdleCallback ? requestIdleCallback(reg, { timeout: 8000 }) : setTimeout(reg, 3000));
      if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();

} catch (e) { console.error('[NAVA] app', e); (window.__navaFailed = window.__navaFailed || []).push('app'); }
/* ---- module failure notice ---- */
(function () {
  function show() {
    var f = window.__navaFailed; if (!f || !f.length || document.getElementById("nv-fail")) return;
    var d = document.createElement("div"); d.id = "nv-fail"; d.setAttribute("role", "alert");
    d.style.cssText = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;max-width:92vw;background:#1c1a22;color:#f3eee6;border:1px solid #f2a541;border-radius:12px;padding:12px 14px;font:14px/1.4 system-ui,sans-serif;display:flex;gap:12px;align-items:center;box-shadow:0 8px 30px rgba(0,0,0,.5)";
    var t = document.createElement("span"); t.textContent = "Part of NAVA didn’t load (" + f.join(", ") + "). Some features may not work.";
    var b = document.createElement("button"); b.type = "button"; b.textContent = "Reload";
    b.style.cssText = "background:#f2a541;color:#1c1a22;border:0;border-radius:8px;padding:8px 12px;min-height:44px;font:600 14px system-ui,sans-serif";
    b.onclick = function () { location.reload(); };
    d.appendChild(t); d.appendChild(b); document.body.appendChild(d);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show); else setTimeout(show, 0);
})();
