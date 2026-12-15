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
