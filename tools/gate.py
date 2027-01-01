#!/usr/bin/env python3
"""NAVA admission gate and 1-for-1 quality swaps (2027-01-01, Ali: "only really good tracks in every genre; a weak
track is always replaced by a similar better one; root out the growth of instrumentals — keep the count under control").

Why instrumentals kept growing: every catalogue run read ~300 new Internet Archive releases (Netlabels + archived
Jamendo) and admitted every track that passed the metadata rules. Those collections are mostly instrumental
electronic music, and nothing at admission knew whether a track had a voice or was pleasant to hear.

The gate, run in catalog.yml after the audio check, the voice tag and the musical-quality check:
  * A track added on or after GATE_FROM stays off the site ("held") until it has been listened to (tools/audio_check.py)
    AND scored for musical quality (tools/aes_check.py). Then it is decided once:
      - rejected: harsh sound, content enjoyment (CE) below CE_MIN, or a quality score below its genre's weakest fifth.
      - a VOICE track that passes is admitted. If its genre holds a clearly weaker instrumental (score at least MARGIN
        lower and weak on its own: CE < WEAK_CE or score < WEAK_SCORE), that instrumental is retired for it (a swap).
      - an INSTRUMENTAL (or unclear) track that passes is admitted ONLY as a swap for a clearly weaker instrumental of
        the same genre. So the number of instrumental tracks can never grow; it only falls as voice tracks replace weak
        ones. With no weaker instrumental to replace, it is rejected ("instrumental ceiling").
      - Persian tracks (goal 500) and the curated releases are admitted on quality alone and are never retired.
  * Nothing is ever removed without a better track of the same genre taking its place. At most RETIRE_MAX of the
    catalogue is retired in one run (the catalogue's own stop rule is 5 %).
  * Decisions live in data/quality-gate.json; tools/fetch_catalog.py keeps rejected and retired tracks out for good.

  * Ceiling (Ali 2027-01-01, "yes, a very good idea"): on the site, instrumental tracks are at most SHARE_MAX of the
    tracks whose voice was heard. The weakest instrumentals beyond it (lowest rank inside their own genre) rest off the
    lists ("rest": js/data.js keeps them out of every shelf, genre, album, artist page and mix, but a liked song,
    a playlist entry, the history or a shared link still plays them); nothing is deleted, and each run works the set out again, so a resting track comes back as voice
    tracks arrive. Classical, cinematic, Persian traditional, Persian and curated tracks never rest.

  python3 tools/gate.py            decide, apply to the catalogue, write data/quality-gate.json
  python3 tools/gate.py --dry      decide and print, change nothing
"""
import collections, datetime, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import catio  # noqa: E402
import audio_check as A  # noqa: E402
import quality as Q  # noqa: E402

GATE = os.path.join(HERE, "..", "data", "quality-gate.json")
GATE_FROM = "2026-12-31"
CE_MIN = 5.5          # sandbox test: poor live/lo-fi recordings 3.7-4.8, produced releases 7-8; catalogue median 6.8
WEAK_CE = 5.5
WEAK_SCORE = 60
MARGIN = 10
RETIRE_MAX = 0.03
SHARE_MAX = 0.5
NATURAL_INSTRUMENTAL = {"classical", "cinematic", "persian-traditional"}
EXEMPT_CATS = {"persian", "persian-rap", "historic"}
CURATED = ("ia-mortaz", "ia-isolation", "ia-fading-colors", "ia-dawn-of-darkness", "ia-loc-jukebox")


def load():
    try:
        with open(GATE, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return {}


def protected(t):
    return t.get("cat") in EXEMPT_CATS or t["id"].startswith(CURATED)


def main(dry=False):
    d = catio.read(); T = d["tracks"]
    st = load(); st.setdefault("admitted", {}); st.setdefault("rejected", {}); st.setdefault("retired", {})
    scan = A.load_json(A.SCAN, {"tracks": {}}).get("tracks", {})
    q = Q.compute(T)
    today = datetime.date.today().isoformat()
    byid = {t["id"]: t for t in T}

    new = [t for t in T if (t.get("added") or "") >= GATE_FROM and t["id"] not in st["admitted"]]
    old = [t for t in T if t not in new]
    # genre floors from the tracks already on the site (weakest fifth)
    sc = collections.defaultdict(list)
    for t in old: sc[t.get("g")].append(q[t["id"]]["s"])
    floor = {g: sorted(v)[len(v) // 5] for g, v in sc.items() if len(v) >= 10}

    # swap targets per genre: weak instrumentals already on the site, weakest first
    def inst(i): return q[i]["voice"] != "vocal"
    pool = collections.defaultdict(list)
    for t in old:
        i = t["id"]
        if protected(t) or q[i]["voice"] != "instrumental": continue      # only tracks heard as instrumental are retired
        x = q[i]
        if (x.get("ce") is not None and x["ce"] < WEAK_CE) or x["s"] < WEAK_SCORE: pool[t.get("g")].append(i)
    for g in pool: pool[g].sort(key=lambda i: q[i]["s"])

    budget = int(RETIRE_MAX * len(T)); n = collections.Counter(); retire = {}
    # best candidates first, voice before instrumental, so the swap budget goes to the strongest upgrades
    new.sort(key=lambda t: (q[t["id"]]["voice"] != "vocal", -q[t["id"]]["s"]))
    held = set()
    for t in new:
        i, x = t["id"], q[t["id"]]
        r = scan.get(i)
        if not r or "err" in r or x.get("ce") is None:
            held.add(i); n["waiting"] += 1; continue
        v = A.verdict(r)
        why = ("harsh sound" if v["harsh"] else f"enjoyment {x['ce']} < {CE_MIN}" if x["ce"] < CE_MIN
               else f"score {x['s']} below genre floor {floor.get(t.get('g'))}" if x["s"] < floor.get(t.get("g"), 0) else None)
        if why:
            st["rejected"][i] = {"why": why, "date": today}; n["rejected"] += 1; continue
        if protected(t):
            st["admitted"][i] = today; n["admitted (Persian/curated)"] += 1; continue
        tgt = None
        cand = pool.get(t.get("g")) or []
        if cand and budget > 0 and q[cand[0]]["s"] <= x["s"] - MARGIN: tgt = cand.pop(0)
        if x["voice"] == "vocal":
            st["admitted"][i] = today; n["admitted voice"] += 1
        elif tgt:
            st["admitted"][i] = today; n["admitted instrumental (swap)"] += 1
        else:
            st["rejected"][i] = {"why": "instrumental ceiling: no weaker instrumental of its genre to replace", "date": today}
            n["rejected"] += 1; n["instrumental ceiling"] += 1; continue
        if tgt:
            retire[tgt] = i; budget -= 1
            st["retired"][tgt] = {"for": i, "date": today, "was": q[tgt]["s"], "now": x["s"], "g": t.get("g"),
                                  "title": byid[tgt].get("title"), "by": byid[i].get("title")}
    gone = set(retire) | {t["id"] for t in new if t["id"] in st["rejected"]}
    kept = [t for t in T if t["id"] not in gone and t["id"] not in st["retired"] and t["id"] not in st["rejected"]]
    for t in kept:
        t.pop("rest", None)
        if t["id"] in held: t["held"] = 1
    # ceiling: the weakest instrumentals beyond SHARE_MAX rest off the site (reversible, worked out again every run)
    vis0 = [t for t in kept if not t.get("held")]
    ni0 = sum(1 for t in vis0 if q[t["id"]]["voice"] == "instrumental")
    nv0 = sum(1 for t in vis0 if q[t["id"]]["voice"] == "vocal")
    over = ni0 - int(SHARE_MAX / (1 - SHARE_MAX) * nv0)
    rest = []
    if over > 0:
        sc2 = collections.defaultdict(list)
        for t in vis0: sc2[t.get("g")].append(q[t["id"]]["s"])
        for g in sc2: sc2[g].sort()
        import bisect
        rank = lambda t: bisect.bisect_left(sc2[t.get("g")], q[t["id"]]["s"]) / max(1, len(sc2[t.get("g")]) - 1)
        cand = [t for t in vis0 if q[t["id"]]["voice"] == "instrumental" and not protected(t) and t.get("g") not in NATURAL_INSTRUMENTAL]
        cand.sort(key=lambda t: (rank(t), q[t["id"]]["s"]))
        rest = cand[:over]
        for t in rest: t["rest"] = 1
    n["resting (ceiling)"] = len(rest)
    st["resting"] = len(rest)
    vis = [t for t in kept if not t.get("held") and not t.get("rest")]
    ni = sum(1 for t in vis if q[t["id"]]["voice"] == "instrumental")
    nv = sum(1 for t in vis if q[t["id"]]["voice"] == "vocal")
    summ = {"date": today, "tracks": len(T), "after": len(kept), "visible": len(vis), "instrumentalVisible": ni, "vocalVisible": nv,
            "instrumentalShareOfHeard": round(ni / max(1, ni + nv), 3), "swaps": len(retire), **dict(n)}
    print("gate:", json.dumps(summ))
    if dry: return summ
    st["last"] = summ
    d["tracks"] = kept
    head = open(catio.CAT, encoding="utf-8").readline()
    catio.write(d, head if head.startswith("/*") else "/* NAVA open catalogue. Do not edit by hand. */\n")
    with open(GATE, "w", encoding="utf-8") as f: json.dump(st, f, ensure_ascii=False, indent=0, sort_keys=True)
    return summ


if __name__ == "__main__":
    main(dry="--dry" in sys.argv)
