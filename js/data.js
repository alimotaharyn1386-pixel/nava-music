/* NAVA — catalog. Classic scripts share window.NV (the site is folded into one file on publish). */
(function () {
  const NV = (window.NV = window.NV || {});
  const WM = "https://upload.wikimedia.org/wikipedia/commons/";
  const CM = "https://commons.wikimedia.org/wiki/File:";

  const MOODS = ["Chill", "Focus", "Melancholy", "Energy", "Romance", "Night"];
  const GENRES = [
    { id: "classical", name: "Classical", hue: "#6f5a8a" },
    { id: "ambient", name: "Ambient", hue: "#2f6f7a" },
    { id: "dreampop", name: "Dream pop", hue: "#8a5a7a" },
    { id: "indierock", name: "Indie rock", hue: "#7a3d2e" },
    { id: "neosoul", name: "Neo-soul", hue: "#a06a1c" },
    { id: "afrojazz", name: "Afro-jazz", hue: "#9a4a1a" },
    { id: "folk", name: "Folk", hue: "#5a6a2e" },
    { id: "techno", name: "Techno", hue: "#3a3f55" },
    { id: "piano", name: "Modern classical", hue: "#4a4a4a" },
  ];

  /* Taxonomy (data/taxonomy.json, written into data/catalog.js as "genres" by tools/fetch_catalog.py): main genres
     for Browse and filters; the sketch genres above stay for their sound presets and map into a main genre + sub. */
  const SK_MAIN = { classical: "classical", piano: "classical", ambient: "electronic", techno: "electronic", dreampop: "pop", indierock: "rock", neosoul: "funk-soul", afrojazz: "jazz-blues", folk: "folk-regional" };
  const SK_SUB = { piano: "modern-classical", ambient: "ambient", techno: "techno", dreampop: "dream-pop", indierock: "indie-rock", neosoul: "soul", afrojazz: "afro-jazz", folk: "western-folk" };
  const MAIN_HUE = { classical: "#6f5a8a", "persian-traditional": "#2e6a5a", "folk-regional": "#5a6a2e", pop: "#8a5a7a", hiphop: "#7a2e4a", rock: "#7a3d2e", "jazz-blues": "#9a4a1a", "funk-soul": "#a06a1c", electronic: "#3a3f55", cinematic: "#4a4a6a", world: "#2f6f7a", experimental: "#4a4a4a", spoken: "#555", other: "#555" };
  const TAXO = (window.NV_CATALOG && window.NV_CATALOG.genres) || [{ id: "classical", en: "Classical", fa: "کلاسیک", sub: [] }, { id: "pop", en: "Pop", fa: "پاپ", sub: [] }, { id: "hiphop", en: "Hip-hop & rap", fa: "هیپ‌هاپ و رپ", sub: [] }, { id: "rock", en: "Rock & alternative", fa: "راک و آلترناتیو", sub: [] }, { id: "jazz-blues", en: "Jazz & blues", fa: "جاز و بلوز", sub: [] }, { id: "funk-soul", en: "Funk, soul & R&B", fa: "فانک، سول و آر‌اندبی", sub: [] }, { id: "electronic", en: "Electronic", fa: "الکترونیک", sub: [] }, { id: "folk-regional", en: "Folk & regional", fa: "محلی و فولک", sub: [] }, { id: "other", en: "Other", fa: "سایر", sub: [] }];
  const MAINS = TAXO.map((g) => ({ id: g.id, name: g.en, hue: MAIN_HUE[g.id] || "#555", main: true, sub: g.sub || [] }));
  MAINS.forEach((m) => { const o = GENRES.find((g) => g.id === m.id); if (o) Object.assign(o, { main: true, sub: m.sub }); else GENRES.push(m); });
  GENRES.forEach((g) => { if (!g.main) g.parent = SK_MAIN[g.id]; });
  /* Persian labels for genre names (the interface dictionary only has the old ones) */
  NV.faExtra = Object.assign(NV.faExtra || {}, Object.fromEntries(TAXO.flatMap((g) => [[g.en, g.fa]].concat((g.sub || []).map((s) => [s.en, s.fa])))));

  /* ---------- Artists ---------- */
  const artists = [
    { id: "beethoven", img: "portrait_beethoven.webp", name: "Ludwig van Beethoven", short: "Beethoven", kind: "classic", genres: ["classical"], art: { k: "mono", t: "LvB", c1: "#2a2440", c2: "#c9a86a" }, bio: "German composer and pianist (1770–1827), a bridge between the Classical and Romantic eras. NAVA Classics carries public-domain and Creative Commons recordings of his piano works from Wikimedia Commons.", related: ["chopin", "mozart", "ines-morrow"] },
    { id: "debussy", img: "portrait_debussy.webp", name: "Claude Debussy", short: "Debussy", kind: "classic", genres: ["classical"], art: { k: "moon", t: "CD", c1: "#16283a", c2: "#cfe0ea" }, bio: "French composer (1862–1918) whose harmonic colour shaped Impressionism in music. Clair de lune is the third movement of the Suite bergamasque.", related: ["satie", "chopin", "ines-morrow"] },
    { id: "chopin", img: "portrait_chopin.webp", name: "Frédéric Chopin", short: "Chopin", kind: "classic", genres: ["classical"], art: { k: "staff", t: "FC", c1: "#3a1f2a", c2: "#e8c3a0" }, bio: "Polish composer and virtuoso pianist (1810–1849). His 21 nocturnes made the night-piece a defining Romantic form.", related: ["debussy", "beethoven", "satie"] },
    { id: "bach", img: "portrait_bach.webp", name: "Johann Sebastian Bach", short: "Bach", kind: "classic", genres: ["classical"], art: { k: "rings", t: "JSB", c1: "#2b2418", c2: "#e2b45a" }, bio: "German Baroque composer (1685–1750). The Air from Orchestral Suite No. 3 became famous as the “Air on the G String”.", related: ["vivaldi", "mozart"] },
    { id: "mozart", img: "portrait_mozart.webp", name: "Wolfgang Amadeus Mozart", short: "Mozart", kind: "classic", genres: ["classical"], art: { k: "mono", t: "WAM", c1: "#1f2f2a", c2: "#d9c48a" }, bio: "Austrian composer (1756–1791). Eine kleine Nachtmusik, K. 525 — “a little night music” — is a serenade for strings from 1787.", related: ["bach", "beethoven"] },
    { id: "vivaldi", img: "portrait_vivaldi.webp", name: "Antonio Vivaldi", short: "Vivaldi", kind: "classic", genres: ["classical"], art: { k: "staff", t: "AV", c1: "#1d2c1c", c2: "#b9d98a" }, bio: "Venetian Baroque composer and violinist (1678–1741). The Four Seasons are four violin concertos, each paired with a sonnet.", related: ["bach", "mozart"] },
    { id: "satie", img: "portrait_satie.webp", name: "Erik Satie", short: "Satie", kind: "classic", genres: ["classical"], art: { k: "moon", t: "ES", c1: "#232327", c2: "#e9e4d8" }, bio: "French composer (1866–1925) of spare, unhurried piano music. The three Gymnopédies (1888) anticipate ambient music by a century.", related: ["debussy", "ines-morrow", "lumen-atlas"] },
    { id: "lumen-atlas", name: "Lumen Atlas", kind: "gen", genres: ["ambient"], img: "artist_lumen_atlas.webp", bio: "Reykjavík producer of slow, glass-like synth worlds. Lumen Atlas records harbour hydrophones at night and then sculpts pads that move like weather over basalt. Tidal Glass is a second album about the light that lives inside cold water.", related: ["ines-morrow", "sora-vale", "satie"] },
    { id: "sora-vale", name: "Sora Vale", kind: "gen", genres: ["dreampop"], img: "artist_sora_vale.webp", bio: "Dream-pop songwriter who builds songs from tape-warped synths, chorus guitar and whispered harmonies. Paper Moons was written over a winter of late trains and folded letters.", related: ["lumen-atlas", "kian-rahe", "night-cartographers"] },
    { id: "night-cartographers", img: "artist_night_cartographers.webp", name: "The Night Cartographers", kind: "gen", genres: ["indierock"], bio: "Four-piece indie rock band that writes on the road between small-town venues. Northbound Static maps a winter tour in feedback, AM radio and stubborn hope.", related: ["sora-vale", "hollow-orchard", "veld"] },
    { id: "kian-rahe", name: "Kian Rahe", kind: "gen", genres: ["neosoul"], img: "artist_kian_rahe.webp", bio: "Neo-soul and lo-fi producer who folds Persian modes into warm, dusty grooves. Saffron Hours borrows from his grandmother's cassette collection and the long golden evenings of Shiraz.", related: ["marisol-okafor", "sora-vale", "lumen-atlas"] },
    { id: "marisol-okafor", name: "Marisol Okafor", kind: "gen", genres: ["afrojazz"], img: "artist_marisol_okafor.webp", bio: "Bandleader and saxophonist blending Afrobeat polyrhythm with spiritual jazz. Copper Rain was tracked live in a single afternoon as a storm crossed the city.", related: ["kian-rahe", "veld"] },
    { id: "hollow-orchard", img: "artist_hollow_orchard.webp", name: "Hollow Orchard", kind: "gen", genres: ["folk"], bio: "Folk duo recording in a converted apple barn. Kindling is a record of small fires — songs for the hour after the house goes quiet.", related: ["night-cartographers", "ines-morrow"] },
    { id: "veld", img: "artist_veld.webp", name: "VELD", kind: "gen", genres: ["techno"], bio: "Berlin-adjacent techno project working with modular sequences and field recordings from flyovers and car parks. Concrete Bloom imagines plants breaking through an empty city.", related: ["marisol-okafor", "night-cartographers", "lumen-atlas"] },
    { id: "ines-morrow", img: "artist_ines_morrow.webp", name: "Ines Morrow", kind: "gen", genres: ["piano"], bio: "Modern classical pianist who records on a felt-muted upright, close-miked so you hear the hammers and the room. Quiet Rooms is a suite of small, domestic spaces.", related: ["satie", "debussy", "lumen-atlas"] },
  ];

  /* ---------- Classics tracks ---------- */
  const C = (id, title, artistId, albumId, performer, licence, srcPath, page, genre, moods, energy) => ({
    id, title, artistId, albumId, performer, licence, kind: "classic", src: WM + srcPath, page: CM + page, genre: genre || "classical", moods, energy, year: null,
  });
  const PD = "Public domain";
  const tracks = [
    C("c01", "Moonlight Sonata: I. Adagio sostenuto", "beethoven", "moonlight", "Unknown performer (Wikimedia Commons)", PD, "transcoded/4/48/Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_%27moonlight%27%2C_op._27_no._2_-_i._adagio_sostenuto.ogg/Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_%27moonlight%27%2C_op._27_no._2_-_i._adagio_sostenuto.ogg.mp3", "Ludwig_van_Beethoven_-_sonata_no._14_in_c_sharp_minor_%27moonlight%27,_op._27_no._2_-_i._adagio_sostenuto.ogg", 0, ["Melancholy", "Night", "Focus"], 0.15),
    C("c02", "Moonlight Sonata: II. Allegretto", "beethoven", "moonlight", "Unknown performer (Wikimedia Commons)", PD, "transcoded/f/f5/Moonlight_Sonata_Allegretto.ogg/Moonlight_Sonata_Allegretto.ogg.mp3", "Moonlight_Sonata_Allegretto.ogg", 0, ["Romance", "Chill"], 0.4),
    C("c03", "Moonlight Sonata: III. Presto agitato", "beethoven", "moonlight", "Unknown performer (Wikimedia Commons)", PD, "transcoded/1/1d/Moonlight_Sonata_Presto.ogg/Moonlight_Sonata_Presto.ogg.mp3", "Moonlight_Sonata_Presto.ogg", 0, ["Energy", "Night"], 0.9),
    C("c04", "Clair de lune (Suite bergamasque)", "debussy", "nocturnes", "Unknown performer (Wikimedia Commons)", PD, "transcoded/b/be/Clair_de_lune_%28Claude_Debussy%29_Suite_bergamasque.ogg/Clair_de_lune_%28Claude_Debussy%29_Suite_bergamasque.ogg.mp3", "Clair_de_lune_(Claude_Debussy)_Suite_bergamasque.ogg", 0, ["Night", "Romance", "Chill"], 0.2),
    C("c05", "Nocturne in E-flat major, Op. 9 No. 2", "chopin", "nocturnes", "Unknown performer (Wikimedia Commons)", PD, "8/82/Nocturne_in_E_flat_major%2C_Op._9_no._2.mp3", "Nocturne_in_E_flat_major,_Op._9_no._2.mp3", 0, ["Romance", "Night", "Melancholy"], 0.25),
    C("c06", "Air (Orchestral Suite No. 3, “Air on the G String”)", "bach", "baroque", "Unknown performer (Wikimedia Commons)", PD, "transcoded/1/1e/Air_%28Bach%29.ogg/Air_%28Bach%29.ogg.mp3", "Air_(Bach).ogg", 0, ["Focus", "Chill"], 0.2),
    C("c07", "Air", "bach", "baroque", "Air Force Strings, United States Air Force Band", "Public domain (US Government work)", "e/ec/Air_-_Air_Force_Strings_-_United_States_Air_Force_Band.mp3", "Air_-_Air_Force_Strings_-_United_States_Air_Force_Band.mp3", 0, ["Focus", "Romance"], 0.25),
    C("c08", "Eine kleine Nachtmusik, K. 525: Romanze", "mozart", "serenades", "Unknown performer (Wikimedia Commons)", PD, "transcoded/4/40/Mozart_-_Serenade_No._13_for_strings_in_G_major%2C_K._525_-_Romanze.ogg/Mozart_-_Serenade_No._13_for_strings_in_G_major%2C_K._525_-_Romanze.ogg.mp3", "Mozart_-_Serenade_No._13_for_strings_in_G_major,_K._525_-_Romanze.ogg", 0, ["Romance", "Chill", "Night"], 0.3),
    C("c09", "Eine kleine Nachtmusik: I. Allegro", "mozart", "serenades", "Unknown performer (Wikimedia Commons)", "CC BY-SA 2.0", "transcoded/2/24/Mozart_-_Eine_kleine_Nachtmusik_-_1._Allegro.ogg/Mozart_-_Eine_kleine_Nachtmusik_-_1._Allegro.ogg.mp3", "Mozart_-_Eine_kleine_Nachtmusik_-_1._Allegro.ogg", 0, ["Energy", "Focus"], 0.7),
    C("c10", "The Four Seasons, Spring: I. Allegro", "vivaldi", "baroque", "John Harrison (violin)", "CC BY-SA 4.0", "transcoded/f/ff/Vivaldi_-_Four_Seasons_1_Spring_mvt_1_Allegro_-_John_Harrison_violin.oga/Vivaldi_-_Four_Seasons_1_Spring_mvt_1_Allegro_-_John_Harrison_violin.oga.mp3", "Vivaldi_-_Four_Seasons_1_Spring_mvt_1_Allegro_-_John_Harrison_violin.oga", 0, ["Energy", "Focus"], 0.75),
    C("c11", "The Four Seasons, Spring: II. Largo", "vivaldi", "baroque", "John Harrison (violin)", "CC BY-SA 4.0", "transcoded/9/9f/Vivaldi_-_Four_Seasons_1_Spring_mvt_2_Largo_-_John_Harrison_violin.oga/Vivaldi_-_Four_Seasons_1_Spring_mvt_2_Largo_-_John_Harrison_violin.oga.mp3", "Vivaldi_-_Four_Seasons_1_Spring_mvt_2_Largo_-_John_Harrison_violin.oga", 0, ["Chill", "Melancholy"], 0.2),
    C("c12", "Für Elise", "beethoven", "elise", "JMC Han", "CC BY-SA 4.0", "transcoded/1/15/For_Elise_%28F%C3%BCr_Elise%29_Beethoven_JMC_Han.ogg/For_Elise_%28F%C3%BCr_Elise%29_Beethoven_JMC_Han.ogg.mp3", "For_Elise_(F%C3%BCr_Elise)_Beethoven_JMC_Han.ogg", 0, ["Romance", "Melancholy"], 0.35),
    C("c13", "Gymnopédie No. 2", "satie", "nocturnes", "Michael Laucke", PD, "transcoded/3/3d/Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac/Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac.mp3", "Satie_Gymnopedie_No_2_performed_by_Michael_Laucke.flac", 0, ["Chill", "Melancholy", "Focus"], 0.1),
  ];

  const albums = [
    { id: "moonlight", cover: "cover_moonlight.webp", title: "Moonlight Sonata", artistId: "beethoven", kind: "classic", type: "Collection", year: "Op. 27 No. 2 · 1801", art: { k: "moon", t: "Op. 27", c1: "#141a2c", c2: "#d8dcef" }, tracks: ["c01", "c02", "c03"] },
    { id: "nocturnes", cover: "cover_nocturnes.webp", title: "Nocturnes & Moonlight", artistId: null, byline: "Debussy, Chopin, Satie, Beethoven", kind: "classic", type: "Collection", year: "NAVA Classics", art: { k: "moon", t: "Nocturnes", c1: "#1c1430", c2: "#f2c98a" }, tracks: ["c04", "c05", "c13", "c01"] },
    { id: "baroque", cover: "cover_baroque.webp", title: "Baroque Light", artistId: null, byline: "Bach, Vivaldi", kind: "classic", type: "Collection", year: "NAVA Classics", art: { k: "rings", t: "Baroque", c1: "#2a2213", c2: "#f2c35a" }, tracks: ["c06", "c07", "c10", "c11"] },
    { id: "serenades", cover: "cover_serenades.webp", title: "Night Serenades", artistId: "mozart", kind: "classic", type: "Collection", year: "K. 525 · 1787", art: { k: "staff", t: "K. 525", c1: "#18262a", c2: "#9fd6cf" }, tracks: ["c08", "c09"] },
    { id: "elise", cover: "cover_elise.webp", title: "Für Elise", artistId: "beethoven", kind: "classic", type: "Single", year: "WoO 59 · 1810", art: { k: "mono", t: "Elise", c1: "#2c1a22", c2: "#f0b7a4" }, tracks: ["c12"] },
  ];

  /* ---------- Generative catalog ---------- */
  const GEN = [
    { a: "lumen-atlas", id: "tidal-glass", title: "Tidal Glass", cover: "cover_tidal_glass.webp", genre: "ambient", date: "2025-11-14", label: "Basalt Tapes", moods: ["Chill", "Focus", "Night"], energy: 0.15,
      t: ["Basalt Light", "Tidal Glass", "Hafgufa", "Slow Aurora", "Salt on the Lens", "Harbour at 4 A.M."] },
    { a: "sora-vale", id: "paper-moons", title: "Paper Moons", cover: "cover_paper_moons.webp", genre: "dreampop", date: "2026-02-06", label: "Lantern Records", moods: ["Romance", "Melancholy", "Night"], energy: 0.45,
      t: ["Paper Moons", "Fold Me Softly", "Neon Origami", "Static Valentine", "Lantern Weather"] },
    { a: "night-cartographers", id: "northbound-static", title: "Northbound Static", cover: "cover_northbound_static.webp", genre: "indierock", date: "2025-09-19", label: "Mile Marker", moods: ["Energy", "Melancholy"], energy: 0.8,
      t: ["Northbound Static", "Mile Marker Hymn", "Radio Ghosts", "Compass Rose", "Overpass Lights"] },
    { a: "kian-rahe", id: "saffron-hours", title: "Saffron Hours", cover: "cover_saffron_hours.webp", genre: "neosoul", date: "2026-01-23", label: "Rosewater Sound", moods: ["Chill", "Romance", "Focus"], energy: 0.4,
      t: ["Saffron Hours", "Tea at Dusk", "Shiraz Tape", "Rosewater Loop", "Golden Balcony"] },
    { a: "marisol-okafor", id: "copper-rain", title: "Copper Rain", cover: "cover_copper_rain.webp", genre: "afrojazz", date: "2025-10-10", label: "Storm Hall", moods: ["Energy", "Romance"], energy: 0.7,
      t: ["Copper Rain", "Lagos Drizzle", "Brass Umbrella", "Market Light", "Ochre"] },
    { a: "hollow-orchard", id: "kindling", title: "Kindling", cover: "cover_kindling.webp", genre: "folk", date: "2025-12-05", label: "Barnlight", moods: ["Melancholy", "Chill"], energy: 0.3,
      t: ["Kindling", "Orchard Gate", "Woodsmoke Letter", "Low Field Hymn"] },
    { a: "veld", id: "concrete-bloom", title: "Concrete Bloom", cover: "cover_concrete_bloom.webp", genre: "techno", date: "2026-03-13", label: "Flyover", moods: ["Energy", "Night", "Focus"], energy: 0.9,
      t: ["Concrete Bloom", "Rebar Garden", "Sodium", "Underpass 130", "Pollen Siren"] },
    { a: "ines-morrow", id: "quiet-rooms", title: "Quiet Rooms", cover: "cover_quiet_rooms.webp", genre: "piano", date: "2026-04-03", label: "Felt & Wood", moods: ["Focus", "Melancholy", "Chill"], energy: 0.12,
      t: ["Quiet Rooms", "The Second Window", "Felt Hammers", "Dust in Morning", "Hallway Light"] },
  ];
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  NV.hash = hash;

  const LRC = {
    "paper-moons-1": `[00:04.00]Cut a moon from yesterday's paper
[00:10.00]Pin it up where the ceiling cracks
[00:16.00]You said light is a thing we borrow
[00:22.00]I said I'd never give it back
[00:28.00]Paper moons, paper moons
[00:34.00]Fold the night in two
[00:40.00]Every crease a little window
[00:46.00]Every window, you
[00:52.00]Paper moons, paper moons
[00:58.00]Hold until it's through`,
    "paper-moons-2": `[00:05.00]Fold me softly, corner to corner
[00:11.00]Keep me flat inside your coat
[00:17.00]Rain is writing on the platform
[00:23.00]Words the trains will never quote
[00:30.00]Oh, I could be a letter
[00:36.00]Oh, I could be a boat
[00:42.00]Fold me softly
[00:48.00]Let me float
[00:55.00]Let me float`,
    "northbound-static-1": `[00:03.00]Northbound on the frozen interstate
[00:08.50]Every station sounds like someone's late
[00:14.00]Turn the dial till the dashboard glows
[00:19.50]Where the signal goes, nobody knows
[00:25.00]Static, static, carry me home
[00:30.50]Sing through the snow on the radio
[00:36.00]Static, static, I'm not alone
[00:41.50]Somebody's out there, I know, I know
[00:48.00]Northbound, northbound
[00:54.00]Till the morning comes around`,
    "saffron-hours-1": `[00:06.00]Saffron in the kettle, gold along the wall
[00:13.00]Grandmother's cassette hums through the hall
[00:20.00]Slow, slow, let the evening pour
[00:27.00]Nothing to be early for
[00:34.00]Saffron hours, stay a little more
[00:41.00]Light on the carpet, light on the floor
[00:48.00]Saffron hours
[00:55.00]Stay a little more`,
  };

  const credMap = {
    "lumen-atlas": ["Lumen Atlas — synthesisers, production", "Ásta Jónsdóttir — hydrophone recordings"],
    "sora-vale": ["Sora Vale — vocals, synths, production", "Mika Haru — guitars"],
    "night-cartographers": ["Jonah Brecker — vocals, guitar", "Ada Lune — bass", "Theo Marsh — drums", "Rin Calder — keys"],
    "kian-rahe": ["Kian Rahe — keys, production", "Shirin Rahe — tar (samples)"],
    "marisol-okafor": ["Marisol Okafor — tenor saxophone, composition", "Tunde Ade — percussion", "Eli Brandt — double bass"],
    "hollow-orchard": ["Wren Hollis — vocals, guitar", "Abe Orchard — fiddle, harmonium"],
    veld: ["VELD — modular, drum machines, production"],
    "ines-morrow": ["Ines Morrow — piano, composition"],
  };

  GEN.forEach((g) => {
    const ids = [];
    g.t.forEach((title, i) => {
      const id = `${g.id}-${i + 1}`;
      const dur = LRC[id] ? 64 : 30 + (hash(id) % 46); /* every sketch is instrumental: no lyrics; the Listening Room shows its notes */
      const lrc = null;
      const r = hash(id + "m");
      const moods = g.moods.filter((m, k) => k === 0 || (r >> k) & 1);
      tracks.push({ id, title, artistId: g.a, albumId: g.id, kind: "gen", genre: g.genre, main: SK_MAIN[g.genre] || g.genre, sub: SK_SUB[g.genre] || null, moods, energy: Math.max(0.05, Math.min(1, g.energy + ((r % 21) - 10) / 100)), dur, lrc, year: g.date.slice(0, 4), licence: "Original — NAVA generative sketch", performer: artists.find((a) => a.id === g.a).name });
      ids.push(id);
    });
    albums.push({ id: g.id, title: g.title, artistId: g.a, kind: "gen", type: g.t.length < 5 ? "EP" : "Album", year: g.date, label: g.label, cover: g.cover, genre: g.genre, tracks: ids, credits: credMap[g.a] });
  });

  const playlists = [
    { id: "after-midnight", cover: "cover_after_midnight.webp", title: "After Midnight", desc: "Low lights, long thoughts. Nocturnes old and new for the small hours.", art: { k: "moon", t: "AM", c1: "#0f1630", c2: "#9fb4ff" }, tracks: ["c04", "tidal-glass-6", "c05", "paper-moons-1", "concrete-bloom-3", "c13", "quiet-rooms-2", "saffron-hours-3", "c01"] },
    { id: "deep-focus", cover: "cover_deep_focus.webp", title: "Deep Focus", desc: "Steady, wordless music that keeps the mind in one place.", art: { k: "rings", t: "Focus", c1: "#13241f", c2: "#7fc4c0" }, tracks: ["tidal-glass-1", "c06", "quiet-rooms-3", "concrete-bloom-2", "c11", "tidal-glass-4", "saffron-hours-4", "quiet-rooms-5", "c13"] },
    { id: "golden-hour", cover: "cover_golden_hour.webp", title: "Golden Hour", desc: "Warm grooves for the last light of the day.", art: { k: "sun", t: "Gold", c1: "#3a1c0a", c2: "#f2a541" }, tracks: ["saffron-hours-1", "copper-rain-4", "kindling-2", "c08", "saffron-hours-5", "copper-rain-1", "paper-moons-5", "c07"] },
    { id: "rainy-window", cover: "cover_rainy_window.webp", title: "Rainy Window", desc: "Streaked glass, a warm drink, and nowhere to be.", art: { k: "staff", t: "Rain", c1: "#1a232c", c2: "#b9c7d6" }, tracks: ["copper-rain-2", "quiet-rooms-1", "kindling-3", "c11", "paper-moons-2", "tidal-glass-5", "c12", "kindling-1"] },
    { id: "old-masters", cover: "cover_old_masters.webp", title: "Old Masters, New Night", desc: "Classics from Wikimedia Commons, threaded with NAVA's original sketches.", art: { k: "mono", t: "OM", c1: "#24161c", c2: "#e8c08a" }, tracks: ["c01", "quiet-rooms-4", "c06", "tidal-glass-2", "c10", "northbound-static-3", "c09", "c03"] },
  ];

  /* Images are declared statically in index.html (#assets) so they survive single-file publishing; read their resolved src here. */
  const asset = (name) => { try { const el = document.querySelector(`img[data-asset="${name}"]`); return (el && (el.getAttribute("data-src") || el.getAttribute("src"))) || name; } catch (e) { return name; } };
  NV.asset = asset;
  artists.forEach((a) => { if (a.img) a.img = asset(a.img); });
  albums.forEach((a) => { if (a.cover) a.cover = asset(a.cover); });
  playlists.forEach((p) => { if (p.cover) p.cover = asset(p.cover); });

  /* ---------- Open catalogue (2026-12-13): data/catalog.js is written weekly by tools/fetch_catalog.py from the
     sources themselves (Audius official API; Jamendo via Openverse). Title, artist, cover, text and licence are the
     source's own; audio streams from the source and is never re-hosted. ---------- */
  const openShelves = [];
  const CAT = window.NV_CATALOG;
  /* adds one source track (snapshot or live); returns true when it is new. Also used by js/live.js. */
  function addOpen(x) {
    const M = NV.data && NV.data.T ? NV.data : null;
      if (!x || !x.id || !x.src || !x.cover || !x.artist || !x.artist.id || tracks.some((t) => t.id === x.id)) return false;
      const g = x.g || genreOf(x), rap = g === "hiphop";
      if (!seenA.has(x.artist.id)) {
        seenA.add(x.artist.id);
        artists.push({ id: x.artist.id, name: x.artist.name, kind: "classic", cat: "open", source: x.source, page: x.artist.page, genres: [g], img: x.artist.img || x.cover, bio: x.artist.bio || "" });
      } else { const a = artists.find((y) => y.id === x.artist.id); if (a && !a.genres.includes(g)) a.genres.push(g); }
      // a track that belongs to an album on the source joins that album; otherwise it is a single
      const alId = x.album && x.album.id ? x.album.id : "al-" + x.id;
      const have = alId !== "al-" + x.id && albums.find((y) => y.id === alId);
      if (have) { have.tracks.push(x.id); have.type = "Album"; have.vpn = have.vpn && !!x.vpn; }
      else albums.push({ id: alId, cover: x.cover, title: (x.album && x.album.title) || x.title, artistId: x.artist.id, kind: "classic", cat: "open", shelf: x.cat, genre: g, type: "Single", year: x.year || x.source, tracks: [x.id], text: x.text || "", page: x.album && x.album.page, vpn: !!x.vpn });
      tracks.push({ id: x.id, title: x.title, artistId: x.artist.id, albumId: alId, performer: x.artist.name, licence: x.licence, licenceUrl: x.licenceUrl, kind: "classic", cat: "open", source: x.source, via: x.via,
        src: x.src, page: x.page, vpn: !!x.vpn, genre: g, main: g, sub: x.sub || null, lang: x.lang || null, moods: (x.moods && x.moods.length ? x.moods : MOODMAP[x.mood] || (rap ? ["Energy", "Night"] : ["Chill"])), energy: rap ? 0.75 : 0.45, year: x.year || null, dur: x.dur || undefined, text: x.text || "" });
      if (M) { M.T[x.id] = tracks[tracks.length - 1]; const al = albums.find((y) => y.id === (x.album && x.album.id ? x.album.id : "al-" + x.id)); if (al) M.AL[al.id] = al; const ar = artists.find((y) => y.id === x.artist.id); if (ar) M.A[ar.id] = ar; }
    return true;
  }
    const MOODMAP = { Aggressive: ["Energy"], Energizing: ["Energy"], Fiery: ["Energy"], Rowdy: ["Energy"], Excited: ["Energy"], Upbeat: ["Energy"], Empowering: ["Energy"], Defiant: ["Energy", "Night"], Gritty: ["Energy", "Night"],
      Peaceful: ["Chill"], Easygoing: ["Chill"], Cool: ["Chill", "Night"], Sophisticated: ["Focus", "Chill"], Stirring: ["Focus"], Melancholy: ["Melancholy"], Brooding: ["Melancholy", "Night"], Yearning: ["Melancholy", "Romance"],
      Sentimental: ["Romance", "Melancholy"], Romantic: ["Romance"], Sensual: ["Romance", "Night"] };
    /* live results (js/live.js) are not classified by the catalogue job: same rules, whole words, region is never a genre */
    const W = (re) => (x) => re.test(x.genre || "");
    const genreOf = (x) => (x.cat === "persian-rap" || W(/\b(hip-?hop|rap|trap|drill)\b/i)(x) ? "hiphop" : W(/\b(electro\w*|techno|house|edm|trance|lo-?fi|ambient|chill\w*)\b/i)(x) || x.cat === "lofi" || x.cat === "electronic" ? "electronic" : W(/\b(funk|soul|r&b)\b/i)(x) || x.cat === "funk" ? "funk-soul" : W(/\bpop\b/i)(x) ? "pop" : W(/\brock|alternative\b/i)(x) ? "rock" : W(/\b(jazz|blues)\b/i)(x) ? "jazz-blues" : "other");
    const seenA = new Set(artists.map((a) => a.id));
  /* the shelves are fixed; js/live.js fills them from the sources even when the weekly snapshot is missing */
  ((CAT && CAT.shelves) || [{ id: "persian-rap", title: "Persian rap" }, { id: "persian", title: "Persian music" }, { id: "hiphop", title: "Hip-hop" }, { id: "funk", title: "Funk & soul" }, { id: "lofi", title: "Lo-fi" }, { id: "electronic", title: "Electronic" }]).forEach((s) => openShelves.push(s));
  if (CAT && Array.isArray(CAT.tracks)) CAT.tracks.forEach((x) => addOpen(x));

  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  NV.data = {
    MOODS, GENRES, artists, albums, tracks, playlists, openShelves, addOpen, catalogUpdated: (CAT && CAT.updated) || null,
    A: byId(artists), AL: byId(albums), T: byId(tracks), P: byId(playlists),
    G: byId(GENRES),
    mainOf: (t) => (t && (t.main || SK_MAIN[t.genre] || t.genre)) || "other",
  };
})();
