# NAVA · نوا

**Nava (نوا)** is Persian for melody, or voice. NAVA is a free music app that runs entirely in your browser, in English and Persian: public-domain classics, Creative Commons music, independent Iranian artists, original NAVA sketches and your own files. No account, no server, nothing uploaded.

**▶ Live site:** https://alimotaharyn1386-pixel.github.io/nava-music/

## What is in it
- **Home** with moods, mixes, one Persian shelf, one open-music shelf and NAVA originals; **Search** (typo-tolerant, Fingilish ⇄ Persian, Browse by genre); **Drift**, an endless personal mix with a mood filter and a "Why this?" breakdown; **Library** with Liked songs, playlists, History and Your Sound.
- **Listening Room**: full-screen now playing with a spectrum visualiser, synced lyrics where they exist, an A–B loop and a 10-band equaliser.
- Command palette (Ctrl/⌘ + K, English and Persian), keyboard shortcuts, smart playlists, ambience mixer, focus timer, share card (PNG), sleep timer, crossfade, playback speed.
- **Your own files**: import MP3, FLAC and other audio; tags and cover art are read on your device and never leave it.
- Two themes (Nocturne dark, Paper light), English and Persian (right-to-left, formal register, Persian digits), reduced-motion support and an in-app Motion setting.
- Installable (web app manifest) and opens offline: a service worker keeps the app shell, never audio.

## Music and licences
Every recording carries its licence, performer and source link in the app (About → Credits).
- **Classics:** recordings streamed from Wikimedia Commons, public domain or Creative Commons. CC BY-SA recordings: Mozart *Eine kleine Nachtmusik* I (CC BY-SA 2.0), Vivaldi *Spring* I and II performed by John Harrison (CC BY-SA 4.0), Beethoven *Für Elise* performed by JMC Han (CC BY-SA 4.0).
- **Open music (Jamendo, found through Openverse):** Creative Commons tracks, mirrored to this repository's GitHub Releases so they play in Iran without a VPN. Tracks whose licence allows changes were re-encoded to 64 kbps MP3, and the credit line says so; NoDerivatives tracks are copied byte for byte.
- **Independent Iranian artists (Audius):** streamed in-platform through the official Audius API, as the artists published them. Audius is blocked from Iran, so these tracks carry a VPN mark.
- **NAVA sketches:** the featured artists are fictional; their audio is original and generated in your browser.
- Your imported files never leave your device.

The catalogue in `data/catalog.js` is rebuilt by `tools/fetch_catalog.py` (sources) and `tools/mirror_audio.py` (mirroring), then classified by `tools/classify.py` against `data/taxonomy.json`.

## Research brief
Verified from public articles while designing NAVA:
- [Spotify, 2023 desktop redesign](https://newsroom.spotify.com/2023-06-20/spotify-desktop-experience-redesign-your-library-now-playing-views-customize/): a persistent library sidebar with filters, search and list/grid; a right-hand Now Playing view.
- [Spotify, May 2025](https://newsroom.spotify.com/2025-05-07/experience-a-new-dimension-of-music-discovery-with-more-controls-and-enhanced-tools): more queue and discovery controls, including sleep timer, autoplay and smarter shuffle.
- [9to5Mac on Apple Music, iOS 27](https://9to5mac.com/2026/06/19/apple-music-in-ios-27-introduces-new-design-changes-in-two-key-areas/): artwork-led colour and design changes, building on time-synced lyrics.
- [Deezer Flow](https://support.deezer.com/hc/en-gb/articles/115004367189): an endless personal mix that learns from listening, with moods.
- [YouTube Music help](https://support.google.com/youtubemusic/answer/17090260): mood and genre chips to steer what you hear.

How NAVA reads them: Drift is a Flow-like endless mix with an explained score; the Listening Room is an immersive now playing; every page takes a soft tint from its artwork; provenance (licence, performer, source) is shown on every real recording.

## Design
"Nocturne Editorial": deep warm ink, ivory text and one saffron brand accent; each section only tints the background. Serif display type for titles, system sans for controls, tabular numerals for time. Heading sizes are tokens (`--fs-h1`, `--fs-h2`, `--fs-h3`), spacing sits on a 4 px grid, text colours keep their hue and are tuned in OKLCH lightness for contrast. Motion is short (150–280 ms), uses only transform and opacity, and turns off with the system reduced-motion setting or Settings → Motion. Decisions are logged in `NOTES.md`; changes in `CHANGELOG.md`.

## Architecture
- One page, hash router (`#/home`, `#/album/:id` …). Back and forward work; the player persists across views.
- One audio controller: two media elements (for crossfade) → MediaElementSource → 10-band EQ → gain → analyser → output. When a host sends no CORS header (GitHub release assets, some Audius nodes) the track plays on a plain element and EQ and the visualiser switch off for it ("EQ off").
- Sketches are rendered with OfflineAudioContext (oscillators, filtered noise, Karplus–Strong plucks, drums), seeded by track id and cached in IndexedDB.
- Storage: IndexedDB (likes, playlists, history, prefs, queue, renders, imported files) with an in-memory fallback when storage is blocked. Nothing is sent anywhere.
- Persian strings live in `data/i18n-fa.json` and are fetched only for Persian visitors; the live catalogue top-up (`js/live.js`) runs at idle time.
- `sw.js` caches the app shell (page, bundle, styles, Persian strings, catalogue, font, icons, small covers). It never caches audio or other sites, and a new build takes over without interrupting playback.

### How Drift recommends
Each track's score is a sum of named signals: likes; plays weighted by completion; early skips (under 30 s) as negatives; follows; artist, genre and mood affinity learned from your history; a recency rest for tracks played in the last day; and a novelty term set by the Familiar↔Discover slider. A small date-seeded jitter keeps mixes fresh, and results are spread so one artist can't dominate. "Why this?" shows the top terms with their weights. All of it runs locally.

## Security and privacy (what is and is not covered)
- A Content-Security-Policy meta tag is the first thing in the page. Scripts: this site plus the sha256 hashes of the three inline scripts (regenerated by the build). Media, images and connections: this site plus named hosts only (Wikimedia, GitHub release downloads, Jamendo, Openverse, Audius and the Audius node operators seen in the catalogue). `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`.
- Limits: GitHub Pages cannot send HTTP headers, so there is no `frame-ancestors` (a meta CSP cannot set it), no HSTS preload control and no `X-Frame-Options`. `style-src` still allows `'unsafe-inline'` because views set inline styles. A new Audius node operator needs a rebuild before its streams pass the policy.
- User text is never written as HTML; imported files are checked by their magic bytes; backups are validated before restore.
- No analytics, no cookies, no accounts. Data stays in this browser; clearing site data removes it.

## Develop
Any static server works:
```
python3 -m http.server 8000     # then open http://localhost:8000
```
Build after changing `js/`, `css/` or `index.html` (needs Node and `npm install` for esbuild):
```
node tools/build.mjs            # bundle, minify, ?v= hash, CSP hashes and host lists, sw.js version
node tools/build.mjs --check    # fails if a committed output is stale (for CI)
```
`tools/mkicons.py` renders the PNG icons from the logo geometry. `dev/audio-test.html` is a developer page (not indexed).

## Limits
- No server and no accounts: you are a local guest; imports and likes do not sync between devices.
- Classics need internet and Wikimedia may rate-limit (NAVA shows an error, skips and lets you retry).
- Audius tracks need a VPN in Iran; some Audius nodes refuse audio processing, so EQ is off for those tracks.
- Tested in Chromium (desktop and phone emulation); earlier releases were also checked in Firefox and WebKit.
