#!/usr/bin/env python3
"""NAVA audio check (issue 1, 2026-12-30): listens to every catalogue track ONCE and keeps what it heard, so the daily
catalogue run only has to listen to the new tracks. It answers three questions from the sound itself, never from the
title or tags:
  1. vocal        is there a voice (singing, rap, speech)?   -> vocal / instrumental / uncertain
  2. genre        what does it sound like?                   -> a data/taxonomy.json genre id, and whether that
                                                                clearly disagrees with the catalogue's own genre
  3. harsh        is it unpleasant to the ear (shrill, noisy, distorted, clipped, muffled/low-bandwidth)?
REPORT ONLY in this version: it writes data/audio-scan.json (the measurements, one entry per track) and
data/audio-report.json (counts, the tracks it would move or hold, and a health check). It never removes, hides or
re-genres a track; data/audio-policy.json says "enforce": false and nothing reads it yet. Turning a decision on is a
separate pull request after Ali agrees the numbers.

How it makes sure it is right
- Three clips per track (10 s at 20 %, 50 % and 80 % of its length, so intros and outros never decide). A verdict
  needs the clips to agree; when they do not, the track is "uncertain" and is never acted on.
- Two independent kinds of evidence for "harsh": the model's own noise/distortion classes AND measured signal
  facts (Zwicker sharpness, energy above 5 kHz, spectral flatness = noise-likeness, clipped samples, real bandwidth).
  A track is only "harsh" when at least two different signals fire.
- A control set (data/audio-control.json: tracks whose answer is known) is listened to again on every run; if the
  model's answers on it drift, the report's health turns "fail" and data/audio-policy.json may never enforce.
- The measurements carry the scanner version (VERSION); changing the method rescans everything instead of mixing
  old and new numbers. The raw numbers are kept, so new thresholds need no new scan.

Model: YAMNet (Google, Apache-2.0, AudioSet 521 classes, ~3.7 M parameters, CPU) on the GitHub runner; audio is read
with ffmpeg over HTTP Range requests (only ~30 s of each track is downloaded) and never stored or sent anywhere.

  python3 tools/audio_check.py scan  [--max-new 300] [--budget-min 20] [--part 0 --parts 1] [--out part.json]
  python3 tools/audio_check.py merge [part-*.json]      fold parts into data/audio-scan.json + write the report
  python3 tools/audio_check.py report                   only rebuild data/audio-report.json
  python3 tools/audio_check.py tag                      write what was heard onto the catalogue: "heard": "v" (voice)
                                                        or "i" (instrumental); uncertain/unread tracks get no tag
Catalogue access only through tools/catio.py."""
import argparse, collections, concurrent.futures as cf, csv, datetime, json, os, subprocess, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import catio  # noqa: E402

VERSION = "ac1"
HOLD_FROM = "2026-12-30"       # tracks added from this day on stay off the site until listened to (cmd_tag)
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DATA = os.path.join(ROOT, "data")
SCAN = os.path.join(DATA, "audio-scan.json")
REPORT = os.path.join(DATA, "audio-report.json")
CONTROL = os.path.join(DATA, "audio-control.json")
POLICY = os.path.join(DATA, "audio-policy.json")
SR = 32000                     # decode rate for the signal facts (real bandwidth up to 16 kHz)
CLIP = 10                      # seconds per clip
SPOTS = (0.2, 0.5, 0.8)
UA = "NAVA-audio-check/1.0 (+https://alimotaharyn1386-pixel.github.io/nava-music/)"
MODEL_URLS = ["https://tfhub.dev/google/yamnet/1?tf-hub-format=compressed",
              "https://www.kaggle.com/api/v1/models/google/yamnet/tensorFlow2/yamnet/1/download"]
CACHE = os.path.expanduser("~/.cache/yamnet")

# 1. voice: best rank of any voice class among 521, averaged per clip ("Music" itself is nearly always rank 0).
#    Calibrated in PR #66 on 42 tracks the sources label: instrumental 21/21 rank >= 12, vocal 18/21 rank <= 3.
VOCAL_RANK, INSTR_RANK = 4, 10
SING = {"Singing", "Male singing", "Female singing", "Child singing", "Choir", "Rapping", "Vocal music", "A capella",
        "Chant", "Mantra", "Humming", "Yodeling", "Synthetic singing"}
SPEECH = {"Speech", "Narration, monologue", "Conversation"}
# 2. genre: AudioSet music-genre classes -> NAVA taxonomy ids
GENRE = {
    "Pop music": "pop", "Hip hop music": "hiphop", "Grime music": "hiphop", "Beatboxing": "hiphop",
    "Rock music": "rock", "Heavy metal": "rock", "Punk rock": "rock", "Grunge": "rock", "Progressive rock": "rock",
    "Rock and roll": "rock", "Psychedelic rock": "rock",
    "Rhythm and blues": "funk-soul", "Soul music": "funk-soul", "Funk": "funk-soul", "Disco": "funk-soul",
    "Jazz": "jazz-blues", "Blues": "jazz-blues", "Swing music": "jazz-blues",
    "Classical music": "classical", "Opera": "classical",
    "Electronic music": "electronic", "House music": "electronic", "Techno": "electronic", "Dubstep": "electronic",
    "Drum and bass": "electronic", "Electronica": "electronic", "Electronic dance music": "electronic",
    "Ambient music": "electronic", "Trance music": "electronic", "Drone music": "electronic", "UK garage": "electronic",
    "New-age music": "electronic", "Chill-out music": "electronic",
    "Country": "folk-regional", "Bluegrass": "folk-regional", "Folk music": "folk-regional",
    "Middle Eastern music": "world", "Music of Latin America": "world", "Salsa music": "world", "Flamenco": "world",
    "Music of Africa": "world", "Afrobeat": "world", "Music of Asia": "world", "Carnatic music": "world",
    "Music of Bollywood": "world", "Reggae": "world", "Ska": "world", "Traditional music": "world", "Dub": "world",
    "Soundtrack music": "cinematic", "Film score": "cinematic", "Theme music": "cinematic", "Video game music": "cinematic",
    "Background music": "cinematic", "Music for children": "other", "Lullaby": "other",
    "Christian music": "?religious", "Gospel music": "?religious",
}
# genres a sound-based guess may not overrule (they describe region, form or mixture, not sound)
LENIENT = {"other", "experimental", "spoken", "world", "persian-traditional", "folk-regional", "cinematic"}
NEAR = {frozenset(p) for p in [("electronic", "cinematic"), ("electronic", "pop"), ("pop", "funk-soul"), ("pop", "rock"),
                               ("hiphop", "funk-soul"), ("hiphop", "electronic"), ("jazz-blues", "funk-soul"),
                               ("classical", "cinematic"), ("rock", "jazz-blues"), ("pop", "folk-regional")]}
GENRE_MARGIN = 2.0             # the top sound genre must score 2x the catalogue genre's best class to call a mismatch
# 3. harsh: model classes + signal facts
NOISE = {"Noise", "Static", "White noise", "Pink noise", "Hiss", "Buzz", "Hum", "Distortion", "Feedback", "Squeal",
         "Screech", "Screaming", "Environmental noise", "Mains hum", "Cacophony", "Clicking", "Beep, bleep"}
HARSH = {"sharp": 2.2, "hf": 0.22, "flat": 0.30, "clip": 0.01, "noise_rank": 6, "bw_low": 10000}
LOW_BW = 12500                 # median real bandwidth below this = low-bitrate / old transfer (reported, not harsh)


def r4(x): return round(float(x), 4)


def load_json(p, d):
    try:
        with open(p, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return d


def dump(p, d):
    os.makedirs(os.path.dirname(os.path.abspath(p)), exist_ok=True)
    with open(p, "w", encoding="utf-8") as f: json.dump(d, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


import threading
AUDIUS_GATE = threading.Semaphore(1)      # Audius answers 429 / times out under parallel load: one request at a time
AUDIUS_PARTS = 2                          # and only the first two backfill slices take Audius tracks


def is_audius(t): return (t.get("source") == "Audius") or "audius" in (t.get("src") or "")


def resolve(url):
    """Follow redirects once (Audius: api -> content node -> storage) and check a Range request is answered."""
    p = subprocess.run(["curl", "-sSL", "-m", "40", "-A", UA, "-r", "0-1023", "-o", "/dev/null",
                        "-w", "%{http_code} %{url_effective}", url], capture_output=True, text=True, timeout=60)
    code, _, final = p.stdout.partition(" ")
    if code not in ("200", "206") or not final:
        raise RuntimeError(f"http {code or '-'} {p.stderr.strip()[:80]}")
    return final


def clip_at(url, start):
    import numpy as np
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-user_agent", UA, "-rw_timeout", "20000000",
           "-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_delay_max", "4",
           "-ss", f"{start:.1f}", "-t", str(CLIP), "-i", url, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    p = subprocess.run(cmd, capture_output=True, timeout=90)
    a = np.frombuffer(p.stdout, dtype=np.float32)
    if a.size < SR * 3:
        raise RuntimeError((p.stderr.decode("utf-8", "replace").strip().splitlines() or ["no audio"])[-1][:120])
    return a


def fetch(t):
    """Three clips (list of float32 arrays at SR) or (None, reason). Short tracks give one clip from the start."""
    dur = float(t.get("dur") or 0)
    starts = [max(0.0, dur * s - CLIP / 2) for s in SPOTS] if dur > CLIP * 3 + 6 else [0.0]
    last = "?"
    gate = AUDIUS_GATE if is_audius(t) else None
    for n in range(3):
        if n: time.sleep(15 * n if "429" in last else 4 * n)
        try:
            if gate: gate.acquire()
            try:
                url = resolve(t["src"])
                return [clip_at(url, s) for s in starts], None
            finally:
                if gate: time.sleep(0.5); gate.release()
        except Exception as e:  # network, codec, timeout: retry, then report
            last = str(e)[:160]
    return None, last


def clipped(a):
    """Share of samples inside runs of 3+ consecutive full-scale samples (real clipping; loud modern masters touch
    0.99 often without clipping, so single peaks are not counted)."""
    import numpy as np
    hot = np.abs(a) >= 0.985
    if not hot.any(): return 0.0
    d = np.diff(np.concatenate(([0], hot.astype(np.int8), [0])))
    starts, ends = np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]
    runs = ends - starts
    return float(runs[runs >= 3].sum()) / a.size


# ---- signal facts -------------------------------------------------------------------------------------------------
def facts(a):
    """Signal measurements on one clip at SR: Zwicker sharpness (acum, relative level), share of energy above 5 kHz,
    spectral flatness (0 tonal .. 1 white noise), clipped-sample share, real bandwidth (last frequency within 60 dB of the peak) and RMS dBFS."""
    import numpy as np
    n = 2048
    x = a[: (a.size // n) * n].reshape(-1, n)
    rms = np.sqrt((x ** 2).mean(1))
    x = x[rms > 10 ** (-50 / 20)]                      # skip silence
    if not len(x):
        return {"silent": 1}
    w = np.hanning(n)
    P = np.abs(np.fft.rfft(x * w, axis=1)) ** 2 + 1e-12
    f = np.fft.rfftfreq(n, 1 / SR)
    tot = P.sum(1)
    hf = (P[:, f >= 5000].sum(1) / tot).mean()
    flat = (np.exp(np.log(P[:, 1:]).mean(1)) / P[:, 1:].mean(1)).mean()
    spec = 10 * np.log10(P.mean(0))
    above = np.nonzero(spec > spec.max() - 60)[0]                              # real bandwidth: last bin within 60 dB
    bw = f[above[-1]] if len(above) else 0
    z = 13 * np.arctan(0.00076 * f) + 3.5 * np.arctan((f / 7500) ** 2)          # Bark
    bands = np.clip(z.astype(int), 0, 23)
    E = np.zeros((len(P), 24))
    for b in range(24): E[:, b] = P[:, bands == b].sum(1)
    N = E ** 0.23                                                                # specific loudness (relative)
    zc = np.arange(24) + 0.5
    g = np.where(zc < 15.8, 1.0, 0.066 * np.exp(0.171 * zc))
    sharp = (0.11 * (N * g * zc).sum(1) / N.sum(1)).mean()
    return {"sharp": r4(sharp), "hf": r4(hf), "flat": r4(flat), "clip": r4(clipped(a)),
            "bw": int(bw), "db": round(float(20 * np.log10(np.sqrt((a ** 2).mean()) + 1e-9)), 1)}


# ---- model ----------------------------------------------------------------------------------------------------------
def load_model():
    import tarfile, urllib.request
    import tensorflow as tf
    if not os.path.exists(os.path.join(CACHE, "saved_model.pb")):
        os.makedirs(CACHE, exist_ok=True)
        tgz = os.path.join(CACHE, "m.tgz")
        for u in MODEL_URLS:
            try:
                urllib.request.urlretrieve(u, tgz)
                with tarfile.open(tgz) as z: z.extractall(CACHE, filter="data")
                break
            except Exception as e:
                print("model download failed:", u, e, file=sys.stderr)
        else:
            raise SystemExit("YAMNet could not be downloaded")
    m = tf.saved_model.load(CACHE)
    names = [r["display_name"] for r in csv.DictReader(open(m.class_map_path().numpy().decode()))]
    return m, names


class Ear:
    def __init__(self):
        self.m, self.names = load_model()
        ix = lambda s: [i for i, n in enumerate(self.names) if n in s]
        self.voice, self.noise = ix(SING | SPEECH), ix(NOISE)
        self.genre = {i: GENRE[n] for i, n in enumerate(self.names) if n in GENRE}
        missing = (set(GENRE) | SING | SPEECH) - set(self.names)
        if missing: print("note: classes not in this YAMNet:", sorted(missing), file=sys.stderr)

    def clip(self, a):
        import numpy as np
        from scipy.signal import resample_poly
        y = np.clip(resample_poly(a, 1, 2).astype(np.float32), -1, 1)         # 32 kHz -> 16 kHz for YAMNet
        mean = self.m(y)[0].numpy().mean(0)
        rank = {int(i): k for k, i in enumerate(mean.argsort()[::-1])}
        gs = collections.defaultdict(float)
        for i, gid in self.genre.items(): gs[gid] = max(gs[gid], float(mean[i]))
        top = sorted(gs.items(), key=lambda kv: -kv[1])[:3]
        return {"vrank": min(rank[i] for i in self.voice), "nrank": min(rank[i] for i in self.noise),
                "genres": {k: r4(v) for k, v in top}, **facts(a)}


# ---- verdicts (pure functions of the stored numbers; thresholds can change without a rescan) -----------------------
def verdict(r, cat_genre=None):
    if not r or "err" in r or not r.get("clips"):
        return {"vocal": "error", "genre": None, "mismatch": False, "religious": False, "harsh": False, "harshWhy": [],
                "quality": None, "lowBandwidth": False}
    cs = [c for c in r["clips"] if not c.get("silent")] or r["clips"]
    vr = [c.get("vrank", 999) for c in cs]
    nv, ni = sum(v < VOCAL_RANK for v in vr), sum(v >= INSTR_RANK for v in vr)
    need = 2 if len(cs) >= 3 else 1
    vocal = "vocal" if nv >= need else "instrumental" if ni == len(cs) else "uncertain"
    gsum = collections.defaultdict(float)
    for c in cs:
        for g, s in (c.get("genres") or {}).items(): gsum[g] += s / len(cs)
    ranked = sorted(gsum.items(), key=lambda kv: -kv[1])
    top = ranked[0][0] if ranked else None
    votes = collections.Counter(max(c["genres"], key=c["genres"].get) for c in cs if c.get("genres"))
    agree = bool(top) and votes[top] >= need
    mismatch = False
    if agree and cat_genre and not top.startswith("?") and cat_genre not in LENIENT and top != cat_genre \
            and frozenset((top, cat_genre)) not in NEAR:
        mismatch = ranked[0][1] >= GENRE_MARGIN * max(gsum.get(cat_genre, 0), 1e-4)
    med = lambda k: sorted(c.get(k, 0) for c in cs)[len(cs) // 2]
    why = []
    if med("sharp") >= HARSH["sharp"]: why.append("sharp")
    if med("hf") >= HARSH["hf"]: why.append("shrill")
    if med("flat") >= HARSH["flat"]: why.append("noisy")
    if med("clip") >= HARSH["clip"]: why.append("clipped")
    if med("nrank") < HARSH["noise_rank"]: why.append("noise-class")
    if 0 < med("bw") < HARSH["bw_low"]: why.append("muffled")
    harsh = len(why) >= 2
    quality = max(0, 100 - 22 * len(why) - (10 if vocal == "uncertain" else 0))
    return {"vocal": vocal, "genre": top if agree else None, "mismatch": bool(mismatch),
            "religious": bool(top and top.startswith("?religious") and agree),
            "harsh": harsh, "harshWhy": why, "quality": quality, "lowBandwidth": 0 < med("bw") < LOW_BW}


# ---- commands -------------------------------------------------------------------------------------------------------
def mirror_q():
    """Which encoding rule each Releases copy was made under (data/mirror.json "q"); a track is listened to again when
    its copy is re-made (2026-12-30: 64 kbps copies are being re-made at 128 kbps under the same address)."""
    return {k: v.get("q") or 64 for k, v in load_json(os.path.join(DATA, "mirror.json"), {}).items()}


def todo(tracks, scan, max_new, part, parts):
    """Tracks with no usable current-version measurement, in catalogue order, split into parts."""
    have, mq = scan.get("tracks", {}), mirror_q()
    def due(t, r):  # never listened with this version, copy re-made since, or unreadable < 3 times (host down a day)
        return (not r or r.get("v") != VERSION or ("err" in r and r.get("tries", 1) < 3)
                or (mq.get(t["id"]) and r.get("mq", 64) != mq[t["id"]] and "/releases/download/" in t.get("src", "")))
    need = [t for t in tracks if t.get("src") and due(t, have.get(t["id"]))]
    au = [t for t in need if is_audius(t)]
    other = [t for t in need if not is_audius(t)]
    ap = min(AUDIUS_PARTS, parts)
    mine_au = au[part::ap] if part < ap else []
    need = other[part::parts]
    need = [x for pair in zip(need, mine_au) for x in pair] + need[len(mine_au):] + mine_au[len(need):]  # interleave
    return need[:max_new] if max_new else need


def cmd_scan(a):
    tracks = catio.read()["tracks"]
    scan = load_json(SCAN, {"tracks": {}})
    sel = todo(tracks, scan, a.max_new, a.part, a.parts)
    control = [t for t in tracks if t["id"] in load_json(CONTROL, {}).get("tracks", {})]
    if a.control and control:                  # a rotating slice of the control set is re-listened every run
        k = max(1, a.control); off = int(time.time() // 3600) % max(1, len(control))
        sel_ids = {t["id"] for t in sel}
        sel += [t for t in (control[off:] + control[:off])[:k] if t["id"] not in sel_ids]
    print(f"audio check: {len(sel)} tracks to listen to (scan holds {len(scan.get('tracks', {}))})", flush=True)
    out, ctl = {}, {}
    if sel:
        ear = Ear()
        stop = time.time() + a.budget_min * 60 if a.budget_min else None
        cids = {t["id"] for t in control}
        mq = mirror_q()
        with cf.ThreadPoolExecutor(6) as ex:          # small batches keep at most ~24 tracks of audio in memory
            for b in range(0, len(sel), 24):
                batch = sel[b:b + 24]
                for t, (clips, err) in zip(batch, ex.map(fetch, batch)):
                    old = scan["tracks"].get(t["id"]) or {}
                    r = {"err": err, "v": VERSION, "tries": old.get("tries", 0) + 1 if "err" in old else 1} if clips is None else {"v": VERSION, "clips": [ear.clip(x) for x in clips]}
                    if t["id"] in mq: r["mq"] = mq[t["id"]]
                    (ctl if t["id"] in cids and (scan["tracks"].get(t["id"]) or {}).get("v") == VERSION else out)[t["id"]] = r
                print(f"  {min(b + 24, len(sel))}/{len(sel)}", flush=True)
                if stop and time.time() > stop:
                    print("time budget reached; the rest waits for the next run", flush=True)
                    break
    dump(a.out, {"tracks": out, "control": ctl})
    print(f"listened {len(out)} new, {len(ctl)} control, {sum('err' in v for v in out.values())} unreadable")


def health(scan_tracks, control, extra):
    """Control-set check: each control track's stored expectation vs the newest listening."""
    exp = control.get("tracks", {})
    seen = {**{k: v for k, v in scan_tracks.items() if k in exp}, **extra}
    ok = bad = 0; fails = []
    for tid, want in exp.items():
        r = seen.get(tid)
        if not r or "err" in r: continue
        got = verdict(r)["vocal"]
        if got == want.get("vocal") or got == "uncertain": ok += 1
        else: bad += 1; fails.append(tid)
    return {"checked": ok + bad, "wrong": bad, "status": "fail" if bad > max(1, (ok + bad) // 10) else "ok",
            "wrongIds": fails[:20]}


def cmd_merge(a):
    scan = load_json(SCAN, {"tracks": {}})
    ctl = {}
    for f in a.parts_files:
        p = load_json(f, {})
        scan["tracks"].update(p.get("tracks", {}))
        ctl.update(p.get("control", {}))
    ids = {t["id"] for t in catio.read()["tracks"]}
    scan["tracks"] = {k: v for k, v in scan["tracks"].items() if k in ids}       # drop tracks no longer listed
    scan["version"] = VERSION
    dump(SCAN, scan)
    report(scan, ctl)


def src_label(t):
    """The source's own word (only to choose the control set): 'instrumental', 'vocal' or None."""
    if t.get("vocal") == "instrumental" or t.get("source") == "Incompetech": return "instrumental"
    words = set(" ".join(map(str, t.get("tags") or [])).lower().replace(",", " ").split())
    if {"vocal", "vocals", "singer", "singers", "acapella", "choir"} & words or " feat" in (t.get("title") or "").lower():
        return "vocal"
    return None


def cmd_seed_control(a):
    """Freeze the control set once: up to N tracks per kind where the source's label and the listening agree with
    every clip (unanimous), so the expectation rests on two independent sources. Never rewritten automatically."""
    if os.path.exists(CONTROL) and not a.force:
        print("control set exists; kept"); return
    st = load_json(SCAN, {"tracks": {}})["tracks"]
    pick = {"instrumental": [], "vocal": []}
    for t in sorted(catio.read()["tracks"], key=lambda t: t["id"]):
        lab, r = src_label(t), st.get(t["id"])
        if not lab or not r or r.get("v") != VERSION or "err" in r or len(r.get("clips", [])) < 3: continue
        vr = [c.get("vrank", 999) for c in r["clips"]]
        unanimous = all(v < VOCAL_RANK for v in vr) if lab == "vocal" else all(v >= INSTR_RANK for v in vr)
        if unanimous and len(pick[lab]) < a.n: pick[lab].append(t["id"])
    if min(map(len, pick.values())) < 5:
        print("too few agreeing tracks for a control set yet:", {k: len(v) for k, v in pick.items()}); return
    dump(CONTROL, {"version": VERSION, "made": datetime.date.today().isoformat(),
                   "note": "Known answers (source label and unanimous listening agree). Re-listened every run.",
                   "tracks": {i: {"vocal": k} for k, ids in pick.items() for i in ids}})
    print("control set:", {k: len(v) for k, v in pick.items()})


def report(scan=None, ctl=None):
    scan = scan or load_json(SCAN, {"tracks": {}})
    tracks = catio.read()["tracks"]
    st = scan.get("tracks", {})
    control = load_json(CONTROL, {"tracks": {}})
    if not os.path.exists(POLICY):
        dump(POLICY, {"enforce": False, "note": "Nothing reads this yet. Turning any rule on needs Ali's OK and its own PR.",
                      "draft": {"instrumentalMaxShare": 0.30, "holdUncertain": True, "dropHarsh": True,
                                "moveGenreOnMismatch": True}})
    z = lambda: collections.Counter()
    tot, by_src, by_g = z(), collections.defaultdict(z), collections.defaultdict(z)
    moves, harsh, relig, scanned = [], [], [], 0
    for t in tracks:
        r = st.get(t["id"])
        if not r or r.get("v") != VERSION: tot["notYet"] += 1; continue
        scanned += 1
        v = verdict(r, t.get("g"))
        tot[v["vocal"]] += 1; by_src[t.get("source") or "?"][v["vocal"]] += 1; by_g[t.get("g") or "?"][v["vocal"]] += 1
        if v["harsh"]: tot["harsh"] += 1; harsh.append({"id": t["id"], "title": t.get("title"), "why": v["harshWhy"]})
        if v["mismatch"]: tot["genreMismatch"] += 1; moves.append({"id": t["id"], "title": t.get("title"), "from": t.get("g"), "to": v["genre"]})
        if v["lowBandwidth"]: tot["lowBandwidth"] += 1; by_src[t.get("source") or "?"]["lowBandwidth"] += 1
        if v.get("religious"): relig.append({"id": t["id"], "title": t.get("title")})
    known = sum(tot[k] for k in ("vocal", "instrumental", "uncertain")) or 1
    rep = {"generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
           "version": VERSION, "reportOnly": True, "catalogue": len(tracks), "scanned": scanned, "counts": dict(tot),
           "percent": {k: round(100 * tot[k] / known, 1) for k in ("vocal", "instrumental", "uncertain")},
           "health": health(st, control, ctl or {}),
           "bySource": {k: dict(v) for k, v in sorted(by_src.items())}, "byGenre": {k: dict(v) for k, v in sorted(by_g.items())},
           "genreMoves": moves, "harsh": harsh, "religiousSound": relig,
           "thresholds": {"lowBandwidthHz": LOW_BW, "vocalRank": VOCAL_RANK, "instrRank": INSTR_RANK, "genreMargin": GENRE_MARGIN, "harsh": HARSH}}
    dump(REPORT, rep)
    print(json.dumps({k: rep[k] for k in ("scanned", "counts", "percent", "health")}, ensure_ascii=False, indent=1))
    if rep["health"]["status"] == "fail":
        print("::warning::audio check control set drifted; see data/audio-report.json health")


def cmd_tag(_):
    """2026-12-30 (Ali yes, issue 1 step 3): the site keeps instrumental tracks to at most 30 % of Home shelves, mixes
    and Up next. It needs to know which tracks are instrumental, so the agreed verdict of every listened track is
    written onto the catalogue as "heard". Only verdicts all clips agree on; the source's own "vocal" word stays as it
    is and wins on the site. Runs after fetch_catalog/mirror in catalog.yml, which rebuild the catalogue each time."""
    st = load_json(SCAN, {"tracks": {}}).get("tracks", {})
    d = catio.read(); n = collections.Counter()
    for t in d["tracks"]:
        v = verdict(st.get(t["id"]))["vocal"]
        h = {"vocal": "v", "instrumental": "i"}.get(v)
        if h: t["heard"] = h
        else: t.pop("heard", None)
        n[h or "-"] += 1
        # 2026-12-31 (Ali yes): a track added from HOLD_FROM on stays off the site until it has been listened to;
        # unreadable audio (err) is held too, the catalogue's own fails/drop rules handle those.
        r = st.get(t["id"])
        if (t.get("added") or "") >= HOLD_FROM and (not r or "err" in r): t["held"] = 1; n["held"] += 1
        else: t.pop("held", None)
    head = open(catio.CAT, encoding="utf-8").readline()
    catio.write(d, head if head.startswith("/*") else "/* NAVA open catalogue. Do not edit by hand. */\n")
    print("tag: voice", n["v"], "| instrumental", n["i"], "| no tag", n["-"], "| held until listened to", n["held"])


def cmd_verify_harsh(a):
    """2026-12-31 (Ali yes, issue 1 step 2): before a "harsh" track is removed it is listened to again from the
    source's own file (origSrc), not NAVA's copy, so an old 64 kbps copy can never be the reason a track goes.
    A track counts as confirmed only when it is harsh in the scan AND on the source's own file; unreadable = kept.
    Writes data/audio-harsh-verify.json; removing confirmed tracks is a separate, reviewed blocklist change."""
    rep = load_json(os.path.join(DATA, "audio-report.json"), {})
    ids = [x["id"] for x in rep.get("harsh", [])]
    T = {t["id"]: t for t in catio.read()["tracks"]}
    sel = [T[i] for i in ids if i in T]
    print(f"verify harsh: {len(sel)} tracks, listening to the source's own file", flush=True)
    ear = Ear(); out = {}
    def one(t):
        o = t.get("origSrc") or t["src"]
        clips, err = fetch(dict(t, src=o))
        return t, o, clips, err
    with cf.ThreadPoolExecutor(6) as ex:
        for k, (t, o, clips, err) in enumerate(ex.map(one, sel), 1):
            if clips is None: out[t["id"]] = {"from": o, "err": err, "confirmed": False}
            else:
                v = verdict({"v": VERSION, "clips": [ear.clip(x) for x in clips]})
                out[t["id"]] = {"from": o, "harsh": v["harsh"], "why": v["harshWhy"], "confirmed": bool(v["harsh"]),
                                "title": t.get("title"), "artist": (t.get("artist") or {}).get("name")}
            if k % 20 == 0: print(f"  {k}/{len(sel)}", flush=True)
    c = sum(v["confirmed"] for v in out.values()); e = sum("err" in v for v in out.values())
    dump(os.path.join(DATA, "audio-harsh-verify.json"), {"checked": len(out), "confirmed": c, "unreadable": e, "tracks": out})
    print(f"verify harsh: {c} confirmed of {len(out)} ({e} unreadable, kept)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("scan")
    s.add_argument("--max-new", type=int, default=300); s.add_argument("--budget-min", type=float, default=0)
    s.add_argument("--part", type=int, default=0); s.add_argument("--parts", type=int, default=1)
    s.add_argument("--control", type=int, default=6); s.add_argument("--out", default="audio-part.json")
    m = sub.add_parser("merge"); m.add_argument("parts_files", nargs="*")
    sub.add_parser("report"); sub.add_parser("tag"); sub.add_parser("verify-harsh")
    c = sub.add_parser("seed-control"); c.add_argument("--n", type=int, default=20); c.add_argument("--force", action="store_true")
    a = ap.parse_args()
    {"scan": cmd_scan, "merge": cmd_merge, "report": lambda _: report(), "tag": cmd_tag, "seed-control": cmd_seed_control, "verify-harsh": cmd_verify_harsh}[a.cmd](a)
