# NAVA — Music for the late hours

**Nava (نوا)** is Persian for melody or voice. NAVA is a static, serverless music app that runs entirely in the browser.

**▶ Live site:** https://alimotaharyn1386-pixel.github.io/nava-music/

## Features
- Home, Search (typo-tolerant), Drift radio, Library, Liked Songs, History, Your Sound stats
- Listening Room with a real FFT visualiser and synced lyrics
- Command palette (Ctrl/⌘ + K), keyboard shortcuts
- Smart playlists, ambience mixer, A–B loop, focus timer, share card (PNG), pop-out player (where supported)
- Import your own audio files (tags and cover art read from MP3 and FLAC)
- 10-band equaliser, playback speed, sleep timer, crossfade
- Themes: Nocturne (dark, default) and Paper (light); per-section colour schemes; reduced motion support

## Music and licences
- **Classics:** real recordings streamed from Wikimedia Commons, public domain or Creative Commons. Each track shows its performer, licence and source link in the app. CC BY-SA recordings: Mozart *Eine kleine Nachtmusik* I (CC BY-SA 2.0), Vivaldi *Spring* I & II performed by John Harrison (CC BY-SA 4.0), Beethoven *Für Elise* performed by JMC Han (CC BY-SA 4.0).
- **NAVA sketches:** the featured artists are fictional; their audio is original and generated in your browser.
- Your imported files never leave your device.

## Run locally
Any static server works, for example:
```
python3 -m http.server 8000
```
then open http://localhost:8000

## Notes
- No accounts or server: data is saved in your browser (IndexedDB / localStorage) on this device only.
- Classics need an internet connection; Wikimedia may rate-limit occasionally.
- Tested in Chromium, Firefox and WebKit (desktop, iPhone, iPad and Android emulation).
