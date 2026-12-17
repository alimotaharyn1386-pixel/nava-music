#!/usr/bin/env python3
"""NAVA cover quality: give tracks with a missing, taken-off or objectively poor cover a better picture, automatically.

  python3 tools/cover_quality.py scan            score every track cover, choose replacements, render, embed
  python3 tools/cover_quality.py sheet OUT.png   before/after contact sheet of every replacement (for review)

1. Detect (objective, measured on the image itself; thresholds documented in docs/cover-guard.md):
   broken    the reference does not load or decode
   low-res   shortest side < 250 px (the site shows covers at up to ~200 CSS px in lists)
   aspect    width/height differs from square by more than 10 %
   blank     grey-level entropy < 1.6 bits and standard deviation < 12 (an almost empty picture)
   blur      variance of the Laplacian < 20 on a 256x256 grey copy (extreme blur only; OpenCV's Laplacian operator)
   frame     near-uniform bands on all four edges, each >= 9 % of the side (a picture inside a picture)
   letterbox near-uniform bands on two opposite edges, each >= 12 %, whose colour differs from the middle by > 40
   disc      corners and centre share one plain colour and the picture surrounds the centre (a CD label with its
             spindle hole, not a sleeve)
   missing   the source publishes no cover at all
   override  the cover was taken off by the cover guard (data/cover-overrides.json tracks/albums)
   Low-confidence signal, reported but never replaced: text-only (monochrome, two colours >= 90 % of the picture),
   because a typographic cover can be a deliberate design.
2. Replace, in this order:
   a. the same item's own official artwork on its own licensed source, only where a bigger or other copy can fix
      the defect: Audius 1000x1000 of the same artwork (blur/low-res/broken), Jamendo's album image at width 600
      (blur/low-res/broken), the Internet Archive item's own original image file (missing). The candidate must pass
      every check above, a fix for blur must reach twice the blur threshold, and an item's only picture (not named
      front/cover/folder) must be colour art (mean saturation >= 0.12, not a scanned page). A taken-off cover is never brought back in another size.
   b. otherwise a NAVA cover drawn here: the track's genre hue, an abstract motif seeded by the track id, title and
      artist set in Vazirmatn (OFL-1.1, fonts/) with real Arabic-script shaping and right-to-left order (Pillow+raqm).
   Files go to covers/gen/ as 600x600 WebP plus a 300x300 copy in covers/gen/sm/ (o-* official, n-* drawn).
3. Record each choice in data/cover-overrides.json under "replace" (reason, detail, kind, source, cover), and the
   measured scores in data/cover-quality.json (cache keyed by image reference). js/data.js reads the slim copy
   coverOverrides.replace that tools/fetch_catalog.py embeds into data/catalog.js."""
import datetime, hashlib, io, json, math, os, re, sys, tempfile, unicodedata, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OV = os.path.join(ROOT, "data", "cover-overrides.json")
QC = os.path.join(ROOT, "data", "cover-quality.json")
GEN = os.path.join(ROOT, "covers", "gen")
UA = {"User-Agent": "NAVA-cover-quality/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"}
VERSION = 3   # bump to re-measure every cover
MIN_SIDE, ASPECT, ENT_BLANK, STD_BLANK, LAP_BLUR = 250, 0.10, 1.6, 12, 20
FRAME_ALL, LETTER_PAIR, LETTER_SYM, LETTER_CONTRAST = 0.09, 0.12, 0.03, 40
DRAW = 3     # bump to redraw every generated cover
FIXABLE_BY_SIZE = {"blur", "low-res", "broken"}
# genre hues (js/data.js GENRES)
HUE = {"classical": "#6f5a8a", "persian-traditional": "#6a4a2e", "folk-regional": "#5a6a2e", "pop": "#8a5a7a", "hiphop": "#7a2e4a",
       "rock": "#7a3d2e", "jazz-blues": "#9a4a1a", "funk-soul": "#a06a1c", "electronic": "#3a3f55", "cinematic": "#2f4f6a",
       "world": "#2e6a5a", "experimental": "#4a4a4a", "other": "#444444"}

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
    """(reasons that trigger a replacement, low-confidence notes)"""
    if "err" in m: return ["broken"], []
    r, notes = [], []
    if min(m["w"], m["h"]) < MIN_SIDE: r.append("low-res")
    if abs(m["w"] / m["h"] - 1) > ASPECT: r.append("aspect")
    if m["ent"] < ENT_BLANK and m["std"] < STD_BLANK: r.append("blank")
    if m["lapv"] < LAP_BLUR: r.append("blur")
    b, c = m["bands"], m["bandc"]
    if min(b) >= FRAME_ALL: r.append("frame")
    elif any(b[i] >= LETTER_PAIR and b[j] >= LETTER_PAIR and abs(b[i] - b[j]) <= LETTER_SYM and min(c[i], c[j]) > LETTER_CONTRAST
             for i, j in ((0, 1), (2, 3))): r.append("letterbox")
    if m.get("disc") and m["std"] > 20: r.append("disc")
    if not r and m["sat"] < 0.03 and m["top2"] >= 0.9: notes.append("text-only?")
    return r, notes

def score(ref, cache, today):
    if ref in cache and cache[ref].get("v") == VERSION:   # verdict re-derived so threshold changes apply at once
        e = cache[ref]; e["bad"], e["notes"] = verdict(e); return e
    try: m = measure(get_bytes(ref))
    except Exception as e: m = {"err": str(e)[:100]}
    r, n = verdict(m)
    cache[ref] = dict(m, bad=r, notes=n, v=VERSION, at=today)
    return cache[ref]

# ---------------------------------------------------------------- 2a. official artwork from the same source
def ia_item_image(t):
    """the Internet Archive item's own original picture: a file named front/cover/folder, else its only picture"""
    item = t["id"][3:].split("--")[0]
    md = json.loads(get_bytes("https://archive.org/metadata/" + item, 40))
    imgs = [f for f in md.get("files", []) if f.get("source") == "original" and f.get("format") in ("JPEG", "PNG")
            and not f["name"].startswith("__ia_thumb")]
    imgs = [f for f in imgs if not re.search(r"back|disc|tray|inlay|booklet|label", f["name"], re.I)]   # front art only
    pick = [f for f in imgs if re.search(r"(front|cover|folder)", f["name"], re.I)]
    if not pick and len(imgs) == 1: pick = [dict(imgs[0], only=1)]   # the item's only picture: must be colour art (below)
    if not pick: return None
    f = max(pick, key=lambda f: int(f.get("size") or 0))
    if f.get("only"): return ("only", "https://archive.org/download/%s/%s" % (item, urllib.request.quote(f["name"])))
    return "https://archive.org/download/%s/%s" % (item, urllib.request.quote(f["name"]))

def official(t, reasons):
    src = t.get("source")
    if "override" in reasons: return None
    if "missing" in reasons and t["id"].startswith("ia-"): return ia_item_image(t)
    if not set(reasons) <= FIXABLE_BY_SIZE: return None
    ref = t.get("origCover") or t.get("cover") or ""
    if src == "Audius" and "/480x480." in ref: return ref.replace("/480x480.", "/1000x1000.")
    if src == "Jamendo" and "usercontent.jamendo.com" in ref: return re.sub(r"width=\d+", "width=600", ref)
    return None

def square(b):
    from PIL import Image
    im = Image.open(io.BytesIO(b)).convert("RGB"); w, h = im.size; s = min(w, h)
    return im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))

# ---------------------------------------------------------------- 2b. drawn NAVA cover
_FONT = {}
def font_path():
    if "p" not in _FONT:
        from fontTools.ttLib import TTFont
        tt = TTFont(os.path.join(ROOT, "fonts", "Vazirmatn-wght.woff2")); tt.flavor = None
        p = os.path.join(tempfile.mkdtemp(prefix="nava-font-"), "Vazirmatn-wght.ttf"); tt.save(p)
        _FONT["p"], _FONT["cmap"] = p, set(tt.getBestCmap())
    return _FONT["p"]

def font(size, wght):
    from PIL import ImageFont
    f = ImageFont.truetype(font_path(), size, layout_engine=ImageFont.Layout.RAQM)
    try: f.set_variation_by_axes([wght])
    except Exception: pass
    return f

ARABIC = re.compile(r"[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]")
def is_rtl(s):
    for ch in s:
        if ARABIC.match(ch): return True
        if unicodedata.bidirectional(ch) == "L": return False
    return False

def clean(s, artist=""):
    s = re.sub(r"\s+", " ", unicodedata.normalize("NFC", s or "")).strip()
    s = re.sub(r"\s*[\[(](prod|feat|ft)\.?[^\])]*[\])]", "", s, flags=re.I).strip()
    if artist and s.lower().startswith(artist.lower() + " - "): s = s[len(artist) + 3:]
    font_path(); s = "".join(ch for ch in s if ord(ch) in _FONT["cmap"] or ch in " \u200c")
    return s.strip(" -–—") or ""

def wrap(text, f, width, rtl, lines_max):
    words, lines, cur = text.split(" "), [], ""
    d = "rtl" if rtl else "ltr"
    for w in words:
        t = (cur + " " + w).strip()
        if f.getlength(t, direction=d) <= width or not cur: cur = t
        else: lines.append(cur); cur = w
    lines.append(cur)
    ok = len(lines) <= lines_max and all(f.getlength(l, direction=d) <= width for l in lines)
    return lines, ok

def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def mix(a, b, t): return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))
def lum(c):
    def ch(v):
        v /= 255; return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(x) for x in c); return 0.2126 * r + 0.7152 * g + 0.0722 * b
def contrast(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True); return (la + 0.05) / (lb + 0.05)

def draw_cover(tid, title, artist, genre, size=1200):
    """deterministic: the same id, title, artist and genre give the same picture"""
    import colorsys, random
    from PIL import Image, ImageDraw, ImageFilter
    rnd = random.Random(int(hashlib.sha256(tid.encode()).hexdigest()[:12], 16))
    base = hexrgb(HUE.get(genre, HUE["other"]))
    hh, ll, ss = colorsys.rgb_to_hls(*(x / 255 for x in base))
    hh = (hh + rnd.uniform(-0.04, 0.04)) % 1
    def hls(l, s, dh=0.0): return tuple(int(x * 255) for x in colorsys.hls_to_rgb((hh + dh) % 1, l, min(1, s)))
    deep, mid, glow = hls(0.07, max(ss, 0.35)), hls(0.2, max(ss, 0.4) + 0.05), hls(0.5, 0.62, rnd.choice((-0.08, 0.06, 0.12)))
    S = size
    # background: vertical gradient deep->mid plus a soft radial glow
    bg = Image.new("RGB", (S, S), deep); px = ImageDraw.Draw(bg)
    for y in range(S): px.line([(0, y), (S, y)], fill=mix(mid, deep, (y / S) ** 0.8))
    gl = Image.new("L", (S, S), 0); gd = ImageDraw.Draw(gl)
    cx, cy, r = rnd.uniform(0.25, 0.75) * S, rnd.uniform(0.15, 0.45) * S, rnd.uniform(0.35, 0.55) * S
    gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=130); gl = gl.filter(ImageFilter.GaussianBlur(S * 0.12))
    bg = Image.composite(Image.new("RGB", (S, S), glow), bg, gl)
    # motif (sound as shape): rings, disc with horizon lines, equaliser bars, or arcs
    mo = Image.new("L", (S, S), 0); md = ImageDraw.Draw(mo); kind = rnd.randrange(4)
    lw = max(2, S // 300)
    if kind == 0:
        ox, oy = rnd.uniform(0.55, 0.85) * S, rnd.uniform(0.2, 0.45) * S
        for i in range(14):
            rr = S * (0.06 + i * 0.045); md.ellipse([ox - rr, oy - rr, ox + rr, oy + rr], outline=int(200 - i * 11), width=lw)
    elif kind == 1:
        ox, oy, rr = rnd.uniform(0.35, 0.65) * S, rnd.uniform(0.28, 0.4) * S, S * rnd.uniform(0.2, 0.27)
        md.ellipse([ox - rr, oy - rr, ox + rr, oy + rr], fill=210)
        for i in range(9):
            y = oy + rr * (0.1 + i * 0.12); md.rectangle([0, y, S, y + S * (0.004 + i * 0.0025)], fill=0)
    elif kind == 2:
        n = rnd.randint(22, 34); bw = S * 0.84 / n; base_y = S * 0.52
        for i in range(n):
            v = abs(math.sin(i * rnd.uniform(0.3, 0.6) + rnd.random())) * 0.7 + rnd.random() * 0.3
            hgt = S * 0.36 * v; x = S * 0.08 + i * bw
            md.rounded_rectangle([x, base_y - hgt, x + bw * 0.55, base_y], radius=bw * 0.27, fill=int(120 + 100 * v))
    else:
        ox, oy = rnd.choice((-0.1, 1.1)) * S, rnd.uniform(-0.1, 0.2) * S
        for i in range(10):
            rr = S * (0.35 + i * 0.07); md.arc([ox - rr, oy - rr, ox + rr, oy + rr], 0, 360, fill=int(190 - i * 12), width=lw * (3 if i % 3 == 0 else 1))
    tint = hls(0.86, 0.6, rnd.choice((0.0, 0.5, -0.1)))
    bg = Image.composite(Image.new("RGB", (S, S), mix(glow, tint, 0.5)), bg, mo.point(lambda v: int(v * 0.55)))
    # lower third darkened for the type (keeps contrast >= 7:1, WCAG AAA for the title)
    shade = Image.new("L", (S, S), 0); sd = ImageDraw.Draw(shade)
    for y in range(int(S * 0.45), S): sd.line([(0, y), (S, y)], fill=int(235 * ((y - S * 0.45) / (S * 0.55)) ** 0.9))
    bg = Image.composite(Image.new("RGB", (S, S), mix(deep, (0, 0, 0), 0.55)), bg, shade)
    d = None
    ink, soft = (246, 240, 230), (246, 240, 230)
    M = int(S * 0.08)
    rtl_t = is_rtl(title); rtl_a = is_rtl(artist)
    # title: largest size that fits in 3 lines
    for fs in range(int(S * 0.105), int(S * 0.045), -4):
        ft = font(fs, 800); lines, ok = wrap(title, ft, S - 2 * M, rtl_t, 3)
        if ok: break
    if not ok:
        lines = lines[:3]; lines[-1] = lines[-1][: max(1, len(lines[-1]) - 2)] + "…"
    fa = font(int(S * 0.038), 500); fm = font(int(S * 0.026), 700)
    lh = int(fs * (1.32 if rtl_t else 1.12))
    y_art = S - M - int(S * 0.038)
    y0 = y_art - int(S * 0.035) - lh * len(lines)
    # keep the title at >= 7:1 against the brightest pixel behind the type block (WCAG 1.4.6): darken more if needed
    import numpy as np
    top = max(0, y0 - int(S * 0.06)); extra = Image.new("L", (S, S), 0); ed = ImageDraw.Draw(extra)
    for y in range(top, S): ed.line([(0, y), (S, y)], fill=int(90 * min(1, (y - top) / (S * 0.08))))
    for _ in range(10):
        box = np.asarray(bg.crop((M, y0, S - M, S - M)).resize((96, 48)), dtype=np.float32).reshape(-1, 3)
        if contrast((246, 240, 230), tuple(int(x) for x in box[np.argmax(box.sum(1))])) >= 7: break
        bg = Image.composite(Image.new("RGB", (S, S), (0, 0, 0)), bg, extra)
    plain = bg.copy(); d = ImageDraw.Draw(bg)
    def put(y, txt, f, fill, rtl):
        dd = "rtl" if rtl else "ltr"
        x = S - M - f.getlength(txt, direction=dd) if rtl else M
        d.text((x, y), txt, font=f, fill=fill, direction=dd, language="fa" if rtl else None)
    for i, l in enumerate(lines): put(y0 + i * lh, l, ft, ink, rtl_t)
    if artist: put(y_art, artist, fa, mix(soft, deep, 0.18), rtl_a)
    # rule + wordmark
    ry = y0 - int(S * 0.04); rx0, rx1 = (S - M - int(S * 0.12), S - M) if rtl_t else (M, M + int(S * 0.12))
    d.rectangle([rx0, ry, rx1, ry + max(2, S // 400)], fill=glow)
    wm = "N A V A"; d.text((M, M - int(S * 0.01)), wm, font=fm, fill=mix(ink, deep, 0.25))
    d.text((S - M - fm.getlength("نوا", direction="rtl"), M - int(S * 0.015)), "نوا", font=fm, fill=mix(ink, deep, 0.25), direction="rtl", language="fa")
    # check the title's contrast against the darkest/lightest pixels behind it
    import numpy as np
    box = np.asarray(plain.crop((M, y0, S - M, y_art + int(S * 0.04))).resize((96, 48)), dtype=np.float32).reshape(-1, 3)
    bright = tuple(int(x) for x in box[np.argmax(box.sum(1))])
    return bg, round(contrast(ink, bright), 2)

def save_pair(im, name):
    from PIL import Image
    os.makedirs(os.path.join(GEN, "sm"), exist_ok=True)
    im.resize((600, 600), Image.LANCZOS).save(os.path.join(GEN, name + ".webp"), "WEBP", quality=80, method=6)
    im.resize((300, 300), Image.LANCZOS).save(os.path.join(GEN, "sm", name + ".webp"), "WEBP", quality=78, method=6)
    return "covers/gen/%s.webp" % name

def fname(prefix, tid): return prefix + "-" + hashlib.sha1(tid.encode()).hexdigest()[:12]

# ---------------------------------------------------------------- 3. run
def genre_of(t):
    return t.get("g") or "other"

def scan():
    from PIL import features
    today = datetime.date.today().isoformat()
    data = fetch_catalog.read_prev()
    ov = load(OV, {}); cache = load(QC, {})
    rep_old = ov.get("replace") or {}; rep = {}
    allow = set(ov.get("allow") or {})
    offT, offA = set(ov.get("tracks") or {}) - allow, set(ov.get("albums") or {}) - allow
    raqm = features.check("raqm")
    stats = {}
    from concurrent.futures import ThreadPoolExecutor   # score every cover first, in parallel (network bound)
    refs = sorted({t["cover"] for t in data["tracks"] if t.get("cover") and not (cache.get(t["cover"]) or {}).get("v") == VERSION})
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda r: score(r, cache, today), refs))
    save(QC, dict(sorted(cache.items())), indent=0)
    for n, t in enumerate(data["tracks"]):
        if n % 25 == 0: ov["replace"] = dict(rep_old, **rep); save(OV, ov)   # resumable
        tid, al = t["id"], (t.get("album") or {}).get("id")
        if tid in allow: continue
        reasons, detail = [], ""
        if tid in offT or (al and al in offA): reasons = ["override"]; detail = "cover guard"
        elif not t.get("cover"): reasons = ["missing"]; detail = "source publishes no cover"
        else:
            s = score(t["cover"], cache, today); reasons = s["bad"]
            detail = s.get("err") or "entropy=%s std=%s lapvar=%s bands=%s %sx%s" % (s["ent"], s["std"], s["lapv"], s["bands"], s["w"], s["h"])
        if not reasons: continue
        title, artist = t.get("title") or "", (t.get("artist") or {}).get("name") or ""
        key = hashlib.sha1(json.dumps([VERSION, DRAW, reasons, title, artist, genre_of(t)], ensure_ascii=False).encode()).hexdigest()[:10]
        old = rep_old.get(tid)
        if old and old.get("key") == key and os.path.exists(os.path.join(ROOT, old["cover"])):
            rep[tid] = old; stats[old["kind"]] = stats.get(old["kind"], 0) + 1; continue
        rec = {"title": title, "artist": artist, "reason": "+".join(reasons), "detail": detail, "at": today, "key": key}
        cand = None
        try: cand = official(t, reasons)
        except Exception as e: rec["note"] = "official lookup failed: " + str(e)[:80]
        strict = isinstance(cand, tuple)
        if strict: cand = cand[1]
        if cand:
            cs = score(cand, cache, today)
            better = "lapv" in cs and (not strict or cs["sat"] >= 0.12) and ("blur" not in reasons or cs["lapv"] >= 2 * LAP_BLUR)
            if not cs["bad"] and not cs["notes"] and not better: rec["note"] = "official candidate rejected: not clearly better (grey document or still soft)"
            elif not cs["bad"] and not cs["notes"]:
                b = get_bytes(cand, 60); rec.update(kind="official", source=cand, cover=save_pair(square(b), fname("o", tid)))
            else: rec["note"] = "official candidate rejected: " + ("+".join(cs["bad"] + cs["notes"]))
        if "cover" not in rec:
            ttl, art = clean(title, artist), clean(artist)
            if not raqm and (ARABIC.search(ttl) or ARABIC.search(art)):
                print("WARN cover quality: no raqm, skipped drawn cover for", tid, file=sys.stderr); continue
            im, cr = draw_cover(tid, ttl or art or "NAVA", art if ttl else "", genre_of(t))
            rec.update(kind="generated", source="NAVA design, tools/cover_quality.py (Vazirmatn OFL-1.1)", contrast=cr, cover=save_pair(im, fname("n", tid)))
        rep[tid] = rec; stats[rec["kind"]] = stats.get(rec["kind"], 0) + 1
    # files of replacements no longer needed
    keep = {os.path.basename(r["cover"]) for r in rep.values()}
    if os.path.isdir(GEN):
        for f in os.listdir(GEN):
            if f.endswith(".webp") and f not in keep:
                os.remove(os.path.join(GEN, f))
                if os.path.exists(os.path.join(GEN, "sm", f)): os.remove(os.path.join(GEN, "sm", f))
    ov["replace"] = dict(sorted(rep.items()))
    save(OV, ov); save(QC, dict(sorted(cache.items())), indent=0)
    by = {}
    for r in rep.values(): by[r["reason"]] = by.get(r["reason"], 0) + 1
    review = sorted(t["id"] for t in data["tracks"] if t.get("cover") in cache and cache[t["cover"]].get("notes") and t["id"] not in rep)
    print("cover quality: replaced", len(rep), stats, "by reason", by, "| needs eyes (text-only?)", review)
    fetch_catalog.embed_overrides(data)
    raw = open(fetch_catalog.OUT, encoding="utf-8").read(); head = raw[:raw.index("window.NV_CATALOG")]
    with open(fetch_catalog.OUT, "w", encoding="utf-8") as f:
        f.write(head + "window.NV_CATALOG = "); json.dump(data, f, ensure_ascii=False, separators=(",", ":")); f.write(";\n")
    return 0

def sheet(out):
    from PIL import Image, ImageDraw
    data = fetch_catalog.read_prev(); T = {t["id"]: t for t in data["tracks"]}
    rep = load(OV, {}).get("replace") or {}
    items = sorted(rep.items(), key=lambda kv: (kv[1]["kind"], kv[1]["reason"], kv[0]))
    W, cols = 150, 4; cw, chh = W * 2 + 24, W + 34; rows = (len(items) + cols - 1) // cols
    sh = Image.new("RGB", (cols * cw, rows * chh + 30), (250, 248, 244)); d = ImageDraw.Draw(sh)
    from PIL import ImageFont
    small = font(12, 500)
    d.text((8, 8), "NAVA cover replacements: before | after  (%d)" % len(items), fill=(20, 20, 20), font=font(14, 700))
    for k, (tid, r) in enumerate(items):
        x, y = (k % cols) * cw + 8, (k // cols) * chh + 30
        t = T.get(tid, {}); ref = t.get("cover")
        try: before = square(get_bytes(ref)).resize((W, W)) if ref else None
        except Exception: before = None
        if before is None:
            before = Image.new("RGB", (W, W), (225, 220, 212)); ImageDraw.Draw(before).text((10, W // 2 - 8), "no cover", fill=(90, 90, 90), font=small)
        sh.paste(before, (x, y))
        sh.paste(Image.open(os.path.join(ROOT, r["cover"])).convert("RGB").resize((W, W)), (x + W + 6, y))
        d.text((x, y + W + 3), ("%s · %s" % (r["reason"], r["kind"]))[:44], fill=(150, 40, 30), font=small)
        d.text((x, y + W + 17), tid[:44], fill=(60, 60, 60), font=small)
    sh.save(out); print("sheet:", out, len(items))

if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "scan"
    if cmd == "sheet": sheet(sys.argv[2] if len(sys.argv) > 2 else "cover-sheet.png"); sys.exit(0)
    sys.exit(scan())
