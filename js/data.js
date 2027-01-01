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
    { id: "rap", name: "Rap & hip-hop", hue: "#7a2e4a" },
    { id: "persian", name: "Persian", hue: "#2e6a5a" },
  ];

  /* Genre tree (2026-12-15): main genres and subgenres, the same ids and English names as data/taxonomy.json
     (tools/classify.py writes g/sub onto every catalogue track; tests/genres.py checks the two lists agree).
     Persian names come from js/i18n-fa.js. Region is never a genre: Persian music has its own Home section. */
  const TAX = [
    { id: "classical", name: "Classical", hue: "#6f5a8a", sub: [["baroque", "Baroque"], ["classical-era", "Classical era"], ["romantic", "Romantic"], ["impressionist", "Impressionist"], ["modern-classical", "Modern classical"]] },
    { id: "persian-traditional", name: "Persian classical & traditional", hue: "#6a4a2e", sub: [["dastgah", "Dastgah & radif"], ["avaz", "Vocal (avaz)"], ["instrumental-traditional", "Traditional instrumental"]] },
    { id: "folk-regional", name: "Folk & regional", hue: "#5a6a2e", sub: [["kurdish", "Kurdish"], ["lori-bakhtiari", "Lori & Bakhtiari"], ["azeri", "Azerbaijani/Turkic"], ["gilaki-mazani", "Gilaki & Mazandarani"], ["baluchi", "Baluchi"], ["khorasani", "Khorasani"], ["southern", "Southern (Bushehri, Bandari)"], ["western-folk", "Western folk & singer-songwriter"]] },
    { id: "pop", name: "Pop", hue: "#8a5a7a", sub: [["persian-pop", "Persian pop"], ["dream-pop", "Dream pop"], ["indie-pop", "Indie pop"], ["synth-pop", "Synth-pop"]] },
    { id: "hiphop", name: "Hip-hop & rap", hue: "#7a2e4a", sub: [["rap", "Rap"], ["trap", "Trap & drill"], ["boom-bap", "Boom bap"], ["lofi-hiphop", "Lo-fi hip-hop"], ["instrumental-beats", "Beats & instrumentals"]] },
    { id: "rock", name: "Rock & alternative", hue: "#7a3d2e", sub: [["indie-rock", "Indie & alternative"], ["metal", "Metal"], ["punk", "Punk"], ["post-rock", "Post-rock"]] },
    { id: "jazz-blues", name: "Jazz & blues", hue: "#9a4a1a", sub: [["jazz", "Jazz"], ["afro-jazz", "Afro-jazz & spiritual"], ["blues", "Blues"]] },
    { id: "funk-soul", name: "Funk, soul & R&B", hue: "#a06a1c", sub: [["funk", "Funk & disco"], ["soul", "Soul & neo-soul"], ["rnb", "R&B"]] },
    { id: "electronic", name: "Electronic", hue: "#3a3f55", sub: [["house", "House"], ["techno", "Techno"], ["trance", "Trance"], ["dnb", "Drum & bass / breaks"], ["bass", "Dubstep & bass"], ["ambient", "Ambient"], ["lofi", "Lo-fi & chill"], ["downtempo", "Downtempo & trip-hop"], ["synthwave", "Synthwave"]] },
    { id: "cinematic", name: "Cinematic & soundtrack", hue: "#2f4f6a", sub: [["score", "Film & game score"], ["epic", "Epic & trailer"]] },
    { id: "world", name: "World", hue: "#2e6a5a", sub: [["latin", "Latin"], ["reggae", "Reggae & dub"], ["middle-eastern", "Middle Eastern & Arabic"], ["african", "African"]] },
    { id: "experimental", name: "Experimental", hue: "#4a4a4a", sub: [] },
    { id: "other", name: "Eclectic", hue: "#444444", sub: [] },
  ];
  /* NAVA originals and Classics in the same tree (their own genre ids stay for the sketch synthesiser) */
  const GEN_TAX = { ambient: ["electronic", "ambient"], dreampop: ["pop", "dream-pop"], indierock: ["rock", "indie-rock"], neosoul: ["funk-soul", "soul"], afrojazz: ["jazz-blues", "afro-jazz"],
    folk: ["folk-regional", "western-folk"], techno: ["electronic", "techno"], piano: ["classical", "modern-classical"] };
  const COMPOSER_SUB = { bach: "baroque", vivaldi: "baroque", mozart: "classical-era", beethoven: "romantic", chopin: "romantic", debussy: "impressionist", satie: "impressionist" };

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
      tracks.push({ id, title, artistId: g.a, albumId: g.id, kind: "gen", genre: g.genre, moods, energy: Math.max(0.05, Math.min(1, g.energy + ((r % 21) - 10) / 100)), dur, lrc, year: g.date.slice(0, 4), licence: "Original — NAVA generative sketch", performer: artists.find((a) => a.id === g.a).name });
      ids.push(id);
    });
    albums.push({ id: g.id, title: g.title, artistId: g.a, kind: "gen", type: g.t.length < 5 ? "EP" : "Album", year: g.date, label: g.label, cover: g.cover, genre: g.genre, tracks: ids, credits: credMap[g.a] });
  });

  tracks.forEach((t) => { if (t.kind === "classic") { t.g = "classical"; t.sub = COMPOSER_SUB[t.artistId] || null; } else if (GEN_TAX[t.genre]) { t.g = GEN_TAX[t.genre][0]; t.sub = GEN_TAX[t.genre][1]; } });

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
  /* 2026-12-14 title clean-up for source data (Audius, Jamendo): display only, the source's own words stay.
     Decodes HTML entities, drops a leading track number ("11) ", "2.", "08_", "01 "), underscores, a leading
     "Artist - " that repeats the uploader (also "Persian Wave Music - " on pwmbeats), a leading emoji, and a
     "(Instrumental Version)" tail on an uploader name. The raw title is kept as origTitle (credits, search). */
  const ENT = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
  const unent = (x) => String(x || "").replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] || m);
  const squash = (x) => String(x || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  function cleanArtist(name) { return unent(name).replace(/\s*\((?:instrumental )?version\)\s*$/i, "").trim() || unent(name); }
  function cleanTitle(raw, artist) {
    let t = unent(raw).trim(), performer = null;
    t = t.replace(/^\s*(?:\d{1,3}\s*[).]\s*-?|\d{1,3}_|0\d\s+)\s*/, "");
    if (/_/.test(t)) t = t.replace(/_+/g, " ");
    t = t.replace(/\s*>\s*/g, " · ").replace(/\s{2,}/g, " ").trim();
    const m = t.match(/^(.{2,60}?)\s+-\s+(.+)$/);
    if (m && artist) {
      const pre = squash(m[1]), a = squash(artist), ini = m[1].trim().split(/\s+/).map((w) => w[0] || "").join("").toLowerCase();
      if (pre === a) t = m[2];
      else if (pre.startsWith(a) && /\s(?:x|feat\.?|ft\.?|&)\s/i.test(m[1])) { t = m[2]; performer = m[1].trim(); }
      else if (ini.length >= 2 && a.startsWith(ini)) t = m[2];
    }
    t = t.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "").replace(/^[\s\-·._]+|[\s\-·._]+$/g, "").trim();
    return { title: t || unent(raw).trim(), performer };
  }
  NV.cleanTitle = cleanTitle;

  /* ---------- energy + moods (2026-12-15): a 1:1 port of mood_for() in tools/classify.py. The catalogue snapshot
     already carries these fields; this only runs for tracks fetched live in the browser (tests/moods.py checks that
     both give the same answer for every snapshot track). Deterministic: genre/subgenre, the source's own mood word,
     title/text keywords and an id-seeded offset. ---------- */
  const fnv = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
  const BASE = { rap: .74, trap: .82, "boom-bap": .64, "lofi-hiphop": .34, "instrumental-beats": .56, hiphop: .7, techno: .84, trance: .84, house: .78, dnb: .9, bass: .9, ambient: .14, lofi: .3, downtempo: .4,
    synthwave: .66, electronic: .64, funk: .7, soul: .44, rnb: .5, "funk-soul": .62, "dream-pop": .44, pop: .58, rock: .74, "indie-rock": .72, "jazz-blues": .5, "afro-jazz": .68, classical: .3,
    "modern-classical": .14, "folk-regional": .34, cinematic: .52, experimental: .5, other: .5 };
  const SRC_UP = new Set(["aggressive", "energizing", "fiery", "rowdy", "excited", "upbeat", "empowering", "defiant", "gritty"]);
  const SRC_DOWN = new Set(["peaceful", "easygoing", "cool", "sophisticated", "tender", "melancholy", "sentimental", "yearning", "brooding", "romantic", "sensual"]);
  const KW = { up: "energy|power|fire|hype|dance|party|club|drill|aggressive|banger|workout|run|rage|war|fight|انرژی|جنگ", down: "chill|relax|calm|sleep|soft|slow|ambient|piano|study|lofi|lo-fi|quiet|peace|آرام",
    mel: "sad|lonely|alone|rain|tears?|cry|broken|lost|miss|memor(?:y|ies)|goodbye|blue|غم|دل|تنها|گریه|دلتنگ|بارون|باران", rom: "love|heart|kiss|baby|darling|romance|romantic|honey|lover|عشق|عاشق|قلب|یار|دوستت",
    night: "night|midnight|moon|dark|late|noir|dream|shadow|neon|city|شب|ماه|تاریک", foc: "focus|study|work|instrumental|beat|piano|ambient|minimal|بی ?کلام" };
  const KWRE = Object.fromEntries(Object.entries(KW).map(([k, v]) => [k, new RegExp("(?<![a-z])(?:" + v + ")(?![a-z])")]));
  const SRC_MOOD = { Peaceful: "Chill", Easygoing: "Chill", Cool: "Night", Sophisticated: "Focus", Stirring: "Focus", Melancholy: "Melancholy", Brooding: "Melancholy", Yearning: "Melancholy", Sentimental: "Romance",
    Romantic: "Romance", Sensual: "Romance", Tender: "Romance", Aggressive: "Energy", Energizing: "Energy", Fiery: "Energy", Rowdy: "Energy", Excited: "Energy", Upbeat: "Energy", Empowering: "Energy", Defiant: "Night", Gritty: "Night" };
  const FOCUS_SUB = new Set(["instrumental-beats", "modern-classical", "ambient"]), CHILL_SUB = new Set(["lofi", "downtempo", "soul", "dream-pop"]);
  const INSTR_SUB = new Set(["lofi", "ambient", "instrumental-beats", "modern-classical", "downtempo", "lofi-hiphop"]);
  const normT = (s) => String(s || "").normalize("NFC").replace(/\u200c/g, " ").toLowerCase();
  function moodFor(t, g, sub, vocal) {
    const text = normT((t.title || "") + " " + Array.from(t.text || "").slice(0, 200).join(""));
    const src = t.mood || "", h = fnv(String(t.id) + "|mood");
    let e = BASE[sub || ""] !== undefined ? BASE[sub || ""] : BASE[g] !== undefined ? BASE[g] : .5;
    if (SRC_UP.has(src.toLowerCase())) e += .14;
    if (SRC_DOWN.has(src.toLowerCase())) e -= .14;
    const hit = {}; for (const k in KWRE) hit[k] = KWRE[k].test(text);
    if (hit.up) e += .12;
    if (hit.down) e -= .12;
    e += ((h % 21) - 10) / 100;
    e = Math.floor(Math.max(.05, Math.min(1, e)) * 100 + .5) / 100;
    const inst = vocal === "instrumental" || INSTR_SUB.has(sub) || g === "classical" || hit.foc;
    const sc = {}; MOODS.forEach((m) => (sc[m] = 0));
    if (SRC_MOOD[src]) sc[SRC_MOOD[src]] += 3;
    if (hit.mel) sc.Melancholy += 2.5;
    if (hit.rom) sc.Romance += 2.5;
    if (hit.night) sc.Night += 2.5;
    sc.Energy += 3 * Math.max(0, e - .62) / .38 * 1.4;
    sc.Chill += 3 * Math.max(0, .5 - e) / .45 * 1.2;
    const b = (k) => (h >>> k) & 1;
    if (inst && e >= .1 && e <= .66) sc.Focus += 1.6 + (FOCUS_SUB.has(sub) ? 1 : INSTR_SUB.has(sub) ? b(2) * .8 : 0);
    if (CHILL_SUB.has(sub)) sc.Chill += .8;
    if (g === "electronic" && sub !== "ambient" && sub !== "lofi" && e >= .55) sc.Night += 1.2 + b(3);
    if (["trap", "rap", "house", "techno", "downtempo", "synthwave"].includes(sub)) sc.Night += .8 + b(4);
    if (g === "funk-soul" || ["dream-pop", "rnb", "soul"].includes(sub) || g === "pop") sc.Romance += 1.0 + b(5) * .9;
    if (["lofi", "lofi-hiphop", "ambient", "soul", "dream-pop"].includes(sub) || g === "folk-regional" || g === "classical") sc.Melancholy += .7 + b(6) * 1.1;
    if (g === "hiphop" && e < .62) sc.Melancholy += .5 + b(7) * .8;
    if (g === "funk-soul" && e >= .6) sc.Energy += .8;
    const ranked = MOODS.slice().sort((a, c) => sc[c] - sc[a] || MOODS.indexOf(a) - MOODS.indexOf(c));
    const top = sc[ranked[0]];
    let out = ranked.slice(0, 2).filter((m) => sc[m] >= 1.0 && sc[m] >= top * .45);
    if (!out.length) out = [e >= .62 ? "Energy" : e <= .45 ? "Chill" : inst ? "Focus" : "Night"];
    return { energy: e, moods: out };
  }
  NV.moodFor = moodFor;
  /* main genre + subgenre for a live track that the classifier has not seen yet (the next bot run classifies it properly) */
  function gOf(x) {
    const s = (x.genre || "").toLowerCase();
    if (/trap|drill/.test(s)) return ["hiphop", "trap"];
    if (/lo-?fi hip|chillhop/.test(s)) return ["hiphop", "lofi-hiphop"];
    if (/hip-?hop\/rap|^rap$/.test(s) || x.cat === "persian-rap") return ["hiphop", "rap"];
    if (/hip.?hop|rap\b/.test(s)) return ["hiphop", null];
    if (/lo-?fi|chill/.test(s)) return ["electronic", "lofi"];
    if (/techno/.test(s)) return ["electronic", "techno"];
    if (/house/.test(s)) return ["electronic", "house"];
    if (/trance/.test(s)) return ["electronic", "trance"];
    if (/ambient/.test(s)) return ["electronic", "ambient"];
    if (/electro|edm|dubstep|drum/.test(s)) return ["electronic", null];
    if (/funk|disco/.test(s)) return ["funk-soul", "funk"];
    if (/soul|r&b|rnb/.test(s)) return ["funk-soul", "soul"];
    if (/pop/.test(s)) return ["pop", null];
    if (/rock|alternative|metal|punk/.test(s)) return ["rock", null];
    if (/jazz|blues/.test(s)) return ["jazz-blues", null];
    if (/classical|orchestr/.test(s)) return ["classical", null];
    if (/experimental/.test(s)) return ["experimental", null];
    return ({ hiphop: ["hiphop", null], funk: ["funk-soul", "funk"], lofi: ["electronic", "lofi"], electronic: ["electronic", null] })[x.cat] || ["other", null];
  }
  const isOpenLic = (l) => /^\s*(CC[ -]?(BY|0)|creative ?commons|public domain)/i.test(l || "");
  NV.isOpenLic = isOpenLic;
  /* a drawn cover for a track whose source publishes none: colours seeded by the id, same every visit */
  const DRAWN = [["#2a1435", "#ff8fb8", "#ffd166"], ["#0e2a3a", "#46e3c6", "#5aa9ff"], ["#26203f", "#9d8cff", "#ff9ee6"], ["#3a1a10", "#ffb347", "#ff6f61"], ["#1f2a0d", "#d4e157", "#ffb74d"], ["#0c2a20", "#69f0ae", "#26c6da"], ["#1a1040", "#7aa2ff", "#b388ff"], ["#2b1a10", "#ffab91", "#ffd54f"]];
  NV.DRAWN = DRAWN; /* 2026-12-29: shared with js/ui/core.js for covers whose image never loads */
  function drawn(id, k, t) { const p = DRAWN[hash(String(id)) % DRAWN.length]; return { k, t, c1: p[0], c2: p[1], c3: p[2] }; }
  const firstLetter = (name) => { const w = String(name || "").trim().replace(/^[^\p{L}\p{N}]+/u, ""); return w ? Array.from(w)[0] : "?"; };
  /* covers the owner has taken off (suggestive or partly nude source art): data/cover-overrides.json, copied into the
     catalogue as coverOverrides by tools/fetch_catalog.py / tools/cover_guard.py. Keyed by track id, album id, or artist
     id (artist picture only). The track keeps its source, licence and credits; only the picture is swapped for a drawn
     cover with its title and artist (never another image). Live tracks (js/live.js) pass through here too. */
  const COV = (CAT && CAT.coverOverrides) || {};
  const coverOff = (x) => !!((COV.tracks && COV.tracks[x.id]) || (x.album && x.album.id && COV.albums && COV.albums[x.album.id]));
  const artistImgOff = (x) => !!(COV.artists && COV.artists[x.artist.id]);
  NV.coverOff = coverOff;
  function paperCover(id, title, artist) { const p = DRAWN[hash("c" + String(id)) % DRAWN.length]; return { k: "cover", t: title || "", a: artist || "", c1: p[0], c2: p[1], c3: p[2] }; }
  /* NAVA Classics recordings that have a copy on a NAVA audio shard play from the copy (reachable in Iran, CORS for
     EQ); Wikimedia Commons stays as the fallback */
  if (CAT && CAT.classicsMirror) tracks.forEach((t) => { const m = CAT.classicsMirror[t.id]; if (m && t.kind === "classic") { t.alt = [t.src]; t.src = m; t.shard = 1; } });
  /* adds one source track (snapshot or live); returns true when it is new. Also used by js/live.js. */
  /* id indexes so adding thousands of catalogue tracks stays linear */
  const TID = new Set(tracks.map((t) => t.id)), AID = new Map(), ALID = new Map();
  /* 2027-01-01 (Ali): tracks resting under the instrumental ceiling (catalogue "rest": 1, tools/gate.py) are kept out of
     every list, shelf, genre, album and artist page and every mix, but stay playable by id, so a liked song, a playlist
     entry, the history or a shared link still opens them. Their artist/album, when not otherwise on the site, is
     known by id only (RA / RAL). */
  const resting = [], RA = new Map(), RAL = new Map();
  /* 2026-12-31 (issue 4): the source's descriptive tags, lower-cased, without format words or the artist's own name;
       "More like this" and autoplay compare them (shared style words such as ambient, techno, guitar, filmscore) */
    const TAG_SKIP = new Set(["single", "album", "ep", "lp", "music", "song", "track", "neutral", "free", "cc", "creative commons", "netlabel", "netlabels", "mp3", "jamendo", "audius", "various"]);
    function simTags(x, an) {
      const out = [], al = (an || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      for (const r of x.tags || []) {
        const k = String(r).toLowerCase().trim();
        if (!k || k.length > 24 || TAG_SKIP.has(k) || (al && k.replace(/[^a-z0-9]/g, "") === al) || out.includes(k)) continue;
        out.push(k); if (out.length >= 8) break;
      }
      return out.length ? out : undefined;
    }
  function addOpen(x) {
    const M = NV.data && NV.data.T ? NV.data : null;
      /* a track from NAVA's audio shards may have no cover from its source: it gets a drawn one (never a borrowed image) */
      /* 2026-12-20: Internet Archive tracks come without a cover (owner rule: IA art only after review) and show the drawn sleeve */
      if (!x || !x.id || !x.src || !(x.cover || x.shard || x.source === "Internet Archive") || !x.artist || !x.artist.id || TID.has(x.id)) return false;
      if (x.held) return false;   /* 2026-12-31: a new track stays off the site until NAVA's audio check has listened to it */
      TID.add(x.id);
      /* 2026-12-20: the VPN mark follows where the audio really comes from, so a catalogue run whose copy step failed
         can never drop it: only NAVA's own copies (relative paths, GitHub Pages/Releases) play in Iran without a VPN */
      if (!x.vpn && !/^(?!https?:)|^https:\/\/([a-z0-9-]+\.github\.io|github\.com|objects\.githubusercontent\.com)\//i.test(x.src)) x.vpn = true;
      if (coverOff(x) || artistImgOff(x)) {
        const off = coverOff(x), img = x.artist.img && (artistImgOff(x) || (off && x.artist.img === x.cover)) ? null : x.artist.img;
        x = Object.assign({}, x, { cover: off ? null : x.cover, coverOff: off || undefined, artist: Object.assign({}, x.artist, { img }) });
      }
      { const an = cleanArtist(x.artist.name), ct = cleanTitle(x.title, an), raw = unent(x.title).trim();
        x = Object.assign({}, x, { artist: Object.assign({}, x.artist, { name: an, bio: unent(x.artist.bio || "") }), title: ct.title, origTitle: ct.title !== raw ? raw : undefined, performer: ct.performer || undefined });
        if (x.album && x.album.title) x.album = Object.assign({}, x.album, { title: unent(x.album.title) }); }
      const g = genreOf(x);
      /* classified fields from tools/classify.py; a live track gets the same mood rules here */
      let tg = x.g, tsub = x.sub === undefined ? null : x.sub;
      if (!tg) { const r = gOf(x); tg = r[0]; tsub = r[1]; }
      /* the source's own word first, then the title, then what NAVA's audio check heard (catalogue "heard": v/i) */
      const vocal = x.vocal != null ? x.vocal : (/(?<![a-z])(instrumental|no vocals|type beat)(?![a-z])|بی ?کلام/.test(normT(x.title)) ? "instrumental" : x.heard === "i" ? "instrumental" : x.heard === "v" ? "vocal" : null);
      /* 2026-12-26: early 78 rpm recordings (shelf "historic") stay on their own shelf: no moods, so no mood playlist picks them */
      const mf = x.cat === "historic" ? { moods: [], energy: .4 } : Array.isArray(x.moods) && x.moods.length && typeof x.energy === "number" ? { moods: x.moods.filter((m) => MOODS.includes(m)), energy: x.energy } : moodFor(x, tg, tsub, vocal);
      /* the artist page header asks Jamendo for its largest official cover size when the picture is a locally mirrored (300 px) copy of a Jamendo cover */
      const hiOf = (y) => { const p = y.artist.img || y.cover; return p && p === y.cover && /^https:\/\/usercontent\.jamendo\.com\//.test(y.origCover || "") ? y.origCover : undefined; };
      const REST = !!x.rest;
      if (REST && !seenA.has(x.artist.id)) {
        if (!RA.has(x.artist.id)) RA.set(x.artist.id, { id: x.artist.id, name: x.artist.name, kind: "classic", cat: "open", source: x.source, page: x.artist.page, genres: [g], gs: [tg], img: x.artist.img || x.cover || null, bio: x.artist.bio || "",
          art: x.artist.img || x.cover ? undefined : drawn(x.artist.id, "initial", firstLetter(x.artist.name)), rest: 1 });
      } else if (!seenA.has(x.artist.id)) {
        seenA.add(x.artist.id); RA.delete(x.artist.id);
        artists.push({ id: x.artist.id, name: x.artist.name, kind: "classic", cat: "open", source: x.source, page: x.artist.page, genres: [g], gs: [tg], img: x.artist.img || x.cover || null, bio: x.artist.bio || "",
          art: x.artist.img || x.cover ? undefined : drawn(x.artist.id, "initial", firstLetter(x.artist.name)), imgOff: x.coverOff && !x.artist.img ? 1 : undefined, imgHi: hiOf(x) }); AID.set(x.artist.id, artists[artists.length - 1]);
      } else { const a = AID.get(x.artist.id) || artists.find((y) => y.id === x.artist.id);
        /* an artist whose first track lost its cover takes the picture of a later track of theirs that kept it */
        if (a && a.imgOff && !x.coverOff && !artistImgOff(x) && (x.artist.img || x.cover)) { a.img = x.artist.img || x.cover; a.imgHi = hiOf(x); a.art = undefined; a.imgOff = undefined; }
        if (a && !a.genres.includes(g)) a.genres.push(g); if (a && a.gs && !a.gs.includes(tg)) a.gs.push(tg); }
      // a track that belongs to an album on the source joins that album; otherwise it is a single
      const alId = x.album && x.album.id ? x.album.id : "al-" + x.id;
      const have = alId !== "al-" + x.id && (ALID.get(alId) || albums.find((y) => y.id === alId));
      if (REST) { const gh = RAL.get(alId); if (gh) gh.tracks.push(x.id); else if (!have) RAL.set(alId, { id: alId, cover: x.cover || null, art: x.cover ? undefined : paperCover(alId, (x.album && x.album.title) || x.title, x.artist.name), title: (x.album && x.album.title) || x.title, artistId: x.artist.id, kind: "classic", cat: "open", shelf: x.cat, genre: g, type: "Single", year: x.year || x.source, tracks: [x.id], text: "", page: x.album && x.album.page, vpn: !!x.vpn, rest: 1 }); }
      else if (have) { have.tracks.push(x.id); have.type = "Album"; have.vpn = have.vpn && !!x.vpn; }
      else if (!REST) albums.push({ id: alId, cover: x.cover || null, art: x.cover ? undefined : paperCover(alId, (x.album && x.album.title) || x.title, x.artist.name),   /* 2026-12-20: one typographic sleeve for every release without art */ title: (x.album && x.album.title) || x.title, artistId: x.artist.id, kind: "classic", cat: "open", shelf: x.cat, genre: g, type: "Single", year: x.year || x.source, tracks: [x.id], text: x.text || "", page: x.album && x.album.page, vpn: !!x.vpn });
      if (!have && !REST) ALID.set(alId, albums[albums.length - 1]);
      (REST ? resting : tracks).push({ id: x.id, title: x.title, origTitle: x.origTitle, artistId: x.artist.id, albumId: alId, performer: x.performer || x.artist.name, licence: x.licence, licenceUrl: x.licenceUrl, kind: "classic", cat: "open", source: x.source, via: x.via,
        src: x.src, alt: (() => { const a = (x.alt || []).map((u) => (u[0] === "@" ? "https://github.com/alimotaharyn1386-pixel/nava-music/releases/download/" + u.slice(1) + "/" + x.id + ".mp3" : u)).concat(x.origSrc ? [x.origSrc] : []).filter((u, i, all) => u && u !== x.src && all.indexOf(u) === i); return a.length ? a : undefined; })(), attribution: x.attribution || undefined, modified: x.modified || undefined, nc: x.nc || undefined, nd: x.nd || undefined, credits: x.credits || undefined, shard: x.shard || undefined,
        page: x.page, vpn: !!x.vpn, shelf: x.cat, added: x.added || "", genre: g, g: tg, sub: tsub, vocal, licenceKind: x.licenceKind || (isOpenLic(x.licence) ? "open" : "restricted"), tagMood: SRC_MOOD[x.mood] || undefined /* the source's own mood tag (Home mood rows use only this) */, stags: simTags(x, x.artist.name) /* 2026-12-31 issue 4: descriptive source tags for "More like this" */, moods: mf.moods, energy: mf.energy, year: x.year || null, dur: x.dur || undefined, plays: x.plays || 0, text: x.text || "", lrc: x.lrc || undefined /* official lyrics only (Jamendo API) */ });
      if (M && REST) { M.T[x.id] = resting[resting.length - 1]; const al = ALID.get(alId) || RAL.get(alId); if (al && !M.AL[al.id]) M.AL[al.id] = al; const ar = AID.get(x.artist.id) || RA.get(x.artist.id); if (ar && !M.A[ar.id]) M.A[ar.id] = ar; }
      else if (M) { M.T[x.id] = tracks[tracks.length - 1]; const al = albums.find((y) => y.id === (x.album && x.album.id ? x.album.id : "al-" + x.id)); if (al) M.AL[al.id] = al; const ar = artists.find((y) => y.id === x.artist.id); if (ar) M.A[ar.id] = ar; }
    return true;
  }
    const isRap = (g) => /hip-?hop|rap|trap|drill/i.test(g || "");
    const genreOf = (x) => (x.cat === "historic" ? "classical" : x.cat === "persian-rap" || isRap(x.genre) ? "rap" : x.cat === "persian" ? "persian" : /electro|techno|house|edm/i.test(x.genre || "") ? "techno" : /lo-?fi|ambient|chill/i.test(x.genre || "") ? "ambient" : /funk|soul|r&b/i.test(x.genre || "") ? "neosoul" : "persian");
    const seenA = new Set(artists.map((a) => a.id));
  /* the shelves are fixed; js/live.js fills them from the sources even when the weekly snapshot is missing */
  ((CAT && CAT.shelves) || [{ id: "persian-rap", title: "Persian rap" }, { id: "persian", title: "Persian music" }, { id: "hiphop", title: "Hip-hop" }, { id: "funk", title: "Funk & soul" }, { id: "lofi", title: "Lo-fi" }, { id: "electronic", title: "Electronic" }, { id: "more", title: "More open music" }]).forEach((s) => openShelves.push(s));
  if (CAT && Array.isArray(CAT.tracks)) CAT.tracks.forEach((x) => addOpen(x));
  /* ---------- paged catalogue (2026-12-26): data/catalog.js carries the first 4,000 tracks; the rest sits in
     data/pages/p1.js, p2.js ... (tools/catio.py). They load one after another once the page is idle, join search,
     artist, album and genre pages, and the open view redraws once at the end. Save-Data skips them. ---------- */
  window.NV_PAGE = (n, list) => { (list || []).forEach((x) => addOpen(x)); };
  if (CAT && Array.isArray(CAT.pages) && CAT.pages.length) {
    const ver = encodeURIComponent((CAT.updated || "").replace(/[^0-9TZ]/g, ""));
    const loadPages = () => {
      if ((navigator.connection || {}).saveData) return;
      let i = 0;
      const next = () => {
        if (++i > CAT.pages.length) { const r = NV.route && NV.route(); if (r && ["search", "artist", "genre", "open", "album"].includes(r.name) && !document.querySelector("input:focus")) NV.rerender && NV.rerender(); NV.bus && NV.bus.emit("pages", { n: CAT.pages.length }); return; }
        const sc = document.createElement("script"); sc.src = "data/pages/p" + i + ".js?v=" + ver; sc.async = true; sc.onload = sc.onerror = () => setTimeout(next, 50); document.head.appendChild(sc);
      };
      next();
    };
    const later = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(loadPages, { timeout: 6000 }) : loadPages()), 1500);
    if (document.readyState === "complete") later(); else window.addEventListener("load", later);
  }

  /* ---------- the ten NAVA playlists (2026-12-15): one per mood, one per shelf, built from the catalogue on every
     load, so they follow the bot's updates. Fixed names and order; tracks in a fixed, seeded order: plays without a
     VPN first, at most 3 tracks per artist and never the same artist twice in a row. Four keep the ids (and painted
     covers) of NAVA's first playlists, so old links still open. "Old Masters, New Night" stays on the Classics page. ---------- */
  const MOOD_PL = [
    { id: "golden-hour", mood: "Chill", title: "Golden Hour", desc: "Unhurried music for the last light of the day." },
    { id: "deep-focus", mood: "Focus", title: "Deep Focus", desc: "Steady, mostly wordless music that keeps the mind in one place." },
    { id: "rainy-window", mood: "Melancholy", title: "Rainy Window", desc: "Streaked glass, a warm drink and slower, sadder songs." },
    { id: "full-voltage", mood: "Energy", title: "Full Voltage", desc: "High-energy tracks to get moving." },
    { id: "slow-dance", mood: "Romance", title: "Slow Dance", desc: "Warm, tender songs for two." },
    { id: "after-midnight", mood: "Night", title: "After Midnight", desc: "Low lights, long thoughts: music for the small hours." },
  ];
  const SHELF_PL = [
    { id: "persian-now", cats: ["persian-rap", "persian"], title: "Persian Now", desc: "The newest Persian rap and Persian music on NAVA." },
    { id: "hiphop-now", cats: ["hiphop"], title: "Hip-hop Now", desc: "The newest hip-hop on NAVA." },
    { id: "funk-now", cats: ["funk"], title: "Funk & Soul Now", desc: "The newest funk and soul on NAVA." },
    { id: "electronic-now", cats: ["electronic", "lofi"], title: "Electronic Now", desc: "The newest electronic and lo-fi on NAVA." },
  ];
  const vpnOf = (t) => vpnOfT(t);
  /* ---------- shelf balance (2026-12-16) ----------
     Every shelf a listener browses goes through one rule set, so NAVA's own sketches and one prolific artist can no
     longer fill the first screen and new names get seen:
       - at most 2 items per artist on a shelf, never the same artist twice in a row;
       - NAVA sketches and NAVA Classics each take at most 15% of a shelf (none in its first 6 places), any other
         source at most half, while other sources still have items; sources take turns by fair share;
       - inside each source: plays without a VPN first, then tracks added in the last 21 days, then a rotation
         seeded by the day, so the same shelf shows different names on different days.
     A shelf only relaxes the source caps when nothing else is left (a genre with only sketches still lists them);
     the artist cap is never relaxed. tests/measure.py in the catalogue run records the distribution per shelf. */
  const SRC_CAP = { "NAVA sketch": 0.15, "NAVA Classics": 0.15 }, OTHER_CAP = 0.5, HOUSE = new Set(Object.keys(SRC_CAP));
  const srcOf = (t) => (!t ? "?" : t.kind === "gen" ? "NAVA sketch" : t.kind === "classic" && t.cat !== "open" ? "NAVA Classics" : t.source || "?");
  NV.srcOf = srcOf;
  /* 2026-12-30 (Ali, issue 1): instrumental tracks at most 30 % of Home shelves, mixes and Up next while vocal tracks
     are left; Focus lists and the Instrumental shelf pass insCap: 1. Nothing is removed from the catalogue. */
  const INS_CAP = 0.3; NV.INS_CAP = INS_CAP;
  const NEW_MS = 21 * 864e5, dayN = Math.floor(Date.now() / 864e5);
  /* items: [{ id, src, artist, vpn?, added? }] in the caller's order of preference; returns the chosen items */
  function balance(items, opts = {}) {
    const n = Math.min(opts.n || items.length, items.length), per = opts.perArtist || 2, seed = opts.seed || "shelf", relax = opts.relax !== false;
    const now = Date.now(), pos = new Map(items.map((x, i) => [x, i]));
    const key = (x) => [x.vpn ? 1 : 0, opts.keepOrder ? 0 : (x.added && now - Date.parse(x.added) < NEW_MS ? 0 : 1), opts.keepOrder ? pos.get(x) : hash(seed + "|" + dayN + "|" + x.id)];
    const cmp = (a, b) => { const ka = key(a), kb = key(b); return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2]; };
    const buckets = new Map();
    items.forEach((x) => { if (!buckets.has(x.src)) buckets.set(x.src, []); buckets.get(x.src).push(x); });
    buckets.forEach((b) => b.sort(cmp));
    const total = items.length, share = {}, cnt = {}, perA = {}, out = [], icap = opts.insCap == null ? INS_CAP : opts.insCap;
    let ins = 0;
    const insOK = (x, i) => !x.ins || icap >= 1 || ins + 1 <= Math.floor((i + 1) * icap);
    buckets.forEach((b, s) => { share[s] = Math.min(SRC_CAP[s] != null ? SRC_CAP[s] : OTHER_CAP, b.length / total); cnt[s] = 0; });
    const capOK = (s, i) => { const c = SRC_CAP[s] != null ? SRC_CAP[s] : OTHER_CAP; const lim = HOUSE.has(s) ? Math.floor((i + 1) * c) : Math.max(1, Math.floor((i + 1) * c)); return cnt[s] + 1 <= lim; };
    let last = null;
    const pick = (i, useCap, noRepeat, useIns) => {
      let best = null, bestD = -Infinity;
      buckets.forEach((b, s) => {
        if (useCap && !capOK(s, i)) return;
        const j = b.findIndex((x) => (perA[x.artist] || 0) < per && (!noRepeat || x.artist !== last) && (!useIns || insOK(x, i)));
        if (j < 0) return;
        const d = share[s] * (i + 1) - cnt[s];
        if (d > bestD) { bestD = d; best = [s, j]; }
      });
      return best;
    };
    for (let i = 0; out.length < n; i++) {
      const tryAll = (u) => pick(i, true, true, u) || pick(i, true, false, u) || (relax ? pick(i, false, true, u) || pick(i, false, false, u) : null);
      const c = tryAll(true) || tryAll(false);   /* past the instrumental cap only when nothing else is left */
      if (!c) break;
      const x = buckets.get(c[0]).splice(c[1], 1)[0];
      if (x.ins) ins++;
      cnt[c[0]]++; perA[x.artist] = (perA[x.artist] || 0) + 1; last = x.artist; out.push(x);
    }
    return out;
  }
  NV.balance = balance;
  /* 2026-12-20: id maps instead of find() per track, so thousands of catalogue tracks build in linear time */
  let TMAP = null, ALMAP = null;
  const tOf = (id) => (NV.data ? NV.data.T[id] : (TMAP || (TMAP = new Map(tracks.map((t) => [t.id, t])))).get(id));
  const alOf = (id) => (NV.data ? NV.data.AL[id] : (ALMAP || (ALMAP = new Map(albums.map((a) => [a.id, a])))).get(id));
  const vpnOfT = (t) => !!(t.vpn || (t.albumId && (alOf(t.albumId) || {}).vpn));
  NV.balanceTracks = (ids, opts) => balance(ids.map((id) => tOf(id)).filter(Boolean).map((t) => ({ id: t.id, src: srcOf(t), artist: t.artistId || t.id, vpn: vpnOfT(t), added: t.added, ins: t.vocal === "instrumental" })), opts).map((x) => x.id);
  NV.balanceAlbums = (als, opts) => { const T = tOf;
    return balance(als.map((a) => { const t = T(a.tracks[0]); return { id: a.id, a, src: srcOf(t), artist: a.artistId || "by:" + (a.byline || a.id), vpn: !!a.vpn, added: t && t.added }; }), opts).map((x) => x.a); };

  const old = Object.fromEntries(playlists.map((p) => [p.id, p]));
  const navaLists = [];
  MOOD_PL.forEach((m) => { const pool = tracks.filter((t) => t.kind !== "import" && (t.moods || []).includes(m.mood)).map((t) => ({ t, k: hash(m.id + "|" + t.id), v: vpnOf(t) ? 1 : 0 }))
    .sort((a, b) => a.v - b.v || a.k - b.k).map((x) => x.t);
    navaLists.push(Object.assign({}, old[m.id] ? { cover: old[m.id].cover, art: old[m.id].art } : {}, { id: m.id, title: m.title, desc: m.desc, mood: m.mood, nava: true, tracks: NV.balanceTracks(pool.map((t) => t.id), { n: 40, seed: m.id, insCap: m.mood === "Focus" ? 1 : undefined }) })); });
  SHELF_PL.forEach((sh) => { const pool = tracks.filter((t) => t.cat === "open" && sh.cats.includes(t.shelf))
      .map((t) => ({ t, v: vpnOf(t) ? 1 : 0, d: t.added || "" })).sort((a, b) => a.v - b.v || (b.d > a.d ? 1 : b.d < a.d ? -1 : 0) || (a.t.id < b.t.id ? -1 : 1)).map((x) => x.t);
    navaLists.push({ id: sh.id, title: sh.title, desc: sh.desc, shelf: sh.cats[0], nava: true, tracks: NV.balanceTracks(pool.map((t) => t.id), { n: 40, seed: sh.id, keepOrder: true }) }); });
  const extraLists = playlists.filter((p) => !navaLists.some((n) => n.id === p.id));   /* old-masters: Classics page */
  playlists.length = 0; navaLists.forEach((p) => playlists.push(p));

  const byId = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
  /* G names every genre id: the original NAVA ids first, then main genres and subgenres of the tree */
  const G = byId(GENRES);
  TAX.forEach((m) => { if (!G[m.id]) G[m.id] = { id: m.id, name: m.name, hue: m.hue }; m.sub.forEach(([id, name]) => { if (!G[id]) G[id] = { id, name, hue: m.hue, parent: m.id }; }); });
  { const gsBy = new Map(); tracks.forEach((t) => { if (t.g) { if (!gsBy.has(t.artistId)) gsBy.set(t.artistId, new Set()); gsBy.get(t.artistId).add(t.g); } });
    artists.forEach((a) => { if (!a.gs) a.gs = [...(gsBy.get(a.id) || [])]; }); }
  NV.data = {
    MOODS, GENRES, TAX, artists, albums, tracks, playlists, openShelves, addOpen, catalogUpdated: (CAT && CAT.updated) || null,
    A: Object.assign(byId([...RA.values()]), byId(artists)), AL: Object.assign(byId([...RAL.values()]), byId(albums)), T: Object.assign(byId(resting), byId(tracks)), resting, P: byId(playlists.concat(extraLists)), extraLists,
    G, TX: byId(TAX),
    /* main genres (or one main genre's subgenres) that have at least one track, with their track ids */
    genreTree() {
      const by = {}; NV.data.tracks.forEach((t) => { if (!t.g) return; (by[t.g] = by[t.g] || { ids: [], sub: {} }).ids.push(t.id); if (t.sub) (by[t.g].sub[t.sub] = by[t.g].sub[t.sub] || []).push(t.id); });
      return TAX.filter((m) => by[m.id]).map((m) => ({ id: m.id, name: m.name, hue: m.hue, ids: by[m.id].ids, subs: m.sub.filter(([id]) => by[m.id].sub[id]).map(([id, name]) => ({ id, name, ids: by[m.id].sub[id] })) }));
    },
  };
})();
