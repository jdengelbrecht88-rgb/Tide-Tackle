import type { CatchContext, DayAstro, Forecast, HourConditions, Spot, TideEvent } from '../types';
import { activeTideProvider } from '../adapters/tides';
import { KEYS, load, save } from '../lib/storage';
import { deriveTideEvents } from '../lib/tides';
import { buildContext } from '../lib/catchContext';
import { localToMs, todayMelbourne } from '../lib/time';

const TZ = 'Australia/Melbourne';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
/** tideSource label for the free modelled curve. */
export const OPEN_METEO_TIDES = 'Open-Meteo (estimate)';

const HOURLY_WEATHER = 'temperature_2m,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl';
const HOURLY_MARINE = 'wave_height,wave_period,sea_level_height_msl,sea_surface_temperature';

interface WeatherResponse {
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    precipitation: (number | null)[];
    wind_speed_10m: (number | null)[];
    wind_direction_10m: (number | null)[];
    wind_gusts_10m: (number | null)[];
    pressure_msl: (number | null)[];
  };
  daily?: { time: string[]; sunrise: string[]; sunset: string[] };
}

interface MarineResponse {
  hourly: {
    time: string[];
    wave_height: (number | null)[];
    wave_period: (number | null)[];
    sea_level_height_msl?: (number | null)[];
    sea_surface_temperature?: (number | null)[];
  };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    let reason = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.reason) reason = body.reason;
    } catch {
      /* ignore */
    }
    throw new Error(reason);
  }
  return res.json() as Promise<T>;
}

function qs(params: Record<string, string | number>): string {
  return new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
}

function merge(w: WeatherResponse, m: MarineResponse | null): HourConditions[] {
  const marineByTime = new Map<string, number>();
  m?.hourly.time.forEach((t, i) => marineByTime.set(t, i));
  return w.hourly.time.map((time, i) => {
    const mi = marineByTime.get(time);
    return {
      time,
      temperatureC: w.hourly.temperature_2m[i],
      windKmh: w.hourly.wind_speed_10m[i],
      windGustKmh: w.hourly.wind_gusts_10m[i],
      windDirDeg: w.hourly.wind_direction_10m[i],
      precipMm: w.hourly.precipitation[i],
      pressureHpa: w.hourly.pressure_msl[i],
      waveHeightM: mi != null && m ? m.hourly.wave_height[mi] : null,
      wavePeriodS: mi != null && m ? m.hourly.wave_period[mi] : null,
      tideHeightM: mi != null && m ? (m.hourly.sea_level_height_msl?.[mi] ?? null) : null,
      seaTempC: mi != null && m ? (m.hourly.sea_surface_temperature?.[mi] ?? null) : null,
    };
  });
}

/**
 * Waves and modelled sea level (our free tide curve) for coastal spots. Rivers are skipped: the Marine API snaps to the
 * nearest sea grid cell, so a river spot would otherwise show bay swell.
 */
async function fetchMarine(spot: Spot, extra: Record<string, string | number>): Promise<MarineResponse | null> {
  if (spot.type === 'river') return null;
  try {
    const m = await getJson<MarineResponse>(
      `${MARINE_URL}?${qs({ latitude: spot.lat, longitude: spot.lon, hourly: HOURLY_MARINE, timezone: TZ, ...extra })}`,
    );
    const has = (xs?: (number | null)[]) => xs?.some((v) => v != null) ?? false;
    return has(m.hourly.wave_height) || has(m.hourly.sea_level_height_msl) ? m : null;
  } catch {
    return null;
  }
}

export async function fetchForecast(spot: Spot): Promise<Forecast> {
  const common = { latitude: spot.lat, longitude: spot.lon, timezone: TZ, forecast_days: 7 };
  const [weather, marine, tides] = await Promise.all([
    getJson<WeatherResponse>(
      `${FORECAST_URL}?${qs({ ...common, hourly: HOURLY_WEATHER, daily: 'sunrise,sunset', wind_speed_unit: 'kmh' })}`,
    ),
    fetchMarine(spot, { forecast_days: 7 }),
    activeTideProvider.getTides(spot, 7).catch((e) => {
      console.warn('Tide provider failed', e);
      return [];
    }),
  ]);
  // River spots: rain over the last 3 days (fresh run-off) needs a look back.
  const rain72 = spot.type === 'river' ? await fetchRain72h(spot).catch(() => null) : null;
  const days: DayAstro[] = (weather.daily?.time ?? []).map((date, i) => ({
    date,
    sunrise: weather.daily!.sunrise[i],
    sunset: weather.daily!.sunset[i],
  }));
  const hours = merge(weather, marine);
  if (rain72) for (const h of hours) h.rain72hMm = rain72.get(h.time) ?? null;
  // A configured provider (e.g. WillyWeather) wins; otherwise fall back to the
  // free Open-Meteo sea-level curve and work out highs and lows from it.
  const useProvider = tides.length > 0;
  const modelled = useProvider ? [] : deriveTideEvents(hours);
  return {
    spotId: spot.id,
    fetchedAt: Date.now(),
    hours,
    days,
    tides: useProvider ? tides : modelled,
    marineAvailable: marine != null,
    tideSource: useProvider ? activeTideProvider.name : modelled.length ? OPEN_METEO_TIDES : null,
  };
}

/** Rain over the 72 hours up to each forecast hour, from 3 days back. */
async function fetchRain72h(spot: Spot): Promise<Map<string, number>> {
  const r = await getJson<{ hourly: { time: string[]; precipitation: (number | null)[] } }>(
    `${FORECAST_URL}?${qs({ latitude: spot.lat, longitude: spot.lon, timezone: TZ, hourly: 'precipitation', past_days: 3, forecast_days: 7 })}`,
  );
  return rolling72(r.hourly.time, r.hourly.precipitation);
}

/** Sum of the previous 72 hourly values (including this hour), from the first full 72 h on. */
export function rolling72(times: string[], mm: (number | null)[]): Map<string, number> {
  const out = new Map<string, number>();
  let sum = 0;
  for (let i = 0; i < times.length; i++) {
    sum += mm[i] ?? 0;
    if (i >= 72) sum -= mm[i - 72] ?? 0;
    if (i >= 71) out.set(times[i], Math.round(sum * 10) / 10);
  }
  return out;
}

/** Cached forecast: returns the cached copy if it's under an hour old, otherwise refetches. Falls back to stale cache offline. */
export async function getForecast(spot: Spot, force = false): Promise<{ forecast: Forecast; stale: boolean }> {
  const key = KEYS.forecastCache(spot.id);
  const cached = load<Forecast | null>(key, null);
  const fresh = cached && cached.spotId === spot.id && Date.now() - cached.fetchedAt < CACHE_TTL_MS;
  if (cached && fresh && !force) return { forecast: cached, stale: false };
  try {
    const forecast = await fetchForecast(spot);
    save(key, forecast);
    return { forecast, stale: false };
  } catch (e) {
    if (cached) return { forecast: cached, stale: true };
    throw e;
  }
}

export function getCachedForecast(spotId: string): Forecast | null {
  return load<Forecast | null>(KEYS.forecastCache(spotId), null);
}

const addDays = (date: string, n: number) => new Date(localToMs(date) + n * 86400000).toISOString().slice(0, 10);

export interface CatchConditions {
  conditions: HourConditions | null;
  context: CatchContext;
}

/**
 * Everything saved with a catch: the weather, waves and water temperature for
 * that hour, plus tide stage, moon and time of day. Uses the cached forecast
 * when it covers the time; otherwise asks Open-Meteo for that date (the
 * forecast API for recent and near-future dates, the archive for older ones,
 * which has no marine data, so no tide stage or water temperature).
 */
export async function getCatchConditions(spot: Spot, dateTime: string): Promise<CatchConditions> {
  const hourKey = dateTime.slice(0, 13) + ':00';
  const date = dateTime.slice(0, 10);
  const cachedForecast = getCachedForecast(spot.id);
  const cached = cachedForecast?.hours.find((h) => h.time === hourKey);
  if (cachedForecast && cached) {
    const astro = cachedForecast.days.find((d) => d.date === date);
    return { conditions: cached, context: buildContext(dateTime, cachedForecast.tides, astro) };
  }

  const daysAgo = (localToMs(todayMelbourne()) - localToMs(date)) / 86400000;
  if (daysAgo < -15) return { conditions: null, context: buildContext(dateTime, [], null) }; // too far ahead
  const archive = daysAgo > 85;
  // A day either side, so tide turns just past midnight still count.
  const range = { start_date: addDays(date, -1), end_date: addDays(date, archive ? 0 : 1) };
  const base = archive ? ARCHIVE_URL : FORECAST_URL;
  const params = { latitude: spot.lat, longitude: spot.lon, timezone: TZ, ...range };
  const [weather, marine] = await Promise.all([
    getJson<WeatherResponse>(`${base}?${qs({ ...params, hourly: HOURLY_WEATHER, daily: 'sunrise,sunset', wind_speed_unit: 'kmh' })}`),
    archive ? Promise.resolve(null) : fetchMarine(spot, range),
  ]);
  const hours = merge(weather, marine);
  const days: DayAstro[] = (weather.daily?.time ?? []).map((d, i) => ({ date: d, sunrise: weather.daily!.sunrise[i], sunset: weather.daily!.sunset[i] }));
  const tides: TideEvent[] = deriveTideEvents(hours);
  return {
    conditions: hours.find((h) => h.time === hourKey) ?? null,
    context: buildContext(dateTime, tides, days.find((d) => d.date === date)),
  };
}
