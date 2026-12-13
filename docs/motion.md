# Motion spec

All motion lives in `css/motion.css`; no other stylesheet declares `transition` or `animation`. Only `transform` and
`opacity` move (compositor-only); colour and background changes are instant. Entrances use ease-out
`cubic-bezier(0.22,1,0.36,1)`, exits are shorter and use ease-in `cubic-bezier(0.55,0,1,0.45)`. Lists stagger 30 ms over
at most 6 items. In Persian every directional movement is mirrored.

`html[data-motion]` is the single switch, set from Settings → Motion (System / Reduce / Full; System follows
`prefers-reduced-motion`). Under Reduce every transition and animation is off, view transitions are disabled, and the
two indicators show a still state. Full keeps motion even when the device asks for reduced motion.

The IDs are used in comments in `css/motion.css`.

| ID | Purpose | Element | Property | Duration | Easing | Reduce / Motion setting |
|---|---|---|---|---|---|---|
| A1 | Press feedback: the control answers the finger | `play buttons, icon buttons, chips, pills, buttons, card cover play` | transform (scale 0.9–0.97) | 150 ms | ease-out (0.22,1,0.36,1) | off (instant) |
| A2 | Play ⇄ pause icon turns into the other | `.ppi > svg (every play button)` | opacity + transform | 150 / 220 ms | ease-out | off (instant) |
| A3 | Heart pops once when you like a song | `.nv-pop > svg (row, bar, mini, Room like)` | transform (scale 1→1.24→1) | 240 ms | ease-out | off (instant) |
| A4 | Card lifts, shadow layer and play button appear (pointer only) | `.card, .tile, .card::before, .hover-play` | transform; opacity | 220 / 170 ms | ease-out | off (instant) |
| A5 | List entry: page head + first 6 items of each list rise, 30 ms apart | `.nv-enter > header/.greet/.phead, :nth-child(-n+6) items` | transform + opacity | 260 ms head, 220 ms items, stagger 30 ms (max 150 ms) | ease-out | off (instant) |
| A6 | Route swap: only the main column moves; direction follows reading order (FA mirrored) | `::view-transition-old/new(nv-main), .view.nv-swap fallback` | transform + opacity | out 160 ms, in 260 ms | out ease-in (0.55,0,1,0.45), in ease-out | off (instant) |
| A7 | Theme switch: one cross-fade so the new palette lands complete | `::view-transition-old/new(root) with .nv-theming` | opacity | 220 ms | out ease-in, in ease-out | off (instant) |
| A8 | Phone mini-player rises onto the tab bar on first play | `.mini:not(.empty) (≤ 699 px)` | transform + opacity | 220 ms | ease-out | off (instant) |
| A9 | Listening Room rises from the docked bar | `.room.open` | transform + opacity | 260 ms | ease-out | off (instant) |
| A9b | Listening Room sinks back (faster) | `.room.open.closing` | transform + opacity | 180 ms | ease-in | off (instant) |
| A10 | ⋯ / context menu grows from the button that opened it | `.menu (transform-origin set by NV.menu)` | transform + opacity | 170 ms | ease-out | off (instant) |
| A10b | Menu fades out | `.menu.closing` | opacity | 160 ms | ease-in | off (instant) |
| A11 | Dialog / command palette: scrim fades, box rises | `.scrim, .dialog, .x-cmdk` | opacity; transform + opacity | 200 / 220 ms | ease-out | off (instant) |
| A11b | Dialog leaves faster | `.scrim.closing (+ box)` | opacity; transform + opacity | 160 ms | ease-in | off (instant) |
| A12 | Toast rises above the player | `.toast` | transform + opacity | 220 ms | ease-out | off (instant) |
| A13 | Desktop queue panel slides in from the inline end (FA from the left) | `.app.panel-open .panel` | transform + opacity | 220 ms | ease-out | off (instant) |
| A14 | Switch knob slides | `.switch::after` | transform | 200 ms | ease-out | off (instant) |
| A14+ | Sticky title, seek knob, back-to-top, offline pill and logo dot fade | `.topbar .ttl, .seek .knob, .to-top, .nv-netpill, logo ::after` | opacity (+ transform/translate) | 150–220 ms | ease-out | off (instant) |
| A15 | Your Sound bars grow once from the start edge (FA from the right) | `.x-hb-t i` | transform (scaleX) | 280 ms, stagger 30 ms over 6 | ease-out | off (instant) |
| A16 | Current lyric line settles to full size (colour changes at once) | `.lyrics p` | transform | 220 ms | ease-out | off (instant) |
| A17 | Row progress line follows the 250 ms playback tick | `.trow > .rprog` | transform (scaleX) | 250 ms | linear | off (instant) |
| L1 | Loading ring (indicator loop); shows only after 250 ms | `:where(.pp.busy, button.busy)::after` | opacity (fade 200 ms) + transform (rotate) | 850 ms per turn | linear | still state (ring visible, bars at 60 %) |
| L2 | Equaliser glyph on the playing row (indicator loop) | `.eqg i` | transform (scaleY) | 900 ms alternate | ease-in-out | still state (ring visible, bars at 60 %) |
