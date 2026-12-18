/**
 * Personal bests, firsts and yearly summaries from your catch log.
 * Species are grouped the same way as the Tracker (aliases such as "Pinkie"
 * count as Snapper).
 */
import type { CatchEntry, Spot } from '../types';
import { TRACKED_SPECIES } from '../config/species';
import { buildTracker, matchSpecies, type CaughtSpecies } from './tracker';
import { placeName } from './place';

export const speciesOf = (c: CatchEntry) => matchSpecies(c.species, TRACKED_SPECIES) ?? c.species.trim();

/** Every species you've caught, with count, first catch and biggest; most caught first. */
export function personalBests(catches: CatchEntry[]): CaughtSpecies[] {
  const t = buildTracker(catches, TRACKED_SPECIES);
  return [...t.caught, ...t.others].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Your first ever catch of each species, newest first. */
export function firsts(catches: CatchEntry[]): Array<{ species: string; first: CatchEntry }> {
  return personalBests(catches)
    .map((s) => ({ species: s.name, first: s.first }))
    .sort((a, b) => b.first.dateTime.localeCompare(a.first.dateTime));
}

export function yearsWithCatches(catches: CatchEntry[]): number[] {
  return [...new Set(catches.map((c) => Number(c.dateTime.slice(0, 4))))].sort((a, b) => b - a);
}

export interface Ranked {
  name: string;
  count: number;
}

export interface YearSummary {
  year: number;
  catches: number;
  daysFished: number;
  species: Ranked[]; // most caught first
  /** Species caught for the first time ever this year. */
  newSpecies: Array<{ species: string; first: CatchEntry }>;
  longest: CatchEntry | null;
  heaviest: CatchEntry | null;
  byMonth: number[]; // 12 counts
  bestMonth: number | null; // 0..11
  topSpots: Ranked[];
  topBaits: Ranked[];
  /** Your best single day: the date with the most catches. */
  bestDay: { date: string; count: number } | null;
}

function rank(values: string[]): Ranked[] {
  const m = new Map<string, Ranked>();
  for (const v of values) {
    const key = v.trim().toLowerCase();
    if (!key) continue;
    const r = m.get(key);
    if (r) r.count++;
    else m.set(key, { name: v.trim(), count: 1 });
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const maxBy = (cs: CatchEntry[], key: 'lengthCm' | 'weightKg') =>
  cs.filter((c) => c[key] != null).sort((a, b) => (b[key] as number) - (a[key] as number) || a.dateTime.localeCompare(b.dateTime))[0] ?? null;

export function yearSummary(all: CatchEntry[], year: number, spots: Spot[]): YearSummary {
  const cs = all.filter((c) => c.dateTime.startsWith(`${year}-`));
  const byMonth = Array.from({ length: 12 }, () => 0);
  for (const c of cs) byMonth[Number(c.dateTime.slice(5, 7)) - 1]++;
  const max = Math.max(...byMonth);
  const days = rank(cs.map((c) => c.dateTime.slice(0, 10)));
  return {
    year,
    catches: cs.length,
    daysFished: days.length,
    species: rank(cs.map(speciesOf)),
    newSpecies: firsts(all).filter((f) => f.first.dateTime.startsWith(`${year}-`)).reverse(),
    longest: maxBy(cs, 'lengthCm'),
    heaviest: maxBy(cs, 'weightKg'),
    byMonth,
    bestMonth: max > 0 ? byMonth.indexOf(max) : null,
    topSpots: rank(cs.map((c) => placeName(c, spots))).slice(0, 3),
    topBaits: rank(cs.map((c) => c.baitRig)).slice(0, 3),
    bestDay: days[0] && days[0].count > 1 ? { date: days[0].name, count: days[0].count } : null,
  };
}
