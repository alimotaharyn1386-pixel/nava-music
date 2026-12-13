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

## Phase 3 (taxonomy, Browse, Home)
- **Classification happens in the catalogue job, not the browser.** `tools/classify.py` runs in `fetch_catalog.py`
  and writes normalised fields into `data/catalog.js`, plus a compact `genres` label list (EN/FA) the app reads.
  No extra request: the labels travel with the catalogue. Live results (`js/live.js`) use a small runtime fallback
  with the same whole-word rules.
- **Sketch genres keep their ids** (their synth presets are keyed on them) and map to a main genre and subgenre
  (`piano` → Classical / Modern classical, `neosoul` → Funk, soul & R&B / Soul …). Browse shows main genres only.
- **Tile threshold.** A tile needs at least 6 tracks that play for this visitor; in Persian, VPN tracks do not
  count. So Persian Browse shows fewer, fuller tiles.
- **Drift moods and mixes** were re-checked after the change: the 6 moods and 3 mixes give 9 different lists.
- **Home** follows REPORT H.3: one Persian shelf and one open-music shelf with tabs instead of six source shelves;
  classics, playlists and artists moved to Search → Browse. Phone Home height ~4,566 → ~2,200 px.
- **VPN note** (`tipVpn` pref) shows once and is dismissed for good with "Got it".
- The catalogue bot will regenerate `data/catalog.js` on main; once this branch is merged its runs keep the new fields.

## Phase 4 (performance)
- **Persian strings are data, not code.** `tools/build.mjs` splits them into `data/i18n-fa.json` with its own `?v=` hash;
  the inline boot script starts the fetch (`window.NVFaP`) before the bundle runs, so Persian first paint does not wait
  for a second round trip. English visitors never download them.
- **Live fetches are a top-up, not a boot step.** The bot-built snapshot in `data/catalog.js` is enough for first paint;
  `live.js` only fetches when the snapshot is older than its threshold or a shelf has too few tracks, inside
  `requestIdleCallback`. Audius is filtered in Iran, so it is skipped in Persian and backs off for a day after a failure.
- Measured locally (throttled, Chromium): LCP 2.76 s, CLS 0, 31 requests, ~1.2 MB transfer of which ~0.9 MB is cover art.
  Regression p4/p4s: app errors 0; self-test EN 17/17, FA 17/17; first-tap EN 10/10, FA 10/10; feature checklist unchanged.

## Phase 5 (design, REPORT H.1–H.15)
- **One accent.** The brand accent block sits last in `refine.css` with selectors that match the per-section ones in
  specificity, so it wins without `!important`. The old per-section accents stay in the file until the deferred CSS
  consolidation (`@layer`) removes them. Section identity is the background wash only.
- **Room.** Everything except Like and the A–B loop moved into ⋯ (the same items as the track menu, plus Sleep timer
  and Ambience at the top). The loop row is hidden until the loop button is pressed, or when a loop is already set.
  The 80 px `box-shadow` on the round art rendered as a square at DPR 3 in Chromium; a radial-gradient `::before`
  gives the same glow without the edge (measured: inside/outside-edge luminance step 6 → 1).
- **Your Sound** left the phone tab bar (REPORT H.1); the Library card is hidden at ≥ 700 px where the sidebar has it.
- **Copy.** User-facing text no longer names IndexedDB or the pipeline; the self-test keeps technical wording on purpose.
- **Persian descriptors**: genre names that are transliterations keep the loanword and add a Persian gloss in brackets.
  "Drift" keeps its name; its page eyebrow «میکس بی‌پایان شما» explains it.

## Phase 6 (install, offline, sharing, accessibility)
- **Service worker scope is the shell.** Audio is the expensive part and is licensed per source, so it is never cached:
  `destination` audio/video, range requests and audio extensions pass straight through, as does every other origin.
  The page and `data/catalog.js` (rewritten by the bot without a `?v=`) are network-first; everything else in the shell
  has a build hash, so cache-first is safe. `skipWaiting` + `clients.claim` cannot mix builds in one page because the
  old page keeps its own versioned URLs; old caches are deleted on activate.
- **CSP host lists are generated.** `tools/build.mjs` keeps a fixed list per directive plus every Audius node operator
  domain seen in `data/catalog.js` (as `*.domain`). Checked in the browser with the real policy: Audius, Jamendo mirrored
  on Releases, Wikimedia classics and sketches all play, 0 `securitypolicyviolation` events in EN desktop and FA phone.
  A brand-new Audius operator is blocked until the next build; the proposed workflow rebuilds after each catalogue run.
- **Bot workflow is a proposal only** (`docs/`), because changing where the bot pushes is Ali's decision.
- **Catalogue merge plan.** main's bot keeps rewriting `data/catalog.js` while this branch is open. At merge time take
  main's `data/catalog.js`, run `python3 tools/classify.py` (adds `g/sub/moods/lang/vocal` and the `genres` labels) and
  `node tools/build.mjs`, then commit; never hand-merge the generated file.

## Phase 7 (motion)
- **One file owns motion.** Motion had grown in five stylesheets with overlapping rules (three different card hovers,
  two eq glyph animations, two reduced-motion systems). `css/motion.css` now holds every transition and animation,
  each with an ID (A1–A17, L1–L2) and its purpose; the other files keep static states only. The old declarations
  (202, plus their `@keyframes` and motion-only `@media` blocks) were removed by a one-off script; the full list of what
  went is the diff of the phase 7 motion commit. `docs/motion.md` is the spec for what remains.
- **Transform and opacity only.** They run on the compositor, so motion does not cost layout or paint. Colour and
  background changes are instant; the section tint changes inside the route fade because it belongs to the main column.
- **Durations.** Press 150 ms, small surfaces 170 ms, most state changes 220 ms, big surfaces entering 260 ms, exits
  160–180 ms with ease-in. Two loops remain because they report state (loading ring, equaliser glyph).
- **Motion setting.** The existing three-way preference (`reducedMotion`: system/reduce/allow) is now labelled Motion:
  System, Reduce, Full; `html[data-motion]` is the single switch. Under Reduce, a final rule turns every transition and
  animation off and view transitions are disabled.
- **Measured.** Each animation was triggered with Playwright in EN/FA × phone 390/desktop 1366 (Chromium), recording
  the Web Animations the browser actually runs (properties, duration, delay, easing, finish time, long frames) and a
  paused, seeked frame strip of each. The figures are in the pull request; the harness is not part of the repo. Long
  frames seen during route swaps and Room open come from building the next view (JavaScript), not from the animation.
