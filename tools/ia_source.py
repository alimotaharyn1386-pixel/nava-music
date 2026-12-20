"""Internet Archive music for NAVA (2026-12-20, owner-approved sources): the Netlabels collection and the archived
Jamendo albums (collection jamendo-albums), only items whose licenseurl is CC BY, CC BY-SA, CC BY-ND, CC0 or the Public
Domain Mark (ad-safe: commercial use allowed). Audio streams from archive.org (ND files unaltered); covers are not
copied (owner rule: IA art only after a person reviewed it), so these tracks show NAVA's drawn sleeve.

Quality gate (owner's step-3 rules, 2026-12-18): original MP3 at >=128 kbps; 90 s to 8 min (to 15 min for ambient,
classical, drone and other long-form instrumental tags); no remix, cover, DJ mix, live set, podcast, radio show, skit,
intro or outro; nothing political or religious for now; at most 3 tracks per release and 20 per artist; releases ranked by
downloads relative to their own collection with a small weight for newer years. Every track keeps its licence record
(licence, licenceUrl, page, attribution, collection)."""
import json, math, os, re, urllib.parse, urllib.request

LIC = re.compile(r"creativecommons\.org/(?:licenses/(by|by-sa|by-nd)/([\d.]+)|publicdomain/(zero|mark)/([\d.]+))", re.I)
SKIP = re.compile(r"remix|rmx|re-?edit|bootleg|mash-?up|\bcover\b|\bdj[ -]?(set|mix)|\bmix(tape)?\b|\bmixed by\b|live set|\blive (at|in|@)|"
                  r"podcast|radio show|\bshow\b|interview|\bskit\b|\bintro\b|\boutro\b|\binterlude\b|\bsilence\b|\bjingle\b|\bteaser\b|"
                  r"\bsample pack\b|\bpreview\b|\bdemo version\b|type ?beat|\(feat|ft\.|feat\.", re.I)
SENSITIVE = re.compile(r"politic|protest|revolution|propaganda|\bwar\b|nazi|fascis|terror|jihad|islam|muslim|christ|jesus|allah|"
                       r"\bgod\b|\bsatan|\blucifer|\bbible|\bquran|\bkoran|\bchurch\b|\bmosque|\bprayer|\bpray\b|gospel|worship|religio", re.I)
# hard-to-love styles stay out of the general catalogue (owner: the best music; quality and appeal over volume)
HARSH = re.compile(r"\bnoise\b|power electronics|harsh|sound ?art|field ?record|speedcore|splittercore|extratone|"
                   r"\bgrindcore|goregrind|\bdrone\b|dark ?ambient|\bglitch\b|circuit ?bend|\bplunderphonics|\bmusique concr|"
                   r"\bimprov|free ?jazz|\bnoisecore|digital hardcore|\bbreakcore|\bgabber|\bterrorcore|lo-?fi tape|\bsurvey\b|\bsketch|generative|\bgrind\b|\bnintendocore", re.I)
CRUDE = re.compile(r"fuck|shit|cunt|sperm|porn|\bsex|\bslut|whore|\brape|\bkill|murder|suicide|\bgore\b|666|\bcock|\bdick\b|pussy|\bnigg|faggot|\bhitler", re.I)
LONG_OK = re.compile(r"ambient|drone|classical|orchestr|soundscape|meditat|sleep|minimal|post-?rock|field ?record|piano|jazz", re.I)
FA = re.compile(r"[پچژگ]")
IR = re.compile(r"\b(persian|farsi|iran|iranian|tehran|shiraz|isfahan|esfahan|tabriz|kurdish)\b", re.I)

def licence_of(url):
    m = LIC.search(url or "")
    if not m: return None
    if m.group(1):
        code, ver = m.group(1).lower(), m.group(2)
        return {"licence": "CC " + code.upper() + " " + ver, "licenceUrl": url, "nd": code == "by-nd"}
    kind = m.group(3).lower()
    return {"licence": "CC0 " + m.group(4) if kind == "zero" else "Public Domain Mark " + m.group(4), "licenceUrl": url, "nd": False}

def lst(v): return v if isinstance(v, list) else ([x.strip() for x in re.split(r"[;,]", v) if x.strip()] if isinstance(v, str) else [])
def unmoji(s):
    """Cyrillic text stored as cp1251 bytes read as Latin-1 ("Âèêòîð") is restored; anything else stays as it is."""
    if s and re.search(r"[\u00c0-\u00ff]{3}", s) and not re.search(r"[\u0100-\uffff]", s):
        try:
            f = s.encode("latin-1").decode("cp1251")
            if re.search(r"[\u0400-\u04ff]{3}", f): return f
        except Exception: pass
    return s
def clean(s, n): s = re.sub(r"<[^>]+>", " ", str(s or "")); s = re.sub(r"\s+", " ", s).strip(); return unmoji(s)[:n]
COVER_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "covers")
def ia_cover(ident):
    """2026-12-20 (Ali: many tracks had no cover): the release's own art, copied into covers/ia-<item>.jpg (shows in Iran) after a
    person-reviewed contact sheet; tools/ia_cover.py adds new ones. No reviewed copy = drawn sleeve."""
    p = os.path.join(COVER_DIR, "ia-%s.jpg" % re.sub(r"[^A-Za-z0-9_-]", "_", ident))   # same name as tools/ia_cover.py
    return "covers/" + os.path.basename(p) if os.path.exists(p) else None
def slug(x): return re.sub(r"[^\w]+", "-", (x or "").lower(), flags=re.U).strip("-")[:48] or "x"
def year_of(md):
    m = re.match(r"(19[5-9]\d|20[0-4]\d)", str(md.get("year") or md.get("date") or md.get("publicdate") or ""))
    return m.group(1) if m else None

def release_score(item, pool_max):
    d = item.get("downloads") or 0
    s = math.log1p(d) / math.log1p(pool_max or 1)
    y = re.match(r"(20\d\d)", str(item.get("date") or item.get("publicdate") or ""))
    if y: s += 0.08 * max(0, min(1, (int(y.group(1)) - 2008) / 18))   # newer weighs a little; quality weighs far more
    return s

def tracks_of(item, meta, label, via):
    md = (meta or {}).get("metadata") or {}
    lic = licence_of(md.get("licenseurl") or item.get("licenseurl"))
    if not lic: return []
    ident = item["identifier"]
    subjects = lst(md.get("subject"))
    blob = " ".join([str(md.get("title") or ""), " ".join(subjects), str(md.get("creator") or "")])
    if CRUDE.search(blob) or SENSITIVE.search(blob) or SKIP.search(str(md.get("title") or "")) or HARSH.search(blob): return []
    if subjects and all(re.fullmatch(r"(?i)experimental|netaudio|netlabel|music|archive|free|cc|creative ?commons|mp3|ep|album|single|\d+", x) or x.lower() in blob.lower()[:0] for x in subjects[:6]): pass
    creator = clean(lst(md.get("creator"))[0] if lst(md.get("creator")) else md.get("creator"), 80)
    album_title = clean(md.get("title"), 120)
    long_ok = bool(LONG_OK.search(blob))
    out = []
    files = [f for f in (meta.get("files") or []) if f.get("source") == "original" and "mp3" in (f.get("format") or "").lower() and f.get("name", "").lower().endswith(".mp3")]
    files.sort(key=lambda f: (int(re.match(r"\d+", str(f.get("track") or "999")).group(0)) if re.match(r"\d+", str(f.get("track") or "")) else 999, f.get("name")))
    for f in files:
        try: length, size = float(f.get("length") or 0), int(f.get("size") or 0)
        except ValueError: continue
        if length < 90 or length > (900 if long_ok else 480): continue
        if size * 8 / length < 128000: continue                      # >=128 kbps
        title = clean(f.get("title") or re.sub(r"\.mp3$", "", f["name"], flags=re.I).replace("_", " "), 120)
        title = re.sub(r"^\s*\d{1,3}(?:[\s._]+|\s*[-)]\s*)(?=\D)", "", title).strip() or title
        if not f.get("title"): continue                               # clean metadata: the file carries its own title
        if not title or SKIP.search(title) or SENSITIVE.search(title) or CRUDE.search(title + " " + album_title): continue
        if re.search(r"\d{6,}|_|-_-|^[a-z]{2,6}\d{2,4}[-_ ]|^track ?\d+$|^untitled", title, re.I): continue
        if re.fullmatch(r"\d{1,2}|[\d._-]*\s[\d\s._-]*|[-–]\s*[\d.,]+", title.strip()): continue      # a number is not a title
        artist = clean(f.get("artist") or creator, 80) or "Unknown artist"
        if re.search(r"various|v\.?a\.?$|compilation", artist, re.I) and creator and not re.search(r"various", creator, re.I): artist = creator
        if re.search(r"^various|^v\.?a\.?$", artist, re.I): continue      # an artist must be named
        title = re.sub(r"^\s*" + re.escape(artist) + r"\s*[-\u2013\u2014:]\s*", "", title, flags=re.I).strip() or title
        tags = [s for s in subjects if 1 < len(s) < 40][:5]
        if f.get("genre"): tags = [clean(f["genre"], 40)] + tags
        page = "https://archive.org/details/" + ident
        t = {
            "id": "ia-" + slug(ident)[:40] + "-" + slug(f["name"])[:30],
            "title": title, "cat": None, "source": "Internet Archive", "via": via,
            "artist": {"id": "x-" + slug(artist), "name": artist, "img": None, "bio": "", "page": page, "verified": False},
            "cover": ia_cover(ident), "src": "https://archive.org/download/" + urllib.parse.quote(ident) + "/" + urllib.parse.quote(f["name"]),
            "page": page + "/" + urllib.parse.quote(f["name"]),
            "licence": lic["licence"], "licenceUrl": lic["licenceUrl"], "nd": lic["nd"], "nc": False,
            "attribution": f'"{title}" by {artist}, {lic["licence"]}, via Internet Archive ({label})',
            "collection": label, "genre": "", "tags": tags, "mood": None, "text": "",   # the release notes stay on the source page (they repeat per track)
            "dur": round(length), "year": year_of(md), "plays": item.get("downloads") or 0,
            "album": {"id": "al-ia-" + slug(ident)[:40], "title": album_title, "page": page} if album_title else None,
            "persianHint": bool(FA.search(title + artist + album_title) or IR.search(blob)),
            "kbps": round(size * 8 / length / 1000),
        }
        out.append(t)
        if len(out) >= 3: break
    return out

def select(listing, metas, label, via, want, per_artist=20, taken_artists=None):
    """rank releases, take passing tracks until `want`, with the per-artist cap counted across the whole catalogue."""
    pool_max = max((x.get("downloads") or 0) for x in listing) if listing else 1
    ranked = sorted(listing, key=lambda x: -release_score(x, pool_max))
    per = dict(taken_artists or {}); out = []
    for it in ranked:
        m = metas.get(it["identifier"])
        if not m or "files" not in m: continue
        for t in tracks_of(it, m, label, via):
            a = t["artist"]["id"]
            if per.get(a, 0) >= per_artist: continue
            per[a] = per.get(a, 0) + 1; out.append(t)
        if len(out) >= want: break
    return out[:want]

def scrape(q, fields="identifier,creator,title,downloads,licenseurl,date,publicdate", sort=None, limit=None):
    items, cur = [], None
    while True:
        p = {"q": q, "fields": fields, "count": "10000" if not limit else str(max(100, min(10000, limit)))}
        if sort: p["sorts"] = sort
        if cur: p["cursor"] = cur
        req = urllib.request.Request("https://archive.org/services/search/v1/scrape?" + urllib.parse.urlencode(p), headers={"User-Agent": "NAVA-catalog/1.0"})
        d = json.load(urllib.request.urlopen(req, timeout=120))
        items += d.get("items") or []; cur = d.get("cursor")
        if not cur or (limit and len(items) >= limit): break
    return [x for x in items if licence_of(str(x.get("licenseurl") or ""))]

def metadata(ident):
    req = urllib.request.Request("https://archive.org/metadata/" + urllib.parse.quote(ident), headers={"User-Agent": "NAVA-catalog/1.0"})
    m = json.load(urllib.request.urlopen(req, timeout=40))
    return {"metadata": m.get("metadata") or {}, "files": [f for f in m.get("files") or [] if f.get("name", "").lower().endswith(".mp3")]}
