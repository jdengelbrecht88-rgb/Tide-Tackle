import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatchEntry, Spot } from '../types';
import type { Remote, RemoteRow } from './remote';
import type { RecordKind } from './records';

function installLocalStorage() {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  });
}

/** An in-memory cloud that behaves like the SQL in supabase/001_private_sync.sql. */
function fakeCloud() {
  const tables: Record<RecordKind, Map<string, RemoteRow>> = { spots: new Map(), catches: new Map() };
  const photos = new Map<string, Blob>();
  let clock = 0;
  const stamp = () => new Date(Date.UTC(2026, 0, 1) + ++clock).toISOString();
  const remote = (userId: string): Remote => ({
    userId,
    async upsert(kind, rows) {
      for (const r of rows) {
        const old = tables[kind].get(r.id);
        if (old && r.updated_at < old.updated_at) continue; // newest wins
        tables[kind].set(r.id, { ...r, synced_at: stamp() });
      }
    },
    async pullSince(kind, since, limit) {
      return [...tables[kind].values()]
        .filter((r) => !since || r.synced_at! > since)
        .sort((a, b) => a.synced_at!.localeCompare(b.synced_at!))
        .slice(0, limit);
    },
    async uploadPhoto(id, blob) {
      photos.set(id, blob);
    },
    async downloadPhoto(id) {
      return photos.get(id) ?? null;
    },
  });
  return { tables, photos, remote };
}

/** A phone: its own database and its own copy of the app's modules. */
async function phone() {
  indexedDB = new IDBFactory();
  vi.resetModules();
  const records = await import('./records');
  const sync = await import('./sync');
  const photos = await import('./photos');
  await records.initData();
  return { records, sync, photos };
}

const spot = (id: string, name: string): Spot => ({ id, name, lat: -37.8, lon: 144.9, type: 'beach', targetSpecies: [], notes: '' });
const fish = (id: string, over: Partial<CatchEntry> = {}): CatchEntry => ({
  id,
  dateTime: '2026-12-18T06:00',
  spotId: 's1',
  species: 'Salmon',
  lengthCm: 35,
  weightKg: null,
  baitRig: '',
  notes: '',
  photoId: null,
  conditions: null,
  ...over,
});

describe('cloud sync', () => {
  beforeEach(() => installLocalStorage());

  it('round-trips rows', async () => {
    const { sync } = await phone();
    const rec = { ...spot('s1', 'Jetty'), updatedAt: 5, createdAt: 2 };
    const row = sync.toRow(rec);
    expect(row).toMatchObject({ id: 's1', updated_at: 5, deleted: false });
    expect(row.data).not.toHaveProperty('updatedAt');
    expect(sync.fromRow<Spot>({ ...row, updated_at: 5 })).toEqual(rec);
    expect(sync.fromRow({ id: 'x', data: null, updated_at: 9, deleted: true })).toEqual({ id: 'x', updatedAt: 9, deleted: true });
  });

  it('backs up one phone and restores everything on a second phone', async () => {
    const cloud = fakeCloud();
    const A = await phone();
    await A.records.saveSpot(spot('s1', 'Secret jetty'));
    await A.photos.putPhoto('p1', new Blob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' }));
    await A.records.saveCatch(fish('c1', { photoId: 'p1' }));
    const ra = await A.sync.syncOnce(cloud.remote('u1'));
    expect(ra.photosUp).toBe(1);
    expect(cloud.tables.spots.size).toBe(4); // 3 examples + 1
    expect(A.records.getDirty().size).toBe(0);

    const B = await phone();
    const rb = await B.sync.syncOnce(cloud.remote('u1'));
    expect(rb.photosDown).toBe(1);
    const names = B.records.allRecords().spots.filter((s) => !s.deleted).map((s) => (s as Spot).name);
    expect(names).toContain('Secret jetty');
    expect(B.records.allRecords().catches.map((c) => c.id)).toEqual(['c1']);
    const blob = await B.photos.getPhoto('p1');
    expect(new Uint8Array(await blob!.arrayBuffer())).toEqual(new Uint8Array([9, 8, 7]));
  });

  it('carries edits and deletions between phones, newest wins', async () => {
    const cloud = fakeCloud();
    const A = await phone();
    await A.records.saveCatch(fish('c1'));
    await A.records.saveCatch(fish('c2'));
    await A.sync.syncOnce(cloud.remote('u1'));

    const B = await phone();
    await B.sync.syncOnce(cloud.remote('u1'));
    await new Promise((r) => setTimeout(r, 5)); // later clock
    await B.records.saveCatch(fish('c1', { lengthCm: 50 }));
    await B.records.deleteCatch('c2');
    await B.records.deleteSpot('seed-brighton-beach');
    await B.sync.syncOnce(cloud.remote('u1'));

    await A.sync.syncOnce(cloud.remote('u1'));
    const live = A.records.allRecords().catches.filter((c) => !c.deleted) as CatchEntry[];
    expect(live.map((c) => [c.id, c.lengthCm])).toEqual([['c1', 50]]);
    expect(A.records.allRecords().spots.find((s) => s.id === 'seed-brighton-beach')?.deleted).toBe(true);
  });

  it('a brand-new phone does not bring back an example spot deleted elsewhere', async () => {
    const cloud = fakeCloud();
    const A = await phone();
    await A.records.deleteSpot('seed-st-kilda-pier');
    await A.sync.syncOnce(cloud.remote('u1'));
    const B = await phone(); // installed later, with fresh example spots
    await B.sync.syncOnce(cloud.remote('u1'));
    expect(cloud.tables.spots.get('seed-st-kilda-pier')?.deleted).toBe(true);
    expect(B.records.allRecords().spots.find((s) => s.id === 'seed-st-kilda-pier')?.deleted).toBe(true);
  });

  it('keeps different people apart', async () => {
    const mine = fakeCloud();
    const theirs = fakeCloud(); // separate rows per user, as row-level security does
    const A = await phone();
    await A.records.saveSpot(spot('mine', 'Mine'));
    await A.sync.syncOnce(mine.remote('u1'));
    const B = await phone();
    await B.sync.syncOnce(theirs.remote('u2'));
    expect(B.records.allRecords().spots.some((s) => s.id === 'mine')).toBe(false);
  });
});
