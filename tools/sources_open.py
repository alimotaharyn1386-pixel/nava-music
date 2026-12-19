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

def ia_grow(taken_artists, per_run_items=int(os.environ.get("IA_ITEMS_PER_RUN", "150"))):
    """read the next releases (by downloads) not read before, from both collections, and return the passing tracks."""
    st = _state(); read = set(st.get("read") or [])
    out = []
    for coll, label, via in (("netlabels", "Netlabels", "Internet Archive netlabels"), ("jamendo-albums", "Jamendo albums (archived)", "Internet Archive copy of Jamendo")):
        try:
            listing = IA.scrape(f"collection:{coll} AND mediatype:audio", limit=None)
        except Exception as e:
            print("IA listing failed", coll, e, file=sys.stderr); continue
        todo = [x for x in sorted(listing, key=lambda x: -(x.get("downloads") or 0)) if x["identifier"] not in read][:per_run_items]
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
