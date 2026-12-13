# Changelog

## Unreleased: branch `fix/audit-2026-12-13` (draft PR, not merged)

### Final review
- English tab title and web-app name are "NAVA" (English shows no Persian text); Persian keeps «نوا · NAVA».
- Final check, Chromium, EN/FA × phone/desktop × both themes: 0 app errors on 19 views, axe 0 violations on 72 states, first tap plays 10/10 in both languages, self-test 17/17 in both, throttled phone LCP 2.2 s.

### Phase 7: motion
- One motion system in `css/motion.css`, the only stylesheet that sets `transition` or `animation`; 202 scattered declarations, keyframes and reduced-motion blocks were removed from the other files.
- Every animation uses transform and/or opacity only, 150–280 ms (exits faster than entrances), stagger 30 ms over at most 6 items. Colour, background, filter, width and clip-path tweens are gone (those changes are now instant).
- New: heart pop on like; menus grow from the button that opened them and fade out; direction-aware route swaps mirrored in Persian; queue panel and Your Sound bars mirrored in Persian; press feedback on every play control.
- Shorter: Listening Room 340 → 260 ms (close 220 → 180), theme switch 620 ms circle reveal → 220 ms cross-fade, list entry 340–380 ms with up to 270 ms stagger → 220–260 ms with ≤ 150 ms, mini-player 320 → 220 ms, toast 280 → 220 ms, dialogs 260 → 220 ms.
- Removed decorative loops: Drift aurora (40 s), Room bloom (18 s), Drift orb spin (18 s), logo note bob, cover/skeleton shimmer, image zoom on hover, tile icon rotation.
- Settings → **Motion** (EN) / «حرکت و انیمیشن» (FA): System (follows the device), Reduce, Full. Under Reduce nothing moves; the loading ring and equaliser glyph keep a still state.
- `docs/motion.md`: the motion spec (17 animations and 2 indicators: purpose, element, property, duration, easing, Reduce behaviour).
- Repo hygiene: a local `node_modules` symlink committed in phase 1 is untracked; `.gitignore` now matches it.

### Phase 6: install, offline, sharing, accessibility, README
- Web app manifest, PNG icons rendered from the logo geometry (`icons/`, `tools/mkicons.py`), canonical link, Open Graph and Twitter card with a 1200×630 `og.jpg`.
- Service worker `sw.js`: app shell only (page network-first, the weekly catalogue network-first, versioned bundle/styles/strings/font/icons cache-first with background refresh). Never audio, range requests or other sites. Registered at idle time after load; a new build takes over without a reload or a playback interruption.
- CSP: media, images and connections limited to named hosts (Wikimedia, GitHub release downloads, Jamendo, Openverse, Audius and the Audius node operators found in the catalogue); the build regenerates the list.
- Accessibility: desktop bar title and artist links are at least 24 px tall; the phone mini-player is a labelled region; Room section headings are h2; the Room spectrum has a text alternative. axe (WCAG 2 A/AA, 2.2 AA, best practice): 0 violations of any impact on 36 page states (EN/FA × phone/desktop × 9 views).
- `audio-test.html` moved to `dev/` with `noindex`.
- README rewritten: what NAVA is, music and licences, research brief, design, architecture, honest security limits, build.
- Proposed catalogue workflow (bot commits to a `catalog` branch and opens a PR, rebuild + `build.mjs --check`) in `docs/proposed-catalog-workflow.yml`; the active workflow is unchanged.

### Phase 5: design (REPORT H.1–H.15)
- One brand accent (amber; deep amber on Paper) for buttons, chips and links on every section; sections keep only their background tint. Artwork pages still take colour from the art.
- Page changes: background-only 240 ms transition (no accent colour sweep).
- Phone tab bar: Home, Search, Drift, Library (4); Your Sound opens from a card at the top of the Library (desktop keeps it in the sidebar).
- Library: three suggested songs when nothing is liked yet; filter chips stay on one scrolling line on phones.
- Listening Room: one quiet row (Like, A–B loop, ⋯); sleep timer, ambience, download, add to playlist and share live in ⋯; the A/B/Clear row opens only from the loop button; the spectrum is mirrored across the full width; the round art has a soft glow instead of a box-shadow that showed a square edge on phones.
- Your Sound: the empty state stays until 3 plays.
- Settings: Appearance → Playback (Autoplay, Speed, Crossfade, Sleep, EQ) → Your data → More (History, Import music, About NAVA); the pill cluster at the top is gone; Language reads "Auto" / «خودکار».
- About: leads with what NAVA is and what is in it; credits grouped by source with counts (collapsed); self-test folded into a details box; Research brief, Design and Architecture moved out (README).
- Liked Songs art is a flat gradient tile with a line heart. Menu label "Share card" without an ellipsis (ellipsis only where a dialog asks for input).
- Heading sizes come from `--fs-h1/h1s/h2/h3` tokens; inline heading font sizes removed.
- Copy: show-all shelf subtitles say "Creative Commons · plays without a VPN" / "… needs a VPN in Iran"; Import and storage text without developer terms; Persian for all new strings, Persian descriptors for «امبینت (فضاساز)» and «تکنو (الکترونیک ضرب‌دار)».

### Phase 4: performance
- Persian interface strings ship as `data/i18n-fa.json`, fetched early by the inline boot script only when the interface is Persian; the English bundle no longer carries them (bundle 470 → 356 KB unminified source, `nava.min.js` 124 KB over the wire).
- Open-catalogue live fetches (`js/live.js`) run only when the snapshot is old or a shelf is thin, at idle time; Audius is skipped in Persian and for a day after a failed request (no boot-time console errors from it).
- Colour sampling reads the small `sm/` cover copies.
- The CSP meta tag comes before the first inline script.

### Phase 3: genres, moods, Home
- Catalogue: `data/taxonomy.json` (14 main genres with subgenres, mood/lang/vocal facets, EN and FA labels) and `tools/classify.py`; `fetch_catalog.py` keeps the source genres and tags and writes `g`, `sub`, `moods`, `lang`, `vocal` per track. Whole-word matching ("rap" no longer matches "Cinematographica"); Persian is a language, not a genre.
- The current catalogue is re-classified (Lo-fi is no longer "Ambient", Funk no longer "Neo-soul", Electronic no longer "Techno"); moods come from the source where it has them.
- Browse: one tile per main genre with at least 6 tracks that play here (in Persian, without a VPN); subgenre chips inside the genre page.
- Home: moods, mixes, one "Persian music" shelf (All / Rap / Music) and one "Open music" shelf (by genre), NAVA originals. Classics, NAVA playlists and artists moved to Search. About half the previous length on phones.
- A one-time note under the greeting explains the VPN mark and the sketches.

### Phase 2: VPN marks, Persian text, search
- VPN mark on every track surface via `NV.trackFlags` (12 px icon in rows, bars, tiles; a pill on big cards and headers).
- Credits: per-track source link, licence link and "transcoded to 64 kbps MP3" for re-encoded (non-ND) mirrored tracks.
- Persian: mixed-script names are isolated (first-strong direction), so English names no longer jumble in RTL.
- Self-test: the stats test compares locale digits (Persian 17/17).
- Search: Fingilish and Persian spellings match each other (shared consonant skeleton); Ctrl+K understands English aliases and Persian labels.
- Palette on touch: a typed key moves focus into the search box.

### Phase 1: mobile critical
- Build: `tools/build.mjs` committed (bundle, minify, `?v=` hash, CSP hashes), `package.json`, `--check` mode.
- Mobile: first tap on a catalogue card plays in place; visible small play dot; touch targets of at least 44 px.
- Player: catalogue tracks retry once on a plain audio element (fixes the Audius two-tap start).
- Mobile: the loading ring has no stray arc (one ring rule set).
- Mobile: mini-player and tab bar merged into one docked bar of one colour; no empty bottom space when nothing plays.
- Accessibility: the mini-player is no longer a button that contains buttons.
- Logo: no black flash on tab change (stable colour, fallbacks, one reused node).
- EQ: the "Playing without EQ…" toast is replaced by a small "EQ off" marker (bar and Room EQ tab).
- Navigation: "Go back" on the first screen stays in NAVA.
- Player: the playback position survives a reload.
