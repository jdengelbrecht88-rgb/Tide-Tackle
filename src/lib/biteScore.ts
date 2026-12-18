import { BITE_CONFIG, type BiteConfig } from '../config/biteScore.config';
import type { DayAstro, HourConditions, TideEvent } from '../types';
import { compass, localToMs, minutesBetween, formatTime } from './time';
import { exposureFor, type Exposure } from './exposure';
import { moonPhase } from './moon';
import type { SpotType } from '../types';

export interface FactorResult {
  key: 'lowLight' | 'wind' | 'pressure' | 'rain' | 'tide' | 'swell' | 'runoff';
  value: number; // 0..1
  points: number; // value * weight
  maxPoints: number;
  text: string; // plain English
}

export interface HourScore {
  time: string;
  score: number; // 0..100
  factors: FactorResult[];
  missing: string[];
}

export interface BiteWindow {
  start: string; // first hour
  end: string; // last hour (inclusive)
  peak: HourScore;
  avg: number;
  summary: string;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function lowLightFactor(time: string, astro: DayAstro | undefined, cfg: BiteConfig = BITE_CONFIG) {
  if (!astro) return { value: 0, text: 'Sunrise/sunset unknown for this day.' };
  const toRise = Math.abs(minutesBetween(time, astro.sunrise));
  const toSet = Math.abs(minutesBetween(time, astro.sunset));
  const nearest = Math.min(toRise, toSet);
  const which = toRise <= toSet ? 'sunrise' : 'sunset';
  const at = which === 'sunrise' ? astro.sunrise : astro.sunset;
  const { fullWithinMin, taperMin } = cfg.lowLight;
  if (nearest <= fullWithinMin) {
    return { value: 1, text: `Low light: within ${Math.round(nearest)} min of ${which} (${formatTime(at)}) — prime feeding time.` };
  }
  const value = clamp01(1 - (nearest - fullWithinMin) / taperMin);
  if (value > 0) {
    return { value, text: `Getting close to ${which} (${formatTime(at)}, ${Math.round(nearest)} min away) — some low-light benefit.` };
  }
  const daytime = time > astro.sunrise && time < astro.sunset;
  const hrs = Math.round(((fullWithinMin + taperMin) / 60) * 10) / 10;
  return daytime
    ? { value: 0, text: `Bright daylight: more than ${hrs} h from sunrise or sunset.` }
    : { value: 0, text: `Full dark: more than ${hrs} h from sunrise or sunset (some species still bite at night).` };
}

/** How sheltered the spot is from this hour's wind: 0 = wind off the land, 1 = across open water. */
export interface Shelter {
  exposure: number;
  /** Where the wind is coming from, e.g. "SW". */
  from: string;
}

export function windFactor(windKmh: number | null, cfg: BiteConfig = BITE_CONFIG, shelter?: Shelter | null) {
  if (windKmh == null) return { value: 0.5, text: 'Wind data unavailable — counted as average.' };
  const { idealBelowKmh, zeroAtKmh } = cfg.wind;
  const w = Math.round(windKmh);
  // Sheltered: wind off the land leaves the water calm, so it counts for less.
  const felt = shelter ? windKmh * (cfg.wind.offshoreFactor + (1 - cfg.wind.offshoreFactor) * shelter.exposure) : windKmh;
  const where = !shelter
    ? ''
    : shelter.exposure < 0.35
      ? ` ${shelter.from}, off the land here: sheltered, feels like ${Math.round(felt)}`
      : shelter.exposure < 0.75
        ? ` ${shelter.from}, partly sheltered here: feels like ${Math.round(felt)}`
        : ` ${shelter.from}, across open water: exposed`;
  if (felt < idealBelowKmh) return { value: 1, text: `Wind ${w} km/h${where} — easy to fish.` };
  const value = clamp01(1 - (felt - idealBelowKmh) / (zeroAtKmh - idealBelowKmh));
  if (value > 0) return { value, text: `Wind ${w} km/h${where} — getting choppy, harder to feel bites.` };
  return { value: 0, text: `Wind ${w} km/h${where} — too windy to fish comfortably.` };
}

export function pressureFactor(hours: HourConditions[], index: number, cfg: BiteConfig = BITE_CONFIG) {
  const { trendHours, stableBandHpa, stableScore, zeroAtRiseHpa } = cfg.pressure;
  const now = hours[index]?.pressureHpa;
  const back = hours[Math.max(0, index - trendHours)]?.pressureHpa;
  if (now == null || back == null || index === 0) {
    return { value: stableScore, text: 'Pressure trend unknown — treated as stable.' };
  }
  const delta = now - back;
  const d = Math.abs(delta).toFixed(1);
  if (delta <= -stableBandHpa) {
    return { value: 1, text: `Pressure falling (${d} hPa down over ${trendHours} h) — fish often feed ahead of a change.` };
  }
  if (Math.abs(delta) < stableBandHpa) {
    return { value: stableScore, text: `Pressure stable at ${Math.round(now)} hPa — steady conditions.` };
  }
  const value = clamp01(stableScore * (1 - (delta - stableBandHpa) / (zeroAtRiseHpa - stableBandHpa)));
  return { value, text: `Pressure rising (${d} hPa up over ${trendHours} h) — bites often slow after a front.` };
}

export function rainFactor(mm: number | null, cfg: BiteConfig = BITE_CONFIG) {
  if (mm == null) return { value: 1, text: 'Rain data unavailable — assumed dry.' };
  const { heavyMmPerHour, moderateMmPerHour, moderateScore } = cfg.rain;
  if (mm >= heavyMmPerHour) return { value: 0, text: `Heavy rain (${mm.toFixed(1)} mm/h) — miserable and murky.` };
  if (mm >= moderateMmPerHour) return { value: moderateScore, text: `Steady rain (${mm.toFixed(1)} mm/h) — fishable with a jacket.` };
  if (mm > 0) return { value: 1, text: `Light drizzle (${mm.toFixed(1)} mm/h) — no problem.` };
  return { value: 1, text: 'No rain forecast.' };
}

/**
 * Tide movement: fish usually feed when water is running and go quiet at
 * slack water around the turn. Returns null when there are no tide times.
 */
export function tideFactor(time: string, tides: TideEvent[], cfg: BiteConfig = BITE_CONFIG) {
  if (tides.length === 0) return null;
  const t = localToMs(time) + 30 * 60_000; // middle of the hour
  let nearest: TideEvent | null = null;
  let best = Infinity;
  let next: TideEvent | null = null;
  for (const e of tides) {
    const d = Math.abs(localToMs(e.time) - t) / 60_000;
    if (d < best) {
      best = d;
      nearest = e;
    }
    if (!next && localToMs(e.time) > t) next = e;
  }
  // Only trust it inside the period we have tide times for.
  if (!nearest || best > 8 * 60) return null;
  const word = (e: TideEvent) => (e.type === 'high' ? 'high' : 'low');
  if (best <= cfg.tide.slackWithinMin) {
    return {
      value: cfg.tide.slackScore,
      text: `Slack water: ${Math.round(best)} min from ${word(nearest)} tide (${formatTime(nearest.time)}) — fish often go quiet at the turn.`,
    };
  }
  const dir = next ? (next.type === 'high' ? 'Rising' : 'Falling') : 'Moving';
  const to = next ? ` towards ${word(next)} at ${formatTime(next.time)}` : '';
  // Strength: spring tides (around new and full moon) run hardest.
  const spring = springIndex(t, cfg);
  const value = cfg.tide.neapScore + (1 - cfg.tide.neapScore) * spring;
  const prev = [...tides].reverse().find((e) => localToMs(e.time) <= t);
  const range = prev && next ? ` (${Math.abs(next.heightM - prev.heightM).toFixed(1)} m range)` : '';
  const size =
    spring >= 0.7
      ? `big spring tide${range}, strong current stirs up food`
      : spring <= 0.3
        ? `small neap tide${range}, gentle current`
        : `medium tide${range}, steady current`;
  return { value, text: `${dir} tide${to} — ${size}.` };
}

/**
 * 1 at the biggest spring tides (a day or two after new and full moon), 0 at
 * the smallest neaps (around the quarter moons).
 */
export function springIndex(ms: number, cfg: BiteConfig = BITE_CONFIG): number {
  // moonPhase works in UTC; ms here is Melbourne wall-clock as if UTC, so take off ~10 h.
  const age = moonPhase(new Date(ms - 10 * 3600_000 - cfg.tide.springLagDays * 86400_000)).fraction;
  return (1 + Math.cos(4 * Math.PI * age)) / 2;
}

/** Waves, judged by spot type: beaches like some, piers and jetties don't. */
export function swellFactor(waveM: number | null | undefined, spotType: SpotType | null | undefined, cfg: BiteConfig = BITE_CONFIG) {
  if (waveM == null || (spotType !== 'beach' && spotType !== 'pier')) return null;
  const c = cfg.swell;
  const m = waveM.toFixed(1);
  if (spotType === 'beach') {
    if (waveM < c.beachIdealMinM) return { value: c.beachFlatScore, text: `Waves ${m} m — flat; fish hold off the beach with little wash.` };
    if (waveM <= c.beachIdealMaxM) return { value: 1, text: `Waves ${m} m — some wash stirs up the gutters on a beach.` };
    const value = clamp01(1 - (waveM - c.beachIdealMaxM) / (c.beachZeroAtM - c.beachIdealMaxM));
    return { value, text: value > 0 ? `Waves ${m} m — big surf, hard to hold bottom.` : `Waves ${m} m — too rough for the beach.` };
  }
  if (waveM < c.pierIdealBelowM) return { value: 1, text: `Waves ${m} m — calm enough off the pier.` };
  const value = clamp01(1 - (waveM - c.pierIdealBelowM) / (c.pierZeroAtM - c.pierIdealBelowM));
  return { value, text: value > 0 ? `Waves ${m} m — choppy around the pier, harder to fish.` : `Waves ${m} m — too rough off the pier.` };
}

/** River spots: rain over the last three days. Some fresh run-off fires fish up; floods don't. */
export function runoffFactor(rain72hMm: number | null | undefined, spotType: SpotType | null | undefined, cfg: BiteConfig = BITE_CONFIG) {
  if (spotType !== 'river' || rain72hMm == null) return null;
  const c = cfg.runoff;
  const mm = Math.round(rain72hMm);
  if (rain72hMm < c.freshFromMm) return { value: c.settledScore, text: `${mm} mm of rain in the last 3 days — settled, clear water.` };
  if (rain72hMm <= c.freshToMm) return { value: 1, text: `${mm} mm of rain in the last 3 days — fresh run-off often brings bream and perch on.` };
  if (rain72hMm < c.floodMm) return { value: c.murkyScore, text: `${mm} mm of rain in the last 3 days — lots of fresh water, murky.` };
  return { value: c.floodScore, text: `${mm} mm of rain in the last 3 days — flooding, dirty water and debris.` };
}

/** What the score needs to know about the spot itself. */
export interface SpotScoring {
  /** Wind shelter, worked out from the location (lib/exposure.ts). */
  exposure?: Exposure | null;
  spotType?: SpotType | null;
}

export function scoreHour(
  hours: HourConditions[],
  index: number,
  astroByDate: Map<string, DayAstro>,
  cfg: BiteConfig = BITE_CONFIG,
  tides: TideEvent[] = [],
  opts: SpotScoring = {},
): HourScore {
  const h = hours[index];
  const { exposure, spotType } = opts;
  const shelter = exposure && h.windDirDeg != null ? { exposure: exposureFor(exposure.dirs, h.windDirDeg), from: compass(h.windDirDeg) } : null;
  const w = cfg.weights;
  const parts: Array<[FactorResult['key'], { value: number; text: string }, number]> = [
    ['lowLight', lowLightFactor(h.time, astroByDate.get(h.time.slice(0, 10)), cfg), w.lowLight],
    ['wind', windFactor(h.windKmh, cfg, shelter), w.wind],
    ['pressure', pressureFactor(hours, index, cfg), w.pressure],
    ['rain', rainFactor(h.precipMm, cfg), w.rain],
  ];
  const tide = w.tide > 0 ? tideFactor(h.time, tides, cfg) : null;
  if (tide) parts.push(['tide', tide, w.tide]);
  const swell = w.swell > 0 ? swellFactor(h.waveHeightM, spotType, cfg) : null;
  if (swell) parts.push(['swell', swell, w.swell]);
  const runoff = w.runoff > 0 ? runoffFactor(h.rain72hMm, spotType, cfg) : null;
  if (runoff) parts.push(['runoff', runoff, w.runoff]);
  const factors: FactorResult[] = parts.map(([key, r, weight]) => ({
    key,
    value: r.value,
    points: r.value * weight,
    maxPoints: weight,
    text: r.text,
  }));
  // Normalise over the weights we could actually score: with no tide data
  // (rivers, or no tide source) the tide weight simply doesn't count.
  const scoredWeight = factors.reduce((s, f) => s + f.maxPoints, 0);
  const raw = factors.reduce((s, f) => s + f.points, 0);
  const score = scoredWeight > 0 ? Math.round((raw / scoredWeight) * 100) : 0;
  const missing: string[] = [];
  if (h.windKmh == null) missing.push('wind');
  if (h.pressureHpa == null) missing.push('pressure');
  return { time: h.time, score, factors, missing };
}

export function scoreAll(
  hours: HourConditions[],
  days: DayAstro[],
  cfg: BiteConfig = BITE_CONFIG,
  tides: TideEvent[] = [],
  opts: SpotScoring = {},
): HourScore[] {
  const astro = new Map(days.map((d) => [d.date, d]));
  const sorted = [...tides].sort((a, b) => a.time.localeCompare(b.time));
  return hours.map((_, i) => scoreHour(hours, i, astro, cfg, sorted, opts));
}

/** Rating label for a score. */
export function rating(score: number): { label: string; tone: 'great' | 'good' | 'fair' | 'poor' } {
  if (score >= 80) return { label: 'Excellent', tone: 'great' };
  if (score >= 60) return { label: 'Good', tone: 'good' };
  if (score >= 40) return { label: 'Fair', tone: 'fair' };
  return { label: 'Poor', tone: 'poor' };
}

function summarise(peak: HourScore): string {
  const best = [...peak.factors].sort((a, b) => b.value - a.value);
  const good = best.filter((f) => f.value >= 0.8).map((f) => FACTOR_SHORT[f.key].good);
  const bad = best.filter((f) => f.value < 0.5).map((f) => FACTOR_SHORT[f.key].bad);
  let s = good.length ? `Good because of ${joinList(good)}.` : 'No standout factors.';
  if (bad.length) s += ` Held back by ${joinList(bad)}.`;
  return s;
}

const FACTOR_SHORT: Record<FactorResult['key'], { good: string; bad: string }> = {
  lowLight: { good: 'low light around dawn/dusk', bad: 'being well away from dawn or dusk' },
  wind: { good: 'light winds', bad: 'strong wind' },
  pressure: { good: 'a falling or steady barometer', bad: 'rising pressure' },
  rain: { good: 'dry weather', bad: 'rain' },
  tide: { good: 'a running tide', bad: 'slack water at the tide change' },
  swell: { good: 'the right amount of swell', bad: 'rough water' },
  runoff: { good: 'fresh run-off after rain', bad: 'murky flood water' },
};

function joinList(xs: string[]) {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/**
 * Pick the top N non-overlapping windows for one day's hourly scores.
 * Greedy: take the best remaining hour, grow the window to adjacent hours
 * that score within `joinWithinPoints` of the peak, up to `maxHours`.
 */
export function topWindows(dayScores: HourScore[], cfg: BiteConfig = BITE_CONFIG): BiteWindow[] {
  const { perDay, joinWithinPoints, maxHours } = cfg.windows;
  const used = new Set<number>();
  const order = dayScores.map((_, i) => i).sort((a, b) => dayScores[b].score - dayScores[a].score || a - b);
  const windows: BiteWindow[] = [];
  for (const i of order) {
    if (windows.length >= perDay) break;
    if (used.has(i)) continue;
    const peak = dayScores[i];
    let lo = i;
    let hi = i;
    const ok = (j: number) =>
      j >= 0 && j < dayScores.length && !used.has(j) && peak.score - dayScores[j].score <= joinWithinPoints;
    while (hi - lo + 1 < maxHours) {
      const left = ok(lo - 1) ? dayScores[lo - 1].score : -1;
      const right = ok(hi + 1) ? dayScores[hi + 1].score : -1;
      if (left < 0 && right < 0) break;
      if (right >= left) hi++;
      else lo--;
    }
    // Keep a one-hour gap between windows so they're genuinely distinct.
    for (let j = lo - 1; j <= hi + 1; j++) used.add(j);
    const slice = dayScores.slice(lo, hi + 1);
    windows.push({
      start: dayScores[lo].time,
      end: dayScores[hi].time,
      peak,
      avg: Math.round(slice.reduce((s, h) => s + h.score, 0) / slice.length),
      summary: summarise(peak),
    });
  }
  return windows.sort((a, b) => localToMs(a.start) - localToMs(b.start));
}
