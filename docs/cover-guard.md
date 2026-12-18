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
- Every catalogue run copies the list into `data/catalog.js` as `coverOverrides` (`tools/fetch_catalog.py`,
  `tools/mirror_audio.py`, `tools/cover_guard.py embed`). Tracks found by live search (js/live.js) go through the same
  check in `addOpen`.
- The copies in `covers/` stay where they are: `tools/mirror_audio.py` uses them to tell whether a track has a
  no-VPN copy. Nothing on the site links to them once the track is listed.

## Automatic check (every catalogue run)
`python3 tools/cover_guard.py scan` checks every image the catalogue can show (cover, the source's original, artist
picture) that is not yet in `data/cover-scan.json`. Each image is checked by two open models running on the runner:

| model | licence | flag when |
|---|---|---|
| Falconsai/nsfw_image_detection (ViT), https://huggingface.co/Falconsai/nsfw_image_detection | Apache-2.0 | nsfw ≥ 0.10 |
| NSFWJS InceptionV3 (GantMan/nsfw_model), https://github.com/infinitered/nsfwjs | MIT | Porn+Hentai+Sexy ≥ 0.20, or Sexy ≥ 0.15 |

A flagged image is taken off in the same run (it is added with `auto: true`). The run writes `covers` into
`data/catalog-report.json`. That entry lists what was flagged (`flagged`) and the new covers that passed
(`toReview`), so a person can look at them. In the 2026-12-16 review the models caught only some of the covers a
person took off, so a person still has to check `toReview`.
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
