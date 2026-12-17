# Tide & Tackle 🎣

A mobile-friendly fishing companion for recreational anglers in Victoria, Australia.
It runs in the browser, needs no login and keeps everything on your device.

- **Spots**: add, edit and delete fishing spots (pier / beach / river). Three Melbourne spots are seeded on first run: St Kilda Pier, Brighton Beach and the Maribyrnong River.
- **Conditions**: a 7-day hourly forecast from [Open-Meteo](https://open-meteo.com) (wind speed, direction and gusts, rain, temperature, pressure) plus the [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api) (wave height and period). It also shows sunrise, sunset and the moon phase.
- **Bite score**: a 0–100 score for every hour, the top 3 windows for each day, and a plain-English reason for each score.
- **Catch log**: date, spot, species, length, weight, bait/rig, notes and a photo. When you save a catch, the weather for that hour is attached automatically.
- **Stats**: catches by species, by hour of day and by wind band. Each chart has a table view.
- **Trips**: a tackle checklist for each trip, built from a default list you can edit.
- **Rules**: links to the VFA Recreational Fishing Guide.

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

`dist/` is a plain static site and works on any static host (Netlify, GitHub Pages, Cloudflare Pages and so on). Routing uses the URL hash (`#/spots`), so the host needs no rewrite rules. On a phone, use "Add to Home Screen" to get a full-screen app.

## Use it on your phone (GitHub Pages)

Every push to `main` runs `.github/workflows/deploy.yml`. The workflow runs the tests, builds the app and publishes it to:

**https://jdengelbrecht88-rgb.github.io/Tide-Tackle/**

One-time setup on GitHub: go to **Settings → Pages** and set **Source** to **GitHub Actions**. Progress shows on the repo's **Actions** tab.

On your phone, open the link, then choose **Share → Add to Home Screen** (Safari) or **⋮ → Add to Home screen** (Chrome) to get a full-screen app icon. Your data stays in that phone's browser storage. Nothing is uploaded, and each person who opens the link gets their own empty copy.

The build uses relative paths (`base: './'` in `vite.config.ts`) and hash routing, so the same `dist/` folder works at any address.

## Where things live

| Path | What |
|---|---|
| `src/config/biteScore.config.ts` | **All bite-score weights and thresholds** |
| `src/lib/biteScore.ts` | Score calculation, explanations and top-window picking |
| `src/api/openMeteo.ts` | Forecast, marine and historical fetches, plus the 1-hour cache |
| `src/adapters/tides.ts` | **Tide adapter (WillyWeather goes here)** |
| `src/lib/moon.ts` | Moon phase calculation (no API needed) |
| `src/lib/storage.ts` | localStorage hooks and keys |
| `src/lib/photos.ts` | Catch photos in IndexedDB, resized to 1024 px |
| `src/seed.ts` | Seed spots and the default tackle checklist |
| `src/pages/*` | Screens |

## How the bite score works

Each hour gets a score from 0 to 1 on four factors. Each score is multiplied by that factor's weight, and the total is scaled to 0–100:

| Factor | Default weight | Full marks when… |
|---|---|---|
| Low light | 35 | within 90 min of sunrise or sunset (tapers to 0 over the next 60 min) |
| Wind | 25 | under 20 km/h (tapers to 0 at 35 km/h) |
| Pressure | 25 | falling over the last 3 h. Stable (within ±1 hPa) scores 80%. Rising scores less. |
| Rain | 15 | under 1 mm/h. 1–4 mm/h scores 50%. 4 mm/h or more scores 0. |

You can change all of these numbers in `src/config/biteScore.config.ts`.

The **top windows** come from a greedy pick. The app takes the best hour of the day and extends the window into neighbouring hours that score within 8 points of it, up to 3 hours long. The next window must be at least an hour away. Each window lists the points it got for every factor and a one-line summary such as "Good because of low light around dawn/dusk and light winds."

## Data & privacy

- Everything is stored in your browser: spots, catches and trips in `localStorage`, photos in IndexedDB. Clearing site data deletes it, and nothing is backed up to a server.
- Each forecast is cached for an hour and reused when you're offline. The app tells you when it is showing a saved forecast.
- When you save a catch, the app takes the conditions from the cached forecast if it covers that hour. Otherwise it asks Open-Meteo for that date: the forecast API for roughly the last 3 months, and the historical archive for older catches (archive data has no waves). If you're offline when you save, the catch is still saved and marked "Conditions not attached".
- Forecast times are always in Australia/Melbourne time.
- Waves are skipped for **river** spots, because the Marine API snaps to the nearest sea grid cell and would show bay swell for a river. The grid is coarse (about 5 km), so treat wave heights for bay piers as a guide only.
- Open-Meteo's free tier is for non-commercial use and has a daily request limit. The 1-hour cache keeps a single user well under it.

## Adding tides (WillyWeather)

Open-Meteo doesn't provide tides, so the app has a clearly marked adapter in **`src/adapters/tides.ts`**. Until it is wired up, the Conditions screen shows "Tides: Not configured".

1. Get a WillyWeather API key: <https://www.willyweather.com.au/info/api.html>.
2. **Don't put the key in the front-end bundle.** Deploy a small proxy, such as a Cloudflare Worker or a Netlify/Vercel function, that forwards `/search.json` and `/locations/...` to `https://api.willyweather.com.au/v2/<KEY>/...`.
3. Create `.env.local`:
   ```
   VITE_TIDE_PROXY_URL=https://your-proxy.example.com
   ```
   `activeTideProvider` switches to `WillyWeatherTideProvider` automatically. Check that the response mapping in `getTides()` matches what your account's API returns.
4. Optional: to include tides in the bite score, give `weights.tide` a value in the config and add a tide factor in `src/lib/biteScore.ts`. A tide-movement factor (for example, full marks in the 2 hours either side of a tide change) fits the existing pattern.

To use another tide source, implement the `TideProvider` interface.

## Rules

The app deliberately stores **no size or bag limits**, because they change. The Rules tab links to the official [VFA Recreational Fishing Guide](https://vfa.vic.gov.au/recreational-fishing/recreational-fishing-guide). Always check it before you keep a fish.

## Credits

Weather and marine data: [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0).
