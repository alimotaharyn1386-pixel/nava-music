#!/usr/bin/env python3
"""NAVA cover guard: keep suggestive or partly nude source covers off the site.

  python3 tools/cover_guard.py embed   copy data/cover-overrides.json into data/catalog.js (stdlib only)
  python3 tools/cover_guard.py scan    classify every cover / artist picture not seen before, auto-flag, then embed

How it works
- Every image the catalogue shows (track cover, its source original, artist picture) is checked once; the result is
  kept in data/cover-scan.json keyed by the image reference, so a run only downloads new images.
- Two open models run locally (no image leaves the runner):
    Falconsai/nsfw_image_detection (ViT, Apache-2.0, https://huggingface.co/Falconsai/nsfw_image_detection), label "nsfw";
    NSFWJS InceptionV3 (MIT, https://github.com/infinitered/nsfwjs, model GantMan/nsfw_model) via tools/cover_nsfwjs.cjs.
- Three bands (recalibrated 2026-12-18 on the owner's 8 confirmed and 10 released covers, see docs/cover-guard.md):
    hide    NSFWJS Porn >= 0.85 or Hentai >= 0.65 (the explicit classes only; the broad Porn+Hentai+Sexy sum and
            Falconsai alone hid harmless covers, while most covers the owner hid score near zero on both models);
    pending Falconsai nsfw >= 0.15, or Porn >= 0.40, or Hentai >= 0.35, or Sexy >= 0.30: NOT hidden, the original
            stays on the site and the id is listed under "pending" in data/cover-overrides.json for the owner
            (report only: nothing reads "pending" for display; js/data.js never sees it);
    pass    everything else.
  The models are a coarse first filter: the owner's review of new covers (report "toReview") stays the real check.
- A hide-band image goes into data/cover-overrides.json at once with auto: true (album id when the source has an album,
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
HIDE = {"P": 0.85, "H": 0.65}                         # hide at once (explicit classes)
PEND = {"f": 0.15, "P": 0.40, "H": 0.35, "S": 0.30}    # list for the owner, keep the original on the site

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_catalog  # noqa: E402  (read_prev, embed_overrides)

def verdict(e):
    """'auto' (hide), 'pending' (owner review, still shown) or 'pass'. Entries scored before 2026-12-18 have no
    per-class scores (only f/phs/s) and are never hidden by the model from those: they go to 'pending' if they look
    borderline, so a person decides."""
    if "P" not in e:
        return "pending" if e.get("f", 0) >= PEND["f"] or e.get("phs", 0) >= PEND["P"] else "pass"
    if any(e.get(k, 0) >= v for k, v in HIDE.items()): return "auto"
    if any(e.get(k, 0) >= v for k, v in PEND.items()): return "pending"
    return "pass"

def load(p, dflt):
    try: return json.load(open(p, encoding="utf-8"))
    except Exception: return dflt

def save(p, d, indent=1):
    with open(p, "w", encoding="utf-8") as f: json.dump(d, f, ensure_ascii=False, indent=indent); f.write("\n")

def quality_report():
    """tools/cover_quality.py, report only: measures every track cover and writes data/cover-quality.json. It never
    replaces a cover (owner decision 2026-12-18: no auto-generated covers). Never fails the run."""
    try:
        import PIL, numpy  # noqa: F401
    except Exception:
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pillow==13.0.0", "numpy==2.5.5"], timeout=600)
    try: subprocess.run([sys.executable, os.path.join(ROOT, "tools", "cover_quality.py"), "scan"], cwd=ROOT, timeout=1800)
    except Exception as e: print("WARN cover quality report did not run:", e, file=sys.stderr)

def embed():
    raw = open(CAT, encoding="utf-8").read()
    head = raw[:raw.index("window.NV_CATALOG")]
    data = fetch_catalog.read_prev()
    fetch_catalog.embed_overrides(data)
    with open(CAT, "w", encoding="utf-8") as f:
        f.write(head + "window.NV_CATALOG = "); json.dump(data, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
    print("cover guard: overrides embedded:", {k: len(v) for k, v in (data.get("coverOverrides") or {}).items()})

def refs_of(data):
    """every image reference the site can show, with where it is used"""
    out = {}
    for t in data["tracks"]:
        al = (t.get("album") or {}).get("id")
        for ref, kind in ((t.get("cover"), "cover"), (t.get("origCover"), "cover"), (t["artist"].get("img"), "artist")):
            if ref: out.setdefault(ref, []).append({"kind": kind, "track": t["id"], "album": al, "artist": t["artist"]["id"], "title": t["title"], "by": t["artist"]["name"]})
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
    quality_report()
    data = fetch_catalog.read_prev()
    cache, ov = load(SCAN, {}), load(OV, {"tracks": {}, "albums": {}, "artists": {}, "allow": {}})
    refs = refs_of(data)
    new = [r for r in refs if r not in cache]
    report = {"date": datetime.date.today().isoformat(), "scanned": 0, "flagged": [], "pending": [], "toReview": [], "errors": []}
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
                     "P": round(n.get("Porn", 0), 4), "H": round(n.get("Hentai", 0), 4), "S": round(n.get("Sexy", 0), 4),
                     "v": "pass", "at": report["date"], "models": ("F" if fal else "") + ("N" if n else "")}
                e["v"] = verdict(e)
                cache[ref] = e; report["scanned"] += 1
    # flagged images (new or earlier, not yet released) -> overrides
    allow = ov.setdefault("allow", {})
    for ref, e in cache.items():
        # the band comes from the scores every run, never from a stored verdict: older verdicts ("replace", the
        # 2026-12-16/17 "auto" from the Porn+Hentai+Sexy sum) must not hide anything (owner rule 2026-12-18: only
        # explicit covers are hidden, everything else keeps its original). "pending" is a list only, never a hide.
        v = verdict(e)
        if v not in ("auto", "pending") or ref not in refs: continue
        for u in refs[ref]:
            if u["kind"] == "artist" and not any(x["kind"] == "cover" for x in refs[ref]):
                key, sect = u["artist"], "artists"
            else:
                key, sect = (u["album"], "albums") if u["album"] else (u["track"], "tracks")
            ov.setdefault(sect, {})
            if key in allow or u["track"] in allow or key in ov[sect] or u["track"] in ov.get("tracks", {}) or (u["album"] and u["album"] in ov.get("albums", {})): continue
            score = " ".join("%s=%s" % (k, e[k]) for k in ("f", "P", "H", "S", "phs") if k in e)
            if v == "pending":   # shown as is; the owner moves it to a hide section or to "allow"
                if key in ov.setdefault("pending", {}): continue
                ov["pending"][key] = {"section": sect, "title": u["title"], "artist": u["by"], "reason": "model: " + score, "flagged": report["date"]}
                report["pending"].append({"id": key, "section": sect, "title": u["title"], "artist": u["by"], "ref": ref[:160]}); continue
            ov[sect][key] = {"title": u["title"], "artist": u["by"], "reason": "auto: model score " + score, "auto": True, "flagged": report["date"]}
            report["flagged"].append({"id": key, "section": sect, "title": u["title"], "artist": u["by"], "ref": ref[:160]})
    report["toReview"] = sorted({u["track"] for r, e in cache.items() if r in refs and e.get("v") == "pass" and e.get("at") == report["date"] for u in refs[r]})
    save(SCAN, dict(sorted(cache.items())), indent=0)
    save(OV, ov)
    rep = load(REPORT, {}); rep["covers"] = report; save(REPORT, rep)
    print("cover guard: new images", report["scanned"], "| flagged", len(report["flagged"]), "| pending", len(report["pending"]), "| new covers to look at", len(report["toReview"]), "| errors", len(report["errors"]))
    embed()
    return 0

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "scan"
    if cmd == "embed": embed(); sys.exit(0)
    sys.exit(scan())
