/**
 * Private cloud sync: keeps each person's spots, catches and photos backed up
 * and the same on all their devices. The phone stays the main copy; sync
 * runs in the background whenever there's signal.
 *
 * One sync round:
 *   1. push  upload photos for changed catches, then the changed ("dirty")
 *            records. The server keeps whichever copy is newest.
 *   2. pull  fetch rows changed on the server since the last pull (from
 *            other devices) and merge them in, newest wins.
 *   3. photos  download any photos this phone doesn't have yet.
 */
import type { CatchEntry, Spot } from '../types';
import { getOne, writeTx } from './db';
import {
  allRecords,
  applyRemote,
  clearDirty,
  getDirty,
  getRecord,
  markAllDirty,
  type Rec,
  type RecordKind,
} from './records';
import { getPhoto, listPhotoIds, putPhoto } from './photos';
import type { Remote, RemoteRow } from './remote';

const PAGE = 500;
const KINDS: RecordKind[] = ['spots', 'catches'];

export function toRow(rec: Rec<Spot> | Rec<CatchEntry>): RemoteRow {
  if (rec.deleted) return { id: rec.id, data: null, updated_at: rec.updatedAt, deleted: true };
  const { updatedAt, deleted: _d, ...data } = rec as Rec<Spot> & { deleted?: boolean };
  return { id: rec.id, data: data as unknown as Record<string, unknown>, updated_at: updatedAt, deleted: false };
}

export function fromRow<T>(row: RemoteRow): Rec<T> {
  if (row.deleted || !row.data) return { id: row.id, updatedAt: Number(row.updated_at), deleted: true };
  return { ...(row.data as T), id: row.id, updatedAt: Number(row.updated_at) } as Rec<T>;
}

const metaKey = (userId: string, what: string) => `sync:${userId}:${what}`;
const getMeta = <T>(userId: string, what: string) => getOne<T>('meta', metaKey(userId, what));
const setMeta = (userId: string, what: string, value: unknown) =>
  writeTx(['meta'], (s) => void s('meta').put(value, metaKey(userId, what)));

export interface SyncReport {
  pushed: number;
  pulled: number;
  photosUp: number;
  photosDown: number;
}

export async function syncOnce(remote: Remote): Promise<SyncReport> {
  const report: SyncReport = { pushed: 0, pulled: 0, photosUp: 0, photosDown: 0 };
  const uid = remote.userId;

  // First sync for this person on this phone: upload everything here.
  if (!(await getMeta<boolean>(uid, 'started'))) {
    await markAllDirty();
    await setMeta(uid, 'started', true);
  }

  // 1. push
  const uploadedPhotos = new Set((await getMeta<string[]>(uid, 'photos')) ?? []);
  for (const kind of KINDS) {
    const recs = [...getDirty()]
      .filter((k) => k.startsWith(`${kind}:`))
      .map((k) => getRecord(kind, k.slice(kind.length + 1)))
      .filter((r): r is Rec<Spot> | Rec<CatchEntry> => !!r);
    if (recs.length === 0) continue;
    if (kind === 'catches') {
      for (const r of recs) {
        const photoId = !r.deleted ? (r as CatchEntry).photoId : null;
        if (!photoId || uploadedPhotos.has(photoId)) continue;
        const blob = await getPhoto(photoId);
        if (!blob) continue;
        await remote.uploadPhoto(photoId, blob);
        uploadedPhotos.add(photoId);
        report.photosUp++;
      }
      await setMeta(uid, 'photos', [...uploadedPhotos]);
    }
    await remote.upsert(kind, recs.map(toRow));
    await clearDirty(recs.map((r) => ({ kind, id: r.id, updatedAt: r.updatedAt })));
    report.pushed += recs.length;
  }

  // 2. pull
  for (const kind of KINDS) {
    let cursor = (await getMeta<string>(uid, `cursor:${kind}`)) ?? null;
    for (;;) {
      const rows = await remote.pullSince(kind, cursor, PAGE);
      if (rows.length === 0) break;
      const recs = rows.map((r) => fromRow<Spot & CatchEntry>(r));
      report.pulled += await applyRemote(kind === 'spots' ? (recs as Rec<Spot>[]) : [], kind === 'catches' ? (recs as Rec<CatchEntry>[]) : []);
      cursor = rows[rows.length - 1].synced_at ?? cursor;
      await setMeta(uid, `cursor:${kind}`, cursor);
      if (rows.length < PAGE) break;
    }
  }

  // 3. photos this phone is missing (taken on another device)
  const have = new Set(await listPhotoIds());
  for (const c of allRecords().catches) {
    const photoId = !c.deleted ? (c as CatchEntry).photoId : null;
    if (!photoId || have.has(photoId)) continue;
    const blob = await remote.downloadPhoto(photoId);
    if (!blob) continue;
    await putPhoto(photoId, blob);
    uploadedPhotos.add(photoId);
    report.photosDown++;
  }
  if (report.photosDown) await setMeta(uid, 'photos', [...uploadedPhotos]);

  return report;
}
