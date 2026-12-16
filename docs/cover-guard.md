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
