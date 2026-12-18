# Ambience recordings

Seamless loops used by the Ambience mixer (`js/ambient.js`). Built with `tools/ambience/mkloops.py` from the original files on Wikimedia Commons (download them under the local names in `tools/ambience/layers.json`).

Processing for every loop: mono 48 kHz, 40 Hz high-pass, calmest window chosen automatically, last 2 s crossfaded equal-power into the start, loudness-normalised to −23 LUFS (EBU R128) or lower when the true peak would pass −1.5 dBTP, 1 s of the loop's own tail/head padded on each side, MP3 96 kbps. Each loop is an adaptation of its source and is shared under the same licence.

| File | Source (Wikimedia Commons) | Author | Licence | Source window | Loop | Loudness / true peak |
|---|---|---|---|---|---|---|
| `rain-light.mp3` | [Sound of light rainfall.ogg](https://commons.wikimedia.org/wiki/File:Sound_of_light_rainfall.ogg) | Mijesty | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | from 9.0 s | 24 s | -27.9 LUFS / -2.1 dBTP |
| `rain-steady.mp3` | [Garden rainfall.ogg](https://commons.wikimedia.org/wiki/File:Garden_rainfall.ogg) | Lionel Allorge | [FAL](http://artlibre.org/licence/lal/en) | from 1.6 s | 24 s | -25.9 LUFS / -0.5 dBTP |
| `rain-heavy.mp3` | [Het kletteren van regen op straat - SoundCloud - Beeld en Geluid.ogg](https://commons.wikimedia.org/wiki/File:Het_kletteren_van_regen_op_straat_-_SoundCloud_-_Beeld_en_Geluid.ogg) | Beeld en Geluid | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | from 145.4 s | 24 s | -23.5 LUFS / -8.0 dBTP |
| `fire-low.mp3` | [Campfire sound ambience.ogg](https://commons.wikimedia.org/wiki/File:Campfire_sound_ambience.ogg) | Glaneur de sons | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0) | from 10.1 s | 24 s | -41.1 LUFS / -2.2 dBTP |
| `fire-high.mp3` | [Dry grass burning in open fireplace.ogg](https://commons.wikimedia.org/wiki/File:Dry_grass_burning_in_open_fireplace.ogg) (from [PDSounds](http://www.pdsounds.org/sounds/dry_grass_burning_in_open_fireplace)) | ezwa | Public domain | from 0.0 s | 22 s | -26.2 LUFS / -1.9 dBTP |
| `ocean-low.mp3` | [Atmo – Ufer Wellen.mp3](https://commons.wikimedia.org/wiki/File:Atmo_%E2%80%93_Ufer_Wellen.mp3) | Burkhard Mücke | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | from 20.9 s | 30 s | -27.1 LUFS / -1.8 dBTP |
| `ocean-high.mp3` | [Branding aan het strand - SoundCloud - Beeld en Geluid.ogg](https://commons.wikimedia.org/wiki/File:Branding_aan_het_strand_-_SoundCloud_-_Beeld_en_Geluid.ogg) | Beeld en Geluid | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0) | from 93.2 s | 36 s | -23.5 LUFS / -5.5 dBTP |
| `night-low.mp3` | [Audio Hörbild Grillenzirpen - nachts um 3 im Föhrenwald Mödling.ogg](https://commons.wikimedia.org/wiki/File:Audio_H%C3%B6rbild_Grillenzirpen_-_nachts_um_3_im_F%C3%B6hrenwald_M%C3%B6dling.ogg) | DrTrumpet | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | from 0.5 s | 30 s | -23.6 LUFS / -5.0 dBTP |
| `night-high.mp3` | [Crickets choir.ogg](https://commons.wikimedia.org/wiki/File:Crickets_choir.ogg) | Serg Childed | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0) | from 43.0 s | 30 s | -23.4 LUFS / -9.8 dBTP |

2026-12-18: `fire-high` replaced; the previous source (WWS Bonfireburning.ogg, Work With Sounds / Werstas, CC BY 4.0) had human voices in it. Its crackle is very impulsive, so before the loop is made its peaks are held to 23 dB above its loudness by a look-ahead limiter (`crest` in `layers.json`), a little under the old loop's 26 dB; otherwise its trim would push the all-max mix past the −1 dBTP ceiling. The new loop was checked for speech (webrtcvad, 300–3000 Hz voice-band share, pitch-periodicity voiced frames: 0 %) and for birdsong/tonal sounds (2–9 kHz tonal peaks: 0 %).
