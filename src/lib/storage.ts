import { useCallback, useEffect, useState } from 'react';

/**
 * Small settings and caches kept in localStorage. Spots, catches and photos
 * live in IndexedDB instead (see src/lib/records.ts and src/lib/db.ts).
 */
export const KEYS = {
  lastBackupAt: 'tt.lastBackupAt.v1',
  forecastCache: (spotId: string) => `tt.forecast.v1.${spotId}`,
  installDismissed: 'tt.installDismissed.v1',
  installSeen: 'tt.installSeen.v1',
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
    // Forecast caches are re-fetchable; failing to save one isn't fatal.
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

