# NAVA: decision log

Dates are absolute (Asia/Tehran).

## 2026-12-13: audit fixes, phase 1 (mobile critical), branch `fix/audit-2026-12-13`

- **Build is now committed.** `tools/build.mjs` rebuilds `js/nava.js`, `js/nava.min.js`, `css/nava.css`,
  `css/nava.min.css`, sets the `?v=` key from the content hash and regenerates the CSP `script-src` sha256 list from
  the inline scripts. `node tools/build.mjs --check` fails when a committed output is stale. The concatenation
  reproduces the old `nava.js` byte for byte. The minified output now comes from esbuild 0.24.2 (UTF-8 kept, so the
  JS shrinks from 554 KB to 421 KB with the same code).
- **A card tap plays, in place.** Catalogue singles now get the cover-play handler (as track cards already did), and
  card covers play **without** opening the Listening Room (`coverPlay(..., { open: false })`). Reason: on a shelf the
  user is browsing, so starting the song and showing it in the docked bar is less disruptive than a full-screen
  jump. Rows keep their behaviour. Phones show a small, always-visible 36 px play dot (44 px hit area).
- **Catalogue retry on a plain element.** If a catalogue track fails through the Web Audio graph (for example an
  Audius content node without CORS), it retries once on a plain `<audio>` element, as Classics already did. That
  removes the "second tap" some Audius tracks needed.
- **Loading ring.** The five stacked ring rule sets became one block whose generic selectors sit in `:where()`, so no
  generic rule can paint over the play-button variants again (the stray arc on the phone mini-player).
- **One docked bar on phones.** The mini-player sits flush on the tab bar, one colour (`--dock`), with the progress
  line on its top edge. The per-track tint background of the mini-player was dropped for this. The title area is
  now the single "Open Listening Room" button, so no control is nested in another.
- **Bottom space.** Only the docked bar's real height is reserved; no mini-player space until something is loaded
  (`html.has-mini`).
- **Logo.** The mark keeps one stable brand colour on every tab, every CSS var has a brand fallback, and the
  phone topbar reuses one mark node, so a freshly built gradient is never painted.
- **EQ notice.** The per-track CORS toast is gone; a small "EQ off" / «اکولایزر خاموش» marker shows in the desktop
  bar and inside the Room EQ tab. The cause stays: GitHub release assets send no `Access-Control-Allow-Origin`.
- **Go back** on the first screen goes Home instead of leaving the site (history entries carry an `nvDepth`).
- **Resume after reload.** `player.time()` reports the restored or pending position until the element has loaded,
  so a save during start-up no longer overwrites the position with 0.

## Phase 2 (VPN marks, Persian, search)
- **One VPN mark helper.** `NV.trackFlags(t, {big})` draws the mark everywhere a track appears (now playing, mini,
  Room meta and queue, continue tiles, recently played, top result, Drift, History, stats lists, album header).
  Compact surfaces get a 12 px icon with an accessible label; big cards and headers a pill. One helper keeps the
  wording and the rule (`t.vpn`) identical across views.
- **Credits say what was changed.** Mirrored non-ND tracks were re-encoded to 64 kbps MP3; BY-SA and BY require
  noting changes, so the credit line now says so. ND tracks are copied byte for byte and get no such note.
- **Bidi.** Names with both scripts are wrapped in FSI…PDI (first-strong isolate) by the translation layer, so a
  Latin name inside Persian text keeps its own order.
- **Fingilish search.** Latin and Persian queries are reduced to a shared consonant skeleton (vowels dropped,
  multi-letter Latin digraphs mapped), so "ashegh" finds «عاشق». Excluded artists stay excluded.
