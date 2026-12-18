import type { HourConditions, TideEvent } from '../types';
import { localToMs } from './time';

const pad = (n: number) => String(n).padStart(2, '0');

/** Add minutes to a naive local "YYYY-MM-DDTHH:MM" string. */
function addMinutes(t: string, min: number): string {
  const d = new Date(localToMs(t) + min * 60_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/**
 * Highs and lows from an hourly sea-level curve (e.g. Open-Meteo's
 * `sea_level_height_msl`). Each turning point is refined with a parabola
 * through the three surrounding hours, so times land between whole hours
 * (rounded to 5 minutes).
 */
export function deriveTideEvents(hours: HourConditions[]): TideEvent[] {
  const out: TideEvent[] = [];
  for (let i = 1; i < hours.length - 1; i++) {
    const a = hours[i - 1].tideHeightM;
    const b = hours[i].tideHeightM;
    const c = hours[i + 1].tideHeightM;
    if (a == null || b == null || c == null) continue;
    const isHigh = b >= a && b > c;
    const isLow = b <= a && b < c;
    if (!isHigh && !isLow) continue;
    const curve = a - 2 * b + c;
    const offset = curve !== 0 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * curve))) : 0;
    const height = b - ((a - c) * offset) / 4;
    const minutes = Math.round((offset * 60) / 5) * 5;
    out.push({ time: addMinutes(hours[i].time, minutes), type: isHigh ? 'high' : 'low', heightM: Math.round(height * 100) / 100 });
  }
  return out;
}

/** Is the tide rising or falling at this hour? null when there's no curve. */
export function tideDirection(hours: HourConditions[], i: number): 'rising' | 'falling' | null {
  const here = hours[i]?.tideHeightM;
  const next = hours[i + 1]?.tideHeightM ?? null;
  const prev = hours[i - 1]?.tideHeightM ?? null;
  if (here == null) return null;
  if (next != null) return next >= here ? 'rising' : 'falling';
  if (prev != null) return here >= prev ? 'rising' : 'falling';
  return null;
}
