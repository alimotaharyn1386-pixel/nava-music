#!/usr/bin/env python3
"""NAVA taxonomy classifier (stdlib). Reads data/taxonomy.json and writes normalised fields onto catalogue tracks:
  g (main genre id), sub (subgenre id or None), moods ([Chill, Focus, ...]), lang (fa/ar/en/zxx/und), vocal.
Priority: source genre + tags > title/description > shelf hint > "other". Whole-word matching for Latin keywords
(so "rap" never matches "Cinematographica"). Region/language is a facet, never a genre.
Used by tools/fetch_catalog.py. Run on its own to re-classify the current data/catalog.js in place:
  python3 tools/classify.py            (prints the distribution)"""
import json, os, re, sys, unicodedata
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
TAX = json.load(open(os.path.join(HERE, "..", "data", "taxonomy.json"), encoding="utf-8"))
CAT = os.path.join(HERE, "..", "data", "catalog.js")
# a shelf query is only a last-resort hint
SHELF_HINT = {"persian-rap": ("hiphop", "rap"), "hiphop": ("hiphop", None), "funk": ("funk-soul", "funk"),
              "lofi": ("electronic", "lofi"), "electronic": ("electronic", None)}
MOOD_ID = {"chill": "Chill", "focus": "Focus", "melancholy": "Melancholy", "energy": "Energy", "romance": "Romance", "night": "Night"}

def norm(s): return unicodedata.normalize("NFC", s or "").replace("\u200c", " ").lower()
def has(text, kw):
    kw = norm(kw)
    if re.search(r"[\u0600-\u06FF]", kw): return kw in text
    return re.search(r"(?<![a-z0-9])" + re.escape(kw) + r"(?![a-z0-9])", text) is not None

def _genre(text):
    for g in TAX["genres"]:
        for s in g["sub"]:
            if any(has(text, k) for k in s["match"] + s.get("match_fa", [])): return g["id"], s["id"]
        if any(has(text, k) for k in g["match"] + g.get("match_fa", [])): return g["id"], None
    return None

def classify(t):
    src = norm(t.get("genre")) + " | " + norm(" ".join(t.get("tags") or []))
    txt = norm(t.get("title")) + " | " + norm(t.get("text"))
    hit = _genre(src) or _genre(txt) or SHELF_HINT.get(t.get("cat")) or ("other", None)
    g, sub = hit
    mtext = norm(t.get("mood")) + " | " + norm(" ".join(t.get("tags") or []))
    moods = [MOOD_ID[m["id"]] for m in TAX["facets"]["mood"]["values"] if any(has(mtext, k) for k in m["match"] + m.get("match_fa", []))]
    if not moods:  # no mood from the source: a gentle default by genre
        moods = ["Energy", "Night"] if g == "hiphop" else ["Focus", "Chill"] if sub in ("lofi", "ambient") else ["Energy"] if g == "electronic" else ["Chill"]
    who = (t.get("title") or "") + " " + ((t.get("artist") or {}).get("name") or "") + " " + (t.get("text") or "")
    lang = "fa" if re.search(r"[پچژگ]|[\u0600-\u06FF]", who) and not re.search(r"[ةى]", who) else "ar" if re.search(r"[\u0600-\u06FF]", who) else "en" if re.search(r"[A-Za-z]", who) else "und"
    voc = "instrumental" if re.search(r"(?<![a-z])(instrumental|beat|no vocals)(?![a-z])|بی ?کلام", norm(who + " " + " ".join(t.get("tags") or []))) else None
    return {"g": g, "sub": sub, "moods": moods, "lang": lang, "vocal": voc}

def annotate(tracks):
    for t in tracks: t.update(classify(t))
    return tracks

def labels():
    """compact labels for the app: main genres with their subgenres (EN/FA)."""
    return [{"id": g["id"], "en": g["en"], "fa": g["fa"], "sub": [{"id": s["id"], "en": s["en"], "fa": s["fa"]} for s in g["sub"]]} for g in TAX["genres"]]

if __name__ == "__main__":
    raw = open(CAT, encoding="utf-8").read()
    head, body = raw[:raw.index("{")], raw[raw.index("{"):raw.rstrip().rstrip(";").rindex("}") + 1]
    data = json.loads(body)
    annotate(data["tracks"]); data["genres"] = labels()
    print(Counter((t["g"], t["sub"]) for t in data["tracks"]).most_common())
    print(Counter(m for t in data["tracks"] for m in t["moods"]))
    with open(CAT, "w", encoding="utf-8") as f:
        f.write(head); json.dump(data, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
