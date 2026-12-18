/**
 * Fill in tide stage, moon, time of day and water temperature for catches
 * logged before those were saved. One weather lookup per catch, one at a time.
 */
import { getCatchConditions } from '../api/openMeteo';
import { needsBackfill } from './insights';
import { placeAsSpot, placeOf } from './place';
import { saveCatch } from './records';
import type { CatchEntry, Spot } from '../types';

export interface BackfillProgress {
  done: number;
  total: number;
  failed: number;
}

export async function backfillCatches(
  catches: CatchEntry[],
  spots: Spot[],
  onProgress: (p: BackfillProgress) => void,
  signal?: { cancelled: boolean },
): Promise<BackfillProgress> {
  const todo = catches.filter((c) => needsBackfill(c) && placeOf(c, spots));
  const p: BackfillProgress = { done: 0, total: todo.length, failed: 0 };
  onProgress({ ...p });
  for (const c of todo) {
    if (signal?.cancelled) break;
    try {
      const where = placeOf(c, spots)!;
      const spot = spots.find((s) => s.id === c.spotId && !c.place) ?? placeAsSpot(where, c.id);
      const got = await getCatchConditions(spot, c.dateTime);
      await saveCatch({
        ...c,
        // Keep what was saved at the time; add anything new (water temperature).
        conditions: c.conditions ? { ...c.conditions, seaTempC: got.conditions?.seaTempC ?? null } : got.conditions,
        context: got.context,
      });
    } catch {
      p.failed++;
    }
    p.done++;
    onProgress({ ...p });
  }
  return p;
}
