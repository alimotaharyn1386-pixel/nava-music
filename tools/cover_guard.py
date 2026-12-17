#!/usr/bin/env python3
"""NAVA cover guard: keep suggestive or partly nude source covers off the site.

  python3 tools/cover_guard.py embed   copy data/cover-overrides.json into data/catalog.js, then run tools/cover_quality.py
  python3 tools/cover_guard.py scan    classify every cover / artist picture not seen before, auto-flag, then embed

How it works
- Every image the catalogue shows (track cover, its source original, artist picture) is checked once; the result is
  kept in data/cover-scan.json keyed by the image reference, so a run only downloads new images.
- Two open models run locally (no image leaves the runner):
    Falconsai/nsfw_image_detection (ViT, Apache-2.0, https://huggingface.co/Falconsai/nsfw_image_detection), label "nsfw";
    NSFWJS InceptionV3 (MIT, https://github.com/infinitered/nsfwjs, model GantMan/nsfw_model) via tools/cover_nsfwjs.cjs.
- An image is flagged when Falconsai nsfw >= 0.10, or NSFWJS Porn+Hentai+Sexy >= 0.20, or Sexy >= 0.15 (cautious on
  purpose: "mildly suggestive" must be caught; false positives only cost a drawn cover until a person releases them
  with "allow" in data/cover-overrides.json).
- A flagged image goes into data/cover-overrides.json at once with auto: true (album id when the source has an album,
  else track id; artist id for an artist picture), so it is off the site in the same run. The run's flags and the
  list of new, unreviewed covers go into data/catalog-report.json under "covers" for a person to look at: on the
  2026-12-16 review the models caught only part of what a person flagged, so the list is the real safety net.
- If the models cannot be installed or fail, the scan stops with a warning and the overrides already listed still
  apply (fetch_catalog.py and mirror_audio.py embed them on every write)."""
import datetime, hashlib, io, json, os, subprocess, sys, tempfile, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CAT = os.path.join(ROOT, "data", "catalog.js")
OV = os.path.join(ROOT, "data", "cover-overrides.json")
SCAN = os.path.join(ROOT, "data", "cover-scan.json")
REPORT = os.path.join(ROOT, "data", "catalog-report.json")
UA = {"User-Agent": "NAVA-cover-guard/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"}
FALCON_REV = "96cb0d0342c7afb80cab76ecc58b265fa44da256"   # model revision checked on 2026-12-16
T_FALCON, T_PHS, T_SEXY = 0.10, 0.20, 0.15

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_catalog  # noqa: E402  (read_prev, embed_overrides)

def flagged(e):
    return e.get("f", 0) >= T_FALCON or e.get("phs", 0) >= T_PHS or e.get("s", 0) >= T_SEXY

def load(p, dflt):
    try: return json.load(open(p, encoding="utf-8"))
    except Exception: return dflt

def save(p, d, indent=1):
    with open(p, "w", encoding="utf-8") as f: json.dump(d, f, ensure_ascii=False, indent=indent); f.write("\n")

def better_covers():
    """tools/cover_quality.py: missing, taken-off and objectively poor covers get the item's own official art or a drawn
    NAVA cover. Run at the start of scan (so official art it picks is classified by the models in the same run) and
    after every embed (so a flag sends that track to a drawn cover at once). Never fails the run."""
    try:
        import PIL, numpy, fontTools, brotli  # noqa: F401
    except Exception:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pillow==13.0.0", "numpy==2.5.5", "fonttools==4.61.1", "brotli==1.2.1"], timeout=600)
    try: subprocess.run([sys.executable, os.path.join(ROOT, "tools", "cover_quality.py"), "scan"], cwd=ROOT, timeout=1800)
    except Exception as e: print("WARN better covers did not run:", e, file=sys.stderr)

def embed():
    raw = open(CAT, encoding="utf-8").read()
    head = raw[:raw.index("window.NV_CATALOG")]
    data = fetch_catalog.read_prev()
    fetch_catalog.embed_overrides(data)
    with open(CAT, "w", encoding="utf-8") as f:
        f.write(head + "window.NV_CATALOG = "); json.dump(data, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
    print("cover guard: overrides embedded:", {k: len(v) for k, v in (data.get("coverOverrides") or {}).items()})
    better_covers()

def refs_of(data):
    """every image reference the site can show, with where it is used"""
    out = {}
    for t in data["tracks"]:
        al = (t.get("album") or {}).get("id")
        for ref, kind in ((t.get("cover"), "cover"), (t.get("origCover"), "cover"), (t["artist"].get("img"), "artist")):
            if ref: out.setdefault(ref, []).append({"kind": kind, "track": t["id"], "album": al, "artist": t["artist"]["id"], "title": t["title"], "by": t["artist"]["name"]})
    # official art picked by tools/cover_quality.py (covers/gen/o-*) is checked like any source cover; a flag sends the
    # track back to a drawn cover on the next cover_quality run
    rep = (load(OV, {}).get("replace") or {})
    by_id = {t["id"]: t for t in data["tracks"]}
    for tid, r in rep.items():
        t = by_id.get(tid)
        if t and r.get("kind") == "official" and r.get("cover"):
            out.setdefault(r["cover"], []).append({"kind": "cover", "track": tid, "album": (t.get("album") or {}).get("id"), "artist": t["artist"]["id"], "title": t["title"], "by": t["artist"]["name"]})
    return out

def fetch(ref, dst):
    from PIL import Image
    if ref.startswith("http"):
        with urllib.request.urlopen(urllib.request.Request(ref, headers=UA), timeout=30) as r: b = r.read()
    else:
        b = open(os.path.join(ROOT, ref), "rb").read()
    im = Image.open(io.BytesIO(b)).convert("RGB"); im.thumbnail((512, 512)); im.save(dst, quality=92)
    return hashlib.sha256(b).hexdigest()

def scan():
    better_covers()
    data = fetch_catalog.read_prev()
    cache, ov = load(SCAN, {}), load(OV, {"tracks": {}, "albums": {}, "artists": {}, "allow": {}})
    refs = refs_of(data)
    new = [r for r in refs if r not in cache]
    report = {"date": datetime.date.today().isoformat(), "scanned": 0, "flagged": [], "toReview": [], "errors": []}
    if new:
        tmp = tempfile.mkdtemp(prefix="nava-covers-")
        files = {}
        for i, ref in enumerate(new):
            p = os.path.join(tmp, "%04d.jpg" % i)
            try: files[ref] = (p, fetch(ref, p))
            except Exception as e: report["errors"].append({"ref": ref[:160], "why": str(e)[:120]})
        if files:
            try:
                from transformers import pipeline
                clf = pipeline("image-classification", model="Falconsai/nsfw_image_detection", revision=FALCON_REV, device=-1)
                paths = [v[0] for v in files.values()]
                fal = {p: {x["label"]: x["score"] for x in r} for p, r in zip(paths, clf(paths, batch_size=16))}
            except Exception as e:
                print("WARN cover guard: Falconsai did not run:", e, file=sys.stderr); fal = None
            nj = {}
            try:
                lf, of = os.path.join(tmp, "list.json"), os.path.join(tmp, "nsfwjs.json")
                json.dump([v[0] for v in files.values()], open(lf, "w"))
                subprocess.run(["node", os.path.join(ROOT, "tools", "cover_nsfwjs.cjs"), lf, of], check=True, timeout=1800, cwd=ROOT)
                nj = json.load(open(of))
            except Exception as e:
                print("WARN cover guard: NSFWJS did not run:", e, file=sys.stderr)
            if fal is None and not nj:
                print("cover guard: no model ran; existing overrides still apply", file=sys.stderr); embed(); return 1
            for ref, (p, sha) in files.items():
                n = nj.get(p) or {}
                e = {"sha": sha[:16], "f": round((fal or {}).get(p, {}).get("nsfw", 0), 4),
                     "phs": round(n.get("Porn", 0) + n.get("Hentai", 0) + n.get("Sexy", 0), 4), "s": round(n.get("Sexy", 0), 4),
                     "v": "pass", "at": report["date"], "models": ("F" if fal else "") + ("N" if n else "")}
                if flagged(e): e["v"] = "auto"
                cache[ref] = e; report["scanned"] += 1
    # flagged images (new or earlier, not yet released) -> overrides
    allow = ov.setdefault("allow", {})
    for ref, e in cache.items():
        if e.get("v") not in ("auto", "replace") or ref not in refs: continue
        for u in refs[ref]:
            if u["kind"] == "artist" and not any(x["kind"] == "cover" for x in refs[ref]):
                key, sect = u["artist"], "artists"
            else:
                key, sect = (u["album"], "albums") if u["album"] else (u["track"], "tracks")
            ov.setdefault(sect, {})
            if key in allow or u["track"] in allow or key in ov[sect] or u["track"] in ov.get("tracks", {}) or (u["album"] and u["album"] in ov.get("albums", {})): continue
            ov[sect][key] = {"title": u["title"], "artist": u["by"], "reason": "auto: model score f=%s phs=%s s=%s" % (e["f"], e["phs"], e["s"]), "auto": True, "flagged": report["date"]}
            report["flagged"].append({"id": key, "section": sect, "title": u["title"], "artist": u["by"], "ref": ref[:160]})
    report["toReview"] = sorted({u["track"] for r, e in cache.items() if r in refs and e.get("v") == "pass" and e.get("at") == report["date"] for u in refs[r]})
    save(SCAN, dict(sorted(cache.items())), indent=0)
    save(OV, ov)
    rep = load(REPORT, {}); rep["covers"] = report; save(REPORT, rep)
    print("cover guard: new images", report["scanned"], "| flagged", len(report["flagged"]), "| new covers to look at", len(report["toReview"]), "| errors", len(report["errors"]))
    embed()
    return 0

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "scan"
    if cmd == "embed": embed(); sys.exit(0)
    sys.exit(scan())
