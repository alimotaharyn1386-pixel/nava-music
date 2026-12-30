#!/usr/bin/env python3
"""NAVA vocal scan (issue 1, 2026-12-30): how many catalogue tracks have a voice (singing, rap, speech) and how many
are instrumental. REPORT ONLY: it never removes or changes a track; it reads the catalogue through tools/catio.py and
writes nothing but its report.

  python3 tools/vocal_scan.py scan  --limit 50 --part 0 --parts 6 --out part-0.json   scan one slice (runner)
         --calib 20 adds 20 tracks the sources label instrumental and 20 labelled vocal (tags vocal/singer/choir, "feat")
  python3 tools/vocal_scan.py merge part-*.json --out data/vocal-report.json            combine the slices

How it works
- Audio: ffmpeg opens the track's address and seeks to the middle (ffmpeg seeks over HTTP with Range requests, so only
  about 20 s of audio is downloaded, never the whole file), decodes 20 s to 16 kHz mono.
- Model: YAMNet (Google, Apache-2.0, AudioSet 521 classes, ~3.7 M parameters, CPU) run on the runner; no audio leaves
  it. Per 0.48 s frame: sing = max(Singing, Male/Female/Child singing, Choir, Rapping, Vocal music, A capella, Chant,
  Mantra, Humming, Yodeling, Synthetic singing); speech = max(Speech, Narration, Conversation).
- Per track: vrank = best rank of any voice class among the 521 classes averaged over the clip (0 = strongest).
  YAMNet's singing scores stay low under a full band mix (a Persian vocal track: Singing mean 0.03), but the voice
  class still ranks near the top, while instrumental tracks rank it 12th or lower. Bands:
    vocal         vrank < VOCAL_RANK (4; "Music" itself is nearly always rank 0)
    instrumental  vrank >= INSTR_RANK (10)
    uncertain     between; "error" = the audio could not be read.
  Calibration (PR #66 run, 42 tracks the sources label): instrumental-labelled 21/21 -> vrank >= 12; vocal-labelled
  18/21 -> vocal (vrank <= 3), 2 uncertain (vrank 5), 1 instrumental (a 78rpm at 42). Raw numbers (vfrac, vf05, vf10, sing, sing90, speech, music,
  vrank) are kept per track, so new bands need no new scan.
- Selection: --limit N takes a fixed random sample (seed 1) of the whole catalogue; 0 = every track. --part/--parts
  splits the selection for parallel runner jobs."""
import argparse, collections, concurrent.futures as cf, csv, datetime, json, os, random, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catio  # noqa: E402

SECONDS = 20
FRAME_T = 0.15
VOCAL_RANK = 4     # a voice class is among the clip's 4 strongest of 521 (Music is nearly always 1st) -> vocal
INSTR_RANK = 10    # no voice class in the top 10 -> instrumental
SING = {"Singing", "Male singing", "Female singing", "Child singing", "Choir", "Rapping", "Vocal music", "A capella",
        "Chant", "Mantra", "Humming", "Yodeling", "Synthetic singing"}
SPEECH = {"Speech", "Narration, monologue", "Conversation"}
UA = "NAVA-vocal-scan/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"
MODEL_URLS = ["https://tfhub.dev/google/yamnet/1?tf-hub-format=compressed",
              "https://www.kaggle.com/api/v1/models/google/yamnet/tensorFlow2/yamnet/1/download"]
CACHE = os.path.expanduser("~/.cache/yamnet")


def label(t):
    """Weak label from the source's own metadata (calibration only): 'instrumental', 'vocal' or None."""
    if t.get("vocal") == "instrumental" or t.get("source") == "Incompetech": return "instrumental"
    words = " ".join(map(str, t.get("tags") or [])).lower().replace(",", " ").split()
    if {"vocal", "vocals", "singer", "singers", "acapella", "choir"} & set(words) or " feat" in t["title"].lower(): return "vocal"
    return None


def select(tracks, limit, calib=0):
    order = sorted(range(len(tracks)), key=lambda i: tracks[i]["id"])
    pick = set(order)
    if limit and limit < len(order):
        pick = set(random.Random(1).sample(order, limit))
    if calib:  # add `calib` weakly labelled tracks of each kind, so the bands can be checked against the sources' labels
        for kind in ("instrumental", "vocal"):
            pool = [i for i in order if label(tracks[i]) == kind and i not in pick]
            pick |= set(random.Random(2).sample(pool, min(calib, len(pool))))
    return [tracks[i] for i in order if i in pick]


def resolve(url):
    """Follow redirects with curl (Audius: api -> content node -> storage; Python's urllib timed out on these hosts
    from the runner) and check the final host answers a Range request; ffmpeg then reads the final address."""
    p = subprocess.run(["curl", "-sSL", "-m", "40", "-A", UA, "-r", "0-1023", "-o", "/dev/null",
                        "-w", "%{http_code} %{url_effective}", url], capture_output=True, text=True, timeout=60)
    code, _, final = p.stdout.partition(" ")
    if code not in ("200", "206") or not final:
        raise RuntimeError(f"http {code or '-'} {p.stderr.strip()[:80]}")
    return final


def fetch(t):
    """20 s from the middle of the track as float32 16 kHz mono, or (None, reason)."""
    import numpy as np
    dur = t.get("dur") or 0
    start = max(0, dur / 2 - SECONDS / 2) if dur > SECONDS + 4 else 0
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-user_agent", UA, "-rw_timeout", "20000000",
           "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "4",
           "-ss", f"{start:.1f}", "-t", str(SECONDS), "-i", None, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"]
    last = "?"
    for n in range(3):
        if n: time.sleep(4 * n)
        try:
            cmd[cmd.index("-i") + 1] = resolve(t["src"])
        except Exception as e:
            last = f"resolve: {e}"[:160]; continue
        try:
            p = subprocess.run(cmd, capture_output=True, timeout=90)
        except subprocess.TimeoutExpired:
            last = "timeout"; continue
        a = np.frombuffer(p.stdout, dtype=np.float32)
        if a.size >= 16000 * 3:
            return a, None
        last = (p.stderr.decode("utf-8", "replace").strip().splitlines() or ["no audio"])[-1][:160]
    return None, last


def load_model():
    import tarfile, urllib.request
    import tensorflow as tf
    if not os.path.exists(os.path.join(CACHE, "saved_model.pb")):
        os.makedirs(CACHE, exist_ok=True)
        tgz = os.path.join(CACHE, "m.tgz")
        for u in MODEL_URLS:
            try:
                urllib.request.urlretrieve(u, tgz)
                with tarfile.open(tgz) as z: z.extractall(CACHE)
                break
            except Exception as e:  # try the next mirror
                print("model download failed:", u, e, file=sys.stderr)
        else:
            raise SystemExit("YAMNet could not be downloaded")
    m = tf.saved_model.load(CACHE)
    names = [r["display_name"] for r in csv.DictReader(open(m.class_map_path().numpy().decode()))]
    return m, names


def scan(args):
    import numpy as np
    tracks = catio.read()["tracks"]
    base = {t["id"] for t in select(tracks, args.limit)}
    sel = select(tracks, args.limit, args.calib)
    sel = sel[args.part::args.parts]
    model, names = load_model()
    si = [i for i, n in enumerate(names) if n in SING]
    pi = [i for i, n in enumerate(names) if n in SPEECH]
    mi = names.index("Music")
    out = {}
    with cf.ThreadPoolExecutor(8) as ex:
        for t, (a, err) in zip(sel, ex.map(fetch, sel)):
            if a is None:
                out[t["id"]] = {"err": err, **({} if t["id"] in base else {"calib": True})}; continue
            a = np.clip(a, -1, 1)
            scores = model(a)[0].numpy()
            sing = scores[:, si].max(1); sp = scores[:, pi].max(1); v = np.maximum(sing, sp)
            mean = scores.mean(0); rank = mean.argsort()[::-1]
            r = lambda x: round(float(x), 4)
            out[t["id"]] = {"vfrac": r((v >= FRAME_T).mean()), "vf05": r((v >= 0.05).mean()), "vf10": r((v >= 0.10).mean()),
                            "sing": r(sing.mean()), "sing90": r(np.percentile(sing, 90)), "speech": r(sp.mean()),
                            "music": r(scores[:, mi].mean()), "vrank": int(min(list(rank).index(i) for i in si + pi)),
                            "top": [names[i] for i in rank[:3]]}
            if args.calib: out[t["id"]]["label"] = label(t)
            if t["id"] not in base: out[t["id"]]["calib"] = True
            print(t["id"], out[t["id"]], flush=True)
    json.dump(out, open(args.out, "w"), ensure_ascii=False)
    print(f"part {args.part}: {len(out)} tracks, {sum('err' in v for v in out.values())} unreadable")


def band(r):
    if "err" in r: return "error"
    if r["vrank"] < VOCAL_RANK: return "vocal"
    if r["vrank"] >= INSTR_RANK: return "instrumental"
    return "uncertain"


def merge(args):
    res = {}
    for f in args.parts_files: res.update(json.load(open(f)))
    tracks = {t["id"]: t for t in catio.read()["tracks"]}
    zero = lambda: {"vocal": 0, "instrumental": 0, "uncertain": 0, "error": 0}
    tot, by_src, by_shelf, by_genre = zero(), collections.defaultdict(zero), collections.defaultdict(zero), collections.defaultdict(zero)
    per, calib = {}, collections.defaultdict(zero)
    for tid, r in sorted(res.items()):
        t = tracks.get(tid)
        if not t: continue
        b = band(r)
        if r.get("label"): calib[r["label"]][b] += 1
        if r.get("calib"): continue          # calibration extras are not part of the sample's counts
        tot[b] += 1
        by_src[t.get("source") or "?"][b] += 1; by_shelf[t.get("cat") or "?"][b] += 1; by_genre[t.get("g") or "?"][b] += 1
        per[tid] = {"band": b, **{k: v for k, v in r.items() if k != "top" or args.keep_top}}
    n = sum(tot.values()) or 1
    rep = {"generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
           "note": "Report only: nothing in the catalogue was changed. Bands are a first guess; see tools/vocal_scan.py.",
           "model": "YAMNet (google/yamnet/1, Apache-2.0)", "seconds": SECONDS, "from": "middle of the track",
           "bands": {"vocal": f"voice class in top {VOCAL_RANK}", "instrumental": f"no voice class in top {INSTR_RANK}"},
           "scanned": len(per), "catalogue": len(tracks), "total": tot,
           "percent": {k: round(100 * v / n, 1) for k, v in tot.items()},
           "bySource": dict(sorted(by_src.items())), "byShelf": dict(sorted(by_shelf.items())),
           "byGenre": dict(sorted(by_genre.items())),
           "calibration": {"note": "bands against the sources' own labels (tags vocal/singer/choir, 'feat'; vocal=instrumental, Incompetech)", **calib},
           "tracks": per}
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(rep, f, ensure_ascii=False, separators=(",", ":"))
    print(json.dumps({k: rep[k] for k in ("scanned", "total", "percent", "bySource", "byShelf", "calibration")}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("scan"); s.add_argument("--limit", type=int, default=50); s.add_argument("--part", type=int, default=0)
    s.add_argument("--parts", type=int, default=1); s.add_argument("--calib", type=int, default=0); s.add_argument("--out", default="vocal-part.json")
    m = sub.add_parser("merge"); m.add_argument("parts_files", nargs="+"); m.add_argument("--out", default="data/vocal-report.json")
    m.add_argument("--keep-top", action="store_true")
    a = ap.parse_args(); scan(a) if a.cmd == "scan" else merge(a)
