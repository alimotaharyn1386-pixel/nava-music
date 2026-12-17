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

## Better covers (tools/cover_quality.py, every catalogue run)
Tracks whose cover is missing, taken off above, or objectively poor get a better picture, picked with no manual step.
`python3 tools/cover_quality.py scan` (run by `tools/cover_guard.py` before its model scan and after every embed, so the
catalogue workflow needs no extra step) measures every track cover once (cached in `data/cover-quality.json`):

| reason | test (on the image itself) |
|---|---|
| broken | the reference does not load or decode |
| low-res | shortest side < 250 px |
| aspect | width/height more than 10 % off square |
| blank | grey-level entropy < 1.6 bits and standard deviation < 12 |
| blur | variance of the Laplacian < 20 on a 256×256 grey copy (extreme blur only) |
| frame | near-uniform bands on all four edges, each ≥ 9 % of the side |
| letterbox | equal (±3 %) near-uniform bands ≥ 12 % on two opposite edges, colour > 40 away from the middle |
| disc | corners and centre share one plain colour and the picture surrounds the centre (a CD label, not a sleeve) |
| missing / override | the source has no cover / the cover is taken off above |

A monochrome cover where two colours fill ≥ 90 % (`text-only?`) is only reported: a typographic cover can be a
deliberate design, so a person decides.

The replacement, in order: (1) the same item's own official art on its own source, only where it can fix the defect
(Audius 1000×1000 of the same artwork or Jamendo's album image at width 600 for blur/low-res/broken; the Internet
Archive item's own front/cover/folder file, or its only picture when that is colour art, for a missing cover). The
candidate must pass every test, a blur fix must reach twice the blur threshold, and a taken-off cover is never brought
back in another size. Official art is checked by the cover guard models on the same run. (2) Otherwise a drawn NAVA
cover: the genre hue, an abstract motif seeded by the track id, title and artist in Vazirmatn with Arabic-script shaping
and right-to-left order, title contrast ≥ 7:1. Files: `covers/gen/<o|n>-<hash>.webp` (600 px) and `covers/gen/sm/`
(300 px). Each choice is recorded in `data/cover-overrides.json` under `replace` (reason, detail, kind, source, cover);
`allow` also releases a track from it. `python3 tools/cover_quality.py sheet out.png` draws a before/after sheet.
