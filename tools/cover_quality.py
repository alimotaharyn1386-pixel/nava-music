#!/usr/bin/env python3
"""NAVA cover quality REPORT: measure every track cover and flag the ones that look broken. Report only.

  python3 tools/cover_quality.py scan            score every track cover, write data/cover-quality.json, print a summary
  python3 tools/cover_quality.py sheet OUT.png   contact sheet of every cover the rules flag (for a person to look at)

It never replaces, hides or redraws a cover (owner decision 2026-12-18: no auto-generated covers; a track with no cover,
or one taken off by tools/cover_guard.py, shows the owner's own fallback design drawn in js/ui/core.js).

Rules (measured on the image itself; thresholds documented in docs/cover-guard.md):
   broken    the reference does not load or decode
   low-res   shortest side < 250 px (the site shows covers at up to ~200 CSS px in lists)
   aspect    width/height differs from square by more than 10 %
   blank     grey-level entropy < 1.0 bits and standard deviation < 3 (a near-uniform, empty picture)
   blur      variance of the Laplacian < 20 on a 256x256 grey copy (extreme blur only; OpenCV's Laplacian operator)
   frame     solid bands on all four edges, each >= 9 % of the side, AND the picture inside is small: <= 50 % of the
             side on both axes and < 250 source px (a small image pasted on a canvas, not a designed white border)
   letterbox near-uniform bands on two opposite edges, each >= 12 %, whose colour differs from the middle by > 40
   disc      corners and centre share one plain colour and the picture surrounds the centre (a CD label)
A cover is flagged ("bad") only with >= 2 independent signals, or when broken. A single signal is kept as a note
("weak:<rule>"): a dark, minimal or framed design can trip one rule on purpose. Ids in data/cover-overrides.json "keep"
are covers a person confirmed as deliberate designs; the report lists them as kept, never as flagged.
Monochrome text-only (two colours >= 90 %) is a note too."""
import datetime, io, json, os, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OV = os.path.join(ROOT, "data", "cover-overrides.json")
QC = os.path.join(ROOT, "data", "cover-quality.json")
UA = {"User-Agent": "NAVA-cover-quality/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"}
VERSION = 3   # bump to re-measure every cover
MIN_SIDE, ASPECT, ENT_BLANK, STD_BLANK, LAP_BLUR = 250, 0.10, 1.0, 3, 20   # 2026-12-18: blank was 1.6/12
FRAME_INNER = 0.50   # frame only when the inner picture is <= half the side (and < MIN_SIDE source px)
MIN_SIGNALS = 2      # a cover is flagged only with this many independent signals (broken excepted)
FRAME_ALL, LETTER_PAIR, LETTER_SYM, LETTER_CONTRAST = 0.09, 0.12, 0.03, 40

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_catalog  # noqa: E402

def load(p, d):
    try: return json.load(open(p, encoding="utf-8"))
    except Exception: return d

def save(p, d, indent=1):
    with open(p, "w", encoding="utf-8") as f: json.dump(d, f, ensure_ascii=False, indent=indent); f.write("\n")

def get_bytes(ref, timeout=30):
    if ref.startswith("http"):
        with urllib.request.urlopen(urllib.request.Request(ref, headers=UA), timeout=timeout) as r: return r.read()
    return open(os.path.join(ROOT, ref), "rb").read()

# ---------------------------------------------------------------- 1. detect
def measure(b):
    import numpy as np
    from PIL import Image
    im = Image.open(io.BytesIO(b)); im.load(); w, h = im.size
    rgb = im.convert("RGB")
    g = np.asarray(rgb.convert("L").resize((256, 256), Image.BILINEAR), dtype=np.float32)
    hist = np.bincount(g.astype(np.uint8).ravel(), minlength=256) / g.size
    ent = float(-(hist[hist > 0] * np.log2(hist[hist > 0])).sum())
    lap = g[:-2, 1:-1] + g[2:, 1:-1] + g[1:-1, :-2] + g[1:-1, 2:] - 4 * g[1:-1, 1:-1]
    a = np.asarray(rgb.resize((256, 256), Image.BILINEAR), dtype=np.float32)
    def band(arr):
        edge, n = arr[0].mean(0), 0
        for r in arr:
            if r.std(0).max() < 6 and np.abs(r.mean(0) - edge).max() < 10: n += 1
            else: break
        return n / arr.shape[0], edge
    T = a.transpose(1, 0, 2)
    bs = [band(a), band(a[::-1]), band(T), band(T[::-1])]
    mid = a[64:192, 64:192].reshape(-1, 3).mean(0)
    q = (a // 32).astype(int); keys = q[..., 0] * 64 + q[..., 1] * 8 + q[..., 2]
    cnt = np.sort(np.bincount(keys.ravel(), minlength=512))[::-1] / keys.size
    sat = float(np.asarray(rgb.convert("HSV").resize((64, 64)), dtype=np.float32)[..., 1].mean() / 255)
    k = 20   # corners and centre (20 px of 256): a disc/label picture shows the same plain colour in all five
    pts = [a[:k, :k], a[:k, -k:], a[-k:, :k], a[-k:, -k:], a[128 - k // 2:128 + k // 2, 128 - k // 2:128 + k // 2]]
    pc = [p.reshape(-1, 3).mean(0) for p in pts]
    ring = [a[128 + dy - 4:128 + dy + 4, 128 + dx - 4:128 + dx + 4].reshape(-1, 3).mean(0) for dx, dy in ((64, 0), (-64, 0), (0, 64), (0, -64))]
    disc = (all(p.reshape(-1, 3).std(0).max() < 6 for p in pts) and max(float(np.abs(x - pc[0]).max()) for x in pc) < 12
            and sum(float(np.abs(x - pc[0]).max()) > 30 for x in ring) >= 3)   # picture all around the hole
    return {"disc": bool(disc), "w": w, "h": h, "ent": round(ent, 3), "std": round(float(g.std()), 1), "lapv": round(float(lap.var()), 1),
            "bands": [round(x[0], 3) for x in bs], "bandc": [round(float(np.abs(x[1] - mid).max()), 1) for x in bs],
            "top2": round(float(cnt[:2].sum()), 3), "sat": round(sat, 3)}

def verdict(m):
    """(reasons that flag the cover, low-confidence notes)"""
    if "err" in m: return ["broken"], []
    r, notes = [], []
    if min(m["w"], m["h"]) < MIN_SIDE: r.append("low-res")
    if abs(m["w"] / m["h"] - 1) > ASPECT: r.append("aspect")
    if m["ent"] < ENT_BLANK and m["std"] < STD_BLANK: r.append("blank")
    if m["lapv"] < LAP_BLUR: r.append("blur")
    b, c = m["bands"], m["bandc"]
    inner = min(1 - b[0] - b[1], 1 - b[2] - b[3])   # bands: top, bottom, left, right (fractions of the side)
    if min(b) >= FRAME_ALL and inner <= FRAME_INNER and inner * min(m["w"], m["h"]) < MIN_SIDE: r.append("frame")
    elif any(b[i] >= LETTER_PAIR and b[j] >= LETTER_PAIR and abs(b[i] - b[j]) <= LETTER_SYM and min(c[i], c[j]) > LETTER_CONTRAST
             for i, j in ((0, 1), (2, 3))): r.append("letterbox")
    if m.get("disc") and m["std"] > 20: r.append("disc")
    if len(r) < MIN_SIGNALS:   # one signal alone is not proof: a deliberate dark/minimal/framed design can trip it
        notes += ["weak:" + x for x in r]; r = []
    if not r and m["sat"] < 0.03 and m["top2"] >= 0.9: notes.append("text-only?")
    return r, notes

def score(ref, cache, today):
    if ref in cache and cache[ref].get("v") == VERSION:   # verdict re-derived so threshold changes apply at once
        e = cache[ref]; e["bad"], e["notes"] = verdict(e); return e
    try: m = measure(get_bytes(ref))
    except Exception as e: m = {"err": str(e)[:100]}
    r, n = verdict(m)
    cache[ref] = dict(m, bad=r, notes=n, v=VERSION, at=today)
    if "err" in m: cache[ref].pop("v")   # a failed read is measured again next run (it may be transient)
    return cache[ref]

# ---------------------------------------------------------------- report
def scan():
    today = datetime.date.today().isoformat()
    data = fetch_catalog.read_prev()
    ov = load(OV, {}); cache = {k: v for k, v in load(QC, {}).items() if not k.startswith("_")}
    keep = set(ov.get("keep") or {})
    from concurrent.futures import ThreadPoolExecutor   # network bound
    refs = sorted({t["cover"] for t in data["tracks"] if t.get("cover") and not (cache.get(t["cover"]) or {}).get("v") == VERSION})
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda r: score(r, cache, today), refs))
    flagged, weak, kept, nocover = {}, {}, [], 0
    for t in data["tracks"]:
        if not t.get("cover"): nocover += 1; continue
        s = score(t["cover"], cache, today)
        if t["id"] in keep: kept.append(t["id"]); continue
        if s["bad"]: flagged[t["id"]] = "+".join(s["bad"])
        w = [n[5:] for n in s.get("notes", []) if n.startswith("weak:")]
        if w: weak[t["id"]] = "+".join(w)
    by = {}
    for r in flagged.values(): by[r] = by.get(r, 0) + 1
    cache["_summary"] = {"at": today, "tracks": len(data["tracks"]), "noCover": nocover, "flagged": dict(sorted(flagged.items())),
                         "byReason": by, "singleSignal": dict(sorted(weak.items())), "kept": sorted(kept),
                         "note": "report only: nothing is replaced (docs/cover-guard.md)"}
    save(QC, dict(sorted(cache.items())), indent=0)
    print("cover quality (report only): tracks", len(data["tracks"]), "| no cover", nocover, "| flagged", len(flagged), by,
          flagged, "| single signal (not flagged)", weak, "| kept", kept)
    return 0

def square(b):
    from PIL import Image
    im = Image.open(io.BytesIO(b)).convert("RGB"); w, h = im.size; s = min(w, h)
    return im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))

def sheet(out):
    from PIL import Image, ImageDraw
    data = fetch_catalog.read_prev(); T = {t["id"]: t for t in data["tracks"]}
    sm = load(QC, {}).get("_summary") or {}
    items = [(i, r) for i, r in sorted((sm.get("flagged") or {}).items())] + [(i, "weak:" + r) for i, r in sorted((sm.get("singleSignal") or {}).items())]
    W, cols = 150, 6; rows = max(1, (len(items) + cols - 1) // cols)
    sh = Image.new("RGB", (cols * (W + 10) + 10, rows * (W + 34) + 30), (250, 248, 244)); d = ImageDraw.Draw(sh)
    d.text((8, 8), "NAVA cover quality report: flagged %d, single signal %d" % (len(sm.get("flagged") or {}), len(sm.get("singleSignal") or {})), fill=(20, 20, 20))
    for k, (tid, r) in enumerate(items):
        x, y = (k % cols) * (W + 10) + 10, (k // cols) * (W + 34) + 30
        try: im = square(get_bytes(T[tid]["cover"])).resize((W, W))
        except Exception: im = Image.new("RGB", (W, W), (225, 220, 212))
        sh.paste(im, (x, y)); d.text((x, y + W + 3), r[:24], fill=(150, 40, 30)); d.text((x, y + W + 17), tid[:24], fill=(60, 60, 60))
    sh.save(out); print("sheet:", out, len(items))

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "scan"
    if cmd == "sheet": sheet(sys.argv[2] if len(sys.argv) > 2 else "cover-sheet.png"); sys.exit(0)
    sys.exit(scan())
