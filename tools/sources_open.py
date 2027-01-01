"""Owner-approved open sources added 2026-12-20 (step 7 of the automatic-music plan). Run by tools/fetch_catalog.py
every 6 hours, so the catalogue keeps growing on its own, always through the same quality gate:
  - Audius: trending tracks across genres whose own licence field allows commercial use (CC BY, CC BY-SA, CC BY-ND);
    "All rights reserved", NC, gated or unlisted tracks are skipped.
  - Internet Archive: Netlabels and the archived Jamendo albums (tools/ia_source.py). Each run reads the next releases
    in download order that it has not read before (data/ia-state.json), plus new Netlabels uploads, and keeps what passes.
Nothing here ever lowers the bar to reach a number (owner, step 3 #12)."""
import json, os, re, sys, urllib.parse, urllib.request, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import ia_source as IA

UA = {"User-Agent": "NAVA-catalog/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"}
# which Internet Archive releases were already read: kept in data/catalog-report.json ("iaRead"), a file the catalogue
# workflow commits (the workflow itself cannot be edited with this repo's token)
REPORT = os.path.join(HERE, "..", "data", "catalog-report.json")
AU_GENRES = ["Electronic", "Rock", "Metal", "Alternative", "Hip-Hop/Rap", "Punk", "Folk", "Pop", "Ambient", "Soundtrack", "World",
             "Jazz", "Acoustic", "Funk", "R&B/Soul", "Classical", "Reggae", "Country", "Blues", "Latin", "Lo-Fi", "Dancehall",
             "Techno", "Trap", "House", "Tech House", "Deep House", "Disco", "Electro", "Drum & Bass", "Dubstep", "Downtempo",
             "Trance", "Future Bass", "Tropical House", "Hyperpop", "Jungle", "Progressive House", "Glitch Hop"]
AU_OPEN = re.compile(r"\bCC BY(-SA|-ND)?$|^Public Domain|CC0", re.I)

def _get(url, timeout=40):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout))
    except Exception: return None

def audius_open(bad, own_work, working_image, clean, app="NAVA"):
    seen = {}
    def q(a):
        g, t = a
        return (_get("https://api.audius.co/v1/tracks/trending?" + urllib.parse.urlencode({"app_name": app, "genre": g, "time": t, "limit": 100})) or {}).get("data") or []
    with cf.ThreadPoolExecutor(8) as ex:
        for d in ex.map(q, [(g, t) for g in AU_GENRES for t in ("allTime", "month", "week")]):
            for x in d: seen[x["id"]] = x
    out, per = [], {}
    for t in seen.values():
        lic = t.get("license") or ""
        if not AU_OPEN.search(lic) or "NonCommercial" in lic: continue
        if not t.get("is_streamable") or t.get("is_stream_gated") or t.get("is_unlisted") or t.get("is_download_gated"): continue
        g = t.get("genre") or ""; d = t.get("duration") or 0
        if g in ("Podcasts", "Audiobooks", "Spoken Word", "Comedy", "Kids", "Devotional"): continue
        if d < 90 or d > (900 if g in ("Ambient", "Classical", "Soundtrack") else 480): continue
        if t.get("remix_of") and (t["remix_of"].get("tracks") or []): continue
        if bad.search(t.get("title", "")) or IA.SKIP.search(t.get("title", "")) or IA.CRUDE.search(t.get("title", "")) or IA.SENSITIVE.search(t.get("title", "")): continue
        u = t["user"]
        if not own_work(t, u): continue
        if per.get(u["id"], 0) >= 20: continue
        art = working_image(t.get("artwork"))
        if not art: continue
        per[u["id"]] = per.get(u["id"], 0) + 1
        m = re.search(r"(CC BY(?:-SA|-ND)?|CC0)", lic)
        code = (m.group(1) if m else "CC BY").split()[-1].lower().replace("cc0", "zero")
        lurl = "https://creativecommons.org/publicdomain/zero/1.0/" if code == "zero" else f"https://creativecommons.org/licenses/{code}/4.0/"
        out.append({
            "id": "au-" + t["id"], "title": clean(t["title"], 120), "cat": None, "source": "Audius",
            "artist": {"id": "au-" + u["id"], "name": clean(u["name"], 80), "img": working_image(u.get("profile_picture")) or art,
                       "bio": clean(u.get("bio"), 500), "page": "https://audius.co/" + u["handle"], "verified": bool(u.get("is_verified"))},
            "cover": art, "src": f"https://api.audius.co/v1/tracks/{t['id']}/stream?app_name={app}", "page": "https://audius.co" + t["permalink"],
            "licence": "CC0 1.0" if code == "zero" else "CC " + code.upper(), "licenceSource": lic, "licenceUrl": lurl, "nd": code == "by-nd", "nc": False,
            "attribution": f'"{clean(t["title"], 120)}" by {clean(u["name"], 80)}, {"CC0" if code == "zero" else "CC " + code.upper()}, via Audius',
            "genre": g, "mood": t.get("mood"), "text": clean(t.get("description"), 400), "dur": d,
            "year": (t.get("release_date") or t.get("created_at") or "")[:4] or None, "plays": t.get("play_count") or 0, "album": None,
        })
    return out

def _state():
    try: return {"read": json.load(open(REPORT, encoding="utf-8")).get("iaRead") or []}
    except Exception: return {"read": []}
IA_READ = None   # set by ia_grow, written into the report by fetch_catalog.write

# 2027-01-01 (Ali: root out the growth of instrumentals): two thirds of each run's releases come from items whose own
# subject tags point to songs (rock, pop, folk, rap, singer ...); Netlabels and archived Jamendo are otherwise mostly
# instrumental electronic music. tools/gate.py still listens to every track before it reaches the site. Fewer releases
# per run (150 -> 60 per collection) so the musical-quality check keeps up with what comes in.
VOCAL_SUBJECTS = "subject:(vocal OR vocals OR singer OR songwriter OR singing OR song OR songs OR rap OR \"hip hop\" OR indie OR pop OR rock OR folk OR punk OR soul OR acoustic OR chanson OR ballad)"

def ia_grow(taken_artists, per_run_items=int(os.environ.get("IA_ITEMS_PER_RUN", "60"))):
    """read the next releases (by downloads) not read before, from both collections, and return the passing tracks."""
    st = _state(); read = set(st.get("read") or [])
    out = []
    for coll, label, via in (("netlabels", "Netlabels", "Internet Archive netlabels"), ("jamendo-albums", "Jamendo albums (archived)", "Internet Archive copy of Jamendo")):
        try:
            listing = IA.scrape(f"collection:{coll} AND mediatype:audio", limit=None)
        except Exception as e:
            print("IA listing failed", coll, e, file=sys.stderr); continue
        try:
            songs = IA.scrape(f"collection:{coll} AND mediatype:audio AND {VOCAL_SUBJECTS}", limit=None)
        except Exception as e:
            print("IA song listing failed", coll, e, file=sys.stderr); songs = []
        by_dl = lambda L: [x for x in sorted(L, key=lambda x: -(x.get("downloads") or 0)) if x["identifier"] not in read]
        todo = by_dl(songs)[: per_run_items * 2 // 3]
        ids = {x["identifier"] for x in todo}
        todo += [x for x in by_dl(listing) if x["identifier"] not in ids][: per_run_items - len(todo)]
        metas = {}
        def one(x):
            try: return x["identifier"], IA.metadata(x["identifier"])
            except Exception: return x["identifier"], None
        with cf.ThreadPoolExecutor(12) as ex:
            for i, m in ex.map(one, todo):
                if m: metas[i] = m; read.add(i)
        got = IA.select(todo, metas, label, via, want=10 ** 6, per_artist=12, taken_artists=taken_artists)
        for t in got: taken_artists[t["artist"]["id"]] = taken_artists.get(t["artist"]["id"], 0) + 1
        out += got
        print(f"IA {coll}: read {len(metas)} releases, {len(got)} tracks passed")
    global IA_READ
    IA_READ = sorted(read)
    return out

# ---------------- curated Internet Archive releases (2026-12-26) ----------------
# Owner decision 2026-12-26 (Ali: "check it fits our approach and do it"), from the weekly source report of 2026-12-25:
#  1. Mortaz / Mortaz Band (Karaj, Iran): their own uploads, CC BY-SA 4.0 / CC BY 4.0 / CC0 on each item page.
#     The 2025 "remastered" upload repeats the official album and is left out.
#  2. Library of Congress National Jukebox 78 rpm discs in Arabic and Turkish (1917-1921), Public Domain Mark on each
#     item ("statutory protection ended per Music Modernization Act, 17 U.S.C. sec. 1401"). Historic recordings: they go
#     on their own "Early recordings" shelf (cat "historic") and never into mood playlists or the main shelves.
#  ende.app (3) was declined: its own rules forbid unaltered use in streaming services.
CURATED_IA = ["mortaz-back-to-the-nature-official-album-cc-by-sa-4.0", "isolation_202606", "fading-colors-ep-mortaz-2026", "dawn-of-darkness_202607"]
LOC_Q = "identifier:loc-jukebox-* AND (language:arabic OR language:ara OR language:turkish OR language:tur)"

def _curated_track(ident, md, f, cat, via, label):
    lic = IA.licence_of(md.get("licenseurl"))
    if not lic: return None
    try: length = float(f.get("length") or 0)
    except ValueError: return None
    if length < 60 or length > 900: return None
    cr = md.get("creator"); cr = cr if isinstance(cr, list) else [cr] if cr else []
    creator = IA.clean(cr[0] if cr else "", 80) or "Unknown artist"
    if cat == "historic":
        title = IA.clean(md.get("title"), 120)
        if "," in creator: creator = " ".join(reversed([x.strip() for x in creator.split(",", 1)])).title()   # "wardiny, louis" -> "Louis Wardiny"
    else:
        title = IA.clean(f.get("title") or re.sub(r"\.mp3$", "", f["name"], flags=re.I), 120)
        title = re.sub(r"^\s*\d{1,3}\s*[._)-]?\s*", "", title).strip() or title
        title = re.sub(r"\.mp3$", "", title, flags=re.I).strip()
    album_title = IA.clean(md.get("title"), 120)
    page = "https://archive.org/details/" + ident
    yr = IA.year_of(md) or (str(md.get("date") or "")[:4] if re.match(r"1[89]\d\d|20\d\d", str(md.get("date") or "")) else None)
    return {"id": "ia-" + IA.slug(ident)[:40] + "-" + IA.slug(f["name"])[:30], "title": title, "cat": cat, "source": "Internet Archive", "via": via,
            "artist": {"id": "x-" + IA.slug(creator), "name": creator, "img": None, "bio": "", "page": page, "verified": False},
            "cover": None, "src": "https://archive.org/download/" + urllib.parse.quote(ident) + "/" + urllib.parse.quote(f["name"]),
            "page": page, "licence": lic["licence"], "licenceUrl": lic["licenceUrl"], "nd": lic["nd"], "nc": False,
            "attribution": f'"{title}" by {creator}, {lic["licence"]}, via Internet Archive ({label})',
            "collection": label, "genre": "Post-Rock" if cat != "historic" else "World", "tags": IA.lst(md.get("subject"))[:5], "mood": None, "text": "",
            "dur": round(length), "year": yr, "plays": 0, "persianHint": cat != "historic",
            "album": {"id": "al-ia-" + IA.slug(ident)[:40], "title": album_title, "page": page} if cat != "historic" else None}

def ia_curated():
    """the curated releases above, every track of each (Mortaz on the Persian shelf, LoC 78s on the historic shelf)"""
    jobs = [(i, "persian", "Internet Archive (artist upload)", "Mortaz") for i in CURATED_IA]
    try: jobs += [(x["identifier"], "historic", "Library of Congress National Jukebox via Internet Archive", "National Jukebox") for x in IA.scrape(LOC_Q, limit=None)]
    except Exception as e: print("LoC listing failed:", e, file=sys.stderr)
    def one(job):
        ident, cat, via, label = job
        try: m = IA.metadata(ident)
        except Exception: return []
        md = (m or {}).get("metadata") or {}
        files = [f for f in (m.get("files") or []) if f.get("name", "").lower().endswith(".mp3") and f.get("source", "original") in ("original", "derivative")]
        orig = [f for f in files if f.get("source") == "original"] or files
        if cat == "historic": orig = orig[:1]
        out = [t for t in (_curated_track(ident, md, f, cat, via, label) for f in sorted(orig, key=lambda f: f["name"])) if t]
        return out
    out = []
    with cf.ThreadPoolExecutor(12) as ex:
        for got in ex.map(one, jobs): out += got
    print("IA curated:", len(out), "tracks", file=sys.stderr)
    return out
