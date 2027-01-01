#!/usr/bin/env python3
"""NAVA track quality score — REPORT ONLY (2026-12-31, Ali: "only really good tracks should stay in every genre;
a weak track is always replaced by a similar better one"). Step 1 of that plan: measure, rank within each genre,
change nothing. Step 2 (swaps) will read data/quality.json; it never removes a track without a better similar one.

Score 0-100 = four parts, each from data NAVA already holds (no network):
  sound 0-45         what NAVA's audio check measured (data/audio-scan.json, tools/audio_check.py verdict):
                     -10 per harsh signal (sharp, shrill, noisy, clipped, noise-class, muffled), narrow bandwidth
                     -15 (<10 kHz) / -8 (<12.5 kHz) / -3 (<14 kHz), very quiet (< -30 dBFS) -5.
                     A Releases copy still in the old 64 kbps encoding (data/mirror.json has no "q") is not marked
                     down for bandwidth: that is NAVA's copy, not the music. Not listened to yet / unreadable: 30.
  popularity 0-25    the track's plays (Audius) or its item's downloads (Internet Archive) as a percentile WITHIN its
                     own source group, so sources with different counters are not compared. No counter (Jamendo): 12.
  craft 0-15         source bitrate (>=192 kbps 5, >=128 3, lower 0, unknown 3); length 2-7 min 5, 1.5-2 or 7-10
                     min 3, else 0; voice heard clearly (vocal or instrumental) 5, uncertain 2.
  presentation 0-15  a real cover 8; a clean title 7 (file-like names, track numbers, underscores, "untitled",
                     "track 3", a title equal to the artist: -3 or -4 each, floor 0).
Each track also gets its rank inside its genre ("pct", 0 = weakest, 100 = best).

q2 (2026-12-31): once a track has been heard by tools/aes_check.py (Meta Audiobox Aesthetics), its score becomes
  music 0-40 (60 % content enjoyment + 40 % production quality, 3 -> 0 and 8 -> 40), sound 0-30, popularity 0-15,
  craft 0-8, presentation 0-7. A track not heard yet keeps the four-part score above.

  python3 tools/quality.py            write data/quality.json (per track) and data/quality-report.json (per genre)
"""
import collections, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
DATA = os.path.join(ROOT, "data")
sys.path.insert(0, HERE)
import catio  # noqa: E402
import audio_check as A  # noqa: E402

VERSION = "q2"


def load(p, d):
    try:
        with open(os.path.join(DATA, p), encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return d


def group(t):
    return t.get("via") or t.get("source") or "?"


def sound(t, r, mq):
    if not r or "err" in r or not r.get("clips"): return 30, ["not listened"]
    v = A.verdict(r)
    s, why = 45, []
    for w in v["harshWhy"]:
        s -= 10; why.append(w)
    cs = r["clips"]
    med = lambda k: sorted(c.get(k, 0) for c in cs)[len(cs) // 2]
    old_copy = "/releases/download/" in (t.get("src") or "") and not mq.get(t["id"], {}).get("q")
    bw = med("bw")
    if not old_copy and "muffled" not in v["harshWhy"]:
        if 0 < bw < 10000: s -= 15; why.append("narrow")
        elif 0 < bw < 12500: s -= 8; why.append("narrowish")
        elif 0 < bw < 14000: s -= 3
    if med("db") < -30: s -= 5; why.append("quiet")
    return max(0, s), why


TRACKNO = re.compile(r"^\s*(\d{1,3}\s*[-_.)]|\(\d+\)|\[\d+\])")
FILEISH = re.compile(r"\.(mp3|wav|ogg|flac)\b|_|(?<![a-z])(track|untitled|audio|song)\s*\d*$", re.I)


def presentation(t):
    s, why = (8 if t.get("cover") else 0), ([] if t.get("cover") else ["no cover"])
    title, art = (t.get("title") or "").strip(), ((t.get("artist") or {}).get("name") or "").strip()
    p = 7
    if TRACKNO.search(title): p -= 3; why.append("track number")
    if FILEISH.search(title): p -= 4; why.append("file-like title")
    if len(re.sub(r"\W", "", title)) < 2 or title.lower() == art.lower(): p -= 3; why.append("weak title")
    return s + max(0, p), why


def craft(t, r):
    k = t.get("kbps")
    s = 3 if not k else 5 if k >= 192 else 3 if k >= 128 else 0
    d = t.get("dur") or 0
    s += 5 if 120 <= d <= 420 else 3 if 90 <= d <= 600 else 0
    v = A.verdict(r)["vocal"] if r and r.get("clips") else None
    s += 5 if v in ("vocal", "instrumental") else 2
    return s


def compute(T):
    """score every track in T (no ranking); used by main() and by tools/gate.py."""
    scan = load("audio-scan.json", {}).get("tracks", {})
    mq = load("mirror.json", {})
    aes = load("aes-scan.json", {}).get("tracks", {})
    plays = collections.defaultdict(list)
    for t in T:
        if t.get("plays"): plays[group(t)].append(t["plays"])
    for g in plays: plays[g].sort()

    def pop(t):
        L = plays.get(group(t))
        if not L or not t.get("plays"): return 12
        import bisect
        return round(25 * bisect.bisect_left(L, t["plays"]) / max(1, len(L) - 1))

    out = {}
    for t in T:
        r = scan.get(t["id"])
        s1, w1 = sound(t, r, mq)
        s3, w3 = presentation(t)
        parts = {"sound": s1, "pop": pop(t), "craft": craft(t, r), "look": s3}
        a = aes.get(t["id"])
        if a and "err" not in a and a.get("CE") is not None:      # musical quality heard (tools/aes_check.py)
            n = lambda x: min(1.0, max(0.0, (x - 3.0) / 5.0))     # 3 -> 0, 8 -> 1 on the model's 1-10 scale
            parts = {"music": round(40 * (0.6 * n(a["CE"]) + 0.4 * n(a["PQ"]))), "sound": round(s1 * 30 / 45),
                     "pop": round(parts["pop"] * 15 / 25), "craft": round(parts["craft"] * 8 / 15), "look": round(s3 * 7 / 15)}
        out[t["id"]] = {"s": sum(parts.values()), "p": parts, "why": w1 + w3, "g": t.get("g"), "cat": t.get("cat"),
                        "voice": {"v": "vocal", "i": "instrumental"}.get(t.get("heard")) or (t.get("vocal") or "?"),
                        "ce": (a or {}).get("CE") if a and "err" not in a else None}
    return out


def main():
    d = catio.read(); T = d["tracks"]
    out = compute(T)
    by = collections.defaultdict(list)
    for i, x in out.items(): by[x["g"]].append(i)
    rep = {"v": VERSION, "tracks": len(out), "genres": {}}
    for g, ids in sorted(by.items(), key=lambda kv: -len(kv[1])):
        ids.sort(key=lambda i: out[i]["s"])
        for k, i in enumerate(ids): out[i]["pct"] = round(100 * k / max(1, len(ids) - 1))
        sc = [out[i]["s"] for i in ids]
        vc = collections.Counter(out[i]["voice"] for i in ids)
        rep["genres"][g] = {"n": len(ids), "median": sc[len(sc) // 2], "p20": sc[len(sc) // 5],
                            "vocal": vc["vocal"], "instrumental": vc["instrumental"], "unknown": len(ids) - vc["vocal"] - vc["instrumental"],
                            "below50": sum(1 for s in sc if s < 50),
                            "weakest": [{"id": i, "s": out[i]["s"], "why": out[i]["why"]} for i in ids[:5]]}
    allsc = sorted(x["s"] for x in out.values())
    rep["median"] = allsc[len(allsc) // 2]
    rep["below50"] = sum(1 for s in allsc if s < 50)
    rep["histogram"] = dict(sorted(collections.Counter(s // 10 * 10 for s in allsc).items()))
    with open(os.path.join(DATA, "quality.json"), "w", encoding="utf-8") as f:
        json.dump({"v": VERSION, "tracks": out}, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(DATA, "quality-report.json"), "w", encoding="utf-8") as f:
        json.dump(rep, f, ensure_ascii=False, indent=1)
    print(f"quality: {len(out)} tracks, median {rep['median']}, below 50: {rep['below50']}, histogram {rep['histogram']}")


if __name__ == "__main__":
    main()
