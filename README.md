# Tide & Tackle 🎣

A mobile-friendly fishing companion for recreational anglers in Victoria, Australia.
It runs in the browser, needs no login and keeps everything on your device.

- **Spots**: add, edit and delete fishing spots (pier / beach / river), as a list or on a **map** (free OpenStreetMap maps, no API key). Press and hold the map to add a spot there. When you add a spot from the map or with "Use my current location", the app suggests the place's name and type, which you can edit. Three Melbourne spots are seeded on first run: St Kilda Pier, Brighton Beach and the Maribyrnong River.
- **Conditions**: a 7-day hourly forecast from [Open-Meteo](https://open-meteo.com) (wind speed, direction and gusts, rain, temperature, pressure) plus the [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api) (wave height and period). It also shows sunrise, sunset and the moon phase.
- **Bite score**: a 0–100 score for every hour, the top 3 windows for each day, and a plain-English reason for each score.
- **Catch log**: date, spot, species, length, weight, bait/rig, notes and a photo. When you save a catch, the weather for that hour is attached automatically.
- **Stats**: catches by species, by hour of day and by wind band. Each chart has a table view.
- **Tracker** (a tab inside Stats): ticks off each species the first time you log one and keeps your personal best length and weight. It also lists the species you haven't caught yet. The species list is in `src/config/species.ts`.
- **Rules**: links to the VFA Recreational Fishing Guide, plus a summary of licence requirements for every state and territory with links to each fisheries authority (`src/config/licences.ts`).

The app uses a dark theme with large tap targets (at least 52 px) and a bottom tab bar, so it is easy to use one-handed on a pier.

## Run it

You need Node.js 18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open the URL it prints. `--host` is on, so a phone on the same Wi-Fi can open the **Network** URL as well. "Use my current location" needs HTTPS or localhost, so on a phone you either type the coordinates in or serve the app over HTTPS.

Other scripts:

```bash
npm test          # unit tests for the bite score and moon phase
```

```bash
npm run build     # type-check and build a static site into dist/
```

```bash
npm run preview   # serve the production build
```

`dist/` is a plain static site and works on any static host (Netlify, GitHub Pages, Cloudflare Pages and so on). Routing uses the URL hash (`#/spots`), so the host needs no rewrite rules. See **Install it** below for phones.

## Use it on your phone (GitHub Pages)

Every push to `main` runs `.github/workflows/deploy.yml`. The workflow runs the tests, builds the app and publishes it to:

**https://jdengelbrecht88-rgb.github.io/Tide-Tackle/**

One-time setup on GitHub: go to **Settings → Pages** and set **Source** to **GitHub Actions**. Progress shows on the repo's **Actions** tab.

### Install it

- **iPhone:** open the link in **Safari**, tap **Share**, then **Add to Home Screen**.
- **Android:** open the link in **Chrome** and tap **Install** on the banner, or use **⋮ → Install app**.

Your data stays on that phone. Nothing is uploaded, and each person who opens the link gets their own empty copy.

On iPhone, the home-screen app has its own storage, separate from Safari. Catches logged in Safari won't appear in the installed app, so install it first and log from there.

### Offline and updates

A service worker (`sw/sw.template.js`, built into `dist/sw.js` by the plugin in `vite.config.ts`) makes the app work without signal.

- **Saved for offline:**
  - the app itself;
  - your spots, catches and photos;
  - the last forecast you opened for each spot;
  - map tiles you've already viewed (up to 600; nothing is bulk-downloaded).
- **Needs signal:** new forecasts and place-name lookups.

When a new version is pushed, the app shows **"A new version is ready"** and updates when you tap **Update**. The app checks for a new version each time it comes back to the foreground. Service workers only run in production builds (`npm run build && npm run preview`), not in `npm run dev`.

The build uses relative paths (`base: './'` in `vite.config.ts`) and hash routing, so the same `dist/` folder works at any address.

## Where things live

| Path | What |
|---|---|
| `src/config/biteScore.config.ts` | **All bite-score weights and thresholds** |
| `src/lib/biteScore.ts` | Score calculation, explanations and top-window picking |
| `src/api/openMeteo.ts` | Forecast, marine and historical fetches, plus the 1-hour cache |
| `src/adapters/tides.ts` | **Tide adapter (WillyWeather goes here)** |
| `src/lib/tides.ts` | Highs, lows and rising/falling from the free sea-level curve |
| `src/components/TideChart.tsx` | Tide curve on the Conditions screen |
| `src/lib/moon.ts` | Moon phase calculation (no API needed) |
| `src/lib/db.ts` | The phone's IndexedDB database (spots, catches, photos, meta) |
| `src/lib/records.ts` | Spots and catches: in-memory store, save/delete, migration, newest-wins merge |
| `src/lib/backup.ts` | Backup files: build, check, preview and restore |
| `src/pages/BackupPage.tsx` | Backup & restore screen |
| `src/lib/storage.ts` | Small settings and the forecast cache in localStorage |
| `src/lib/photos.ts` | Catch photos, resized to 1024 px |
| `src/seed.ts` | Seed spots |
| `src/config/species.ts` | **Species on the Tracker tab** (names and aliases) |
| `src/config/licences.ts` | Licence summary per state for the Rules tab |
| `src/components/SpotsMap.tsx` | The map (Leaflet + OpenStreetMap tiles) |
| `src/api/geocode.ts` | Place-name suggestions (OpenStreetMap Nominatim) |
| `src/lib/feed.ts` | Family feed: loading, sharing, comments, reactions, offline copy |
| `src/lib/fishId.ts`, `src/components/FishIdPanel.tsx` | AI fish ID on the catch form |
| `src/lib/place.ts` | A catch's place: its spot, or "Use my location" |
| `src/lib/catchContext.ts` | Tide stage, moon and time of day saved with each catch |
| `src/lib/insights.ts`, `src/lib/backfill.ts` | "What works" patterns, and filling in older catches |
| `src/lib/bests.ts` | Personal bests, firsts and the yearly summary |
| `src/lib/week.ts` | **Best times this week**: 7-day windows and wind/swell/rain warnings (thresholds in `WEEK_CONFIG`) |
| `src/lib/push.ts`, `supabase/functions/push/` | Phone notifications for new family posts |
| `src/lib/fishAdmin.ts`, `src/pages/FishAdminPage.tsx` | Fish ID admin page |
| `src/config/regions.ts` | Rough fishing areas used when sharing a catch |
| `src/pages/*` | Screens |

## How the bite score works

Each hour gets a score from 0 to 1 on four weather factors, plus tide, swell and river run-off where they apply. Each score is multiplied by that factor's weight, and the total is scaled to 0–100 over the factors that could be scored:

| Factor | Default weight | Full marks when… |
|---|---|---|
| Low light | 35 | within 90 min of sunrise or sunset (tapers to 0 over the next 60 min) |
| Wind | 25 | under 20 km/h (tapers to 0 at 35 km/h). On piers and beaches, wind blowing off the land counts as half its speed (see below). |
| Pressure | 25 | falling over the last 3 h. Stable (within ±1 hPa) scores 80%. Rising scores less. |
| Rain | 15 | under 1 mm/h. 1–4 mm/h scores 50%. 4 mm/h or more scores 0. |
| Tide | 15 | a big spring tide is running (a day or two after new or full moon). A running neap tide (around the quarter moons) scores 65%, in between scales. Within 45 min of a high or low (slack water) scores 40%. Coastal spots only. |
| Swell | 10 | beaches: waves 0.4–1.5 m (flatter scores 75%, 0 at 2.5 m). Piers: under 0.6 m (0 at 2 m). Not scored for rivers. |
| Run-off | 10 | rivers only: 5–25 mm of rain over the last 3 days (fresh run-off). Settled water scores 75%, 25–60 mm 55%, floods 15%. |

**Wind shelter** is worked out automatically from each spot's location (`src/lib/exposure.ts`). The app looks up the terrain height of 64 points around the spot (16 directions, 0.4 to 4 km out) with Open-Meteo's free elevation API; the sea reads as 0 m. The run of open water in each direction says how exposed the spot is to wind from that side. Wind across open water counts in full; wind off the land counts as `offshoreFactor` (0.5) of its speed. It's looked up once per spot per phone and saved. River spots and spots with no water nearby keep the plain wind score. Safety warnings (dangerous wind, swell) always use the real wind.

You can change all of these numbers in `src/config/biteScore.config.ts`.

The **top windows** come from a greedy pick. The app takes the best hour of the day and extends the window into neighbouring hours that score within 8 points of it, up to 3 hours long. The next window must be at least an hour away. Each window lists the points it got for every factor and a one-line summary such as "Good because of low light around dawn/dusk and light winds."

## Data & privacy

- Everything is stored on the phone, in the browser's IndexedDB database: spots, catches and photos. Nothing is sent to a server. Uninstalling the app or clearing site data deletes it, so use **Backup & restore** (below).
- Each record carries an `updatedAt` time. Deleted records are kept as small "tombstones" (just an id and time), so a restore, or cloud sync later, doesn't bring them back. Data from versions before IndexedDB (in `localStorage`) is moved across automatically the first time the new version opens.
- Photos are downsized to 1024 px. Re-encoding them also strips hidden metadata such as GPS position.
- Each forecast is cached for an hour and reused when you're offline. The app tells you when it is showing a saved forecast.
- When you save a catch, the app takes the conditions from the cached forecast if it covers that hour. Otherwise it asks Open-Meteo for that date: the forecast API for roughly the last 3 months, and the historical archive for older catches (archive data has no waves). If you're offline when you save, the catch is still saved and marked "Conditions not attached".
- Forecast times are always in Australia/Melbourne time.
- Waves are skipped for **river** spots, because the Marine API snaps to the nearest sea grid cell and would show bay swell for a river. The grid is coarse (about 5 km), so treat wave heights for bay piers as a guide only.
- Open-Meteo's free tier is for non-commercial use and has a daily request limit. The 1-hour cache keeps a single user well under it.

## Backup & restore

The **Backup & sync** screen is linked from the bottom of the Catches and Spots tabs. The Catches tab also nudges you if you've never backed up, or not in 30 days.

- **Back up:** one `.json` file with your spots, catches and photos (about 150–300 KB per photo). Download saves it to the phone's Downloads folder. Where the phone allows sharing files, **Share** sends it to Google Drive, email or a chat.
- **Share your spots:** a small file with only your spots, for family to load on their phone.
- **Restore:** pick a backup or spots file and the app shows what it will change before you confirm.
  - New items are added and newer copies replace older ones.
  - Nothing is duplicated, and restoring the same file twice changes nothing.
  - It's all-or-nothing: if anything fails, nothing is changed.

## Cloud sync (optional)

Signing in backs up spots, catches and photos to your own Supabase project and keeps them the same on every phone you sign in on. Setup steps: [`supabase/README.md`](supabase/README.md).

- **The phone stays the main copy.** Everything still works offline. Changes are marked "dirty" and uploaded in the background: a few seconds after an edit, when signal returns, when the app comes to the foreground, and every 5 minutes while it's open.
- **Merging:** the server keeps the newest copy of each record (`updated_at`). Phones pull whatever changed since their last pull, and deletions sync too.
- **Sign-in:** a 6-digit code is emailed to you (Android can also tap the link). Only people you've added in the dashboard can sign in.
- **Privacy:** row-level security keeps each person's data private to them. Nothing is shared unless you share it to the family feed, and only with family.
- **Code:** `src/lib/sync.ts` (engine), `src/lib/remote.ts` (Supabase calls), `src/lib/cloud.ts` (sign-in and scheduling), `src/components/CloudCard.tsx` (UI), `src/config/cloud.ts` (project URL and key).

## Logging where you caught it

Pick one of your spots, or tap **📍 Use my location** to use where you're standing. The app looks up a place name (you can change it) and attaches the weather for that spot and hour. The catch keeps that place without adding it to your Spots list; tap **Save as a spot** if you want it there too. Code: `src/lib/place.ts`.

**Saved with every catch:** the tide stage (rising, falling, around high or low), moon phase, time of day (dawn, morning, afternoon, dusk, night, from that day's sunrise and sunset), wind, air and water temperature, waves and pressure. They show as chips when you open the catch. Logged offline? The moon and a rough time of day are saved straight away; the rest is filled in the next time you save it with signal. Tide and water temperature come from Open-Meteo's marine model, so rivers and catches older than about 3 months don't get them.

## Best times this week

The card at the top of **Spots** names the best window of the week across your spots, e.g. "Saturday 6–9am at Rye Pier looks best". Tap it for every day and spot, each with its best window and bite score.

- **Warnings:** each spot and day is flagged for strong or dangerous wind and gusts, rough water or a big swell (coastal spots), and heavy rain, with the hours they apply. Dangerous hours are never picked as a best window, and a day that's dangerous everywhere is never the week's best. Thresholds are in `WEEK_CONFIG` in `src/lib/week.ts`.
- Forecasts are cached for an hour per spot (the first 12 spots are checked). Always check the official BOM warnings too.

## Stats: records and what works

The **Stats** tab has three views:

- **Overview:** the existing charts.
- **🏅 Records:** your year at a glance (catches, species, days fished, new species, longest and heaviest, best month and day, top spots and baits, catches per month; pick a year), personal bests per species (longest and heaviest), and the first time you caught each species. Aliases count as the same species, as on the Tracker.
- **💡 What works:** for each species with 4 or more catches, the conditions most of them had in common, e.g. "Your King George Whiting bite best on a rising tide, in light northerlies and at dawn". A pattern is only named when at least 3 catches and 60% share it; **Details** shows the full spread. It only knows when you caught fish, not the trips where you didn't, so it's a hint, not a rule. **Fill them in** looks up the newer details for catches logged before they were saved.

## Family feed

The **Family** tab shows catches the family has shared, newest first, with comments and reactions (🎣 👏 😮 😂). It needs cloud sync.

- **Sharing is opt-in.** Open a catch and tap **Share to family**. A post shows the photo, species, size, the bait (optional), the day caught, the spot and a caption. It never includes the time of day, weather or your notes.
- **Spots:** the spot's name and position are shared unless you untick **Show the spot**. Family can tap **Open in Maps** (Apple Maps on iPhone, Google Maps elsewhere) or **Save to my spots** to add it to their own list. A rough area from `src/config/regions.ts` is also stored.
- **Editing:** change the catch and its post updates to match (same choices for spot, bait and caption). With no signal it updates next time the app is online. Share again to change the caption or what's shown. Deleting the catch removes its post too.
- **Notifications:** tap **Turn on notifications** on the Family tab to get a phone notification whenever someone else shares a new catch (edits don't notify again). **Send a test** checks it works. On iPhone this needs the Home Screen app and iOS 16.4 or later. It uses Web Push through the `push` Edge Function, which makes its own key pair on first use (nothing to set up). Signing out stops notifications for that person on that phone.
- **Who can do what:** everyone signed in can read the feed. People can only add or remove their own posts, comments and reactions. Admins (the `admins` table) can remove any post or comment.
- **New posts:** a red dot on the Family tab means something new from someone else since you last looked.
- **Offline:** the last loaded feed and its photos stay on the phone. Posting, commenting and reacting need signal.
- **Code:** `src/lib/feed.ts`, `src/pages/FamilyPage.tsx`, `src/pages/SharePage.tsx`, database rules in `supabase/002_family_feed.sql`.

## AI fish ID

On the catch form, add a photo and tap **🔍 Identify fish**. The app suggests a species (using the Tracker's names), says how sure it is, lists look-alikes and how to tell them apart, and fills in the species when you tap **Use**. AI can be wrong, so check before keeping a fish.

- **How it works:** the photo goes to the `identify-fish` Supabase Edge Function (`supabase/functions/identify-fish/index.ts`), which asks Claude (Opus 5.5) using the owner's Anthropic key. The key is a function secret, never in the app. If Claude declines a photo, the request is automatically retried on Anthropic's recommended fallback model.
- **Cost:** about 1.5 to 3 US cents a photo. Every call is logged in `ai_usage` with its cost.
- **Limits** (`ai_settings`): a monthly cap for the whole family (default US$5) and a daily limit per person (default 15). If the limits can't be checked, the function refuses rather than running without them.
- **Admin page:** admins see **🔍 Fish ID admin** at the bottom of the Family tab: this month's spending against the cap, last month's, each person's use (this month and the last 24 hours), recent IDs, and a form to change the cap, the daily limit or switch it off. Only admins can see others' usage or change the limits; the database enforces it.
- **Setup:** `supabase/README.md`, step 6.

## Maps & place names

- Map tiles come from OpenStreetMap's public tile server, and place-name suggestions come from OpenStreetMap's Nominatim service. Both are free and need no API key, but they're meant for light personal use: see the [tile policy](https://operations.osmfoundation.org/policies/tiles/) and the [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/). If the app ever gets lots of users, switch to a commercial tile and geocoding provider.
- A place-name lookup only sends the coordinates you're adding. Spots are still saved only on your device.
- The map needs a connection to load tiles. Everything else about spots works offline.

## Tracker species

Edit `src/config/species.ts` to change the list. `aliases` are other names for the same fish (for example "Pinkie" counts as Snapper, "Squid" as Calamari), and matching ignores capital letters. Species you log that aren't on the list appear under **Other species** on the Tracker tab.

## Tides

### Free tide curve (built in)

Pier and beach spots get a free tide estimate from Open-Meteo's Marine API (`sea_level_height_msl`). The app draws the day's curve on the Conditions screen, works out highs and lows from it (`src/lib/tides.ts`), shows rising or falling for each hour, and scores tide movement in the bite score.

It's a model, not an official tide table:

- It uses an approximately 8 km grid, so times near shore can be out by 30 minutes or more.
- Heights are relative to mean sea level, not chart datum, so they won't match a printed tide table.
- River spots don't get tides, because the grid cell would be out in the bay.
- Like the rest of Open-Meteo's free API, it's for non-commercial use.
- It is not for navigation.

### Accurate tides (WillyWeather)

For official tide times, the app has a clearly marked adapter in **`src/adapters/tides.ts`**. Once one is configured it replaces the free curve.

1. Get a WillyWeather API key: <https://www.willyweather.com.au/info/api.html>.
2. **Don't put the key in the front-end bundle.** Deploy a small proxy, such as a Cloudflare Worker or a Netlify/Vercel function, that forwards `/search.json` and `/locations/...` to `https://api.willyweather.com.au/v2/<KEY>/...`.
3. Create `.env.local`:
   ```
   VITE_TIDE_PROXY_URL=https://your-proxy.example.com
   ```
   `activeTideProvider` switches to `WillyWeatherTideProvider` automatically. Check that the response mapping in `getTides()` matches what your account's API returns.
4. Tide times from the adapter feed the same tide factor in the bite score (`weights.tide` and `tide` in the config).

To use another tide source, implement the `TideProvider` interface.

## Rules

The app deliberately stores **no size or bag limits**, because they change. The Rules tab links to the official [VFA Recreational Fishing Guide](https://vfa.vic.gov.au/recreational-fishing/recreational-fishing-guide). Always check it before you keep a fish.

## Credits

Weather and marine data: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
