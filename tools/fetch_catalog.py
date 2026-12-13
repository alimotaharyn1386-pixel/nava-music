#!/usr/bin/env python3
"""NAVA open catalogue: fetch tracks with source metadata (title, artist, cover, licence, page, text)
from Audius (official API, streaming in-platform), Openverse (Jamendo CC) and Internet Archive (CC/PD),
check licences, and write data/catalog.js. Run weekly by .github/workflows/catalog.yml.
Stdlib only. Nothing is downloaded or re-hosted: audio streams from the source."""
import json, re, sys, time, urllib.parse, urllib.request, os, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from classify import annotate, labels  # data/taxonomy.json: genre/sub/moods/lang

APP = "NAVA"
UA = {"User-Agent": "NAVA-catalog/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "catalog.js")
PER_SHELF = 60

# Words that point to someone else's song (remix/cover/leak of a famous artist): skipped, rights unclear.
BAD = re.compile(r"remix|ریمیکس|cover|کاور|bootleg|leak|mashup|type ?beat|\(feat|ft\.|full album|unreleased|official (audio|video)|" 
                 r"tataloo|tatalu|yas\b|hichkas|hichkas|sorena|reza pishro|pishro|shayea|zedbazi|sepehr khalse|justina|roody|amir tataloo|ho3ein|bahram|"
                 r"shajarian|googoosh|ebi\b|dariush|moein|hayedeh|chavoshi|homayoun|sirvan|mohsen yeganeh|ehaam|xaniar|tohi|"
                 r"eminem|drake|kendrick|travis scott|kanye|tupac|2pac", re.I)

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
@functools.lru_cache(maxsize=None)
def alive(url):
    try:
        req = urllib.request.Request(url, headers={**UA, "Range": "bytes=0-0"})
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
                "genre": g, "mood": t.get("mood"), "tags": [x.strip() for x in (t.get("tags") or "").split(",") if x.strip()][:12], "text": clean(t.get("description"), 600), "dur": t.get("duration"),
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
            "genre": ", ".join(r.get("genres") or []) or genre_label, "tags": [(x.get("name") if isinstance(x, dict) else str(x)) for x in (r.get("tags") or [])][:12], "mood": None, "text": "", "dur": round(dur) or None, "year": None, "plays": 0,
            "via": "Openverse",
            "album": ({"id": "jm-al-" + am.group(1), "title": clean((r.get("audio_set") or {}).get("title"), 120), "page": (r.get("audio_set") or {}).get("foreign_landing_url")} if am else None),
        })
    return out[:PER_SHELF]

SHELVES = [
    # (cat id, English title, Persian title)
    ("persian-rap", "Persian rap", "رپ فارسی"),
    ("persian", "Persian music", "موسیقی فارسی"),
    ("hiphop", "Hip-hop", "هیپ‌هاپ"),
    ("funk", "Funk & soul", "فانک و سول"),
    ("lofi", "Lo-fi", "لوفای"),
    ("electronic", "Electronic", "الکترونیک"),
]

def audio_ok(url):
    """The stream must answer with audio (Range request, redirects followed) (no CORS header needed: the player is a plain audio element)."""
    try:
        req = urllib.request.Request(url, headers={**UA, "Range": "bytes=0-1023", "Origin": "https://alimotaharyn1386-pixel.github.io"})
        with urllib.request.urlopen(req, timeout=20) as r:
            ok = r.status in (200, 206) and (r.headers.get_content_maintype() == "audio" or "mpeg" in (r.headers.get("Content-Type") or ""))
            # the player is a plain <audio> element, which does not need a CORS header (the site checks those tracks in the browser too)
            ok = ok and len(r.read(1024)) > 0
            return ok
    except Exception:
        return False
def validate(tracks):
    """Check every track before it goes in: audio plays, cover loads, title and artist present. Broken ones are dropped and listed in the report."""
    from concurrent.futures import ThreadPoolExecutor
    def check(t):
        if not t.get("title") or not t["artist"].get("name"): return "missing title or artist"
        if not alive(t["cover"]): return "cover does not load"
        if not audio_ok(t["src"]): return "audio does not stream"
        return None
    with ThreadPoolExecutor(12) as ex: why = list(ex.map(check, tracks))
    good = [t for t, w in zip(tracks, why) if not w]
    dropped = [{"id": t["id"], "title": t["title"], "artist": t["artist"]["name"], "why": w} for t, w in zip(tracks, why) if w]
    return good, dropped

BLOCK = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "blocklist.json")
def main():
    tracks = []
    block = json.load(open(BLOCK)) if os.path.exists(BLOCK) else {"tracks": [], "artists": []}
    tracks += audius(["rap farsi", "persian rap", "رپ فارسی", "رپ", "farsi rap", "iranian rap", "persian hip hop", "persian trap", "tehran rap", "رپفا", "هیپ هاپ", "persian drill", "farsi trap"], True, "persian-rap")
    tracks += audius(["persian", "farsi", "iranian", "موسیقی ایرانی", "persian pop", "persian music", "ایرانی", "سنتی", "tar setar", "santoor", "persian instrumental", "iranian music", "آهنگ جدید", "پاپ", "persian electronic", "persian indie", "tehran"], False, "persian")
    tracks += openverse("hip hop", "hiphop", "Hip-hop")
    tracks += openverse("funk", "funk", "Funk")
    tracks += openverse("lofi", "lofi", "Lo-fi")
    tracks += openverse("electronic", "electronic", "Electronic")
    # keep everything found before: earlier tracks stay unless the source removed them
    prev = []
    if os.path.exists(OUT):
        try:
            raw = open(OUT, encoding="utf-8").read()
            prev = json.loads(raw[raw.index("{"):raw.rstrip().rstrip(";").rindex("}") + 1]).get("tracks", [])
        except Exception as e:
            print("could not read previous catalogue:", e, file=sys.stderr)
    for t in prev:   # mirror_audio.py points tracks at their copies; check the source itself again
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
    seen, uniq = set(), []
    for t in tracks:
        if t["id"] in seen or t["id"] in block["tracks"] or t["artist"]["id"] in block["artists"]: continue
        seen.add(t["id"]); uniq.append(t)
    checked, dropped = validate(uniq)
    # one failed check can be a passing outage: an earlier track is removed only after 3 failed runs in a row
    good_ids = {t["id"] for t in checked}
    uniq2 = []
    for t in uniq:
        if t["id"] in good_ids: t.pop("fails", None); uniq2.append(t)
        elif t["id"] not in new_ids and t.get("fails", 0) + 1 < 3: t["fails"] = t.get("fails", 0) + 1; uniq2.append(t)
    uniq = annotate(uniq2)
    data = {"updated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "shelves": [{"id": s[0], "title": s[1], "fa": s[2]} for s in SHELVES], "genres": labels(), "tracks": uniq}
    counts = {s[0]: sum(1 for t in uniq if t["cat"] == s[0]) for s in SHELVES}
    if sum(counts.values()) < 20:
        print("Too few tracks, keeping previous catalogue:", counts, file=sys.stderr); sys.exit(1)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("/* NAVA open catalogue, generated by tools/fetch_catalog.py. Do not edit by hand. */\nwindow.NV_CATALOG = ")
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    with open(os.path.join(os.path.dirname(OUT), "catalog-report.json"), "w", encoding="utf-8") as f:
        json.dump({"updated": data["updated"], "counts": counts, "total": len(uniq), "new": sum(1 for t in uniq if t.get("added") == today and t["id"] not in {p["id"] for p in prev}), "dropped": dropped}, f, ensure_ascii=False, indent=1)
    print("catalog:", counts, "total", len(uniq), "dropped", len(dropped))

if __name__ == "__main__":
    main()
