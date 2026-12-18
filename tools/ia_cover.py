"""python3 tools/ia_cover.py <IA item id> [...]: mirror an Internet Archive item's own cover art into covers/ia-<item>.jpg.

Only the item's own art (never generated): the largest original JPEG/PNG the uploader put in the item (front cover
first; spectrograms, thumbnails and back covers skipped), else archive.org/services/img/<item> (the item's own tile).
Same size and format as every mirrored cover (tools/mirror_audio.py: 300x300 centre crop, JPEG q4). Run by hand for
an item a person has reviewed; tools/fetch_catalog.py then gives that item's tracks and album this cover.
Owner rule (2026-12-18): other IA items keep the drawn sleeve until a person adds theirs."""
import json, os, re, subprocess, sys, tempfile, urllib.parse, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
UA = {"User-Agent": "NAVA-catalogue/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"}

def pick(item):
    files = json.load(urllib.request.urlopen(urllib.request.Request("https://archive.org/metadata/" + item, headers=UA), timeout=30)).get("files") or []
    imgs = [f for f in files if f.get("source") == "original" and re.search(r"\.(jpe?g|png)$", f["name"], re.I)
            and not re.search(r"spectrogram|_thumb|__ia_thumb|back", f["name"], re.I)]
    imgs.sort(key=lambda f: (bool(re.search(r"front|cover|folder|art", f["name"], re.I)), int(f.get("size") or 0)), reverse=True)
    if imgs: return "https://archive.org/download/%s/%s" % (item, urllib.parse.quote(imgs[0]["name"]))
    return "https://archive.org/services/img/" + item

def mirror(item):
    url = pick(item)
    out = os.path.join(ROOT, "covers", "ia-%s.jpg" % re.sub(r"[^A-Za-z0-9_-]", "_", item))
    raw = os.path.join(tempfile.mkdtemp(), "cover")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r, open(raw, "wb") as f: f.write(r.read())
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", raw, "-vf", "scale=300:300:force_original_aspect_ratio=increase,crop=300:300", "-q:v", "4", out], check=True)
    print(item, "<-", url, "->", os.path.relpath(out, ROOT))

if __name__ == "__main__":
    for it in sys.argv[1:]: mirror(it)
