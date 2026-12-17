import { useCallback, useEffect, useState } from 'react';
import type { CatchEntry, Spot, Trip } from '../types';
import { SEED_SPOTS, DEFAULT_CHECKLIST } from '../seed';

/** Local-storage keys. Bump the version suffix if the data shape changes incompatibly. */
export const KEYS = {
  spots: 'tt.spots.v1',
  catches: 'tt.catches.v1',
  trips: 'tt.trips.v1',
  checklistTemplate: 'tt.checklistTemplate.v1',
  forecastCache: (spotId: string) => `tt.forecast.v1.${spotId}`,
} as const;

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn('Could not save to localStorage', e);
    alert('Storage is full — could not save. Try deleting old forecasts or catches.');
  }
  window.dispatchEvent(new CustomEvent('tt-storage', { detail: key }));
}

/** React state backed by localStorage, kept in sync across components and tabs. */
export function useStored<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => load(key, fallback));

  useEffect(() => {
    const sync = (e: Event) => {
      const k = e instanceof StorageEvent ? e.key : (e as CustomEvent<string>).detail;
      if (k === key) setValue(load(key, fallback));
    };
    window.addEventListener('tt-storage', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('tt-storage', sync);
      window.removeEventListener('storage', sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      const resolved = typeof next === 'function' ? (next as (p: T) => T)(load(key, fallback)) : next;
      save(key, resolved);
      setValue(resolved);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  return [value, update];
}

export const useSpots = () => useStored<Spot[]>(KEYS.spots, SEED_SPOTS);
export const useCatches = () => useStored<CatchEntry[]>(KEYS.catches, []);
export const useTrips = () => useStored<Trip[]>(KEYS.trips, []);
export const useChecklistTemplate = () => useStored<string[]>(KEYS.checklistTemplate, DEFAULT_CHECKLIST);

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** Seed spots on first run so they're persisted (and editable/deletable). */
export function ensureSeeded(): void {
  if (localStorage.getItem(KEYS.spots) == null) save(KEYS.spots, SEED_SPOTS);
}
