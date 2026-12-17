import type { CatchEntry } from '../types';
import type { TrackedSpecies } from '../config/species';

export interface CaughtSpecies {
  name: string;
  count: number;
  first: CatchEntry; // earliest catch
  bestLength: CatchEntry | null; // longest
  bestWeight: CatchEntry | null; // heaviest
}

export interface TrackerResult {
  caught: CaughtSpecies[]; // tracked species you've caught, in list order
  todo: TrackedSpecies[]; // tracked species not caught yet
  others: CaughtSpecies[]; // species you've caught that aren't on the list
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Map a logged species name to its tracked species name (via name or alias), if any. */
export function matchSpecies(logged: string, list: TrackedSpecies[]): string | null {
  const n = norm(logged);
  const exact = list.find((sp) => norm(sp.name) === n);
  if (exact) return exact.name;
  return list.find((sp) => sp.aliases?.some((a) => norm(a) === n))?.name ?? null;
}

function summarise(name: string, entries: CatchEntry[]): CaughtSpecies {
  const byDate = [...entries].sort((a, b) => a.dateTime.localeCompare(b.dateTime));
  const maxBy = (key: 'lengthCm' | 'weightKg') =>
    entries.filter((e) => e[key] != null).sort((a, b) => (b[key] as number) - (a[key] as number))[0] ?? null;
  return { name, count: entries.length, first: byDate[0], bestLength: maxBy('lengthCm'), bestWeight: maxBy('weightKg') };
}

export function buildTracker(catches: CatchEntry[], list: TrackedSpecies[]): TrackerResult {
  const tracked = new Map<string, CatchEntry[]>();
  const other = new Map<string, { label: string; entries: CatchEntry[] }>();
  for (const c of catches) {
    if (!c.species.trim()) continue;
    const name = matchSpecies(c.species, list);
    if (name) tracked.set(name, [...(tracked.get(name) ?? []), c]);
    else {
      const key = norm(c.species);
      const prev = other.get(key);
      other.set(key, { label: prev?.label ?? c.species.trim(), entries: [...(prev?.entries ?? []), c] });
    }
  }
  return {
    caught: list.filter((s) => tracked.has(s.name)).map((s) => summarise(s.name, tracked.get(s.name)!)),
    todo: list.filter((s) => !tracked.has(s.name)),
    others: [...other.values()].map((o) => summarise(o.label, o.entries)).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
