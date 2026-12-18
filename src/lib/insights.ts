/**
 * "What works": patterns in your own catches, per species, from the
 * conditions saved with each one. E.g. "Your Snapper bite best on a rising
 * tide, in light northerlies and at dawn."
 *
 * Honest about small numbers: a pattern is only called out when enough
 * catches share it (see MIN_*). It only knows when you caught fish, not the
 * times you fished and didn't, so it shows what's common, not what's causal.
 */
import type { CatchEntry, TideStage, TimeOfDay } from '../types';
import { moonAt, timeOfDay } from './catchContext';

export const MIN_CATCHES = 4; // per species before looking for patterns
export const MIN_SHARE = 0.6; // the top answer must cover this share of known values
export const MIN_COUNT = 3; // ...and at least this many catches

export type FactorKey = 'tide' | 'wind' | 'direction' | 'time' | 'moon' | 'water';

export interface Bucket {
  label: string;
  count: number;
}

export interface Factor {
  key: FactorKey;
  title: string;
  /** Catches with a known value for this factor. */
  known: number;
  buckets: Bucket[]; // most common first
  /** The standout answer, if there is one. */
  standout: { label: string; count: number; share: number; phrase: string } | null;
}

export interface Insight {
  species: string; // or ALL
  catches: number;
  sentence: string | null;
  factors: Factor[];
}

export const ALL = 'All species';

const TIDE: Record<TideStage, [string, string]> = {
  rising: ['Rising', 'on a rising tide'],
  falling: ['Falling', 'on a falling tide'],
  high: ['Around high', 'around high tide'],
  low: ['Around low', 'around low tide'],
};
const TIME: Record<TimeOfDay, [string, string]> = {
  dawn: ['Dawn', 'at dawn'],
  morning: ['Morning', 'in the morning'],
  afternoon: ['Afternoon', 'in the afternoon'],
  dusk: ['Dusk', 'at dusk'],
  night: ['Night', 'at night'],
};
const STRENGTH = [
  { max: 12, label: 'Light (under 12 km/h)', word: 'light' },
  { max: 25, label: 'Moderate (12–25 km/h)', word: 'moderate' },
  { max: Infinity, label: 'Strong (25+ km/h)', word: 'strong' },
];
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const DIR_WORD: Record<string, string> = {
  N: 'northerlies', NE: 'north-easterlies', E: 'easterlies', SE: 'south-easterlies',
  S: 'southerlies', SW: 'south-westerlies', W: 'westerlies', NW: 'north-westerlies',
};
const MOON: Array<[string, string]> = [
  ['New moon', 'around the new moon'],
  ['Waxing', 'on a waxing moon'],
  ['Full moon', 'around the full moon'],
  ['Waning', 'on a waning moon'],
];

function moonBucket(age: number): number {
  if (age < 3.7 || age >= 25.8) return 0;
  if (age < 11.1) return 1;
  if (age < 18.5) return 2;
  return 3;
}

function tally(values: Array<string | null>, phrases: Record<string, string>, key: FactorKey, title: string): Factor {
  const known = values.filter((v): v is string => v != null);
  const counts = new Map<string, number>();
  for (const v of known) counts.set(v, (counts.get(v) ?? 0) + 1);
  const buckets = [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
  const top = buckets[0];
  const second = buckets[1];
  const share = top ? top.count / known.length : 0;
  const clear = top && top.count >= MIN_COUNT && share >= MIN_SHARE && (!second || second.count < top.count);
  return {
    key,
    title,
    known: known.length,
    buckets,
    standout: clear ? { label: top.label, count: top.count, share, phrase: phrases[top.label] } : null,
  };
}

function waterFactor(temps: number[]): Factor {
  const sorted = [...temps].sort((a, b) => a - b);
  const known = sorted.length;
  const buckets: Bucket[] = [];
  for (const t of sorted) {
    const lo = Math.floor(t / 2) * 2;
    const label = `${lo}–${lo + 2}°C`;
    const b = buckets.find((x) => x.label === label);
    if (b) b.count++;
    else buckets.push({ label, count: 1 });
  }
  let standout: Factor['standout'] = null;
  if (known >= MIN_COUNT) {
    const median = sorted[Math.floor(known / 2)];
    const near = sorted.filter((t) => Math.abs(t - median) <= 1.5).length;
    if (near >= MIN_COUNT && near / known >= MIN_SHARE) {
      const m = Math.round(median);
      standout = { label: `About ${m}°C`, count: near, share: near / known, phrase: `when the water’s about ${m}°C` };
    }
  }
  return { key: 'water', title: 'Water temperature', known, buckets, standout };
}

function joinPhrases(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

export function analyse(species: string, catches: CatchEntry[]): Insight {
  const tide = tally(
    catches.map((c) => (c.context?.tide ? TIDE[c.context.tide][0] : null)),
    Object.fromEntries(Object.values(TIDE)),
    'tide',
    'Tide',
  );
  const winds = catches.map((c) => c.conditions?.windKmh ?? null);
  const strength = tally(
    winds.map((w) => (w == null ? null : STRENGTH.find((s) => w < s.max)!.label)),
    Object.fromEntries(STRENGTH.map((s) => [s.label, `in ${s.word} winds`])),
    'wind',
    'Wind strength',
  );
  const direction = tally(
    catches.map((c) => {
      const w = c.conditions?.windKmh;
      const d = c.conditions?.windDirDeg;
      return w == null || d == null || w < 5 ? null : DIRS[Math.round(d / 45) % 8];
    }),
    Object.fromEntries(DIRS.map((d) => [d, `in ${DIR_WORD[d]}`])),
    'direction',
    'Wind from',
  );
  const time = tally(
    catches.map((c) => TIME[c.context?.timeOfDay ?? timeOfDay(c.dateTime)][0]),
    Object.fromEntries(Object.values(TIME)),
    'time',
    'Time of day',
  );
  const moon = tally(
    catches.map((c) => MOON[moonBucket(moonAt(c.dateTime).ageDays)][0]),
    Object.fromEntries(MOON),
    'moon',
    'Moon',
  );
  const water = waterFactor(catches.map((c) => c.conditions?.seaTempC).filter((t): t is number => t != null));

  // Wind strength and direction read best together: "in light northerlies".
  const phrases: Array<{ share: number; text: string }> = [];
  if (tide.standout) phrases.push({ share: tide.standout.share, text: tide.standout.phrase });
  if (strength.standout && direction.standout) {
    const word = STRENGTH.find((s) => s.label === strength.standout!.label)!.word;
    phrases.push({ share: Math.min(strength.standout.share, direction.standout.share), text: `in ${word} ${DIR_WORD[direction.standout.label]}` });
  } else if (strength.standout) phrases.push({ share: strength.standout.share, text: strength.standout.phrase });
  else if (direction.standout) phrases.push({ share: direction.standout.share, text: direction.standout.phrase });
  if (time.standout) phrases.push({ share: time.standout.share, text: time.standout.phrase });
  if (water.standout) phrases.push({ share: water.standout.share, text: water.standout.phrase });
  if (moon.standout) phrases.push({ share: moon.standout.share, text: moon.standout.phrase });

  // Already in order of how useful they are for planning a trip: tide, wind, time, water, moon.
  const best = phrases.slice(0, 3).map((p) => p.text);
  const subject = species === ALL ? 'Most of your fish come' : `Your ${species} bite best`;
  return {
    species,
    catches: catches.length,
    sentence: best.length ? `${subject} ${joinPhrases(best)}.` : null,
    factors: [tide, strength, direction, time, water, moon],
  };
}

/** Insights for every species with enough catches, most-caught first, plus everything together. */
export function whatWorks(catches: CatchEntry[]): Insight[] {
  const bySpecies = new Map<string, CatchEntry[]>();
  for (const c of catches) {
    const key = c.species.trim();
    if (!key) continue;
    bySpecies.set(key, [...(bySpecies.get(key) ?? []), c]);
  }
  const out = [...bySpecies.entries()]
    .filter(([, cs]) => cs.length >= MIN_CATCHES)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([sp, cs]) => analyse(sp, cs));
  if (catches.length >= MIN_CATCHES && bySpecies.size > 1) out.unshift(analyse(ALL, catches));
  return out;
}

/** Catches that are missing the newer saved details and could be filled in. */
export function needsBackfill(c: CatchEntry): boolean {
  return !c.context || (c.conditions != null && !('seaTempC' in c.conditions));
}
