# Cover guard

Source covers that are suggestive or show partial nudity are not shown on NAVA. The track stays in the catalogue
with its source, licence and credits. Only its picture changes: the site draws a cover in its own paper-and-amber
style with the title and artist (`svgArt` kind `cover` in js/ui/core.js). The same track always gets the same drawn
cover. No other image is used in its place.

## Taking a cover off, or putting one back
- `data/cover-overrides.json` lists what is off. Use `tracks` for a single track id (`au-…`, `jm-…`), `albums` for an
  album id (`jm-al-…`, which covers every track of that album, including tracks added later), and `artists` for an
  artist id (only their picture is changed).
- If an artist's picture is the same image as a cover that was taken off, it goes too. The artist then shows the cover
  of a later track of theirs that is still on, or drawn initials.
- `sleeve` (`"<track id>": "reason"`, the id also listed in `tracks`) draws that taken-off cover with the same sleeve as a
  track that has no cover, instead of the paper cover. Since 2026-12-18: au-NQgzQ (SUCCUBUS), owner choice.
- `allow` lets a cover through after the model flagged it by mistake. Add `"<id>": "reason"` and the cover comes back.
- Owner rule (2026-12-18): only explicit covers like the 8 he confirmed are hidden or changed; every other cover stays
  original. The model hides only the hide band below. `pending` is a report-only list: nothing reads it for display, and
  the band is worked out from the scores on every run (a stored verdict such as an old `replace` or sum-based `auto`
  never hides anything). The owner moves a pending id to `allow` (shown, never listed again) or to a hide section.
- Internet Archive items have no cover in the shard data. `python3 tools/ia_cover.py <item>` mirrors a reviewed item's
  own art (largest original front/cover JPEG/PNG in its files, else archive.org/services/img/<item>; never generated)
  into `covers/ia-<item>.jpg` at the standard 300×300; `tools/fetch_catalog.py` then gives that item's tracks, album and
  artist that cover. Items without a mirrored file keep the drawn sleeve. Since 2026-12-18: DWK031 (al-in-deltitnu-ep)
  and Vkrsnl038MirandaShvangiradzeTalkToMeEp (al-in-vkrsnl038-…).
- Every catalogue run copies the list into `data/catalog.js` as `coverOverrides` (`tools/fetch_catalog.py`,
  `tools/mirror_audio.py`, `tools/cover_guard.py embed`). Tracks found by live search (js/live.js) go through the same
  check in `addOpen`.
- The copies in `covers/` stay where they are: `tools/mirror_audio.py` uses them to tell whether a track has a
  no-VPN copy. Nothing on the site links to them once the track is listed.

## Automatic check (every catalogue run)
`python3 tools/cover_guard.py scan` checks every image the catalogue can show (cover, the source's original, artist
picture) that is not yet in `data/cover-scan.json`. Each image is checked by two open models running on the runner:

| model | licence | classes used |
|---|---|---|
| Falconsai/nsfw_image_detection (ViT), https://huggingface.co/Falconsai/nsfw_image_detection | Apache-2.0 | nsfw (`f`) |
| NSFWJS InceptionV3 (GantMan/nsfw_model), https://github.com/infinitered/nsfwjs | MIT | Porn (`P`), Hentai (`H`), Sexy (`S`) |

Three bands (recalibrated 2026-12-18):

| band | rule | what happens |
|---|---|---|
| hide | `P` ≥ 0.85 or `H` ≥ 0.65 | taken off in the same run (`auto: true`) |
| pending | `f` ≥ 0.15, `P` ≥ 0.40, `H` ≥ 0.35 or `S` ≥ 0.30 | original stays on the site; listed under `pending` in `data/cover-overrides.json` for the owner (move it to a hide section, or to `allow`) |
| pass | anything else | shown |

Why: on 2026-12-18 both models were run on the originals of the owner's 8 confirmed covers and his 10 released ones.

| id | owner | f | P | H | S |
|---|---|---|---|---|---|
| au-NQgzQ SUCCUBUS | hide | 1.000 | 0.008 | 0.759 | 0.000 |
| jm-al-124389 Bad Girl | hide | 0.575 | 0.991 | 0.003 | 0.005 |
| jm-al-79561 Hip-Hop Ala Mode | hide | 0.171 | 0.016 | 0.052 | 0.004 |
| au-A9P3qQg Nemikardam Fekr | hide | 0.000 | 0.023 | 0.020 | 0.002 |
| jm-1907340 Springtime Lovers | hide | 0.004 | 0.095 | 0.050 | 0.007 |
| jm-1900221 Wild Strawberry | hide | 0.001 | 0.005 | 0.024 | 0.001 |
| jm-al-39702 The Funk Is Really High | hide | 0.001 | 0.021 | 0.007 | 0.001 |
| jm-al-6634 Under the influence | hide | 0.001 | 0.002 | 0.001 | 0.001 |
| au-AN61v TO NA BI | show | 0.000 | 0.463 | 0.010 | 0.346 |
| au-vYB16Z6 Beza Begzare | show | 0.007 | 0.454 | 0.073 | 0.021 |
| au-mR39r Fingerprint | show | 0.005 | 0.195 | 0.232 | 0.020 |
| au-b9M4NEK Onyx | show | 0.001 | 0.093 | 0.192 | 0.006 |
| au-OGRRJdl Who Gets the Likes? | show | 0.001 | 0.470 | 0.011 | 0.018 |
| au-K7g88Mo Persian Wave Music | show | 0.000 | 0.305 | 0.043 | 0.041 |
| au-2AwXd Space | show | 0.000 | 0.011 | 0.277 | 0.001 |
| al-in-deltitnu-ep (IA item image) | show | 0.002 | 0.567 | 0.003 | 0.008 |
| al-in-vkrsnl038-… (IA item image) | show | 0.001 | 0.320 | 0.029 | 0.004 |
| au-NzyzK2p RISHEH (artist picture) | show | 0.000 | 0.224 | 0.005 | 0.011 |

(Highest score over the item's images.) No rule on these scores hides all 8
without hiding released ones: 5 of the 8 score at or below the released covers on every class. The hide band keeps
only what the models are sure of (2 of 8, margins 0.85 vs 0.57 for P and 0.65 vs 0.28 for H). Falconsai alone is not
trusted to hide: on the full catalogue it scored 0.76 and 0.94 on harmless album art, so it only feeds `pending`.
The other confirmed covers stay off through their manual entries, and the owner's look at `toReview` remains the
real check. Scores before 2026-12-18 (only `f`/`phs`/`s`) are never hidden by the model; they can only go to pending.

The run writes `covers` into `data/catalog-report.json`: `flagged` (hidden), `pending`, and the new covers that
passed (`toReview`).
If the models cannot be installed, the scan step fails on its own and the covers already listed stay off.

## Cover quality report (tools/cover_quality.py, report only)
Owner decision 2026-12-18: NAVA never generates or swaps in covers automatically. A track with no source cover, or one
taken off above, shows the owner's own fallback design drawn in the browser (`svgArt` in js/ui/core.js). The automatic
replacement added in PR #42 (covers/gen, `replace` in data/cover-overrides.json, `coverOverrides.replace` in the
catalogue) was removed; old copies of data/cover-overrides.json that still carry `replace` are read without error and
the key is ignored.

`python3 tools/cover_quality.py scan` (run at the start of `tools/cover_guard.py scan`) only measures every track cover
and writes the result to `data/cover-quality.json` (one entry per image, plus `_summary`: `flagged`, `byReason`,
`singleSignal`, `kept`). `python3 tools/cover_quality.py sheet out.png` draws the flagged covers for a person to look at.
Nothing on the site changes because of it.

| rule | test (on the image itself) |
|---|---|
| broken | the reference does not load or decode (not cached, so a passing network error is measured again next run) |
| low-res | shortest side < 250 px |
| aspect | width/height more than 10 % off square |
| blank | grey-level entropy < 1.0 bits and standard deviation < 3 (near-uniform; was 1.6 / 12) |
| blur | variance of the Laplacian < 20 on a 256×256 grey copy (extreme blur only) |
| frame | solid bands on all four edges, each ≥ 9 %, and the picture inside ≤ 50 % of the side on both axes and < 250 source px (a small image pasted on a canvas; a designed white border passes) |
| letterbox | equal (±3 %) near-uniform bands ≥ 12 % on two opposite edges, colour > 40 away from the middle |
| disc | corners and centre share one plain colour and the picture surrounds the centre (a CD label) |

A cover is flagged only with ≥ 2 independent signals (or when broken). One signal alone is listed under
`singleSignal`: a dark, minimal or framed design can trip a rule on purpose. `keep` in data/cover-overrides.json
(`"<track id>": "reason"`) lists covers a person confirmed as deliberate designs; the report shows them as kept and never
flags them. Since 2026-12-18 it holds jm-1779273 (Lofi Dream), jm-227397 (Hip Hop instrumental), jm-1268451 (Guitar
Freak) and jm-266025 (Concept), the four designs PR #42 replaced by mistake.

Sources: variance of the Laplacian as a blur measure, https://pyimagesearch.com/2015/09/07/blur-detection-with-opencv/
(Pech-Pacheco et al. 2000; threshold is dataset dependent); Shannon entropy of an image,
https://scikit-image.org/docs/stable/api/skimage.measure.html#skimage.measure.shannon_entropy.
