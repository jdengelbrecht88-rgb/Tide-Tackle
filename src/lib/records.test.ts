import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatchEntry, Spot } from '../types';

// A tiny localStorage for the node test environment.
function installLocalStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  });
  return data;
}

const spot = (id: string, name = id): Spot => ({ id, name, lat: -37.8, lon: 144.9, type: 'pier', targetSpecies: [], notes: '' });
const fish = (id: string, over: Partial<CatchEntry> = {}): CatchEntry => ({
  id,
  dateTime: '2026-12-18T06:00',
  spotId: 's1',
  species: 'Snapper',
  lengthCm: 40,
  weightKg: null,
  baitRig: '',
  notes: '',
  photoId: null,
  conditions: null,
  ...over,
});

/** Fresh database and fresh module state for each test. */
async function fresh() {
  indexedDB = new IDBFactory();
  vi.resetModules();
  return {
    records: await import('./records'),
    backup: await import('./backup'),
    photos: await import('./photos'),
  };
}

describe('mergeRecords', () => {
  it('adds new, takes newer, keeps deletions, ignores older', async () => {
    const { records } = await fresh();
    const local = [
      { ...spot('a', 'A old'), updatedAt: 1 },
      { ...spot('b', 'B mine'), updatedAt: 5 },
      { id: 'c', updatedAt: 9, deleted: true as const },
    ];
    const incoming = [
      { ...spot('a', 'A new'), updatedAt: 2 },
      { ...spot('b', 'B old'), updatedAt: 3 },
      { ...spot('c', 'C before delete'), updatedAt: 4 },
      { ...spot('d'), updatedAt: 1 },
      { id: 'e', updatedAt: 1, deleted: true as const },
    ];
    const r = records.mergeRecords<Spot>(local, incoming);
    expect(r.toWrite.map((x) => x.id)).toEqual(['a', 'd']);
    expect([r.added, r.updated, r.unchanged, r.deleted]).toEqual([1, 1, 2, 0]);
  });
});

describe('local database', () => {
  beforeEach(() => installLocalStorage());

  it('seeds the example spots on a new install', async () => {
    const { records } = await fresh();
    await records.initData();
    expect(records.allRecords().spots).toHaveLength(3);
    // useSpots() order follows when they were added, not the database key order
    const live = records.allRecords().spots.filter((s) => !s.deleted) as Array<Spot & { createdAt: number }>;
    expect(live.sort((a, b) => a.createdAt - b.createdAt).map((s) => s.id)).toEqual([
      'seed-st-kilda-pier',
      'seed-brighton-beach',
      'seed-maribyrnong',
    ]);
  });

  it('moves old localStorage data across once, then removes the old copy', async () => {
    const ls = installLocalStorage({
      'tt.spots.v1': JSON.stringify([spot('s1', 'My pier')]),
      'tt.catches.v1': JSON.stringify([fish('c1')]),
    });
    const { records } = await fresh();
    await records.initData();
    const { spots, catches } = records.allRecords();
    expect(spots.map((s) => s.id)).toEqual(['s1']);
    expect(catches.map((c) => c.id)).toEqual(['c1']);
    expect(catches[0].updatedAt).toBeGreaterThan(0);
    expect(ls.has('tt.spots.v1')).toBe(false);
    expect(ls.has('tt.catches.v1')).toBe(false);
  });

  it('keeps a tombstone when deleting, and survives a reload', async () => {
    const { records } = await fresh();
    await records.initData();
    await records.saveCatch(fish('c1'));
    await records.deleteCatch('c1');
    vi.resetModules(); // same database, new app start
    const again = await import('./records');
    await again.initData();
    expect(again.allRecords().catches).toEqual([expect.objectContaining({ id: 'c1', deleted: true })]);
  });
});

describe('backup and restore', () => {
  beforeEach(() => installLocalStorage());

  it('round-trips spots, catches and photos to another phone', async () => {
    let m = await fresh();
    await m.records.initData();
    await m.records.saveSpot(spot('s1', 'Secret jetty'));
    await m.photos.putPhoto('p1', new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'image/jpeg' }));
    await m.records.saveCatch(fish('c1', { photoId: 'p1' }));
    await m.records.saveCatch(fish('c2'));
    await m.records.deleteCatch('c2');
    const text = JSON.stringify(await m.backup.buildBackup('full'));

    m = await fresh(); // a different phone
    await m.records.initData();
    const plan = await m.backup.planRestore(m.backup.parseBackup(text));
    expect(plan.spots.added).toBe(1);
    expect(plan.catches.added).toBe(1); // c2 was deleted, so it isn't added
    expect(plan.newPhotos).toEqual(['p1']);
    await m.backup.applyRestore(plan);
    const { spots, catches } = m.records.allRecords();
    expect(spots.find((s) => s.id === 's1')).toMatchObject({ name: 'Secret jetty' });
    expect(catches.map((c) => c.id)).toEqual(['c1']);
    const photo = await m.photos.getPhoto('p1');
    expect(new Uint8Array(await photo!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 250]));

    // Restoring the same file again changes nothing.
    const again = await m.backup.planRestore(m.backup.parseBackup(text));
    expect(again.spots.toWrite.length + again.catches.toWrite.length + again.newPhotos.length).toBe(0);
  });

  it('spots-only files carry no catches or photos', async () => {
    const m = await fresh();
    await m.records.initData();
    await m.records.saveCatch(fish('c1'));
    const b = await m.backup.buildBackup('spots');
    expect(b.catches).toEqual([]);
    expect(b.photos).toEqual({});
    expect(b.spots.length).toBe(3);
  });

  it('rejects files that are not backups', async () => {
    const m = await fresh();
    expect(() => m.backup.parseBackup('hello')).toThrow(/not valid JSON/);
    expect(() => m.backup.parseBackup('{"app":"other"}')).toThrow(/isn’t a Tide & Tackle backup/);
    expect(() => m.backup.parseBackup(JSON.stringify({ app: 'tide-and-tackle', format: 99, spots: [], catches: [] }))).toThrow(/newer version/);
  });
});
