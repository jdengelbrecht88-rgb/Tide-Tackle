/**
 * The phone's local database (IndexedDB), shared by records and photos.
 *
 * Stores
 *   spots, catches  records keyed by `id`, each with sync fields
 *                   (`updatedAt`, `deleted`); see src/lib/records.ts
 *   photos          catch photos as JPEG blobs, keyed by photo id
 *   meta            small key/value facts (migration done, last backup…)
 *
 * Forecasts are not stored here: they stay in localStorage as a
 * re-fetchable cache (see src/api/openMeteo.ts).
 */
export const DB_NAME = 'tide-and-tackle';
export const DB_VERSION = 2;
export type StoreName = 'spots' | 'catches' | 'photos' | 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // v1 had only `photos`; v2 adds the record stores.
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos');
      if (!db.objectStoreNames.contains('spots')) db.createObjectStore('spots', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('catches')) db.createObjectStore('catches', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => {
      const db = req.result;
      // Another tab upgrading the database: close so it isn't blocked.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => console.warn('Database upgrade waiting for another tab to close');
  });
  return dbPromise;
}

function done(t: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('Transaction aborted'));
  });
}

function result<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return result(db.transaction(store, 'readonly').objectStore(store).getAll() as IDBRequest<T[]>);
}

export async function getOne<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await openDb();
  return result(db.transaction(store, 'readonly').objectStore(store).get(key) as IDBRequest<T | undefined>);
}

export async function getKeys(store: StoreName): Promise<string[]> {
  const db = await openDb();
  return result(db.transaction(store, 'readonly').objectStore(store).getAllKeys()) as Promise<string[]>;
}

/**
 * Run several writes as one all-or-nothing transaction.
 * `write` receives a getter for each store involved.
 */
export async function writeTx(stores: StoreName[], write: (s: (name: StoreName) => IDBObjectStore) => void): Promise<void> {
  const db = await openDb();
  const t = db.transaction(stores, 'readwrite');
  write((name) => t.objectStore(name));
  return done(t);
}

/** For tests: forget the open connection. */
export function _resetDbForTests() {
  dbPromise = null;
}
