/**
 * Catch photos live in IndexedDB (see src/lib/db.ts), downscaled to about
 * 1024 px JPEG before saving. Re-encoding through a canvas also drops the
 * photo's hidden metadata, including any GPS position.
 */
import { getKeys, getOne, writeTx } from './db';

export const putPhoto = async (id: string, blob: Blob) => {
  await writeTx(['photos'], (s) => void s('photos').put(blob, id));
  // Let any catch card waiting for this photo (e.g. one just synced) show it.
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('tt-photo', { detail: id }));
};
export const getPhoto = (id: string) => getOne<Blob>('photos', id);
export const deletePhoto = (id: string) => writeTx(['photos'], (s) => void s('photos').delete(id));
export const listPhotoIds = () => getKeys('photos');

export async function downscale(file: File, maxPx = 1024, quality = 0.8): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', quality),
  );
}
