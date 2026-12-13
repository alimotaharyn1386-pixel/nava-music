# Changelog

## Unreleased: branch `fix/audit-2026-12-13` (draft PR, not merged)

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
