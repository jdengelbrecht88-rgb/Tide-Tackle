/**
 * The "when and how" of a catch, saved with it so patterns show up later:
 * tide stage, moon, and time of day relative to sunrise and sunset.
 * (Wind, pressure, waves and water temperature are in CatchEntry.conditions.)
 */
import type { CatchContext, DayAstro, TideEvent, TideStage, TimeOfDay } from '../types';
import { moonPhase } from './moon';
import { localToMs } from './time';

/** Within this many minutes of a high or low counts as "around" it. */
export const TURN_WINDOW_MIN = 45;
/** Within this many minutes of sunrise/sunset counts as dawn/dusk. */
export const LOW_LIGHT_MIN = 60;

export function tideStage(dateTime: string, tides: TideEvent[]): TideStage | null {
  if (!tides.length) return null;
  const t = localToMs(dateTime);
  const sorted = [...tides].sort((a, b) => a.time.localeCompare(b.time));
  let prev: TideEvent | null = null;
  let next: TideEvent | null = null;
  for (const e of sorted) {
    if (localToMs(e.time) <= t) prev = e;
    else {
      next = e;
      break;
    }
  }
  const near = [prev, next]
    .filter((e): e is TideEvent => !!e)
    .map((e) => ({ e, d: Math.abs(localToMs(e.time) - t) / 60_000 }))
    .sort((a, b) => a.d - b.d)[0];
  // Only trust it between known turns (or close to one).
  if (!near || (!(prev && next) && near.d > 7 * 60)) return null;
  if (near.d <= TURN_WINDOW_MIN) return near.e.type === 'high' ? 'high' : 'low';
  if (next) return next.type === 'high' ? 'rising' : 'falling';
  return prev!.type === 'high' ? 'falling' : 'rising';
}

export function timeOfDay(dateTime: string, astro?: DayAstro | null): TimeOfDay {
  if (!astro) {
    // No sunrise/sunset: a rough guess by the clock.
    const h = Number(dateTime.slice(11, 13));
    if (h < 5 || h >= 21) return 'night';
    if (h < 8) return 'dawn';
    if (h < 12) return 'morning';
    if (h < 17) return 'afternoon';
    return 'dusk';
  }
  const t = localToMs(dateTime);
  const rise = localToMs(astro.sunrise);
  const set = localToMs(astro.sunset);
  const win = LOW_LIGHT_MIN * 60_000;
  if (Math.abs(t - rise) <= win) return 'dawn';
  if (Math.abs(t - set) <= win) return 'dusk';
  if (t < rise || t > set) return 'night';
  return Number(dateTime.slice(11, 13)) < 12 ? 'morning' : 'afternoon';
}

/** Moon phase at a Melbourne local time (AEST/AEDT ~ UTC+10/11; a day's accuracy is plenty). */
export function moonAt(dateTime: string) {
  return moonPhase(new Date(localToMs(dateTime) - 10 * 3600_000));
}

export function buildContext(dateTime: string, tides: TideEvent[], astro?: DayAstro | null): CatchContext {
  const moon = moonAt(dateTime);
  return {
    tide: tideStage(dateTime, tides),
    moon: moon.name,
    moonIllumination: Math.round(moon.illumination * 100) / 100,
    timeOfDay: timeOfDay(dateTime, astro),
    sunrise: astro?.sunrise ?? null,
    sunset: astro?.sunset ?? null,
  };
}

export const TIDE_LABEL: Record<TideStage, string> = {
  rising: 'Rising tide',
  falling: 'Falling tide',
  high: 'Around high tide',
  low: 'Around low tide',
};

export const TIME_LABEL: Record<TimeOfDay, string> = {
  dawn: 'Dawn',
  morning: 'Morning',
  afternoon: 'Afternoon',
  dusk: 'Dusk',
  night: 'Night',
};
