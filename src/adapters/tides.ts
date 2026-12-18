/**
 * ============================================================================
 *  TIDE ADAPTER — plug WillyWeather (or any other tide source) in here.
 * ============================================================================
 *
 * Out of the box `activeTideProvider` is the NullTideProvider. The app then
 * falls back to the free Open-Meteo sea-level curve (see src/lib/tides.ts and
 * fetchForecast), which is a model estimate. A real provider configured here
 * replaces that estimate with official tide times.
 *
 * To enable WillyWeather:
 *   1. Get an API key: https://www.willyweather.com.au/info/api.html
 *   2. DON'T ship the key in the browser bundle. Put a tiny proxy in front of
 *      the API (Cloudflare Worker, Netlify/Vercel function…) that adds the key.
 *      Set VITE_TIDE_PROXY_URL in `.env.local` to that proxy's base URL.
 *   3. Finish `WillyWeatherTideProvider.getTides` below (the request and the
 *      response mapping are sketched) and switch `activeTideProvider`.
 *   4. Tide times feed the tide factor in the bite score automatically.
 *
 * WillyWeather API outline (v2):
 *   GET /v2/{key}/search.json?lat={lat}&lng={lon}&units=distance:km
 *        -> nearest location id
 *   GET /v2/{key}/locations/{id}/weather.json?forecasts=tides&days=7&startDate=YYYY-MM-DD
 *        -> forecasts.tides.days[].entries[] = { dateTime, height, type: 'high'|'low' }
 *   dateTime is local time "YYYY-MM-DD HH:MM:SS".
 */
import type { Spot, TideEvent } from '../types';

export interface TideProvider {
  /** Human-readable source name shown in the UI. */
  readonly name: string;
  /** Return high/low tide events for the next `days` days, times in local Melbourne time "YYYY-MM-DDTHH:MM". */
  getTides(spot: Spot, days: number): Promise<TideEvent[]>;
}

export class NullTideProvider implements TideProvider {
  readonly name = 'none';
  async getTides(): Promise<TideEvent[]> {
    return [];
  }
}

export class WillyWeatherTideProvider implements TideProvider {
  readonly name = 'WillyWeather';
  constructor(private readonly proxyBaseUrl: string) {}

  async getTides(spot: Spot, days: number): Promise<TideEvent[]> {
    // Proxy is expected to forward /search.json and /locations/... to
    // https://api.willyweather.com.au/v2/{API_KEY}/...
    const search = await fetch(
      `${this.proxyBaseUrl}/search.json?lat=${spot.lat}&lng=${spot.lon}&units=distance:km`,
    ).then((r) => r.json());
    const locationId: number | undefined = search?.location?.id;
    if (!locationId) return [];

    const data = await fetch(
      `${this.proxyBaseUrl}/locations/${locationId}/weather.json?forecasts=tides&days=${days}`,
    ).then((r) => r.json());

    type Entry = { dateTime: string; height: number; type: string };
    const out: TideEvent[] = [];
    for (const day of data?.forecasts?.tides?.days ?? []) {
      for (const e of (day.entries ?? []) as Entry[]) {
        out.push({
          time: e.dateTime.replace(' ', 'T').slice(0, 16),
          type: e.type === 'high' ? 'high' : 'low',
          heightM: e.height,
        });
      }
    }
    return out;
  }
}

const proxy = import.meta.env.VITE_TIDE_PROXY_URL as string | undefined;

/** The provider the app uses. Switches to WillyWeather automatically once a proxy URL is set. */
export const activeTideProvider: TideProvider = proxy ? new WillyWeatherTideProvider(proxy) : new NullTideProvider();
