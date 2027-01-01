#!/usr/bin/env python3
"""NAVA open catalogue: fetch tracks with source metadata (title, artist, cover, licence, page, text)
from Audius (official API, streaming in-platform), Openverse (Jamendo CC) and Internet Archive (CC/PD),
check licences, and write data/catalog.js. Run weekly by .github/workflows/catalog.yml.
Stdlib only. Nothing is downloaded or re-hosted: audio streams from the source."""
import json, re, sys, time, urllib.parse, urllib.request, os, datetime, hashlib

APP = "NAVA"
UA = {"User-Agent": "NAVA-catalog/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "catalog.js")
PER_SHELF = 60
# data/catalog.js loads before the first screen; past this size the catalogue must be split into pages first
CATALOG_MAX = int(os.environ.get("CATALOG_MAX", "12000"))   # 2026-12-26: paged catalogue (tools/catio.py), owner approved 2026-12-26

# NAVA's own audio mirrors (nava-audio-1, -2, ...): shards.json lists every shard, each shard's manifest.json lists its
# files with the source's own metadata (title, artist, album, licence, attribution, source page).
SHARDS = os.environ.get("NAVA_SHARDS", "https://alimotaharyn1386-pixel.github.io/nava-audio-1/shards.json")
SHARD_SOURCE = {"internetarchive": "Internet Archive", "incompetech": "Incompetech", "ccmixter": "ccMixter", "wikimedia": "Wikimedia Commons"}
# sources that never go into the catalogue, whatever a manifest says (rights unclear or terms forbid it)
NEVER = {"fma", "soundcloud", "pixabay", "udio", "freesound"}

# Words that point to someone else's song (remix/cover/leak of a famous artist): skipped, rights unclear.
BAD = re.compile(r"remix|ریمیکس|cover|کاور|bootleg|leak|mashup|type ?beat|\(feat|ft\.|full album|unreleased|official (audio|video)|" 
                 r"tataloo|tatalu|yas\b|hichkas|hichkas|sorena|reza pishro|pishro|shayea|zedbazi|sepehr khalse|justina|roody|amir tataloo|ho3ein|bahram|"
                 r"shajarian|googoosh|ebi\b|dariush|moein|hayedeh|chavoshi|homayoun|sirvan|mohsen yeganeh|ehaam|xaniar|tohi|"
                 r"eminem|drake|kendrick|travis scott|kanye|tupac|2pac", re.I)

# 2026-12-31 (Ali): religious mourning chants (nowheh) and prayer recitations (doa) are kept out; other religious or political songs may stay.
# whatever their source; checked on every track every run (earlier tracks too).
CONTENT_BAD = re.compile(r"نوحه|(?<![a-z])(noha|nauha|nohe|nohay)(?![a-z])|دعای ?(کمیل|ندبه|توسل|عهد|فرج|سمات|جوشن|ابوحمزه|عرفه)|"
                         r"(?<![a-z])du'?a'?[\s\-]*(e[\s\-]*)?(kumail|kumayl|nudba|tawassul|ahad|faraj|simat|jawshan|arafa)(?![a-z])", re.I)

def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception as e:
            if i == tries - 1:
                print("WARN", url[:120], e, file=sys.stderr); return None
            time.sleep(2 + 3 * i)

def clean(s, n=400):
    s = re.sub(r"<[^>]+>", " ", str(s or ""))
    s = re.sub(r"\s+", " ", s).strip()
    return s[:n]

def cc_label(code, ver):
    code = (code or "").lower()
    if code in ("cc0", "pdm"): return "CC0" if code == "cc0" else "Public domain"
    return ("CC " + code.upper() + (" " + ver if ver else "")).strip()

FA = re.compile(r"[پچژگ]|[\u0600-\u06FF].*[یک]")  # Persian-specific letters, not just Arabic script
IR = re.compile(r"farsi|persian|iran|tehran|shiraz|isfahan|esfahan|mashhad|tabriz|karaj|ahvaz|kurdish|ایران|فارسی", re.I)
AGG = re.compile(r"newest|oldest|best of|top ?\d|hits|collection|archive|playlist|music ?(world|land|box)|songs?$|موزیک|آهنگ|بهترین", re.I)
RIP = re.compile(r"\b(320|128|256)\b|kbps|mp3|اجرای|اجراي|آهنگ زیبا|ورژن|نسخه|ft\b|feat|فیت|\(.*-.*\)", re.I)
def norm(x): return re.sub(r"[^a-z0-9\u0600-\u06FF]+", "", (x or "").lower())
def persian(t, u):
    """The track must be Persian: Persian script in the title or the artist's profile, or an Iranian keyword in the artist's name, handle, bio or location."""
    who = " ".join(str(v or "") for v in (u.get("name"), u.get("handle"), u.get("bio"), u.get("location")))
    return bool(FA.search(t.get("title") or "") or FA.search(who) or IR.search(who) or (IR.search(t.get("title") or "") and FA.search(str(t.get("tags") or ""))))
def own_work(t, u):
    """Skip fan uploads: 'Artist - Song' titles whose artist is not the uploader, and aggregator accounts."""
    if AGG.search(u.get("name") or "") or AGG.search(u.get("handle") or ""): return False
    if re.search(r"remix|ریمیکس|هوش مصنوعی|\bai music\b|\bsuno\b|\budio\b", " ".join(str(v or "") for v in (u.get("name"), u.get("bio"))), re.I): return False
    if (t.get("genre") or "") in ("Podcasts", "Audiobooks", "Spoken Word", "Comedy"): return False
    title = t.get("title") or ""
    if RIP.search(title) or title.count("-") >= 3: return False
    m = re.match(r"\s*([^\-–—]{2,40})\s[-–—]\s", t.get("title") or "")
    if m:
        a = norm(m.group(1)); me = {norm(u.get("name")), norm(u.get("handle"))}
        if a and not any(a in x or x in a for x in me if x): return False
    return True

import functools
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
@functools.lru_cache(maxsize=None)
def alive(url):
    if (url or "").startswith("covers/"): return os.path.exists(os.path.join(ROOT, url))   # a cover mirrored in this repo
    try:
        # the site loads covers in CORS mode (it reads their colours), and some Audius nodes answer such requests
        # with 503 while plain ones get 200: check the way the browser asks
        req = urllib.request.Request(url, headers={**UA, "Range": "bytes=0-0", "Origin": "https://alimotaharyn1386-pixel.github.io"})
        with urllib.request.urlopen(req, timeout=8) as r: return r.status in (200, 206) and r.headers.get_content_maintype() == "image"
    except Exception: return False
def working_image(art):
    """Audius serves art from many content nodes; take the first one that answers (the main URL, then its mirrors)."""
    if not art: return None
    main = art.get("480x480") or art.get("640x") or art.get("1000x1000")
    if not main: return None
    if alive(main): return main
    path = "/" + main.split("/", 3)[3]
    for m in art.get("mirrors") or []:
        u = m.rstrip("/") + path
        if alive(u): return u
    return None

# ---------------- Audius ----------------
def audius(queries, want_rap, cat):
    seen, out = set(), []
    for q in queries:
        d = get("https://api.audius.co/v1/tracks/search?" + urllib.parse.urlencode({"query": q, "app_name": APP, "limit": 50}))
        for t in (d or {}).get("data", []):
            if t["id"] in seen or not t.get("is_streamable") or t.get("is_stream_gated") or t.get("is_unlisted"): continue
            if not (t.get("artwork") or {}).get("480x480"): continue  # every cover must be a real image from the source
            g = t.get("genre") or ""
            if want_rap != (g in ("Hip-Hop/Rap", "Trap", "Hip-Hop")): continue
            if (t.get("duration") or 0) < 60 or (t.get("duration") or 0) > 900: continue
            if t.get("remix_of") and (t["remix_of"].get("tracks") or []): continue
            if BAD.search(t.get("title", "")) or BAD.search(t.get("orig_filename") or ""): continue
            u = t["user"]
            if not persian(t, u) or not own_work(t, u): continue
            art = working_image(t.get("artwork"))
            if not art: continue
            seen.add(t["id"])
            pic = working_image(u.get("profile_picture")) or art
            out.append({
                "id": "au-" + t["id"], "title": clean(t["title"], 120), "cat": cat, "source": "Audius",
                "artist": {"id": "au-" + u["id"], "name": clean(u["name"], 80), "img": pic, "bio": clean(u.get("bio"), 500),
                           "page": "https://audius.co/" + u["handle"], "verified": bool(u.get("is_verified"))},
                "cover": art, "src": f"https://api.audius.co/v1/tracks/{t['id']}/stream?app_name={APP}",
                "page": "https://audius.co" + t["permalink"], "licence": t.get("license") or "Audius terms", "licenceUrl": "https://audius.co/legal/terms-of-use",
                "genre": g, "mood": t.get("mood"), "text": clean(t.get("description"), 600), "dur": t.get("duration"),
                "year": (t.get("release_date") or t.get("created_at") or "")[:4] or None,
                "plays": t.get("play_count") or 0,
                "album": ({"id": "au-al-" + str(t["album_backlink"].get("playlist_id")), "title": clean(t["album_backlink"].get("playlist_name"), 120),
                           "page": "https://audius.co" + (t["album_backlink"].get("permalink") or "")} if isinstance(t.get("album_backlink"), dict) and t["album_backlink"].get("playlist_id") else None),
            })
    out.sort(key=lambda x: (not x["artist"]["verified"], -x["plays"]))
    # at most 3 tracks per artist so one uploader does not fill the shelf
    per, res = {}, []
    for x in out:
        a = x["artist"]["id"]; per[a] = per.get(a, 0) + 1
        if per[a] <= 6: res.append(x)
    return res[:PER_SHELF]

# ---------------- Audius, Persian, wide (2026-12-24) ----------------
# Owner decision 2026-12-24 (Ali): Persian music grows to 500 tracks through Audius under the Audius Open Music License
# (2 Jul 2025, https://openaudiofoundation.org/open-music-license.pdf). OML 1.2 licenses Music Players to stream any
# Audius track, whatever licence the artist set (1.3/1.4 only bind non-Music Players); commercial use needs 1.5
# attribution: the artist, a copyright notice, a notice of the OML and a link to the track. Streaming only: such a track
# is never copied (tools/mirror_audio.py copies CC tracks only) and carries vpn (Audius answers 403 from Iran).
OML_URL = "https://openaudiofoundation.org/open-music-license.pdf"
AU_CC = re.compile(r"(CC BY(?:-SA|-ND)?|CC0)\b")
PERSIAN_MAX = int(os.environ.get("PERSIAN_MAX", "700"))
FA_RAP_Q = ["rap farsi", "persian rap", "رپ فارسی", "رپ", "farsi rap", "iranian rap", "persian hip hop", "persian trap", "tehran rap", "رپفا", "هیپ هاپ", "persian drill", "farsi trap", "رپ ایرانی", "ترپ", "دیس", "freestyle farsi", "underground persian", "رپ زیرزمینی", "بیت", "shiraz rap", "mashhad rap", "karaj rap", "tabriz rap", "isfahan rap", "ahvaz rap"]
FA_MUSIC_Q = ["persian", "farsi", "iranian", "موسیقی ایرانی", "persian pop", "persian music", "ایرانی", "سنتی", "tar setar", "santoor", "persian instrumental", "iranian music", "آهنگ جدید", "پاپ", "persian electronic", "persian indie", "tehran", "سه تار", "تار", "کمانچه", "سنتور", "دف", "موسیقی سنتی", "پاپ ایرانی", "آهنگ", "عاشقانه", "ترانه", "دلتنگی", "عشق", "غمگین", "شاد", "بی کلام", "persian rock", "persian folk", "kurdish", "lori", "gilaki", "mazandarani", "persian jazz", "persian lofi", "شب", "باران", "دل", "تنهایی"]
FA_ANY = re.compile(r"[\u0600-\u06FF]")
FA_SKIP = re.compile(r"مداح|نوحه|روضه|سخنران|پادکست|podcast|lecture|sermon|quran|قرآن|دعا|زیارت|محرم|هیئت|هیات|منبر|رسولی|دستغیب|dastg[h]?[ae][iy]b|\.nft\b|ethnic music|streamer", re.I)
def oml_fields(t_licence):
    """licence fields for an Audius track: its own CC licence when it has one, else the Audius Open Music License"""
    m = AU_CC.search(t_licence or "")
    if m and "NonCommercial" not in (t_licence or ""):
        code = m.group(1).split()[-1].lower().replace("cc0", "zero")
        return {"licence": "CC0 1.0" if code == "zero" else "CC " + code.upper(), "licenceUrl": "https://creativecommons.org/publicdomain/zero/1.0/" if code == "zero" else f"https://creativecommons.org/licenses/{code}/4.0/", "nd": code == "by-nd"}
    return {"licence": "Audius Open Music License", "licenceUrl": OML_URL, "licenceKind": "restricted"}
def oml_label(t):
    """every Audius track in the catalogue carries the OML 1.5 notice (artist, copyright, OML, link)"""
    if t.get("source") != "Audius": return
    if not t.get("licenceSource") and t.get("licence") and not t["licence"].startswith(("CC", "Audius Open")): t["licenceSource"] = t["licence"]
    if not str(t.get("licence") or "").startswith("CC"):
        t.update(oml_fields(t.get("licenceSource") or t.get("licence")))
    a = t["artist"]["name"]
    t["attribution"] = f'"{t["title"]}" by {a}. © {a}. ' + (f'{t["licence"]}, via Audius.' if t["licence"].startswith("CC") else "Streamed from Audius under the Audius Open Music License.") + f' {t.get("page") or ""}'.rstrip()

def audius_persian():
    """Persian rap and Persian music from Audius: many searches with paging, then the catalogues of the Persian artists
    found. Same checks as audius() (Persian, the uploader's own work, no remix/cover/fan upload, real artwork, 1-15 min),
    at most 25 tracks per artist (shelves still show at most 2 per artist), best known first. Returns up to PERSIAN_MAX tracks."""
    from concurrent.futures import ThreadPoolExecutor
    try: prev_fa = {t["artist"]["id"] for t in read_prev()["tracks"] if t.get("cat") in ("persian", "persian-rap")}
    except Exception: prev_fa = set()
    def search(q):
        out = []
        for off in (0, 100):
            d = get("https://api.audius.co/v1/tracks/search?" + urllib.parse.urlencode({"query": q, "app_name": APP, "limit": 100, "offset": off}), tries=2)
            lst = (d or {}).get("data") or []; out += lst
            if len(lst) < 100: break
        return out
    raw = {}
    with ThreadPoolExecutor(8) as ex:
        for lst in ex.map(search, FA_RAP_Q + FA_MUSIC_Q):
            for t in lst: raw[t["id"]] = t
    users = {}
    for t in raw.values():
        u = t.get("user") or {}
        if u.get("id") and persian(t, u) and own_work(t, u): users[u["id"]] = u
    def by_user(uid):
        d = get(f"https://api.audius.co/v1/users/{uid}/tracks?" + urllib.parse.urlencode({"app_name": APP, "limit": 100, "sort": "plays"}), tries=2)
        return (d or {}).get("data") or []
    with ThreadPoolExecutor(8) as ex:
        for lst in ex.map(by_user, list(users)[:250]):
            for t in lst: raw.setdefault(t["id"], t)
    out = []
    for t in raw.values():
        if not t.get("is_streamable") or t.get("is_stream_gated") or t.get("is_unlisted") or t.get("is_delete"): continue
        if not (t.get("artwork") or {}).get("480x480"): continue
        if (t.get("duration") or 0) < 60 or (t.get("duration") or 0) > 900: continue
        if t.get("remix_of") and (t["remix_of"].get("tracks") or []): continue
        if BAD.search(t.get("title", "")) or BAD.search(t.get("orig_filename") or ""): continue
        if (t.get("genre") or "") in ("Podcasts", "Audiobooks", "Spoken Word", "Comedy", "Kids", "Devotional"): continue
        u = t["user"]
        if not persian(t, u) or not own_work(t, u): continue
        blob = " ".join(str(v or "") for v in (t.get("title"), t.get("description"), u.get("name"), u.get("handle"), u.get("bio")))
        if FA_SKIP.search(blob): continue   # religious recitation, lectures, podcasts, re-upload accounts (owner rule: no political/religious)
        # Persian music, not just a Persian-speaking uploader: Persian script or an Iranian word in the title or the artist's
        # name, or an artist NAVA already lists on its Persian shelves
        if not (FA_ANY.search(t.get("title") or "") or FA_ANY.search(u.get("name") or "") or IR.search((t.get("title") or "") + " " + (u.get("name") or "")) or "au-" + u["id"] in prev_fa): continue
        out.append(t)
    out.sort(key=lambda t: (not t["user"].get("is_verified"), -(t.get("play_count") or 0)))
    per, res = {}, []
    for t in out:
        uid = t["user"]["id"]; per[uid] = per.get(uid, 0) + 1
        if per[uid] > 25: continue
        art = working_image(t.get("artwork"))
        if not art: continue
        u = t["user"]; g = t.get("genre") or ""
        x = {"id": "au-" + t["id"], "title": clean(t["title"], 120), "cat": "persian-rap" if g in ("Hip-Hop/Rap", "Trap", "Hip-Hop") else "persian", "source": "Audius",
             "artist": {"id": "au-" + u["id"], "name": clean(u["name"], 80), "img": working_image(u.get("profile_picture")) or art, "bio": clean(u.get("bio"), 500),
                        "page": "https://audius.co/" + u["handle"], "verified": bool(u.get("is_verified"))},
             "cover": art, "src": f"https://api.audius.co/v1/tracks/{t['id']}/stream?app_name={APP}", "page": "https://audius.co" + t["permalink"],
             "licenceSource": t.get("license") or "none", "genre": g, "mood": t.get("mood"), "text": clean(t.get("description"), 600), "dur": t.get("duration"),
             "year": (t.get("release_date") or t.get("created_at") or "")[:4] or None, "plays": t.get("play_count") or 0,
             "album": ({"id": "au-al-" + str(t["album_backlink"].get("playlist_id")), "title": clean(t["album_backlink"].get("playlist_name"), 120),
                        "page": "https://audius.co" + (t["album_backlink"].get("permalink") or "")} if isinstance(t.get("album_backlink"), dict) and t["album_backlink"].get("playlist_id") else None)}
        x.update(oml_fields(t.get("license")))
        oml_label(x)
        res.append(x)
        if len(res) >= PERSIAN_MAX: break
    print("audius persian:", len(raw), "seen,", len(users), "artists,", len(res), "kept", file=sys.stderr)
    return res

# ---------------- Openverse (Jamendo, CC) ----------------
OK_LIC = {"by", "by-sa", "by-nc", "by-nc-sa", "by-nd", "by-nc-nd", "cc0", "pdm"}
def openverse(q, cat, genre_label):
    out, res = [], []
    for page in (1, 2, 3):  # anonymous Openverse: 20 per page, 20 requests a minute
        d = get("https://api.openverse.org/v1/audio/?" + urllib.parse.urlencode({"q": q, "source": "jamendo", "page_size": 20, "page": page}))
        res += (d or {}).get("results", []); time.sleep(4)
        if not d or page >= (d.get("page_count") or 1): break
    for r in res:
        if r.get("license") not in OK_LIC or not r.get("url") or not r.get("thumbnail"): continue
        if BAD.search(r.get("title") or "") or BAD.search(r.get("creator") or ""): continue
        dur = (r.get("duration") or 0) / 1000
        if dur and (dur < 60 or dur > 900): continue
        m = re.search(r"trackid=(\d+)", r["url"])
        if not m: continue
        tid = m.group(1)
        am = re.search(r"/album/(\d+)", ((r.get("audio_set") or {}).get("foreign_landing_url") or ""))
        cover = f"https://usercontent.jamendo.com/?type=album&id={am.group(1)}&width=500" if am else r["thumbnail"]  # Jamendo's own album art
        cr = clean(r.get("creator"), 80) or "Unknown artist"
        out.append({
            "id": "jm-" + tid, "title": clean(r.get("title"), 120), "cat": cat, "source": "Jamendo",
            "artist": {"id": "jm-" + (re.search(r"/artist/(\d+)", r.get("creator_url") or "") or re.search(r"(.+)", re.sub(r"[^a-z0-9]+", "-", cr.lower()).strip("-")[:40] or "x")).group(1), "name": cr, "img": cover, "bio": "",
                       "page": r.get("creator_url") or r.get("foreign_landing_url"), "verified": False},
            "cover": cover, "src": r["url"], "page": r.get("foreign_landing_url"),
            "licence": cc_label(r.get("license"), r.get("license_version")), "licenceUrl": r.get("license_url"),
            "genre": genre_label, "mood": None, "text": "", "dur": round(dur) or None, "year": None, "plays": 0,
            "via": "Openverse",
            "album": ({"id": "jm-al-" + am.group(1), "title": clean((r.get("audio_set") or {}).get("title"), 120), "page": (r.get("audio_set") or {}).get("foreign_landing_url")} if am else None),
        })
    return out[:PER_SHELF]

# ---------------- NAVA audio shards (open-licence copies on GitHub Pages) ----------------
def slug(x):
    x = re.sub(r"[^\w]+", "-", (x or "").lower(), flags=re.U).strip("-")
    return x[:48] or hashlib.sha1((x or "?").encode()).hexdigest()[:10]

def tidy_title(title, artist):
    """drop leading track numbers and contest scores ("01 ", "209pts "), and the artist's own name in front."""
    t = re.sub(r"^\s*\d{1,3}\s*pts\s+", "", title or "", flags=re.I)
    t = re.sub(r"^\s*\d{1,3}(?:[\s._]+|\s*-\s*)(?=\D)", "", t)
    if artist:
        t = re.sub(r"^\s*" + re.escape(artist) + r"\s*[-\u2013\u2014:]\s*", "", t, flags=re.I)
    return t.strip() or (title or "").strip()

def shard_index():
    """shards.json + every shard's manifest.json. Returns (tracks, jamendo_map, classics_map) or None when the index is unreachable."""
    idx = get(SHARDS)
    if not idx or not idx.get("shards"): return None
    tracks, jm, classics = [], {}, {}
    for sh in idx["shards"]:
        if not sh.get("count"): continue
        m = get(sh["manifest"])
        if not m: print("WARN shard manifest unreachable", sh.get("manifest"), file=sys.stderr); continue
        base = m.get("base") or sh["base"]
        for c in ((m.get("selfServed") or {}).get("classics") or []):
            if c.get("mirroredAs") and c["mirroredAs"] in (m.get("files") or {}): classics[c["id"]] = base + c["mirroredAs"]
        for fname, f in (m.get("files") or {}).items():
            src = (f.get("source") or "").lower()
            if src in NEVER: continue
            url = base + fname
            if src == "jamendo":                                  # the 211 frozen copies: same tracks, a CORS-friendly host
                jm[f["id"]] = url; continue
            tr = f.get("track")
            if not tr or src not in SHARD_SOURCE: continue
            if tr.get("catalogueId"): continue                    # a copy of a NAVA Classics recording (classics map above)
            tracks.append(shard_track(tr, url, sh.get("n")))
    return tracks, jm, classics

_IA = {}
def ia_meta(page):
    """an Internet Archive item's own subject tags and year (official metadata API), once per item per run."""
    m = re.search(r"archive\.org/details/([^/?#]+)", page or "")
    if not m: return {}
    if m.group(1) not in _IA:
        _IA[m.group(1)] = (get("https://archive.org/metadata/" + m.group(1) + "/metadata", tries=2) or {}).get("result") or {}
    return _IA[m.group(1)]

def ia_item_cover(page):
    """an Internet Archive item's own cover art, mirrored by tools/ia_cover.py into covers/ia-<item>.jpg for items a person
    reviewed (owner, 2026-12-18); other IA items have none and keep the drawn sleeve."""
    m = re.search(r"archive\.org/details/([^/?#]+)", page or "")
    p = "covers/ia-%s.jpg" % re.sub(r"[^A-Za-z0-9_-]", "_", m.group(1)) if m else None
    return p if p and os.path.exists(os.path.join(ROOT, p)) else None

def shard_track(tr, url, n):
    src = SHARD_SOURCE[tr["source"]]
    ex = tr.get("extra") or {}
    year = None
    artist = clean(tr.get("artist"), 80) or "Unknown artist"
    tags = []
    for k in ("feel", "instruments", "tags"):
        tags += [x.strip().replace("_", " ") for x in re.split(r"[,;]", ex.get(k) or "") if x.strip() and not x.strip().startswith("s_")]
    if tr["source"] == "internetarchive":
        im = ia_meta(tr.get("sourcePage"))
        sub = im.get("subject") or []
        tags += [x.strip() for x in (sub if isinstance(sub, list) else re.split(r"[;,]", sub)) if x.strip()][:12]
        y = re.match(r"(1[89]\d\d|20\d\d)", str(im.get("year") or im.get("date") or ""))
        year = y.group(1) if y else None
    al = None
    if tr.get("album"):
        al = {"id": "al-" + tr["source"][:2] + "-" + slug(tr["album"]), "title": clean(tr["album"], 120), "page": tr.get("sourcePage")}
    page_a = {"incompetech": "https://incompetech.com/music/royalty-free/music.html",
              "ccmixter": re.sub(r"/files/([^/]+)/.*", r"/people/\1", tr.get("sourcePage") or "")}.get(tr["source"]) or tr.get("sourcePage")
    credits = ["Samples: " + "; ".join(f'"{p.get("title")}" by {p.get("artist")} ({p.get("licence")})' for p in ex["remixParents"][:6])] if ex.get("remixParents") else []
    return {
        "id": tr["id"], "title": clean(tidy_title(tr.get("title"), artist), 120), "cat": None, "source": src,
        "artist": {"id": "x-" + slug(artist), "name": artist, "img": None, "bio": "", "page": page_a, "verified": False},
        "cover": ia_item_cover(tr.get("sourcePage")) if tr["source"] == "internetarchive" else None, "src": url,
        # an Internet Archive item holds a whole album: the track's own page is the item page with the file name
        "page": (tr.get("sourcePage") or "") + ("/" + urllib.parse.quote(ex["iaFile"]) if ex.get("iaFile") else ""),
        "licence": tr.get("licenceName") or tr.get("licence"), "licenceUrl": tr.get("licenceUrl"),
        "attribution": tr.get("attribution"), "modified": tr.get("modified"), "nc": bool(tr.get("nc")), "nd": bool(tr.get("nd")),
        "genre": "", "tags": tags, "mood": None, "text": clean(ex.get("description"), 600), "dur": round(tr["durationSec"]) if tr.get("durationSec") else None,
        "year": year, "plays": 0, "album": al, "shard": n, "credits": credits or None, "sub": None,
        "origTitle": clean(tr.get("title"), 160) if clean(tidy_title(tr.get("title"), artist), 120) != clean(tr.get("title"), 120) else None,
    }

SHELF_OF = {"hiphop": "hiphop", "funk-soul": "funk", "rock": "rock", "pop": "pop", "classical": "classical", "jazz-blues": "jazz",
            "folk-regional": "folk", "world": "folk"}
def shelf_for(t):
    """a track from the shards joins the Home shelf of its classified genre; anything outside those goes to 'more'."""
    if t.get("g") == "electronic": return "lofi" if t.get("sub") in ("lofi", "ambient", "downtempo") else "electronic"
    return SHELF_OF.get(t.get("g"), "more")

def heal_audius(t):
    """Audius content nodes come and go (audius-creator-*.theblueprint.xyz answered 502 in Dec 2026): when the cover or
    artist picture no longer loads, ask the official API for the track's current artwork and its mirrors."""
    if t.get("source") != "Audius": return t
    cov, img = t.get("origCover") or t.get("cover"), t["artist"].get("img")
    if cov and alive(cov) and (not img or not img.startswith("http") or alive(img)): return t
    d = (get(f"https://api.audius.co/v1/tracks/{t['id'][3:]}?app_name={APP}", tries=2) or {}).get("data") or {}
    art = working_image(d.get("artwork"))
    if art:
        if t["artist"].get("img") == cov: t["artist"]["img"] = art
        t["cover"] = art; t.pop("origCover", None)
    pic = working_image((d.get("user") or {}).get("profile_picture"))
    if pic: t["artist"]["img"] = pic
    elif img and img.startswith("http") and not alive(img): t["artist"]["img"] = t["cover"]
    return t

def heal_all(tracks):
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(12) as ex: list(ex.map(heal_audius, tracks))

def merge_shards(tracks, data):
    """add the shard tracks (new ones keep their first 'added' date), point Jamendo copies and Classics at the shards."""
    got = shard_index()
    if got is None:
        print("WARN shards.json unreachable: keeping the previous shard data", file=sys.stderr); return tracks
    sh, jm, classics = got
    have = {t["id"]: t for t in tracks}
    today = datetime.date.today().isoformat()
    for x in sh:
        old = have.get(x["id"])
        x["added"] = (old or {}).get("added") or today
        if old: tracks[tracks.index(old)] = x
        else: tracks.append(x)
    for t in tracks:
        if t["id"] in jm: t["shardSrc"] = jm[t["id"]]
        else: t.pop("shardSrc", None)
    data["classicsMirror"] = classics
    print("shards:", len(sh), "tracks,", len(jm), "Jamendo copies,", len(classics), "Classics copies")
    return tracks

def shelf_assign(data):
    for t in data["tracks"]:
        if t.get("shard") or not t.get("cat"): t["cat"] = shelf_for(t)

SHELVES = [
    # (cat id, English title, Persian title)
    ("persian-rap", "Persian rap", "رپ فارسی"),
    ("persian", "Persian music", "موسیقی فارسی"),
    ("hiphop", "Hip-hop", "هیپ‌هاپ"),
    ("funk", "Funk & soul", "فانک و سول"),
    ("lofi", "Lo-fi", "لوفای"),
    ("electronic", "Electronic", "الکترونیک"),
    ("rock", "Rock", "راک"),
    ("pop", "Pop", "پاپ"),
    ("classical", "Classical", "کلاسیک"),
    ("jazz", "Jazz & blues", "جز و بلوز"),
    ("folk", "Folk & world", "فولک و جهان"),
    ("more", "More open music", "موسیقی آزاد بیشتر"),
    ("historic", "Early recordings", "ضبط‌های قدیمی"),   # 2026-12-26: 78 rpm discs; last on Home, never in mood playlists
]

def _probe(url, timeout=20):
    try:
        req = urllib.request.Request(url, headers={**UA, "Range": "bytes=0-1023", "Origin": "https://alimotaharyn1386-pixel.github.io"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            ok = r.status in (200, 206) and (r.headers.get_content_maintype() == "audio" or "mpeg" in (r.headers.get("Content-Type") or ""))
            # the player is a plain <audio> element, which does not need a CORS header (the site checks those tracks in the browser too)
            return (ok and len(r.read(1024)) > 0), r.status
    except urllib.error.HTTPError as e:
        return False, e.code
    except Exception as e:
        return False, type(e).__name__
AU_SEM = __import__("threading").BoundedSemaphore(6)
def audio_ok(url):
    """The stream must answer with audio (Range request, redirects followed) (no CORS header needed: the player is a plain audio element).
    Audius (Dec 2026): from the GitHub runner ~110 Audius streams failed each run while the same streams played from
    elsewhere, so 139 -> 83 Audius tracks in four days (Persian rap among them). Audius streams are now checked 6 at a time
    with two tries; if the stream still does not answer, the track's own API record decides: still
    streamable, not deleted, not gated -> kept (the site's player tries the stream itself)."""
    if "api.audius.co/" not in url:
        return _probe(url)[0]
    with AU_SEM:
        why = None
        for i in range(2):
            ok, why = _probe(url, 20)
            if ok: return True
            if i == 0: time.sleep(4)
        m = re.search(r"/v1/tracks/([^/?]+)/stream", url)
        d = (get(f"https://api.audius.co/v1/tracks/{m.group(1)}?app_name={APP}", tries=2) or {}).get("data") if m else None
        alive_rec = bool(d) and d.get("is_streamable") and not d.get("is_delete") and not d.get("is_stream_gated") and not d.get("is_unlisted")
        print("  audius stream probe failed:", url[:70], why, "| record says streamable:", bool(alive_rec), file=sys.stderr)
        return bool(alive_rec)
def validate(tracks):
    """Check every track before it goes in: audio plays, cover loads, title and artist present. Broken ones are dropped and listed in the report."""
    from concurrent.futures import ThreadPoolExecutor
    def check(t):
        if not t.get("title") or not t["artist"].get("name"): return "missing title or artist"
        if t.get("cover") and not alive(t["cover"]): return "cover does not load"
        if not t.get("cover") and not t.get("shard") and t.get("source") != "Internet Archive": return "no cover"   # IA: NAVA's drawn sleeve
        if not audio_ok(t["src"]): return "audio does not stream"
        return None
    with ThreadPoolExecutor(32) as ex: why = list(ex.map(check, tracks))
    good = [t for t, w in zip(tracks, why) if not w]
    dropped = [{"id": t["id"], "title": t["title"], "artist": t["artist"]["name"], "why": w} for t, w in zip(tracks, why) if w]
    return good, dropped

BLOCK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "blocklist.json")
def apply_shard_src(d, mirror=None):
    """last step of every run (tools/mirror_audio.py calls it again after it points tracks at their Releases copies):
    a track with a copy on a NAVA audio shard plays from the shard (GitHub Pages sends CORS headers, so EQ and the
    visualiser work); its Releases copy goes in 'alt' and the source's own stream stays in 'origSrc' (the site tries
    both, in that order, when the shard copy does not play). Idempotent; working keys are not written out, to keep
    data/catalog.js small (it loads before the first screen)."""
    for t in d["tracks"]:
        for k in ("nd", "nc", "modified") if not t.get("shard") else ():
            t.pop(k, None)                                 # Jamendo: the site reads ND/NC from the licence name
        if t.get("shard"):
            for k in ("vpn", "origSrc", "origCover", "alt", "rel", "shardSrc"): t.pop(k, None)
            continue
        sh = t.pop("shardSrc", None) or (t["src"] if "/nava-audio-" in (t.get("src") or "") else None)
        rel = ((mirror or {}).get(t["id"]) or {}).get("audio") or t.pop("rel", None) or next((u for u in (t.get("alt") or []) if "releases/download" in u), None) \
            or next(("https://github.com/alimotaharyn1386-pixel/nava-music/releases/download/%s/%s.mp3" % (u[1:], t["id"]) for u in (t.get("alt") or []) if u.startswith("@")), None)
        t.pop("rel", None)
        if sh:
            cur = t.get("src") or ""
            if "releases/download" in cur: rel = rel or cur
            elif cur != sh: t["origSrc"] = t.get("origSrc") or cur
            t["src"] = sh; t.pop("vpn", None)
            # "@audio-1" = this repo's Releases copy <tag>/<id>.mp3 (js/data.js expands it): 211 full URLs cost 20 KB
            m_ = re.match(r"https://github\.com/alimotaharyn1386-pixel/nava-music/releases/download/([\w.-]+)/" + re.escape(t["id"]) + r"\.mp3$", rel or "")
            t["alt"] = ["@" + m_.group(1)] if m_ else [rel] if rel else []
            if not t["alt"]: t.pop("alt")
        else:
            t.pop("alt", None)

COVER_OV = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "cover-overrides.json")
# ---------------- Official lyrics (Jamendo API v3 only) ----------------
# Lyrics come only from the artist's own Jamendo page data, via the official API:
#   GET https://api.jamendo.com/v3.0/tracks/?client_id=…&id=…&include=lyrics   (https://developer.jamendo.com/v3.0/tracks)
# client_id is required by Jamendo and is read from JAMENDO_CLIENT_ID; with none set this step is skipped (no mirror,
# no third-party lyric sites). Audius' and Internet Archive's metadata carry no lyrics field, so they get none.
def official_lyrics(tracks):
    cid = os.environ.get("JAMENDO_CLIENT_ID", "").strip()
    if not cid: print("lyrics: JAMENDO_CLIENT_ID not set, skipped"); return 0
    ids = [t["id"][3:] for t in tracks if t.get("source") == "Jamendo" and t["id"].startswith("jm-") and t["id"][3:].isdigit()]
    found = {}
    for i in range(0, len(ids), 50):
        d = get("https://api.jamendo.com/v3.0/tracks/?" + urllib.parse.urlencode({"client_id": cid, "format": "json", "limit": 50, "include": "lyrics", "id": " ".join(ids[i:i + 50])}))
        for r in (d or {}).get("results", []):
            ly = (r.get("lyrics") or "").replace("\r\n", "\n").strip()
            if ly: found["jm-" + str(r.get("id"))] = ly[:20000]
        time.sleep(1)
    for t in tracks:
        if t["id"] in found: t["lrc"] = found[t["id"]]
    print("lyrics: official Jamendo lyrics for", len(found), "tracks"); return len(found)

def embed_overrides(data):
    """copy data/cover-overrides.json into the catalogue (coverOverrides: {tracks, albums, artists} -> 1) so js/data.js
    swaps those covers for drawn ones before the first screen. Ids in 'allow' are left out. Stdlib only, never fails the run."""
    try:
        ov = json.load(open(COVER_OV, encoding="utf-8"))
    except Exception as e:
        print("WARN cover overrides not read:", e, file=sys.stderr); return data
    allow = set(ov.get("allow") or {})
    slim = {k: {i: 1 for i in (ov.get(k) or {}) if i not in allow} for k in ("tracks", "albums", "artists")}
    # 'sleeve': taken-off covers drawn with the same sleeve as tracks that have no cover (owner choice, 2026-12-18)
    slim["sleeve"] = {i: 1 for i in (ov.get("sleeve") or {}) if i in slim["tracks"]}
    slim = {k: v for k, v in slim.items() if v}
    if slim: data["coverOverrides"] = slim
    else: data.pop("coverOverrides", None)
    return data

OWN_HOST = re.compile(r"^(?!https?:)|^https://([a-z0-9-]+\.github\.io|github\.com|objects\.githubusercontent\.com)/", re.I)
def mark_vpn(data):
    """2026-12-20: every track whose audio comes from a host filtered in Iran is marked here, so a run whose copy step
    fails (08:45 run: mirror timed out) never leaves 3,000 archive.org/Audius tracks without their VPN mark."""
    for t in data.get("tracks", []):
        if not OWN_HOST.search(t.get("src") or ""): t["vpn"] = True

def fill_ia_covers(data):
    """2026-12-20: an Internet Archive track without a cover takes its release's reviewed copy in covers/ia-<item>.jpg
    when one exists (covers land in batches, so tracks kept from earlier runs pick theirs up here)."""
    for t in data.get("tracks", []):
        if t.get("source") == "Internet Archive" and not t.get("cover"):
            c = ia_item_cover(t.get("page"))
            if c: t["cover"] = c

def write(data, counts, dropped, prev_ids, today):
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    embed_overrides(data)
    fill_ia_covers(data)
    mark_vpn(data)
    import catio; catio.write(data)
    by_src = {}
    for t in data["tracks"]: by_src[t["source"]] = by_src.get(t["source"], 0) + 1
    rp = os.path.join(os.path.dirname(OUT), "catalog-report.json")
    try: ia_read = json.load(open(rp, encoding="utf-8")).get("iaRead")
    except Exception: ia_read = None
    try:
        import sources_open
        if sources_open.IA_READ is not None: ia_read = sources_open.IA_READ
    except Exception: pass
    with open(rp, "w", encoding="utf-8") as f:
        json.dump({"updated": data["updated"], "counts": counts, "bySource": by_src, "total": len(data["tracks"]), "new": sum(1 for t in data["tracks"] if t.get("added") == today and t["id"] not in prev_ids), "dropped": dropped, "iaRead": ia_read or []}, f, ensure_ascii=False, indent=1)

def read_prev():
    import catio; return catio.read(OUT)

def shards_only():
    """python3 tools/fetch_catalog.py --shards-only: merge the audio shards into the current catalogue and heal Audius
    covers, without querying Audius search or Openverse again (the 6-hourly workflow runs the full fetch)."""
    data = read_prev(); prev_ids = {t["id"] for t in data["tracks"]}
    data["tracks"] = merge_shards(data["tracks"], data)
    heal_all(data["tracks"])
    new = [t for t in data["tracks"] if t.get("shard")]
    good, dropped = validate(new)
    bad = {d["id"] for d in dropped}
    data["tracks"] = [t for t in data["tracks"] if t["id"] not in bad]
    data["shelves"] = [{"id": s[0], "title": s[1], "fa": s[2]} for s in SHELVES]
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import classify
    classify.annotate(data); shelf_assign(data); apply_shard_src(data)
    counts = {s[0]: sum(1 for t in data["tracks"] if t["cat"] == s[0]) for s in SHELVES}
    write(data, counts, dropped, prev_ids, datetime.date.today().isoformat())
    print("catalog (shards only):", counts, "total", len(data["tracks"]), "dropped", dropped)

def main():
    if "--shards-only" in sys.argv: return shards_only()
    tracks = []
    data_extra = {}
    block = json.load(open(BLOCK)) if os.path.exists(BLOCK) else {"tracks": [], "artists": []}
    # 2027-01-01 (Ali): tracks the admission gate rejected, or retired for a better track of their genre, stay out
    gate = os.path.join(os.path.dirname(BLOCK), "quality-gate.json")
    gated = set()
    if os.path.exists(gate):
        g = json.load(open(gate, encoding="utf-8")); gated = set(g.get("rejected") or {}) | set(g.get("retired") or {})
    tracks += audius_persian()
    # No new Jamendo tracks (owner rule): the Openverse/Jamendo search is off; the 211 Jamendo tracks already in stay.
    # Owner-approved open sources (2026-12-20): Audius tracks whose own licence allows commercial use, and Internet Archive
    # Netlabels + archived Jamendo albums under CC BY / BY-SA / BY-ND / CC0 / PD, all through the same quality gate.
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import sources_open
    tracks += sources_open.audius_open(BAD, own_work, working_image, clean, APP)
    tracks += sources_open.ia_curated()   # owner-approved releases (Mortaz; LoC 78 rpm discs on the historic shelf), outside the growth cap
    # keep everything found before: earlier tracks stay unless the source removed them
    prev = []
    if os.path.exists(OUT):
        try:
            import catio; prevd = catio.read(OUT)
            prev = prevd.get("tracks", [])
            if prevd.get("classicsMirror"): data_extra["classicsMirror"] = prevd["classicsMirror"]   # kept if shards.json is unreachable
        except Exception as e:
            print("could not read previous catalogue:", e, file=sys.stderr)
    for t in prev:   # mirror_audio.py points tracks at their copies; check the source itself again
        if "/nava-audio-" in (t.get("src") or ""): t["shardSrc"] = t["src"]   # kept if shards.json is unreachable this run
        if t.get("origSrc"): t["src"] = t.pop("origSrc")
        if t.get("origCover"): t["cover"] = t.pop("origCover")
        t.pop("vpn", None)
    today = datetime.date.today().isoformat()
    new_ids = {t["id"] for t in tracks}
    for t in tracks: t.setdefault("added", today)
    for t in prev:
        if t["id"] not in new_ids: tracks.append(t)
        else:
            nt = next(x for x in tracks if x["id"] == t["id"]); nt["added"] = t.get("added", today)
    if len(tracks) < CATALOG_MAX:
        taken = {}
        for t in tracks: taken[t["artist"]["id"]] = taken.get(t["artist"]["id"], 0) + 1
        have = {t["id"] for t in tracks}
        grown = [t for t in sources_open.ia_grow(taken) if t["id"] not in have][: max(0, CATALOG_MAX - len(tracks))]
        for t in grown: t["added"] = today; new_ids.add(t["id"])
        tracks += grown
    else:
        print(f"catalogue at its {CATALOG_MAX}-track cap: Internet Archive growth waits for the paged catalogue", file=sys.stderr)
    tracks = merge_shards(tracks, data_extra)
    heal_all(tracks)
    seen, uniq = set(), []
    for t in tracks:
        if t["id"] in seen or t["id"] in block["tracks"] or t["id"] in gated or t["artist"]["id"] in block["artists"]: continue
        if CONTENT_BAD.search(t.get("title") or ""): continue
        if t.get("source") == "Internet Archive":
            item = (re.search(r"/details/([^/?#]+)", t.get("page") or "") or [None, ""])[1]
            if item in block.get("releases", []) or any(item.startswith(x) for x in block.get("releasePrefixes", [])): continue
        seen.add(t["id"]); uniq.append(t)
    checked, dropped = validate(uniq)
    # one failed check can be a passing outage: an earlier track is removed only after 3 failed runs in a row
    good_ids = {t["id"] for t in checked}
    prev_ids = {p["id"] for p in prev}
    for t in uniq:   # carry the fail count of a track a search found again
        if t["id"] in prev_ids and "fails" not in t:
            old = next((p for p in prev if p["id"] == t["id"]), {})
            if old.get("fails"): t["fails"] = old["fails"]
    uniq2 = []
    for t in uniq:
        if t["id"] in good_ids: t.pop("fails", None); uniq2.append(t)
        # a track already on the site gets 3 runs, even when a search found it again
        elif t["id"] in prev_ids and t.get("fails", 0) + 1 < 3: t["fails"] = t.get("fails", 0) + 1; uniq2.append(t)
    uniq = uniq2
    data = {"updated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "shelves": [{"id": s[0], "title": s[1], "fa": s[2]} for s in SHELVES], "tracks": uniq}
    data.update(data_extra)
    if len(uniq) < 20:
        print("Too few tracks, keeping previous catalogue:", len(uniq), file=sys.stderr); sys.exit(1)
    # tidy genres, moods, energy and licence labels; merge exact duplicates (tools/classify.py, same rules every run)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import classify
    merged = classify.annotate(data)
    if merged: print("merged exact duplicates:", merged)
    shelf_assign(data)
    for t in data["tracks"]: oml_label(t)
    official_lyrics(data["tracks"])
    apply_shard_src(data)
    counts = {s[0]: sum(1 for t in data["tracks"] if t["cat"] == s[0]) for s in SHELVES}
    # owner rule (step 6): a run that would take out more than 5% of the catalogue stops and keeps the previous one
    gone = {p["id"] for p in prev} - {t["id"] for t in data["tracks"]} - {m["id"] for m in (data.get("merged") or [])} - gated
    if prev and len(gone) > 0.05 * len(prev) and not os.environ.get("NAVA_ALLOW_BIG_REMOVAL"):
        for p in prev:
            if p["id"] in gone: print("  would remove:", p["id"], p.get("source"), p.get("title"), "| fails:", p.get("fails"), file=sys.stderr)
        print(f"STOP: this run would remove {len(gone)} of {len(prev)} tracks (>5%); keeping the previous catalogue for a person to check", file=sys.stderr)
        sys.exit(1)
    write(data, counts, dropped, {p["id"] for p in prev}, today)
    print("catalog:", counts, "total", len(data["tracks"]), "dropped", len(dropped))

if __name__ == "__main__":
    main()
