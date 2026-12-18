/**
 * "Best times this week": run the bite score over the 7-day forecast for each
 * saved spot, pick the best window per spot per day, and flag days that look
 * unsafe or not worth it (wind, gusts, swell, heavy rain).
 *
 * Thresholds live in WEEK_CONFIG. Unsafe hours never make a "best" window.
 */
import type { Forecast, HourConditions, Spot } from '../types';
import { scoreAll, topWindows, type BiteWindow, type HourScore } from './biteScore';
import { formatTime, localToMs } from './time';
import { getExposure } from './exposure';

export const WEEK_CONFIG = {
  /** Only look at hours people actually fish (local time, inclusive start, exclusive end). */
  fromHour: 4,
  toHour: 23,
  wind: { toughKmh: 30, unsafeKmh: 40 },
  gust: { toughKmh: 45, unsafeKmh: 60 },
  /** Wave height (m) at coastal spots. Rivers have no wave data. */
  wave: { toughM: 1.5, unsafeM: 2.5 },
  rain: { heavyDayMm: 15, heavyHourMm: 4 },
};

export type Level = 'unsafe' | 'tough';

export interface Warning {
  level: Level;
  text: string;
}

export interface SpotDay {
  spot: Spot;
  date: string;
  window: BiteWindow | null;
  warnings: Warning[];
}

export interface DayPlan {
  date: string;
  /** Best window that day across all spots (never in unsafe conditions). */
  best: SpotDay | null;
  spots: SpotDay[];
}

export interface WeekPlan {
  days: DayPlan[];
  /** The single best window of the week. */
  top: SpotDay | null;
}

const hourOf = (t: string) => Number(t.slice(11, 13));

function isUnsafe(h: HourConditions): boolean {
  const c = WEEK_CONFIG;
  return (
    (h.windKmh ?? 0) >= c.wind.unsafeKmh || (h.windGustKmh ?? 0) >= c.gust.unsafeKmh || (h.waveHeightM ?? 0) >= c.wave.unsafeM
  );
}

/** Warnings for one spot on one day, from the fishing hours still ahead, with when they apply. */
export function dayWarnings(hours: HourConditions[]): Warning[] {
  const c = WEEK_CONFIG;
  if (!hours.length) return [];
  const num = (h: HourConditions, k: keyof HourConditions) => (typeof h[k] === 'number' ? (h[k] as number) : 0);
  const max = (hs: HourConditions[], k: keyof HourConditions) => Math.max(...hs.map((h) => num(h, k)));
  /** "2–6pm" for the hours that match (first to last). */
  const when = (hs: HourConditions[]) => (hs.length && hs[0].time.length >= 13 ? ` ${windowLabel({ start: hs[0].time, end: hs[hs.length - 1].time })}` : '');
  const out: Warning[] = [];

  const windUnsafe = hours.filter((h) => num(h, 'windKmh') >= c.wind.unsafeKmh || num(h, 'windGustKmh') >= c.gust.unsafeKmh);
  const windTough = hours.filter((h) => num(h, 'windKmh') >= c.wind.toughKmh || num(h, 'windGustKmh') >= c.gust.toughKmh);
  if (windUnsafe.length) {
    out.push({ level: 'unsafe', text: `Dangerous wind${when(windUnsafe)}: ${Math.round(max(windUnsafe, 'windKmh'))} km/h, gusts to ${Math.round(max(windUnsafe, 'windGustKmh'))}` });
  } else if (windTough.length) {
    out.push({ level: 'tough', text: `Strong wind${when(windTough)}: ${Math.round(max(windTough, 'windKmh'))} km/h, gusts to ${Math.round(max(windTough, 'windGustKmh'))}` });
  }

  const waveUnsafe = hours.filter((h) => num(h, 'waveHeightM') >= c.wave.unsafeM);
  const waveTough = hours.filter((h) => num(h, 'waveHeightM') >= c.wave.toughM);
  if (waveUnsafe.length) out.push({ level: 'unsafe', text: `Big swell${when(waveUnsafe)}: waves to ${max(waveUnsafe, 'waveHeightM').toFixed(1)} m. Stay off rocks and exposed piers` });
  else if (waveTough.length) out.push({ level: 'tough', text: `Rough water${when(waveTough)}: waves to ${max(waveTough, 'waveHeightM').toFixed(1)} m` });

  const rainDay = hours.reduce((t, h) => t + num(h, 'precipMm'), 0);
  const rainy = hours.filter((h) => num(h, 'precipMm') >= 1);
  if (rainDay >= c.rain.heavyDayMm || max(hours, 'precipMm') >= c.rain.heavyHourMm) {
    out.push({ level: 'tough', text: `Heavy rain${when(rainy)}: ${Math.round(rainDay)} mm` });
  }
  return out;
}

/** "6–9am", "5–8pm", "11am–2pm". `end` is the last hour of the window (inclusive). */
export function windowLabel(w: Pick<BiteWindow, 'start' | 'end'>): string {
  const endMs = localToMs(w.end) + 3600_000;
  const d = new Date(endMs);
  const end = `${w.end.slice(0, 11)}${String(d.getUTCHours()).padStart(2, '0')}:00`;
  const a = formatTime(w.start);
  const b = formatTime(end);
  const sameHalf = a.slice(-2) === b.slice(-2);
  return sameHalf ? `${a.slice(0, -2)}–${b}` : `${a}–${b}`;
}

export function spotWeek(spot: Spot, forecast: Forecast, now: string): SpotDay[] {
  const scores = scoreAll(forecast.hours, forecast.days, undefined, forecast.tides, { exposure: getExposure(spot), spotType: spot.type });
  const byDate = new Map<string, Array<{ h: HourConditions; s: HourScore }>>();
  forecast.hours.forEach((h, i) => {
    const hr = hourOf(h.time);
    if (hr < WEEK_CONFIG.fromHour || hr >= WEEK_CONFIG.toHour) return;
    if (h.time.slice(0, 13) < now.slice(0, 13)) return; // already gone
    const d = h.time.slice(0, 10);
    byDate.set(d, [...(byDate.get(d) ?? []), { h, s: scores[i] }]);
  });
  return [...byDate.entries()].map(([date, rows]) => {
    // Unsafe hours score zero so they can't be picked.
    const dayScores = rows.map(({ h, s }) => (isUnsafe(h) ? { ...s, score: 0 } : s));
    // topWindows lists the day's windows by start time; take the strongest.
    const best = topWindows(dayScores).sort((a, b) => b.peak.score - a.peak.score || b.avg - a.avg)[0] ?? null;
    return {
      spot,
      date,
      window: best && best.avg > 0 ? best : null,
      warnings: dayWarnings(rows.map((r) => r.h)),
    };
  });
}

export function planWeek(items: Array<{ spot: Spot; forecast: Forecast }>, now: string): WeekPlan {
  const all = items.flatMap(({ spot, forecast }) => spotWeek(spot, forecast, now));
  const dates = [...new Set(all.map((d) => d.date))].sort();
  const rank = (d: SpotDay) => (d.window ? d.window.avg * 1000 + d.window.peak.score : -1);
  const days: DayPlan[] = dates.map((date) => {
    const spots = all.filter((d) => d.date === date).sort((a, b) => rank(b) - rank(a));
    const best = spots.find((s) => s.window && !s.warnings.some((w) => w.level === 'unsafe')) ?? spots.find((s) => s.window) ?? null;
    return { date, best, spots };
  });
  const top = days
    .map((d) => d.best)
    .filter((b): b is SpotDay => !!b && !b.warnings.some((w) => w.level === 'unsafe'))
    .sort((a, b) => rank(b) - rank(a))[0] ?? null;
  return { days, top };
}
