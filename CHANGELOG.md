# Changelog

## Unreleased: branch `fix/audit-2026-12-13` (draft PR, not merged)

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
