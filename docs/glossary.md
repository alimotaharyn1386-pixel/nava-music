# NAVA glossary (EN / FA)

One name per thing, the same on every page, in the tab bar, the sidebar, Quick actions, toasts and screen-reader labels.
English is the source; Persian comes from `js/i18n-fa.js` (exact strings). Persian copy addresses the listener with «شما».
Track, artist, album and playlist names from the sources stay in their original language and script in both interfaces.
The English interface contains no Persian except the language option «فارسی».

| English | فارسی | What it is | Do not use |
|---|---|---|---|
| Home | خانه | Start page: Continue listening, For you, Persian, Discover | Start page, Feed |
| Search | جستجو | Search box; when empty: recent searches, genres, moods, NAVA playlists, artists | Browse, Explore |
| Drift | دریفت | Endless, learning mix; the Drift tab is for discovery only | Radio, Autoplay mix |
| Library | کتابخانه | Your saved music: tabs Songs, Albums, Artists, Playlists | Your Library, My music, Collection |
| Stats | آمار | Listening statistics computed on the device (tab appears after 5 plays) | Your Sound, Wrapped, Insights |
| Settings | تنظیمات | Profile, Appearance, Playback, Tools, Your data | Preferences, Options |
| History | تاریخچه | Every play on this device, by day | Recently played (as a page name) |
| Continue listening | ادامه‌ی شنیدن | Home section: recent tracks where you left off | Jump back in, Recent |
| For you | برای شما | Home section: mood chips, mixes and picks learned on this device | Made for you, Picked for you |
| Persian | فارسی | Home section: Persian rap + Persian music (a region, never a genre) | Iranian, Farsi |
| Discover | کشف | Home section: one pick from every genre, daily | New, Explore |
| Genre / Subgenre | سبک / زیرسبک | The two-level tree in `data/taxonomy.json`; only genres with tracks are shown | Category, Style |
| All genres | همه‌ی سبک‌ها | `#/genres`, every genre with its subgenres | Browse all |
| Mood | حال‌وهوا | One of six: Chill · Focus · Melancholy · Energy · Romance · Night (آرام · تمرکز · غمگین · پرانرژی · عاشقانه · شب) | Vibe, Feeling |
| Mix | میکس | A list Drift builds on the device: Daily Drift, Discover More, Night Drift, «genre» Mix | Station, Radio |
| NAVA playlists | پلی‌لیست‌های نوا | The ten fixed playlists: one per mood (Golden Hour, Deep Focus, Rainy Window, Full Voltage, Slow Dance, After Midnight), one per shelf (Persian Now, Hip-hop Now, Funk & Soul Now, Electronic Now) | Playlists from NAVA, Editorial, Curated |
| Playlist | پلی‌لیست | A list you make (or a smart playlist) | List, Mixtape |
| Smart playlist | پلی‌لیست هوشمند | A playlist that fills itself from rules | Auto playlist, Rule list |
| Liked Songs | آهنگ‌های پسندیده | Songs you hearted | Favourites, Loved |
| Song / Songs | آهنگ / آهنگ‌ها | One recording (headings and tabs); counts read "N tracks" | Tune, Item |
| Album / Single / Collection | آلبوم / تک‌آهنگ / مجموعه | As given by the source; Collection = a NAVA Classics compilation | Record, Release |
| Artist / Composer | هنرمند / آهنگساز | Composer only for NAVA Classics | Creator, Uploader |
| NAVA Classics | کلاسیک‌های نوا | Public-domain / CC recordings from Wikimedia Commons, `#/classics` | Classics (alone), Classical hits |
| Sketch | طرح | NAVA's generative originals, rendered on the device | AI track, Demo |
| Imported music | موسیقی واردشده | Files you added from this device; never uploaded | Uploads, Local files |
| Play your own music | موسیقی خودتان را پخش کنید | The Library card that leads to Import music | Upload your music |
| Listening Room | اتاق شنیدن | Full-screen player with lyrics, visualiser, queue, credits | Now Playing screen |
| Queue | صف پخش | What plays next | Up next (as a panel name) |
| Quick actions | دسترسی سریع | The command palette, Ctrl+K | Command palette, Launcher |
| Tools | ابزارها | Settings group: Equaliser, Sleep timer, Ambient mixer, Focus timer, Offline, Import music, Smart playlist, Quick actions, Keyboard shortcuts | Extras, Labs |
| Profile | نمایه | Name and picture, kept on this device only | Account, Sign in |
| Needs a VPN in Iran | در ایران فیلترشکن لازم دارد | The VPN mark on tracks whose host is filtered in Iran | Blocked, Unavailable |
| All rights reserved | همه‌ی حقوق محفوظ است | The © mark: the artist keeps all rights; streams from their Audius page via the official API, never copied | Copyrighted, Non-free |
