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
