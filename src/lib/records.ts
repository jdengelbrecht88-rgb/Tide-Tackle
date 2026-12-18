/**
 * Spots and catches: kept in memory for instant reads, written through to
 * IndexedDB (src/lib/db.ts).
 *
 * Every record carries two sync fields, ready for cloud sync and used by
 * backup restore:
 *   updatedAt  ms timestamp of the last change; the newer copy wins a merge
 *   deleted    a deleted record stays as a small "tombstone" (id + time
 *              only), so a restore or sync doesn't bring it back
 * plus `createdAt`, which keeps spots in the order they were added.
 */
import { useSyncExternalStore } from 'react';
import type { CatchEntry, Spot } from '../types';
import { SEED_SPOTS } from '../seed';
import { getAll, getOne, writeTx, type StoreName } from './db';

export type Tombstone = { id: string; updatedAt: number; deleted: true };
export type Rec<T> = (T & { updatedAt: number; createdAt?: number; deleted?: false }) | Tombstone;
export type RecordKind = 'spots' | 'catches';

type Live<T> = T & { updatedAt: number; createdAt?: number; deleted?: false };
const isLive = <T>(r: Rec<T>): r is Live<T> => !r.deleted;

// Data from before this database existed lived in localStorage under these keys.
const LEGACY_KEYS = { spots: 'tt.spots.v1', catches: 'tt.catches.v1' };

interface State {
  ready: boolean;
  error: string | null;
  spots: Rec<Spot>[];
  catches: Rec<CatchEntry>[];
  liveSpots: Spot[];
  liveCatches: CatchEntry[];
}

const state: State = { ready: false, error: null, spots: [], catches: [], liveSpots: [], liveCatches: [] };
const listeners = new Set<() => void>();
let version = 0;
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('tt-data') : null;

function strip<T extends object>(r: T & { updatedAt?: number; createdAt?: number; deleted?: boolean }): T {
  const { updatedAt: _u, createdAt: _c, deleted: _d, ...rest } = r;
  return rest as T;
}

const created = (r: { createdAt?: number }) => r.createdAt ?? 0;

function publish(broadcast = true) {
  state.liveSpots = state.spots
    .filter(isLive)
    .sort((a, b) => created(a) - created(b) || a.name.localeCompare(b.name))
    .map((r) => strip<Spot>(r));
  state.liveCatches = state.catches.filter(isLive).map((r) => strip<CatchEntry>(r));
  version++;
  listeners.forEach((l) => l());
  if (broadcast) channel?.postMessage('changed');
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

async function reloadFromDb() {
  state.spots = await getAll<Rec<Spot>>('spots');
  state.catches = await getAll<Rec<CatchEntry>>('catches');
  publish(false);
}

channel?.addEventListener('message', () => void reloadFromDb().catch(() => undefined));

/**
 * Open the database, moving any older localStorage data across the first
 * time (seeding the example spots on a brand-new install). Call once
 * before rendering.
 */
export async function initData(): Promise<void> {
  try {
    const migrated = await getOne<boolean>('meta', 'migratedFromLocalStorage');
    if (!migrated) {
      const now = Date.now();
      const read = <T>(key: string): T[] | null => {
        try {
          const raw = localStorage.getItem(key);
          return raw == null ? null : (JSON.parse(raw) as T[]);
        } catch {
          return null;
        }
      };
      const existing = await getAll<Rec<Spot>>('spots');
      const oldSpots = read<Spot>(LEGACY_KEYS.spots);
      const oldCatches = read<CatchEntry>(LEGACY_KEYS.catches) ?? [];
      const spots = existing.length ? [] : (oldSpots ?? SEED_SPOTS);
      await writeTx(['spots', 'catches', 'meta'], (s) => {
        spots.forEach((r, i) => s('spots').put({ ...r, updatedAt: now, createdAt: now + i }));
        oldCatches.forEach((r, i) => s('catches').put({ ...r, updatedAt: now, createdAt: now + i }));
        s('meta').put(true, 'migratedFromLocalStorage');
      });
      // Only remove the old copy once the database write has completed.
      localStorage.removeItem(LEGACY_KEYS.spots);
      localStorage.removeItem(LEGACY_KEYS.catches);
    }
    await reloadFromDb();
  } catch (e) {
    console.error('Could not open local database', e);
    state.error = 'This browser won’t let Tide & Tackle save data (private browsing?). Changes will be lost when you close it.';
    state.spots = SEED_SPOTS.map((r, i) => ({ ...r, updatedAt: 0, createdAt: i }));
    publish(false);
  }
  state.ready = true;
}

async function persist(kind: RecordKind, rec: Rec<Spot> | Rec<CatchEntry>) {
  if (state.error) return;
  try {
    await writeTx([kind as StoreName], (s) => void s(kind).put(rec));
  } catch (e) {
    console.error(e);
    alert('Could not save — the phone may be out of storage.');
  }
}

function upsert<T extends { id: string }>(list: Rec<T>[], rec: Rec<T>): Rec<T>[] {
  const i = list.findIndex((r) => r.id === rec.id);
  if (i < 0) return [...list, rec];
  const copy = list.slice();
  copy[i] = rec;
  return copy;
}

function createdAtOf<T extends { id: string }>(list: Rec<T>[], id: string): number {
  const prev = list.find((r) => r.id === id);
  return prev && !prev.deleted && prev.createdAt != null ? prev.createdAt : Date.now();
}

export async function saveSpot(spot: Spot): Promise<void> {
  const rec: Rec<Spot> = { ...spot, updatedAt: Date.now(), createdAt: createdAtOf(state.spots, spot.id) };
  state.spots = upsert(state.spots, rec);
  publish();
  await persist('spots', rec);
}

export async function deleteSpot(id: string): Promise<void> {
  const rec: Tombstone = { id, updatedAt: Date.now(), deleted: true };
  state.spots = upsert(state.spots, rec);
  publish();
  await persist('spots', rec);
}

export async function saveCatch(entry: CatchEntry): Promise<void> {
  const rec: Rec<CatchEntry> = { ...entry, updatedAt: Date.now(), createdAt: createdAtOf(state.catches, entry.id) };
  state.catches = upsert(state.catches, rec);
  publish();
  await persist('catches', rec);
}

export async function deleteCatch(id: string): Promise<void> {
  const rec: Tombstone = { id, updatedAt: Date.now(), deleted: true };
  state.catches = upsert(state.catches, rec);
  publish();
  await persist('catches', rec);
}

/** Live (not deleted) spots, re-rendering on any change. */
export function useSpots(): Spot[] {
  return useSyncExternalStore(subscribe, () => state.liveSpots);
}

/** Live (not deleted) catches, re-rendering on any change. */
export function useCatches(): CatchEntry[] {
  return useSyncExternalStore(subscribe, () => state.liveCatches);
}

export function useStorageError(): string | null {
  return useSyncExternalStore(subscribe, () => state.error);
}

/** Every record including tombstones, for backup and (later) sync. */
export function allRecords() {
  return { spots: state.spots, catches: state.catches };
}

export interface MergeResult<T> {
  /** Records to write: new ones, and ones where the incoming copy is newer. */
  toWrite: Rec<T>[];
  added: number;
  updated: number;
  deleted: number;
  unchanged: number;
}

/** Newest-wins merge of incoming records into local ones. Pure, for restore and sync. */
export function mergeRecords<T extends { id: string }>(local: Rec<T>[], incoming: Rec<T>[]): MergeResult<T> {
  const byId = new Map(local.map((r) => [r.id, r]));
  const out: MergeResult<T> = { toWrite: [], added: 0, updated: 0, deleted: 0, unchanged: 0 };
  for (const inc of incoming) {
    const mine = byId.get(inc.id);
    if (!mine) {
      if (inc.deleted) continue; // nothing here to delete
      out.toWrite.push(inc);
      out.added++;
    } else if (inc.updatedAt > mine.updatedAt) {
      out.toWrite.push(inc);
      if (inc.deleted && !mine.deleted) out.deleted++;
      else out.updated++;
    } else {
      out.unchanged++;
    }
  }
  return out;
}

/** Write merged records (and any new photos) in one transaction, then refresh. */
export async function applyMerge(
  spots: Rec<Spot>[],
  catches: Rec<CatchEntry>[],
  photos: Array<[string, Blob]>,
): Promise<void> {
  await writeTx(['spots', 'catches', 'photos'], (s) => {
    spots.forEach((r) => s('spots').put(r));
    catches.forEach((r) => s('catches').put(r));
    photos.forEach(([id, blob]) => s('photos').put(blob, id));
  });
  await reloadFromDb();
  channel?.postMessage('changed');
}

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
