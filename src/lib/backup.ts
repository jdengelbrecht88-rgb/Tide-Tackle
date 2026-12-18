/**
 * Backup files: one JSON file holding spots, catches and photos, which can
 * be saved anywhere (Downloads, Google Drive, email) and restored later on
 * any phone. Restoring merges: new items are added, newer copies replace
 * older ones, and nothing is duplicated. A "spots only" file shares your
 * marks with someone without your catches.
 */
import type { CatchEntry, Spot } from '../types';
import { allRecords, applyMerge, mergeRecords, type MergeResult, type Rec } from './records';
import { getPhoto, listPhotoIds } from './photos';

export const BACKUP_FORMAT = 1;

export interface BackupFile {
  app: 'tide-and-tackle';
  format: number;
  kind: 'full' | 'spots';
  exportedAt: string; // ISO time
  spots: Rec<Spot>[];
  catches: Rec<CatchEntry>[];
  /** photo id -> "data:image/jpeg;base64,…" */
  photos: Record<string, string>;
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'image/jpeg'};base64,${btoa(bin)}`;
}

function dataUrlToBlob(url: string): Blob {
  const m = /^data:([^;,]+)?;base64,(.*)$/s.exec(url);
  if (!m) throw new Error('Bad photo data in backup');
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] || 'image/jpeg' });
}

export async function buildBackup(kind: 'full' | 'spots'): Promise<BackupFile> {
  const { spots, catches } = allRecords();
  const photos: Record<string, string> = {};
  if (kind === 'full') {
    const wanted = new Set(catches.filter((c) => !c.deleted).map((c) => (c as CatchEntry).photoId).filter(Boolean) as string[]);
    const stored = new Set(await listPhotoIds());
    for (const id of wanted) {
      if (!stored.has(id)) continue;
      const blob = await getPhoto(id);
      if (blob) photos[id] = await blobToDataUrl(blob);
    }
  }
  return {
    app: 'tide-and-tackle',
    format: BACKUP_FORMAT,
    kind,
    exportedAt: new Date().toISOString(),
    // A full backup keeps deletions, so restoring elsewhere removes them too.
    // A spots-only share sends just the live spots.
    spots: kind === 'full' ? spots : spots.filter((s) => !s.deleted),
    catches: kind === 'full' ? catches : [],
    photos,
  };
}

export function backupFileName(kind: 'full' | 'spots', date = new Date()): string {
  const d = date.toLocaleDateString('en-CA'); // local YYYY-MM-DD
  return kind === 'full' ? `tide-and-tackle-backup-${d}.json` : `tide-and-tackle-spots-${d}.json`;
}

export function parseBackup(text: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file isn’t a Tide & Tackle backup (not valid JSON).');
  }
  const b = data as Partial<BackupFile>;
  if (b?.app !== 'tide-and-tackle' || !Array.isArray(b.spots) || !Array.isArray(b.catches)) {
    throw new Error('That file isn’t a Tide & Tackle backup.');
  }
  if ((b.format ?? 0) > BACKUP_FORMAT) {
    throw new Error('This backup was made by a newer version of the app. Update the app and try again.');
  }
  const okRec = (r: unknown): r is { id: string; updatedAt: number } =>
    !!r && typeof (r as { id?: unknown }).id === 'string' && typeof (r as { updatedAt?: unknown }).updatedAt === 'number';
  if (!b.spots.every(okRec) || !b.catches.every(okRec)) throw new Error('The backup file is damaged (bad records).');
  return { photos: {}, kind: 'full', exportedAt: '', ...b } as BackupFile;
}

export interface RestorePlan {
  backup: BackupFile;
  spots: MergeResult<Spot>;
  catches: MergeResult<CatchEntry>;
  newPhotos: string[];
}

export async function planRestore(backup: BackupFile): Promise<RestorePlan> {
  const { spots, catches } = allRecords();
  const s = mergeRecords<Spot>(spots, backup.spots);
  const c = mergeRecords<CatchEntry>(catches, backup.catches);
  const have = new Set(await listPhotoIds());
  const newPhotos = Object.keys(backup.photos ?? {}).filter((id) => !have.has(id));
  return { backup, spots: s, catches: c, newPhotos };
}

export async function applyRestore(plan: RestorePlan): Promise<void> {
  const photos: Array<[string, Blob]> = plan.newPhotos.map((id) => [id, dataUrlToBlob(plan.backup.photos[id])]);
  await applyMerge(plan.spots.toWrite, plan.catches.toWrite, photos);
}

/** Hand the file to the phone's share sheet if it accepts it, else download it. */
export async function deliverFile(file: File, preferShare: boolean): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (preferShare && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: file.name });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

export function canShareFiles(): boolean {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    return !!nav.canShare?.({ files: [new File(['{}'], 'test.json', { type: 'application/json' })] });
  } catch {
    return false;
  }
}
