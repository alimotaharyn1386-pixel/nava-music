#!/usr/bin/env python3
"""NAVA listening for musical quality — REPORT ONLY (2026-12-31, Ali: only really good tracks should stay in each genre).

tools/audio_check.py hears voice, genre and broken sound, but not whether music is pleasant or well produced. This
script asks Meta's open Audiobox Aesthetics model (CC BY 4.0, github.com/facebookresearch/audiobox-aesthetics) for its
four 1-10 scores on the same three 10-second clips audio_check takes (20 %, 50 %, 80 % of the track):
  CE content enjoyment   CU content usefulness   PC production complexity   PQ production quality
The mean of the three clips is cached per track in data/aes-scan.json; tools/quality.py folds CE and PQ into the
track's quality score. Nothing here changes the catalogue.

Sandbox test 2026-12-31 (13 tracks): an audience recording of a live show 3.7 CE / 3.9 PQ, bedroom lo-fi 4.7 / 6.8,
well-produced Jamendo releases 7.2-7.9 / 7.7-8.3. About 10 s of CPU per track (three clips).

  python3 tools/aes_check.py scan --part 0 --parts 12 --budget-min 320 --out aes-part-0.json
  python3 tools/aes_check.py merge aes-part-*.json
"""
import argparse, concurrent.futures as cf, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import catio  # noqa: E402
import audio_check as A  # noqa: E402

SCAN = os.path.join(HERE, "..", "data", "aes-scan.json")
VERSION = "aes1"


def load(p):
    try:
        with open(p, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return {"tracks": {}}


def todo(tracks, have, part, parts, max_new):
    mq = A.mirror_q()
    def due(t, r):   # never scored, or its Releases copy was re-made since (64 -> 128 kbps), or unreadable < 3 times
        return (not r or r.get("v") != VERSION or ("err" in r and r.get("tries", 1) < 3)
                or (mq.get(t["id"]) and r.get("mq", 64) != mq[t["id"]] and "/releases/download/" in t.get("src", "")))
    need = [t for t in tracks if t.get("src") and due(t, have.get(t["id"]))]
    need.sort(key=lambda t: t.get("added") or "", reverse=True)     # new tracks first: the gate waits on them
    au = [t for t in need if A.is_audius(t)]
    other = [t for t in need if not A.is_audius(t)][part::parts]
    mine_au = au[part::A.AUDIUS_PARTS] if part < A.AUDIUS_PARTS else []
    sel = other + mine_au
    return sel[:max_new] if max_new else sel


def cmd_scan(a):
    import torch
    from audiobox_aesthetics.infer import initialize_predictor
    torch.set_num_threads(max(1, os.cpu_count() or 1))
    tracks = catio.read()["tracks"]
    have = load(SCAN).get("tracks", {})
    sel = todo(tracks, have, a.part, a.parts, a.max_new)
    print(f"aes check: {len(sel)} tracks to score", flush=True)
    out = {}
    if sel:
        pred = initialize_predictor()
        stop = time.time() + a.budget_min * 60 if a.budget_min else None
        mq = A.mirror_q()
        with cf.ThreadPoolExecutor(3) as ex:          # downloads overlap with the model, which uses every core
            for k, (t, (clips, err)) in enumerate(zip(sel, ex.map(A.fetch, sel)), 1):
                old = have.get(t["id"]) or {}
                if clips is None:
                    r = {"err": err, "v": VERSION, "tries": old.get("tries", 0) + 1 if "err" in old else 1}
                else:
                    sc = [pred.forward([{"path": torch.from_numpy(c.copy()).unsqueeze(0), "sample_rate": A.SR}])[0] for c in clips]
                    r = {k2: round(sum(s[k2] for s in sc) / len(sc), 2) for k2 in ("CE", "CU", "PC", "PQ")}
                    r["v"] = VERSION
                if t["id"] in mq: r["mq"] = mq[t["id"]]
                out[t["id"]] = r
                if k % 25 == 0: print(f"  {k}/{len(sel)}", flush=True)
                if stop and time.time() > stop:
                    print("time budget reached; the rest waits for the next run", flush=True)
                    break
    with open(a.out, "w", encoding="utf-8") as f: json.dump({"tracks": out}, f, separators=(",", ":"))
    print(f"scored {sum('err' not in v for v in out.values())}, unreadable {sum('err' in v for v in out.values())}")


def cmd_merge(a):
    d = load(SCAN); d.setdefault("tracks", {})
    for p in a.parts_files:
        d["tracks"].update(load(p).get("tracks", {}))
    d["v"] = VERSION
    with open(SCAN, "w", encoding="utf-8") as f: json.dump(d, f, separators=(",", ":"), sort_keys=True)
    ok = [v for v in d["tracks"].values() if "err" not in v]
    print(f"aes scan holds {len(d['tracks'])} tracks ({len(ok)} scored)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("scan")
    s.add_argument("--part", type=int, default=0); s.add_argument("--parts", type=int, default=1)
    s.add_argument("--max-new", type=int, default=0); s.add_argument("--budget-min", type=float, default=0)
    s.add_argument("--out", default="aes-part.json")
    m = sub.add_parser("merge"); m.add_argument("parts_files", nargs="*")
    a = ap.parse_args()
    {"scan": cmd_scan, "merge": cmd_merge}[a.cmd](a)
