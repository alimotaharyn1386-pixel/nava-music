#!/usr/bin/env python3
"""NAVA catalogue classifier (stdlib only). Gives every catalogue track tidy, deterministic fields:
  genre        one display label per main genre ("Hip-hop & rap" for Hip-hop, Hip-Hop/Rap, Trap, ...)
  g, sub       main genre id and subgenre id (or null) from data/taxonomy.json
  energy       0.05-1, from genre, the source's own mood word, title keywords and a small id-seeded offset
  moods        1-2 of NAVA's six moods (Chill, Focus, Melancholy, Energy, Romance, Night)
  vocal        "instrumental" when the source says so (title/tags), else null
  licenceKind  "open" (Creative Commons / public domain) or "restricted" (all rights reserved / Audius terms:
               streamed through the official API, labelled in the app, never copied)
and merges exact duplicates (same source page or audio, or same title + artist + length within 1 s).

Rules are whole-word for Latin keywords (so "rap" never matches "Cinematographica"); region/language is never a
genre. Re-running is a no-op: an already classified track keeps its g/sub, and its label maps back to itself.
js/data.js carries a port of mood_for() for tracks fetched live in the browser (tests/moods.py checks both agree).

Used by tools/fetch_catalog.py before it writes data/catalog.js. On its own it re-classifies the file in place:
  python3 tools/classify.py          (prints the distribution)
  python3 tools/classify.py --check  (exit 1 if data/catalog.js is not classified with the current rules)"""
import json, os, re, sys, unicodedata
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
TAX = json.load(open(os.path.join(HERE, "..", "data", "taxonomy.json"), encoding="utf-8"))
CAT = os.path.join(HERE, "..", "data", "catalog.js")
MOODS = ["Chill", "Focus", "Melancholy", "Energy", "Romance", "Night"]
# a shelf query is only a last-resort hint
SHELF_HINT = {"persian-rap": ("hiphop", "rap"), "hiphop": ("hiphop", None), "funk": ("funk-soul", "funk"),
              "lofi": ("electronic", "lofi"), "electronic": ("electronic", None)}
# a source that only publishes one kind of music: Incompetech is Kevin MacLeod's library of film, video and game music
SOURCE_HINT = {"Incompetech": ("cinematic", "score")}
GLABEL = {g["id"]: g["en"] for g in TAX["genres"]}
LABEL_TO = {}
for _g in TAX["genres"]:
    LABEL_TO[_g["en"].lower()] = (_g["id"], None)
LABEL_TO["other / uncategorised"] = ("other", None)  # old name of "Eclectic" (renamed 2026-12-17), same id


def norm(s):
    return unicodedata.normalize("NFC", s or "").replace("\u200c", " ").lower()


def has(text, kw):
    kw = norm(kw)
    if re.search(r"[\u0600-\u06FF]", kw):
        return kw in text
    return re.search(r"(?<![a-z0-9])" + re.escape(kw) + r"(?![a-z0-9])", text) is not None


def _genre(text):
    if not text.strip(" |"):
        return None
    for g in TAX["genres"]:
        for s in g["sub"]:
            # "Romantic" is also a mood tag ("love, romantic"): that subgenre matches only on its own keywords
            if any(has(text, k) for k in s["match"] + s.get("match_fa", []) + ([] if s["id"] == "romantic" else [s["en"]])):
                return g["id"], s["id"]
        if any(has(text, k) for k in g["match"] + g.get("match_fa", [])):
            return g["id"], None
    return None


def genre_for(t):
    if t.get("g") in GLABEL and t.get("genre") == GLABEL[t["g"]]:
        return t["g"], t.get("sub")                       # already classified: keep
    src = norm(t.get("genre"))
    if src in LABEL_TO:
        return LABEL_TO[src]
    src = src + " | " + norm(" ".join(t.get("tags") or []))
    txt = norm(t.get("title")) + " | " + norm(t.get("text"))
    return _genre(src) or _genre(txt) or SHELF_HINT.get(t.get("cat")) or SOURCE_HINT.get(t.get("source")) or ("other", None)


# ---------- energy and moods (ported 1:1 to js/data.js NV.moodFor; keep both in step) ----------
def fnv(s):
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


BASE = {"rap": .74, "trap": .82, "boom-bap": .64, "lofi-hiphop": .34, "instrumental-beats": .56, "hiphop": .7,
        "techno": .84, "trance": .84, "house": .78, "dnb": .9, "bass": .9, "ambient": .14, "lofi": .3, "downtempo": .4,
        "synthwave": .66, "electronic": .64, "funk": .7, "soul": .44, "rnb": .5, "funk-soul": .62, "dream-pop": .44,
        "pop": .58, "rock": .74, "indie-rock": .72, "jazz-blues": .5, "afro-jazz": .68, "classical": .3,
        "modern-classical": .14, "folk-regional": .34, "cinematic": .52, "experimental": .5, "other": .5}
SRC_UP = {"aggressive", "energizing", "fiery", "rowdy", "excited", "upbeat", "empowering", "defiant", "gritty"}
SRC_DOWN = {"peaceful", "easygoing", "cool", "sophisticated", "tender", "melancholy", "sentimental", "yearning", "brooding", "romantic", "sensual"}
KW = {
    "up": r"energy|power|fire|hype|dance|party|club|drill|aggressive|banger|workout|run|rage|war|fight|انرژی|جنگ",
    "down": r"chill|relax|calm|sleep|soft|slow|ambient|piano|study|lofi|lo-fi|quiet|peace|آرام",
    "mel": r"sad|lonely|alone|rain|tears?|cry|broken|lost|miss|memor(?:y|ies)|goodbye|blue|غم|دل|تنها|گریه|دلتنگ|بارون|باران",
    "rom": r"love|heart|kiss|baby|darling|romance|romantic|honey|lover|عشق|عاشق|قلب|یار|دوستت",
    "night": r"night|midnight|moon|dark|late|noir|dream|shadow|neon|city|شب|ماه|تاریک",
    "foc": r"focus|study|work|instrumental|beat|piano|ambient|minimal|بی ?کلام",
}
KWRE = {k: re.compile(r"(?<![a-z])(?:" + v + r")(?![a-z])") for k, v in KW.items()}
SRC_MOOD = {"Peaceful": "Chill", "Easygoing": "Chill", "Cool": "Night", "Sophisticated": "Focus", "Stirring": "Focus",
            "Melancholy": "Melancholy", "Brooding": "Melancholy", "Yearning": "Melancholy", "Sentimental": "Romance",
            "Romantic": "Romance", "Sensual": "Romance", "Tender": "Romance", "Aggressive": "Energy", "Energizing": "Energy",
            "Fiery": "Energy", "Rowdy": "Energy", "Excited": "Energy", "Upbeat": "Energy", "Empowering": "Energy",
            "Defiant": "Night", "Gritty": "Night"}
FOCUS_SUB = {"instrumental-beats", "modern-classical", "ambient"}
CHILL_SUB = {"lofi", "downtempo", "soul", "dream-pop"}
INSTR_SUB = {"lofi", "ambient", "instrumental-beats", "modern-classical", "downtempo", "lofi-hiphop"}


def mood_for(t, g, sub, vocal):
    """energy (2 dp) and 1-3 moods, deterministic: genre/sub, the source's mood word, title/text keywords, id hash."""
    text = norm((t.get("title") or "") + " " + (t.get("text") or "")[:200])
    src = t.get("mood") or ""
    h = fnv(str(t.get("id")) + "|mood")
    e = BASE.get(sub or "", BASE.get(g, .5))
    if src.lower() in SRC_UP: e += .14
    if src.lower() in SRC_DOWN: e -= .14
    hit = {k: bool(r.search(text)) for k, r in KWRE.items()}
    if hit["up"]: e += .12
    if hit["down"]: e -= .12
    e += ((h % 21) - 10) / 100
    e = int(max(.05, min(1.0, e)) * 100 + .5) / 100     # same rounding as Math.round in js/data.js
    inst = vocal == "instrumental" or sub in INSTR_SUB or g == "classical" or hit["foc"]
    sc = {m: 0.0 for m in MOODS}
    if src in SRC_MOOD: sc[SRC_MOOD[src]] += 3
    if hit["mel"]: sc["Melancholy"] += 2.5
    if hit["rom"]: sc["Romance"] += 2.5
    if hit["night"]: sc["Night"] += 2.5
    sc["Energy"] += 3 * max(0, e - .62) / .38 * 1.4
    sc["Chill"] += 3 * max(0, .5 - e) / .45 * 1.2
    b = lambda k: (h >> k) & 1
    if inst and .1 <= e <= .66: sc["Focus"] += 1.6 + (1 if sub in FOCUS_SUB else b(2) * .8 if sub in INSTR_SUB else 0)
    if sub in CHILL_SUB: sc["Chill"] += .8
    if g in ("electronic",) and sub not in ("ambient", "lofi") and e >= .55: sc["Night"] += 1.2 + b(3)
    if sub in ("trap", "rap", "house", "techno", "downtempo", "synthwave"): sc["Night"] += .8 + b(4)
    if g == "funk-soul" or sub in ("dream-pop", "rnb", "soul") or g == "pop": sc["Romance"] += 1.0 + b(5) * .9
    if sub in ("lofi", "lofi-hiphop", "ambient", "soul", "dream-pop") or g in ("folk-regional", "classical"): sc["Melancholy"] += .7 + b(6) * 1.1
    if g == "hiphop" and e < .62: sc["Melancholy"] += .5 + b(7) * .8
    if g == "funk-soul" and e >= .6: sc["Energy"] += .8
    ranked = sorted(MOODS, key=lambda m: (-sc[m], MOODS.index(m)))
    top = sc[ranked[0]]
    out = [m for m in ranked[:2] if sc[m] >= 1.0 and sc[m] >= top * .45]
    if not out:
        out = ["Energy" if e >= .62 else "Chill" if e <= .45 else "Focus" if inst else "Night"]
    return e, out


def is_open(lic):
    return bool(re.match(r"^\s*(CC[ -]?(BY|0)|creative ?commons|public domain)", lic or "", re.I))


# 2026-12-31 (Ali yes): the Persian shelves hold Persian music only, and Iranian classical music is its own genre.
# Same rules every run (idempotent). Not-Persian titles leave the shelf (cat None -> fetch_catalog.shelf_assign puts
# them on the shelf of their genre); data/persian-shelf.json lists artists known not to sing in Persian.
NOT_FA_SCRIPT = re.compile(r"[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0900-\u097f\u0400-\u04ff\u0590-\u05ff]|[\u0679\u0688\u0691\u06ba\u06c1\u06d2\u06d3\u06be]|[\u0629\u0623\u0625]")
NOT_FA_LANG = re.compile(r"(?<![a-z])(arabic|english|chinese|mandarin|hindi|urdu|turkish|spanish|french|german|russian|japanese|korean)(?![a-z])", re.I)
FA_TRAD = re.compile(r"سنتور|سه ?تار|(?<![\w])تار(?![\w])|کمانچه|تنبک|تمبک|(?<![\w])دف(?![\w])|(?<![\w])نی(?![\w])|آواز|سنتی|دستگاه|ردیف|شاهنامه|"
                     r"(?<![a-z])(santur|santoor|setar|kamancheh|kamancheh|tombak|tonbak|daf|avaz|dastgah|radif|shahnameh|tasnif|persian classical|persian traditional)(?![a-z])", re.I)
try:
    FA_SHELF = json.load(open(os.path.join(HERE, "..", "data", "persian-shelf.json"), encoding="utf-8"))
except (OSError, ValueError):
    FA_SHELF = {}


def persian_guard(t):
    if t.get("cat") not in ("persian", "persian-rap"):
        return
    title = t.get("title") or ""
    if NOT_FA_SCRIPT.search(title) or NOT_FA_LANG.search(title) or (t.get("artist") or {}).get("id") in FA_SHELF.get("notPersianArtists", []):
        t["cat"] = None
        return
    if t.get("cat") != "persian" or t.get("g") == "persian-traditional":
        return
    text = norm(title + " " + " ".join(t.get("tags") or []) + " " + (t.get("artist") or {}).get("name", "") + " " + (t.get("text") or ""))
    if (t.get("g") == "classical" and not t.get("sub")) or (t.get("g") in ("classical", "world", "folk-regional", "other", "experimental") and FA_TRAD.search(text)):
        heard = t.get("heard")
        sub = "avaz" if heard == "v" else "instrumental-traditional" if heard == "i" or t.get("vocal") == "instrumental" else None
        t["g"], t["sub"], t["genre"] = "persian-traditional", sub, GLABEL["persian-traditional"]
        t["energy"], t["moods"] = mood_for(t, t["g"], sub, t.get("vocal"))


def classify(t):
    g, sub = genre_for(t)
    who = (t.get("title") or "") + " " + " ".join(t.get("tags") or [])
    vocal = "instrumental" if re.search(r"(?<![a-z])(instrumental|no vocals|type beat)(?![a-z])|بی ?کلام", norm(who)) else None
    e, moods = mood_for(t, g, sub, vocal)
    return {"genre": GLABEL[g], "g": g, "sub": sub, "energy": e, "moods": moods, "vocal": vocal,
            "licenceKind": "open" if is_open(t.get("licence")) else "restricted"}


def dedupe(tracks):
    """drop exact duplicates only: same source page, same audio, or same title + artist with lengths within 1 s.
    Tracks that share a title but are different recordings (different length) are kept."""
    keep, seen_page, seen_src, seen_key = [], {}, {}, {}
    sq = lambda x: re.sub(r"[\W_]+", "", (x or "").lower())
    merged = []
    for t in tracks:
        src = t.get("origSrc") or t.get("src")
        key = (sq(t.get("title")), sq((t.get("artist") or {}).get("name")))
        dup = seen_page.get(t.get("page")) or seen_src.get(src)
        if not dup:
            for o in seen_key.get(key, []):
                if t.get("dur") and o.get("dur") and abs(t["dur"] - o["dur"]) <= 1: dup = o; break
        if dup:
            merged.append({"id": t["id"], "into": dup["id"]})
            continue
        keep.append(t)
        if t.get("page"): seen_page[t["page"]] = t
        if src: seen_src[src] = t
        seen_key.setdefault(key, []).append(t)
    return keep, merged


def labels():
    """main genres with their subgenres (EN/FA) for the app's genre pages."""
    return [{"id": g["id"], "en": g["en"], "fa": g["fa"], "sub": [{"id": s["id"], "en": s["en"], "fa": s["fa"]} for s in g["sub"]]} for g in TAX["genres"]]


def annotate(data):
    """classify every track, merge exact duplicates; returns the merge list. Mutates data in place."""
    data["tracks"], merged = dedupe(data["tracks"])
    for t in data["tracks"]:
        t.update(classify(t))
        persian_guard(t)
    data["genres"] = labels()
    if merged:
        data["merged"] = sorted({m["id"]: m for m in (data.get("merged") or []) + merged}.values(), key=lambda m: m["id"])
    return merged


def read():
    raw = open(CAT, encoding="utf-8").read()
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import catio
    return raw[:raw.index("window.NV_CATALOG")], catio.read(CAT)


if __name__ == "__main__":
    head, data = read()
    before = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    merged = annotate(data)
    after = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    if "--check" in sys.argv:
        if before != after:
            print("data/catalog.js is not classified with the current rules. Run: python3 tools/classify.py", file=sys.stderr); sys.exit(1)
        print("catalogue classified"); sys.exit(0)
    print("genres:", Counter(t["g"] for t in data["tracks"]).most_common())
    print("subs:", Counter((t["g"], t["sub"]) for t in data["tracks"]).most_common())
    print("moods:", Counter(m for t in data["tracks"] for m in t["moods"]))
    print("licence:", Counter(t["licenceKind"] for t in data["tracks"]), "| merged duplicates:", merged)
    import catio; catio.write(data, head)
