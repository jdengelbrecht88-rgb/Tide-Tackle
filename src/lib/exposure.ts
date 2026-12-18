/**
 * WIND SHELTER, worked out automatically from a spot's location.
 *
 * Open-Meteo's elevation lookup (Copernicus 90 m terrain model) reports the
 * sea as 0 m. For each of 16 compass directions we check points 0.4, 1, 2
 * and 4 km out: the run of open water before the first land tells us how
 * exposed the spot is to wind from that side. Wind blowing off the land
 * leaves the water at the spot calm, so it counts for less in the bite score.
 *
 * One request per spot, saved on the phone (not synced: each phone works it
 * out once). Rivers are skipped: 90 m terrain can't see a narrow river, so
 * they keep the plain wind score. If a spot shows no water in any direction
 * (an inland lake, or bad data), we don't guess: plain wind score.
 */
import { useSyncExternalStore } from 'react';
import type { Spot } from '../types';

export const RING_KM = [0.4, 1, 2, 4];
export const DIRECTIONS = 16;
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export interface Exposure {
  /** 0 (land right there) to 1 (open water past 4 km), per direction, N first, clockwise. */
  dirs: number[];
  lat: number;
  lon: number;
}

// ------------------------------------------------------------ pure parts

/** The points to look up: for each direction, each ring (direction-major). */
export function samplePoints(lat: number, lon: number): Array<{ lat: number; lon: number }> {
  const out: Array<{ lat: number; lon: number }> = [];
  const kmPerDegLon = 111.32 * Math.cos((lat * Math.PI) / 180);
  for (let d = 0; d < DIRECTIONS; d++) {
    const b = (d * 2 * Math.PI) / DIRECTIONS;
    for (const r of RING_KM) {
      out.push({
        lat: round5(lat + (r / 110.57) * Math.cos(b)),
        lon: round5(lon + (r / kmPerDegLon) * Math.sin(b)),
      });
    }
  }
  return out;
}

/** Turn the looked-up elevations into exposure per direction, or null if no water anywhere. */
export function exposureFromElevations(elevations: Array<number | null>): number[] | null {
  if (elevations.length !== DIRECTIONS * RING_KM.length) return null;
  const dirs: number[] = [];
  for (let d = 0; d < DIRECTIONS; d++) {
    let water = 0;
    for (let r = 0; r < RING_KM.length; r++) {
      const e = elevations[d * RING_KM.length + r];
      if (e == null || e > 0) break; // first land (or no data) stops the run
      water++;
    }
    dirs.push(water / RING_KM.length);
  }
  return dirs.some((x) => x > 0) ? dirs : null;
}

/** How exposed the spot is to wind coming FROM this direction (0–1), smoothed across neighbours. */
export function exposureFor(dirs: number[], windFromDeg: number): number {
  const pos = ((((windFromDeg % 360) + 360) % 360) / 360) * DIRECTIONS;
  const at = (i: number) => dirs[((i % DIRECTIONS) + DIRECTIONS) % DIRECTIONS];
  const lo = Math.floor(pos);
  const t = pos - lo;
  const centre = at(lo) * (1 - t) + at(lo + 1) * t;
  const left = at(lo - 1) * (1 - t) + at(lo) * t;
  const right = at(lo + 1) * (1 - t) + at(lo + 2) * t;
  return 0.25 * left + 0.5 * centre + 0.25 * right;
}

/** "S to NW", "SE to NNW", or "all round". Lists the directions with open water nearby. */
export function describeOpenWater(dirs: number[]): string {
  const open = dirs.map((x) => x >= 0.5);
  if (open.every(Boolean)) return 'all round';
  if (!open.some(Boolean)) return '';
  // Find runs of open directions, wrapping around north.
  const start = open.findIndex((o, i) => o && !open[(i + DIRECTIONS - 1) % DIRECTIONS]);
  const runs: string[] = [];
  let i = start;
  let seen = 0;
  while (seen < DIRECTIONS) {
    if (!open[i]) {
      i = (i + 1) % DIRECTIONS;
      seen++;
      continue;
    }
    const first = i;
    let len = 0;
    while (open[i] && seen < DIRECTIONS) {
      i = (i + 1) % DIRECTIONS;
      seen++;
      len++;
    }
    const last = (first + len - 1) % DIRECTIONS;
    runs.push(len === 1 ? COMPASS[first] : `${COMPASS[first]} to ${COMPASS[last]}`);
  }
  return runs.join(', ');
}

const round5 = (n: number) => Math.round(n * 1e5) / 1e5;

// ------------------------------------------------------------ cache + lookup

const KEY = (id: string) => `tt.exposure.v1.${id}`;
const FAIL_KEY = (id: string) => `tt.exposure.fail.${id}`;
const RETRY_AFTER_MS = 6 * 3600_000;
const SPACING_MS = 1500;

let version = 0;
const listeners = new Set<() => void>();
const bump = () => {
  version++;
  listeners.forEach((l) => l());
};

/** Re-render when a spot's shelter has just been worked out. */
export function useExposureVersion(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => version,
  );
}

function sameSpot(e: Exposure, s: Pick<Spot, 'lat' | 'lon'>) {
  return Math.abs(e.lat - s.lat) < 1e-4 && Math.abs(e.lon - s.lon) < 1e-4;
}

/** Saved shelter for a spot, or null (river, not worked out yet, or moved since). */
export function getExposure(spot: Pick<Spot, 'id' | 'lat' | 'lon' | 'type'> | null | undefined): Exposure | null {
  if (!spot || spot.type === 'river') return null;
  try {
    const raw = localStorage.getItem(KEY(spot.id));
    if (!raw) return null;
    const e = JSON.parse(raw) as Exposure | { none: true; lat: number; lon: number };
    if (!sameSpot(e as Exposure, spot)) return null;
    return 'none' in e ? null : (e as Exposure);
  } catch {
    return null;
  }
}

function needsLookup(spot: Spot): boolean {
  if (spot.type === 'river') return false;
  const raw = localStorage.getItem(KEY(spot.id));
  if (raw) {
    try {
      if (sameSpot(JSON.parse(raw) as Exposure, spot)) return false;
    } catch {
      /* look it up again */
    }
  }
  const failed = Number(localStorage.getItem(FAIL_KEY(spot.id)) ?? 0);
  return Date.now() - failed > RETRY_AFTER_MS;
}

async function lookup(spot: Spot): Promise<void> {
  const pts = samplePoints(spot.lat, spot.lon);
  const url =
    'https://api.open-meteo.com/v1/elevation' +
    `?latitude=${pts.map((p) => p.lat).join(',')}&longitude=${pts.map((p) => p.lon).join(',')}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`elevation ${res.status}`);
  const body = (await res.json()) as { elevation?: Array<number | null> };
  const dirs = exposureFromElevations(body.elevation ?? []);
  const saved = dirs ? { dirs, lat: spot.lat, lon: spot.lon } : { none: true, lat: spot.lat, lon: spot.lon };
  localStorage.setItem(KEY(spot.id), JSON.stringify(saved));
  localStorage.removeItem(FAIL_KEY(spot.id));
}

let running = false;
const queued = new Map<string, Spot>();

/** Work out shelter for any spots that don't have it yet, one at a time, in the background. */
export function ensureExposures(spots: Spot[]): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  for (const s of spots) if (needsLookup(s)) queued.set(s.id, s);
  if (running || queued.size === 0) return;
  running = true;
  void (async () => {
    while (queued.size) {
      const [id, spot] = queued.entries().next().value as [string, Spot];
      queued.delete(id);
      try {
        await lookup(spot);
        bump();
      } catch {
        localStorage.setItem(FAIL_KEY(id), String(Date.now()));
      }
      if (queued.size) await new Promise((r) => setTimeout(r, SPACING_MS));
    }
    running = false;
  })();
}
